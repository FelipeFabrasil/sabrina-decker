package com.sabrinadecker.scheduling.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sabrinadecker.scheduling.domain.OwnerUser;
import com.sabrinadecker.scheduling.repository.OwnerUserRepository;
import com.sabrinadecker.scheduling.web.dto.AuthResponse;
import com.sabrinadecker.scheduling.web.dto.AuthStatusResponse;
import com.sabrinadecker.scheduling.web.dto.ChangePasswordRequest;
import com.sabrinadecker.scheduling.web.dto.LoginRequest;
import com.sabrinadecker.scheduling.web.dto.ResetPasswordRequest;
import com.sabrinadecker.scheduling.web.dto.SetupPasswordRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AuthServiceTest {

    private static final String OWNER_USERNAME = "Test Owner";

    @Autowired
    private AuthService authService;

    @Autowired
    private OwnerUserRepository ownerUserRepository;

    @BeforeEach
    void ensureOwnerNeedsSetup() {
        OwnerUser owner = ownerUserRepository
                .findByUsernameIgnoreCase(OWNER_USERNAME)
                .orElseThrow();
        owner.setPasswordHash(null);
        owner.setMustChangePassword(true);
        ownerUserRepository.save(owner);
    }

    @Test
    void statusReportsNeedsSetupForSeededOwner() {
        AuthStatusResponse status = authService.status(OWNER_USERNAME);
        assertThat(status.needsPasswordSetup()).isTrue();
    }

    @Test
    void statusHidesUnknownUsernames() {
        assertThat(authService.status("Nobody Else").needsPasswordSetup()).isFalse();
    }

    @Test
    void setupPasswordWithInviteIssuesToken() {
        AuthResponse response = authService.setupPassword(
                new SetupPasswordRequest(OWNER_USERNAME, "test-invite-code", "minhasenha1"));

        assertThat(response.token()).isNotBlank();
        assertThat(response.username()).isEqualToIgnoringCase(OWNER_USERNAME);
        assertThat(authService.status(OWNER_USERNAME).needsPasswordSetup()).isFalse();

        AuthResponse login = authService.login(new LoginRequest(OWNER_USERNAME, "minhasenha1"));
        assertThat(login.token()).isNotBlank();
    }

    @Test
    void setupPasswordRejectsBadInvite() {
        assertThatThrownBy(() -> authService.setupPassword(
                        new SetupPasswordRequest(OWNER_USERNAME, "wrong-code", "minhasenha1")))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.UNAUTHORIZED));
    }

    @Test
    void loginBlockedUntilPasswordSetup() {
        assertThatThrownBy(() -> authService.login(new LoginRequest(OWNER_USERNAME, "anything")))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(rse.getReason()).contains("Primeiro acesso");
                });
    }

    @Test
    void resetPasswordWithInviteWorksAfterSetup() {
        authService.setupPassword(
                new SetupPasswordRequest(OWNER_USERNAME, "test-invite-code", "minhasenha1"));

        AuthResponse reset = authService.resetPassword(
                new ResetPasswordRequest(OWNER_USERNAME, "test-invite-code", "novasenha99"));

        assertThat(reset.token()).isNotBlank();
        AuthResponse login = authService.login(new LoginRequest(OWNER_USERNAME, "novasenha99"));
        assertThat(login.token()).isNotBlank();
    }

    @Test
    void changePasswordRequiresCurrentPassword() {
        authService.setupPassword(
                new SetupPasswordRequest(OWNER_USERNAME, "test-invite-code", "minhasenha1"));

        authService.changePassword(
                OWNER_USERNAME, new ChangePasswordRequest("minhasenha1", "outrasenha2"));

        AuthResponse login = authService.login(new LoginRequest(OWNER_USERNAME, "outrasenha2"));
        assertThat(login.token()).isNotBlank();

        assertThatThrownBy(() -> authService.changePassword(
                        OWNER_USERNAME, new ChangePasswordRequest("errada", "maisumasenha")))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.UNAUTHORIZED));
    }
}
