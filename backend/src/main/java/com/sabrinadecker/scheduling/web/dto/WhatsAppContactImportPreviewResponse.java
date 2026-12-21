package com.sabrinadecker.scheduling.web.dto;

import java.util.List;

public record WhatsAppContactImportPreviewResponse(
        String instance,
        String phone,
        int createCount,
        int skipCount,
        int ignoredCount,
        List<WhatsAppContactPreviewItem> contacts) {}
