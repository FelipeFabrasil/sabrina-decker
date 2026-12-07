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

    @Autowired
    private AuthService authService;

    @Autowired
    private OwnerUserRepository ownerUserRepository;

    @BeforeEach
    void ensureOwnerNeedsSetup() {
        OwnerUser owner = ownerUserRepository
                .findByEmailIgnoreCase("owner@test.local")
                .orElseThrow();
        owner.setPasswordHash(null);
        owner.setMustChangePassword(true);
        ownerUserRepository.save(owner);
    }

    @Test
    void statusReportsNeedsSetupForSeededOwner() {
        AuthStatusResponse status = authService.status("owner@test.local");
        assertThat(status.needsPasswordSetup()).isTrue();
    }

    @Test
    void statusHidesUnknownEmails() {
        assertThat(authService.status("nobody@example.com").needsPasswordSetup()).isFalse();
    }

    @Test
    void setupPasswordWithInviteIssuesToken() {
        AuthResponse response = authService.setupPassword(
                new SetupPasswordRequest("owner@test.local", "test-invite-code", "minhasenha1"));

        assertThat(response.token()).isNotBlank();
        assertThat(response.email()).isEqualToIgnoringCase("owner@test.local");
        assertThat(authService.status("owner@test.local").needsPasswordSetup()).isFalse();

        AuthResponse login = authService.login(new LoginRequest("owner@test.local", "minhasenha1"));
        assertThat(login.token()).isNotBlank();
    }

    @Test
    void setupPasswordRejectsBadInvite() {
        assertThatThrownBy(() -> authService.setupPassword(
                        new SetupPasswordRequest("owner@test.local", "wrong-code", "minhasenha1")))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.UNAUTHORIZED));
    }

    @Test
    void loginBlockedUntilPasswordSetup() {
        assertThatThrownBy(() -> authService.login(new LoginRequest("owner@test.local", "anything")))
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
                new SetupPasswordRequest("owner@test.local", "test-invite-code", "minhasenha1"));

        AuthResponse reset = authService.resetPassword(
                new ResetPasswordRequest("owner@test.local", "test-invite-code", "novasenha99"));

        assertThat(reset.token()).isNotBlank();
        AuthResponse login = authService.login(new LoginRequest("owner@test.local", "novasenha99"));
        assertThat(login.token()).isNotBlank();
    }

    @Test
    void changePasswordRequiresCurrentPassword() {
        authService.setupPassword(
                new SetupPasswordRequest("owner@test.local", "test-invite-code", "minhasenha1"));

        authService.changePassword(
                "owner@test.local", new ChangePasswordRequest("minhasenha1", "outrasenha2"));

        AuthResponse login = authService.login(new LoginRequest("owner@test.local", "outrasenha2"));
        assertThat(login.token()).isNotBlank();

        assertThatThrownBy(() -> authService.changePassword(
                        "owner@test.local", new ChangePasswordRequest("errada", "maisumasenha")))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.UNAUTHORIZED));
    }
}
