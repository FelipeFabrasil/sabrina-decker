package com.sabrinadecker.scheduling.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sabrinadecker.scheduling.domain.OwnerUser;
import com.sabrinadecker.scheduling.repository.OwnerUserRepository;
import com.sabrinadecker.scheduling.security.JwtService;
import com.sabrinadecker.scheduling.service.AuthService;
import com.sabrinadecker.scheduling.web.dto.SetupPasswordRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ClientWhatsAppImportWebTest {

    private static final String OWNER_USERNAME = "Test Owner";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthService authService;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private OwnerUserRepository ownerUserRepository;

    @BeforeEach
    void ensureOwnerHasPassword() {
        OwnerUser owner =
                ownerUserRepository.findByUsernameIgnoreCase(OWNER_USERNAME).orElseThrow();
        if (owner.needsPasswordSetup()) {
            authService.setupPassword(
                    new SetupPasswordRequest(OWNER_USERNAME, "test-invite-code", "senhateste1"));
        }
    }

    @Test
    void previewWithoutTokenIsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/clients/whatsapp-import/preview"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void previewRefusesWhenWhatsAppIsNotConfigured() throws Exception {
        mockMvc.perform(
                        get("/api/clients/whatsapp-import/preview")
                                .header("Authorization", "Bearer " + token()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("WhatsApp")));
    }

    @Test
    void confirmRefusesWhenWhatsAppIsNotConfigured() throws Exception {
        mockMvc.perform(
                        post("/api/clients/whatsapp-import")
                                .header("Authorization", "Bearer " + token())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"instance\":\"sabrina-decker\",\"phone\":\"5511987654321\",\"phones\":[\"11911111111\"]}"))
                .andExpect(status().isServiceUnavailable());
    }

    private String token() {
        OwnerUser owner =
                ownerUserRepository.findByUsernameIgnoreCase(OWNER_USERNAME).orElseThrow();
        return jwtService.generateToken(owner.getUsername(), owner.getId());
    }
}
