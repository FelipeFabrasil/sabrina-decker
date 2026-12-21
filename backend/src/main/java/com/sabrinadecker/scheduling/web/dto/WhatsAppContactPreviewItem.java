package com.sabrinadecker.scheduling.web.dto;

public record WhatsAppContactPreviewItem(
        String phone,
        String name,
        String action,
        String reason,
        Long existingClientId,
        String existingClientName) {}
