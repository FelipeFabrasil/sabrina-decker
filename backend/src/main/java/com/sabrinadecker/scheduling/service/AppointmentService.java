package com.sabrinadecker.scheduling.service;

import com.sabrinadecker.scheduling.domain.Appointment;
import com.sabrinadecker.scheduling.domain.AppointmentStatus;
import com.sabrinadecker.scheduling.domain.Client;
import com.sabrinadecker.scheduling.domain.ServiceOffering;
import com.sabrinadecker.scheduling.repository.AppointmentRepository;
import com.sabrinadecker.scheduling.repository.ServiceOfferingRepository;
import com.sabrinadecker.scheduling.web.dto.AppointmentRequest;
import com.sabrinadecker.scheduling.web.dto.AppointmentResponse;
import com.sabrinadecker.scheduling.web.dto.ReminderResponse;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AppointmentService {

    private static final DateTimeFormatter DISPLAY =
            DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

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

    @Transactional
    public AppointmentResponse create(AppointmentRequest request) {
        Client client = clientService.findEntity(request.clientId());
        ServiceOffering service = findService(request.serviceId());
        if (!service.isActive()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Serviço inativo");
        }

        Appointment appointment = new Appointment();
        appointment.setClient(client);
        appointment.setService(service);
        appointment.setStartsAt(request.startsAt());
        appointment.setEndsAt(request.startsAt().plusMinutes(service.getDurationMinutes()));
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
        appointment.setClient(client);
        appointment.setService(service);
        appointment.setStartsAt(request.startsAt());
        appointment.setEndsAt(request.startsAt().plusMinutes(service.getDurationMinutes()));
        appointment.setNotes(request.notes());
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

        String message = buildReminderMessage(appointment);
        EvolutionWhatsAppClient.SendResult result =
                whatsAppClient.sendText(appointment.getClient().getPhone(), message);

        if (result.sent() || "stub".equals(result.mode())) {
            appointment.setReminderSentAt(Instant.now());
            appointmentRepository.save(appointment);
        }

        return new ReminderResponse(
                appointment.getId(),
                result.sent() || "stub".equals(result.mode()),
                result.mode(),
                message,
                result.detail());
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
                .findById(id)
                .orElseThrow(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Agendamento não encontrado"));
    }

    private ServiceOffering findService(Long id) {
        return serviceOfferingRepository
                .findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Serviço não encontrado"));
    }
}
