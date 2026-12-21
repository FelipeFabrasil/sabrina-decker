package com.sabrinadecker.scheduling.service;

import com.sabrinadecker.scheduling.domain.Client;
import com.sabrinadecker.scheduling.repository.ClientRepository;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportPreviewResponse;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportRequest;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportResultItem;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportResultResponse;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactPreviewItem;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.ConnectedImportSession;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.EvolutionClientException;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.WhatsAppContact;
import com.sabrinadecker.scheduling.whatsapp.PhoneNumbers;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ClientWhatsAppImportService {

    static final String ACTION_CREATE = "create";
    static final String ACTION_SKIP = "skip";

    static final String REASON_NEW = "Novo — será cadastrado";
    static final String REASON_EXISTS =
            "Já existe com este WhatsApp — o cadastro atual não será alterado";
    static final String REASON_NOT_IN_BOOK =
            "Não está nos contatos do WhatsApp conectado nesta agenda";

    private final EvolutionWhatsAppClient whatsAppClient;
    private final ClientRepository clientRepository;

    public ClientWhatsAppImportService(
            EvolutionWhatsAppClient whatsAppClient, ClientRepository clientRepository) {
        this.whatsAppClient = whatsAppClient;
        this.clientRepository = clientRepository;
    }

    @Transactional(readOnly = true)
    public WhatsAppContactImportPreviewResponse preview() {
        ConnectedImportSession session = requireSession();
        List<WhatsAppContact> contacts = readContacts();
        Map<String, Client> existing = existingByCanonicalPhone();

        List<WhatsAppContactPreviewItem> items = new ArrayList<>();
        int createCount = 0;
        int skipCount = 0;
        for (WhatsAppContact contact : contacts) {
            Client match = existing.get(contact.phone());
            if (match != null) {
                skipCount++;
                items.add(
                        new WhatsAppContactPreviewItem(
                                PhoneNumbers.localDisplay(contact.phone()),
                                contact.name(),
                                ACTION_SKIP,
                                REASON_EXISTS,
                                match.getId(),
                                match.getName()));
            } else {
                createCount++;
                items.add(
                        new WhatsAppContactPreviewItem(
                                PhoneNumbers.localDisplay(contact.phone()),
                                contact.name(),
                                ACTION_CREATE,
                                REASON_NEW,
                                null,
                                null));
            }
        }
        items.sort(Comparator.comparing(item -> item.name().toLowerCase(Locale.ROOT)));
        return new WhatsAppContactImportPreviewResponse(
                session.instance(),
                session.phone(),
                createCount,
                skipCount,
                0,
                items);
    }

    @Transactional
    public WhatsAppContactImportResultResponse confirm(WhatsAppContactImportRequest request) {
        ConnectedImportSession session = requireSession();
        assertPreviewStillMatches(session, request);

        List<WhatsAppContact> contacts = readContacts();
        Map<String, WhatsAppContact> book = new HashMap<>();
        for (WhatsAppContact contact : contacts) {
            book.put(contact.phone(), contact);
        }
        Map<String, Client> existing = existingByCanonicalPhone();

        Set<String> selected = new HashSet<>();
        for (String raw : request.phones()) {
            String canonical = PhoneNumbers.canonical(raw);
            if (!canonical.isBlank()) {
                selected.add(canonical);
            }
        }
        if (selected.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Selecione ao menos um contato para importar.");
        }

        List<WhatsAppContactImportResultItem> results = new ArrayList<>();
        int created = 0;
        int skipped = 0;
        int rejected = 0;

        for (String phone : selected) {
            WhatsAppContact contact = book.get(phone);
            if (contact == null) {
                rejected++;
                results.add(
                        new WhatsAppContactImportResultItem(
                                PhoneNumbers.localDisplay(phone),
                                null,
                                "rejected",
                                REASON_NOT_IN_BOOK,
                                null));
                continue;
            }
            Client match = existing.get(phone);
            if (match != null) {
                skipped++;
                results.add(
                        new WhatsAppContactImportResultItem(
                                PhoneNumbers.localDisplay(phone),
                                match.getName(),
                                ACTION_SKIP,
                                REASON_EXISTS,
                                match.getId()));
                continue;
            }
            Client client = new Client();
            client.setName(contact.name());
            client.setPhone(PhoneNumbers.localDisplay(contact.phone()));
            Client saved = clientRepository.save(client);
            existing.put(phone, saved);
            created++;
            results.add(
                    new WhatsAppContactImportResultItem(
                            saved.getPhone(),
                            saved.getName(),
                            "created",
                            "Cadastrado a partir do WhatsApp conectado",
                            saved.getId()));
        }

        results.sort(
                Comparator.comparing(
                        item -> item.name() == null ? "" : item.name().toLowerCase(Locale.ROOT)));
        return new WhatsAppContactImportResultResponse(
                session.instance(), session.phone(), created, skipped, rejected, results);
    }

    private ConnectedImportSession requireSession() {
        try {
            return whatsAppClient.requireConnectedImportSession();
        } catch (EvolutionClientException ex) {
            throw mapEvolution(ex);
        }
    }

    private List<WhatsAppContact> readContacts() {
        try {
            return whatsAppClient.findContactsForConnectedSession();
        } catch (EvolutionClientException ex) {
            throw mapEvolution(ex);
        }
    }

    private static void assertPreviewStillMatches(
            ConnectedImportSession session, WhatsAppContactImportRequest request) {
        if (request.instance() == null
                || !session.instance().equalsIgnoreCase(request.instance().trim())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A instância WhatsApp mudou desde a prévia. Gere a prévia de novo.");
        }
        if (!PhoneNumbers.same(session.phone(), request.phone())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "O número conectado mudou desde a prévia. Gere a prévia de novo.");
        }
    }

    private Map<String, Client> existingByCanonicalPhone() {
        Map<String, Client> map = new HashMap<>();
        for (Client client : clientRepository.findAllByOrderByNameAsc()) {
            String canonical = PhoneNumbers.canonical(client.getPhone());
            if (!canonical.isBlank()) {
                map.putIfAbsent(canonical, client);
            }
        }
        return map;
    }

    private static ResponseStatusException mapEvolution(EvolutionClientException ex) {
        String message = ex.getMessage() == null ? "" : ex.getMessage();
        String lower = message.toLowerCase(Locale.ROOT);
        if (lower.contains("não confere")
                || lower.contains("não é a desta")
                || lower.contains("mudou")
                || lower.contains("número conectado")) {
            return new ResponseStatusException(HttpStatus.CONFLICT, message, ex);
        }
        if (lower.contains("desconectado")
                || lower.contains("não está configurado")
                || lower.contains("conectar")) {
            return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, message, ex);
        }
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, message, ex);
    }
}
