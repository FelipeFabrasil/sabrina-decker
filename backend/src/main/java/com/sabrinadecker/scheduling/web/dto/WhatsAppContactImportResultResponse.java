package com.sabrinadecker.scheduling.web.dto;

import java.util.List;

public record WhatsAppContactImportResultResponse(
        String instance,
        String phone,
        int created,
        int skipped,
        int rejected,
        List<WhatsAppContactImportResultItem> results) {}
