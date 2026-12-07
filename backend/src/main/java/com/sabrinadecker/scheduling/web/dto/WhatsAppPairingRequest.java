package com.sabrinadecker.scheduling.web.dto;

import jakarta.validation.constraints.NotBlank;

public record WhatsAppPairingRequest(
        @NotBlank(message = "Informe o número do WhatsApp") String phone) {}
