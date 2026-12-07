package com.sabrinadecker.scheduling.service;

import com.sabrinadecker.scheduling.web.dto.WhatsAppQrResponse;
import com.sabrinadecker.scheduling.web.dto.WhatsAppStatusResponse;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.ConnectionSnapshot;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.EvolutionClientException;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.QrSnapshot;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WhatsAppConnectionService {

    private final EvolutionWhatsAppClient whatsAppClient;

    public WhatsAppConnectionService(EvolutionWhatsAppClient whatsAppClient) {
        this.whatsAppClient = whatsAppClient;
    }

    public WhatsAppStatusResponse status() {
        return toStatus(whatsAppClient.connectionState());
    }

    public WhatsAppQrResponse qr() {
        try {
            return toQr(whatsAppClient.fetchQr());
        } catch (EvolutionClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, ex.getMessage(), ex);
        }
    }

    public WhatsAppQrResponse pairingCode(String phone) {
        try {
            WhatsAppQrResponse response = toQr(whatsAppClient.fetchPairingCode(phone));
            if (!response.connected()
                    && (response.pairingCode() == null || response.pairingCode().isBlank())) {
                // 422 — clear JSON for the UI; never 502 (that looks like a proxy failure).
                throw new ResponseStatusException(
                        HttpStatus.UNPROCESSABLE_ENTITY,
                        response.detail() != null
                                ? response.detail()
                                : "Código de pareamento não disponível. Tente Gerar código de novo.");
            }
            return response;
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage(), ex);
        } catch (EvolutionClientException ex) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, ex.getMessage(), ex);
        }
    }

    public WhatsAppStatusResponse disconnect() {
        try {
            return toStatus(whatsAppClient.logout());
        } catch (EvolutionClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, ex.getMessage(), ex);
        }
    }

    public WhatsAppQrResponse reconnect() {
        try {
            return toQr(whatsAppClient.reconnect());
        } catch (EvolutionClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, ex.getMessage(), ex);
        }
    }

    private static WhatsAppStatusResponse toStatus(ConnectionSnapshot snapshot) {
        return new WhatsAppStatusResponse(
                snapshot.configured(),
                snapshot.connected(),
                snapshot.statusLabel(),
                snapshot.state(),
                snapshot.instance(),
                snapshot.detail());
    }

    private static WhatsAppQrResponse toQr(QrSnapshot snapshot) {
        boolean connected =
                snapshot.configured()
                        && snapshot.state() != null
                        && "open".equalsIgnoreCase(snapshot.state());
        String status = !snapshot.configured() ? "desconectado" : connected ? "conectado" : "desconectado";
        return new WhatsAppQrResponse(
                snapshot.configured(),
                connected,
                status,
                snapshot.state(),
                snapshot.instance(),
                snapshot.qrBase64(),
                snapshot.pairingCode(),
                snapshot.detail());
    }
}
