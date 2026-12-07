package com.sabrinadecker.scheduling.web;

import com.sabrinadecker.scheduling.service.WhatsAppConnectionService;
import com.sabrinadecker.scheduling.web.dto.WhatsAppPairingRequest;
import com.sabrinadecker.scheduling.web.dto.WhatsAppQrResponse;
import com.sabrinadecker.scheduling.web.dto.WhatsAppStatusResponse;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/whatsapp")
public class WhatsAppController {

    private final WhatsAppConnectionService whatsAppConnectionService;

    public WhatsAppController(WhatsAppConnectionService whatsAppConnectionService) {
        this.whatsAppConnectionService = whatsAppConnectionService;
    }

    @GetMapping("/status")
    public WhatsAppStatusResponse status() {
        return whatsAppConnectionService.status();
    }

    @GetMapping("/qr")
    public WhatsAppQrResponse qr() {
        return whatsAppConnectionService.qr();
    }

    /** Same-phone pairing: Evolution connect with {@code number} → 8-char code. */
    @PostMapping("/pairing-code")
    public WhatsAppQrResponse pairingCode(@Valid @RequestBody WhatsAppPairingRequest request) {
        return whatsAppConnectionService.pairingCode(request.phone());
    }

    @PostMapping("/disconnect")
    public WhatsAppStatusResponse disconnect() {
        return whatsAppConnectionService.disconnect();
    }

    @PostMapping("/reconnect")
    public WhatsAppQrResponse reconnect() {
        return whatsAppConnectionService.reconnect();
    }
}
