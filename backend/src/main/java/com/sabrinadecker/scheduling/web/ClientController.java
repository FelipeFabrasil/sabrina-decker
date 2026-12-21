package com.sabrinadecker.scheduling.web;

import com.sabrinadecker.scheduling.service.ClientService;
import com.sabrinadecker.scheduling.service.ClientWhatsAppImportService;
import com.sabrinadecker.scheduling.web.dto.ClientRequest;
import com.sabrinadecker.scheduling.web.dto.ClientResponse;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportPreviewResponse;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportRequest;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportResultResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/clients")
public class ClientController {

    private final ClientService clientService;
    private final ClientWhatsAppImportService importService;

    public ClientController(
            ClientService clientService, ClientWhatsAppImportService importService) {
        this.clientService = clientService;
        this.importService = importService;
    }

    /**
     * Preview of contacts from the WhatsApp currently connected to this agenda. Scoped to {@code
     * EVOLUTION_INSTANCE} and the owner phone of that session.
     */
    @GetMapping("/whatsapp-import/preview")
    public WhatsAppContactImportPreviewResponse previewWhatsAppImport() {
        return importService.preview();
    }

    /**
     * Saves selected phones from a previous preview. Re-reads the connected instance; phones that
     * are not in that address book are rejected. Existing clients are never overwritten.
     */
    @PostMapping("/whatsapp-import")
    public WhatsAppContactImportResultResponse confirmWhatsAppImport(
            @Valid @RequestBody WhatsAppContactImportRequest request) {
        return importService.confirm(request);
    }

    @GetMapping
    public List<ClientResponse> list() {
        return clientService.list();
    }

    @GetMapping("/{id}")
    public ClientResponse get(@PathVariable Long id) {
        return clientService.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ClientResponse create(@Valid @RequestBody ClientRequest request) {
        return clientService.create(request);
    }

    @PutMapping("/{id}")
    public ClientResponse update(@PathVariable Long id, @Valid @RequestBody ClientRequest request) {
        return clientService.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        clientService.delete(id);
    }
}
