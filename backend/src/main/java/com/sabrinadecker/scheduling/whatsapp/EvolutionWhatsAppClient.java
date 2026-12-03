package com.sabrinadecker.scheduling.whatsapp;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class EvolutionWhatsAppClient {

    private static final Logger log = LoggerFactory.getLogger(EvolutionWhatsAppClient.class);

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
                    "[STUB] Lembrete WhatsApp não enviado — Evolution API desabilitada ou sem config. "
                            + "Destino="
                            + phone
                            + " Texto="
                            + text;
            log.info(stubMessage);
            return new SendResult(false, "stub", stubMessage);
        }

        String base = properties.getBaseUrl().replaceAll("/$", "");
        String url = base + "/message/sendText/" + properties.getInstance();
        String number = normalizePhone(phone);

        try {
            RestClient client = restClientBuilder
                    .baseUrl(base)
                    .defaultHeader("apikey", properties.getApiKey())
                    .build();

            client.post()
                    .uri("/message/sendText/" + properties.getInstance())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("number", number, "text", text))
                    .retrieve()
                    .toBodilessEntity();

            log.info("WhatsApp reminder sent via Evolution to {} ({})", number, url);
            return new SendResult(true, "evolution", "Mensagem enviada via Evolution API");
        } catch (RestClientException ex) {
            log.error("Failed to send WhatsApp via Evolution: {}", ex.getMessage());
            return new SendResult(false, "evolution-error", ex.getMessage());
        }
    }

    private String normalizePhone(String phone) {
        String digits = phone.replaceAll("\\D", "");
        if (digits.startsWith("55")) {
            return digits;
        }
        if (digits.length() <= 11) {
            return "55" + digits;
        }
        return digits;
    }

    public record SendResult(boolean sent, String mode, String detail) {}
}
