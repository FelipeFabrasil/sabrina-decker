package com.sabrinadecker.scheduling.service;

import com.sabrinadecker.scheduling.domain.Appointment;
import com.sabrinadecker.scheduling.domain.AppointmentStatus;
import com.sabrinadecker.scheduling.domain.Client;
import com.sabrinadecker.scheduling.domain.ServiceOffering;
import com.sabrinadecker.scheduling.repository.AppointmentRepository;
import com.sabrinadecker.scheduling.repository.ServiceOfferingRepository;
import com.sabrinadecker.scheduling.web.dto.AppointmentRequest;
import com.sabrinadecker.scheduling.web.dto.AppointmentResponse;
import com.sabrinadecker.scheduling.web.dto.ConflictCheckRequest;
import com.sabrinadecker.scheduling.web.dto.ConflictCheckResponse;
import com.sabrinadecker.scheduling.web.dto.ReminderResponse;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AppointmentService {

    private static final Logger log = LoggerFactory.getLogger(AppointmentService.class);
    private static final ZoneId APP_ZONE = ZoneId.of("America/Sao_Paulo");
    private static final DateTimeFormatter DISPLAY =
            DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final List<AppointmentStatus> INACTIVE =
            List.of(AppointmentStatus.CANCELLED);

    private final AppointmentRepository appointmentRepository;
    private final ClientService clientService;
    private final ServiceOfferingRepository serviceOfferingRepository;
    private final EvolutionWhatsAppClient whatsAppClient;

    public AppointmentService(
            AppointmentRepository appointmentRepository,
            ClientService clientService,
            ServiceOfferingRepository serviceOfferingRepository,
            EvolutionWhatsAppClient whatsAppClient) {
        this.appointmentRepository = appointmentRepository;
        this.clientService = clientService;
        this.serviceOfferingRepository = serviceOfferingRepository;
        this.whatsAppClient = whatsAppClient;
    }

    @Transactional(readOnly = true)
    public List<AppointmentResponse> list() {
        return appointmentRepository.findAllWithDetails().stream()
                .map(AppointmentResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public AppointmentResponse get(Long id) {
        return AppointmentResponse.from(findOrThrow(id));
    }

    @Transactional(readOnly = true)
    public ConflictCheckResponse checkConflict(ConflictCheckRequest request) {
        ServiceOffering service = findService(request.serviceId());
        LocalDateTime startsAt = request.startsAt();
        LocalDateTime endsAt = startsAt.plusMinutes(service.getDurationMinutes());
        List<Appointment> overlaps = findActiveOverlaps(startsAt, endsAt, request.excludeId());
        if (overlaps.isEmpty()) {
            return ConflictCheckResponse.clear(startsAt, endsAt, service.getDurationMinutes());
        }
        Appointment first = overlaps.get(0);
        return ConflictCheckResponse.conflict(
                startsAt,
                endsAt,
                service.getDurationMinutes(),
                conflictMessage(first),
                overlaps.stream().map(AppointmentResponse::from).toList());
    }

    @Transactional
    public AppointmentResponse create(AppointmentRequest request) {
        Client client = clientService.findEntity(request.clientId());
        ServiceOffering service = findService(request.serviceId());
        if (!service.isActive()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Serviço inativo");
        }

        LocalDateTime startsAt = request.startsAt();
        LocalDateTime endsAt = startsAt.plusMinutes(service.getDurationMinutes());
        assertNoConflict(startsAt, endsAt, null);

        Appointment appointment = new Appointment();
        appointment.setClient(client);
        appointment.setService(service);
        appointment.setStartsAt(startsAt);
        appointment.setEndsAt(endsAt);
        appointment.setStatus(AppointmentStatus.SCHEDULED);
        appointment.setNotes(request.notes());
        return AppointmentResponse.from(appointmentRepository.save(appointment));
    }

    @Transactional
    public AppointmentResponse update(Long id, AppointmentRequest request) {
        Appointment appointment = findOrThrow(id);
        if (appointment.getStatus() == AppointmentStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Agendamento cancelado");
        }
        Client client = clientService.findEntity(request.clientId());
        ServiceOffering service = findService(request.serviceId());

        LocalDateTime startsAt = request.startsAt();
        LocalDateTime endsAt = startsAt.plusMinutes(service.getDurationMinutes());
        assertNoConflict(startsAt, endsAt, appointment.getId());

        boolean rescheduled = !startsAt.equals(appointment.getStartsAt());
        appointment.setClient(client);
        appointment.setService(service);
        appointment.setStartsAt(startsAt);
        appointment.setEndsAt(endsAt);
        appointment.setNotes(request.notes());
        if (rescheduled) {
            // Allow a fresh automatic/manual reminder for the new slot.
            appointment.setReminderSentAt(null);
        }
        return AppointmentResponse.from(appointmentRepository.save(appointment));
    }

    @Transactional
    public AppointmentResponse cancel(Long id) {
        Appointment appointment = findOrThrow(id);
        appointment.setStatus(AppointmentStatus.CANCELLED);
        return AppointmentResponse.from(appointmentRepository.save(appointment));
    }

    @Transactional
    public ReminderResponse sendReminder(Long id) {
        Appointment appointment = findOrThrow(id);
        if (appointment.getStatus() != AppointmentStatus.SCHEDULED) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Só é possível lembrar agendamentos ativos");
        }
        return dispatchReminder(appointment);
    }

    /**
     * Sends reminders for scheduled appointments whose start is within the next {@code hoursBefore}
     * hours and that have not been reminded yet ({@code reminderSentAt} is null).
     */
    @Transactional
    public List<ReminderResponse> sendDueReminders(int hoursBefore) {
        LocalDateTime now = LocalDateTime.now(APP_ZONE);
        LocalDateTime windowEnd = now.plusHours(Math.max(1, hoursBefore));
        List<Appointment> due =
                appointmentRepository.findDueForReminder(
                        AppointmentStatus.SCHEDULED, now, windowEnd);
        List<ReminderResponse> results = new ArrayList<>(due.size());
        for (Appointment appointment : due) {
            try {
                results.add(dispatchReminder(appointment));
            } catch (Exception ex) {
                log.error(
                        "Falha ao enviar lembrete automático do agendamento {}: {}",
                        appointment.getId(),
                        ex.getMessage());
            }
        }
        return results;
    }

    private ReminderResponse dispatchReminder(Appointment appointment) {
        String message = buildReminderMessage(appointment);
        EvolutionWhatsAppClient.SendResult result =
                whatsAppClient.sendText(appointment.getClient().getPhone(), message);

        boolean accepted = result.sent() || "stub".equals(result.mode());
        if (accepted) {
            appointment.setReminderSentAt(Instant.now());
            appointmentRepository.save(appointment);
        }

        return new ReminderResponse(
                appointment.getId(), accepted, result.mode(), message, result.detail());
    }

    private void assertNoConflict(LocalDateTime startsAt, LocalDateTime endsAt, Long excludeId) {
        if (!endsAt.isAfter(startsAt)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Horário de término inválido");
        }
        List<Appointment> overlaps = findActiveOverlaps(startsAt, endsAt, excludeId);
        if (!overlaps.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, conflictMessage(overlaps.get(0)));
        }
    }

    private List<Appointment> findActiveOverlaps(
            LocalDateTime startsAt, LocalDateTime endsAt, Long excludeId) {
        return appointmentRepository.findOverlapping(startsAt, endsAt, INACTIVE).stream()
                .filter(a -> excludeId == null || !a.getId().equals(excludeId))
                .toList();
    }

    private String conflictMessage(Appointment existing) {
        return "Conflito de horário: já existe atendimento das "
                + existing.getStartsAt().format(TIME_FMT)
                + "–"
                + existing.getEndsAt().format(TIME_FMT)
                + " ("
                + existing.getClient().getName()
                + " · "
                + existing.getService().getName()
                + ")";
    }

    private String buildReminderMessage(Appointment appointment) {
        LocalDateTime startsAt = appointment.getStartsAt();
        return "Olá "
                + appointment.getClient().getName()
                + "! Lembrete do seu horário com Sabrina Decker: "
                + appointment.getService().getName()
                + " em "
                + startsAt.format(DISPLAY)
                + ". Qualquer imprevisto, avise com antecedência. Até breve!";
    }

    private Appointment findOrThrow(Long id) {
        return appointmentRepository
                .findDetailedById(id)
                .orElseThrow(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Agendamento não encontrado"));
    }

    private ServiceOffering findService(Long id) {
        return serviceOfferingRepository
                .findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado"));
    }
}
