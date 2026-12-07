package com.sabrinadecker.scheduling.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Thin Evolution API client. Always scopes calls to {@link EvolutionProperties#getInstance()} so
 * sibling instances on a shared Evolution host (e.g. Carol) are never touched.
 */
@Component
public class EvolutionWhatsAppClient {

    private static final Logger log = LoggerFactory.getLogger(EvolutionWhatsAppClient.class);

    public static final String DISCONNECTED_DETAIL =
            "WhatsApp desconectado. Abra Conta → Conectar WhatsApp e escaneie o QR no celular.";

    private final EvolutionProperties properties;
    private final RestClient.Builder restClientBuilder;

    public EvolutionWhatsAppClient(
            EvolutionProperties properties, RestClient.Builder restClientBuilder) {
        this.properties = properties;
        this.restClientBuilder = restClientBuilder;
    }

    public SendResult sendText(String phone, String text) {
        if (!properties.isConfigured()) {
            String stubMessage =
                    "[STUB] WhatsApp não enviado — Evolution API desabilitada ou sem config. "
                            + "Destino="
                            + phone
                            + " Texto="
                            + text;
            log.info(stubMessage);
            return new SendResult(false, "stub", stubMessage);
        }

        ConnectionSnapshot connection = connectionState();
        if (!connection.connected()) {
            log.warn(
                    "WhatsApp send blocked — instance {} state={}",
                    properties.getInstance(),
                    connection.state());
            return new SendResult(false, "disconnected", DISCONNECTED_DETAIL);
        }

        String base = baseUrl();
        String url = base + "/message/sendText/" + properties.getInstance();
        String number = normalizePhone(phone);

        try {
            client()
                    .post()
                    .uri("/message/sendText/" + properties.getInstance())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("number", number, "text", text))
                    .retrieve()
                    .toBodilessEntity();

            log.info("WhatsApp reminder sent via Evolution to {} ({})", number, url);
            return new SendResult(true, "evolution", "Mensagem enviada via Evolution API");
        } catch (RestClientException ex) {
            log.error("Failed to send WhatsApp via Evolution: {}", ex.getMessage());
            if (looksDisconnected(ex)) {
                return new SendResult(false, "disconnected", DISCONNECTED_DETAIL);
            }
            return new SendResult(false, "evolution-error", ex.getMessage());
        }
    }

    public ConnectionSnapshot connectionState() {
        if (!properties.isConfigured()) {
            return ConnectionSnapshot.unconfigured();
        }
        try {
            JsonNode body =
                    client()
                            .get()
                            .uri("/instance/connectionState/" + properties.getInstance())
                            .retrieve()
                            .body(JsonNode.class);
            String state = readState(body);
            return new ConnectionSnapshot(true, true, state, properties.getInstance(), null);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                return new ConnectionSnapshot(
                        true, true, "missing", properties.getInstance(), "Instância ainda não criada");
            }
            log.warn("connectionState failed: {}", ex.getMessage());
            return new ConnectionSnapshot(
                    true, true, "error", properties.getInstance(), shortMessage(ex));
        } catch (RestClientException ex) {
            log.warn("connectionState unreachable: {}", ex.getMessage());
            return new ConnectionSnapshot(
                    true, false, "unreachable", properties.getInstance(), shortMessage(ex));
        }
    }

    /**
     * Ensures the configured instance exists, then returns QR payload when not yet connected.
     * Never creates or mutates any other instance name.
     */
    public QrSnapshot fetchQr() {
        return connect(null);
    }

    /**
     * Requests an 8-character phone pairing code from Evolution ({@code /instance/connect?number=}).
     * For same-device pairing when the owner cannot scan a QR on the phone she is using.
     */
    public QrSnapshot fetchPairingCode(String phone) {
        String number = requireBrazilWhatsAppNumber(phone);
        return connect(number);
    }

    private QrSnapshot connect(String numberOrNull) {
        if (!properties.isConfigured()) {
            return QrSnapshot.unconfigured();
        }

        ConnectionSnapshot state = connectionState();
        if (state.connected()) {
            return new QrSnapshot(
                    true,
                    "open",
                    properties.getInstance(),
                    null,
                    null,
                    "WhatsApp já conectado");
        }

        if ("missing".equals(state.state())) {
            createInstance();
        }

        boolean phonePairing = numberOrNull != null && !numberOrNull.isBlank();
        try {
            JsonNode body =
                    client()
                            .get()
                            .uri(uriBuilder -> {
                                var builder =
                                        uriBuilder.path(
                                                "/instance/connect/" + properties.getInstance());
                                if (phonePairing) {
                                    builder.queryParam("number", numberOrNull);
                                }
                                return builder.build();
                            })
                            .retrieve()
                            .body(JsonNode.class);

            String connectedState = readState(body);
            if ("open".equalsIgnoreCase(connectedState)) {
                return new QrSnapshot(
                        true,
                        "open",
                        properties.getInstance(),
                        null,
                        null,
                        "WhatsApp já conectado");
            }

            String base64 = extractQrBase64(body);
            String pairingCode = textOrNull(body, "pairingCode");
            if (body != null && body.has("qrcode")) {
                if (base64 == null) {
                    base64 = extractQrBase64(body.get("qrcode"));
                }
                if (pairingCode == null) {
                    pairingCode = textOrNull(body.get("qrcode"), "pairingCode");
                }
            }

            String nextState = connectedState != null ? connectedState : "connecting";
            if (phonePairing) {
                if (pairingCode == null || pairingCode.isBlank()) {
                    return new QrSnapshot(
                            true,
                            nextState,
                            properties.getInstance(),
                            null,
                            null,
                            "Código ainda não disponível — toque em Gerar código de novo em instantes");
                }
                return new QrSnapshot(
                        true, nextState, properties.getInstance(), null, pairingCode, null);
            }

            if (base64 == null && pairingCode == null) {
                return new QrSnapshot(
                        true,
                        nextState,
                        properties.getInstance(),
                        null,
                        null,
                        "QR ainda não disponível — toque em Atualizar em instantes");
            }

            return new QrSnapshot(
                    true, nextState, properties.getInstance(), base64, pairingCode, null);
        } catch (RestClientException ex) {
            log.error("connect failed (phonePairing={}): {}", phonePairing, ex.getMessage());
            throw new EvolutionClientException(
                    phonePairing
                            ? "Não foi possível obter o código de pareamento"
                            : "Não foi possível obter o QR do WhatsApp",
                    ex);
        }
    }

    /** Normalizes DDD+number (or already-prefixed 55…) into digits for Evolution. */
    public static String requireBrazilWhatsAppNumber(String phone) {
        if (phone == null || phone.isBlank()) {
            throw new IllegalArgumentException("Informe o número do WhatsApp (DDD + número)");
        }
        String digits = phone.replaceAll("\\D", "");
        if (digits.startsWith("55") && digits.length() >= 12 && digits.length() <= 13) {
            return digits;
        }
        if (digits.length() == 10 || digits.length() == 11) {
            return "55" + digits;
        }
        throw new IllegalArgumentException(
                "Número inválido. Use DDD + número (ex.: 11987654321)");
    }

    public ConnectionSnapshot logout() {
        if (!properties.isConfigured()) {
            return ConnectionSnapshot.unconfigured();
        }
        try {
            client()
                    .delete()
                    .uri("/instance/logout/" + properties.getInstance())
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() != 404) {
                throw new EvolutionClientException("Falha ao desconectar o WhatsApp", ex);
            }
        } catch (RestClientException ex) {
            throw new EvolutionClientException("Falha ao desconectar o WhatsApp", ex);
        }
        return connectionState();
    }

    public QrSnapshot reconnect() {
        if (!properties.isConfigured()) {
            return QrSnapshot.unconfigured();
        }
        ConnectionSnapshot before = connectionState();
        if (before.connected()) {
            logout();
        } else if ("missing".equals(before.state())) {
            createInstance();
        } else {
            tryRestart();
        }
        return fetchQr();
    }

    private void createInstance() {
        String name = properties.getInstance();
        try {
            client()
                    .post()
                    .uri("/instance/create")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "instanceName", name,
                            "qrcode", true,
                            "integration", "WHATSAPP-BAILEYS"))
                    .retrieve()
                    .toBodilessEntity();
            log.info("Created Evolution instance {}", name);
        } catch (RestClientResponseException ex) {
            // Already exists is fine — another race or leftover metadata.
            String body = ex.getResponseBodyAsString();
            if (ex.getStatusCode().value() == 403
                    || (body != null && body.toLowerCase().contains("already"))) {
                log.info("Evolution instance {} already present", name);
                return;
            }
            throw new EvolutionClientException("Não foi possível criar a instância WhatsApp", ex);
        } catch (RestClientException ex) {
            throw new EvolutionClientException("Não foi possível criar a instância WhatsApp", ex);
        }
    }

    private void tryRestart() {
        try {
            client()
                    .put()
                    .uri("/instance/restart/" + properties.getInstance())
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException ex) {
            log.info("restart skipped for {}: {}", properties.getInstance(), ex.getMessage());
        }
    }

    private RestClient client() {
        return restClientBuilder
                .baseUrl(baseUrl())
                .defaultHeader("apikey", properties.getApiKey())
                .build();
    }

    private String baseUrl() {
        return properties.getBaseUrl().replaceAll("/$", "");
    }

    private static String normalizePhone(String phone) {
        String digits = phone.replaceAll("\\D", "");
        if (digits.startsWith("55")) {
            return digits;
        }
        if (digits.length() <= 11) {
            return "55" + digits;
        }
        return digits;
    }

    private static boolean looksDisconnected(RestClientException ex) {
        String msg = ex.getMessage() == null ? "" : ex.getMessage().toLowerCase();
        return msg.contains("not connected")
                || msg.contains("connection closed")
                || msg.contains("\"close\"")
                || msg.contains("disconnect");
    }

    private static String readState(JsonNode body) {
        if (body == null) {
            return null;
        }
        if (body.has("instance") && body.get("instance").has("state")) {
            return body.get("instance").get("state").asText(null);
        }
        if (body.has("state")) {
            return body.get("state").asText(null);
        }
        return null;
    }

    private static String extractQrBase64(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        String direct = textOrNull(node, "base64");
        if (direct != null && !direct.isBlank()) {
            return normalizeDataUrl(direct);
        }
        // Some Evolution builds nest base64 under qrcode / qr.
        for (String key : new String[] {"qrcode", "qr", "qrCode"}) {
            if (node.has(key)) {
                String nested = extractQrBase64(node.get(key));
                if (nested != null) {
                    return nested;
                }
            }
        }
        // Last resort: scan one level for a data:image / long base64 field.
        Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
        while (fields.hasNext()) {
            Map.Entry<String, JsonNode> entry = fields.next();
            if (entry.getValue() != null && entry.getValue().isTextual()) {
                String value = entry.getValue().asText();
                if (value.startsWith("data:image") || (value.length() > 200 && looksBase64(value))) {
                    return normalizeDataUrl(value);
                }
            }
        }
        return null;
    }

    private static String normalizeDataUrl(String value) {
        if (value.startsWith("data:")) {
            return value;
        }
        return "data:image/png;base64," + value;
    }

    private static boolean looksBase64(String value) {
        return value.matches("^[A-Za-z0-9+/=\\r\\n]+$");
    }

    private static String textOrNull(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return null;
        }
        String value = node.get(field).asText(null);
        return value == null || value.isBlank() ? null : value;
    }

    private static String shortMessage(Exception ex) {
        String msg = ex.getMessage();
        if (msg == null || msg.isBlank()) {
            return ex.getClass().getSimpleName();
        }
        return msg.length() > 180 ? msg.substring(0, 180) + "…" : msg;
    }

    public record SendResult(boolean sent, String mode, String detail) {}

    public record ConnectionSnapshot(
            boolean configured,
            boolean reachable,
            String state,
            String instance,
            String detail) {

        public static ConnectionSnapshot unconfigured() {
            return new ConnectionSnapshot(
                    false,
                    false,
                    "disabled",
                    null,
                    "Evolution API não configurada neste ambiente");
        }

        public boolean connected() {
            return configured && reachable && state != null && "open".equalsIgnoreCase(state);
        }

        public String statusLabel() {
            if (!configured) {
                return "desconectado";
            }
            if (connected()) {
                return "conectado";
            }
            return "desconectado";
        }
    }

    public record QrSnapshot(
            boolean configured,
            String state,
            String instance,
            String qrBase64,
            String pairingCode,
            String detail) {

        public static QrSnapshot unconfigured() {
            return new QrSnapshot(
                    false,
                    "disabled",
                    null,
                    null,
                    null,
                    "Evolution API não configurada neste ambiente");
        }
    }

    public static class EvolutionClientException extends RuntimeException {
        public EvolutionClientException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
