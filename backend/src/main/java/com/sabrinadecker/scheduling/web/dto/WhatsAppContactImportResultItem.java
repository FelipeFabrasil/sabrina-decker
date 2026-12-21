package com.sabrinadecker.scheduling.web.dto;

public record WhatsAppContactImportResultItem(
        String phone, String name, String outcome, String reason, Long clientId) {}
