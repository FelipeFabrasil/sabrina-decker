package com.sabrinadecker.scheduling.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record WhatsAppContactImportRequest(
        @NotBlank String instance,
        @NotBlank String phone,
        @NotEmpty List<String> phones) {}
