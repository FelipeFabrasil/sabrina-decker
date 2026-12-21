package com.sabrinadecker.scheduling.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.sabrinadecker.scheduling.domain.Client;
import com.sabrinadecker.scheduling.repository.ClientRepository;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportPreviewResponse;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportRequest;
import com.sabrinadecker.scheduling.web.dto.WhatsAppContactImportResultResponse;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.ConnectedImportSession;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.EvolutionClientException;
import com.sabrinadecker.scheduling.whatsapp.EvolutionWhatsAppClient.WhatsAppContact;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class ClientWhatsAppImportServiceTest {

    @Mock
    private EvolutionWhatsAppClient whatsAppClient;

    @Mock
    private ClientRepository clientRepository;

    @InjectMocks
    private ClientWhatsAppImportService service;

    @Test
    void previewRefusesWhenConnectionMissing() {
        when(whatsAppClient.requireConnectedImportSession())
                .thenThrow(new EvolutionClientException(EvolutionWhatsAppClient.DISCONNECTED_DETAIL));

        assertThatThrownBy(() -> service.preview())
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(
                        ex -> {
                            ResponseStatusException status = (ResponseStatusException) ex;
                            assertThat(status.getStatusCode().value()).isEqualTo(503);
                            assertThat(status.getReason()).contains("desconectado");
                        });
        verify(whatsAppClient, never()).findContactsForConnectedSession();
    }

    @Test
    void previewRefusesWhenInstanceDoesNotMatch() {
        when(whatsAppClient.requireConnectedImportSession())
                .thenThrow(
                        new EvolutionClientException(
                                "A instância WhatsApp conectada não confere com a desta agenda. Importação recusada."));

        assertThatThrownBy(() -> service.preview())
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(
                        ex ->
                                assertThat(((ResponseStatusException) ex).getStatusCode())
                                        .isEqualTo(HttpStatus.CONFLICT));
        verify(whatsAppClient, never()).findContactsForConnectedSession();
    }

    @Test
    void previewMarksExistingPhoneAsSkipWithoutOverwrite() {
        when(whatsAppClient.requireConnectedImportSession())
                .thenReturn(new ConnectedImportSession("sabrina-decker", "5511987654321"));
        when(whatsAppClient.findContactsForConnectedSession())
                .thenReturn(
                        List.of(
                                new WhatsAppContact(
                                        "5511911111111", "Ana WhatsApp", "5511911111111@s.whatsapp.net"),
                                new WhatsAppContact(
                                        "5511922222222", "Bia", "5511922222222@s.whatsapp.net")));
        Client existing = new Client();
        existing.setName("Ana Cadastro");
        existing.setPhone("11911111111");
        when(clientRepository.findAllByOrderByNameAsc()).thenReturn(List.of(existing));

        WhatsAppContactImportPreviewResponse preview = service.preview();
        assertThat(preview.instance()).isEqualTo("sabrina-decker");
        assertThat(preview.phone()).isEqualTo("5511987654321");
        assertThat(preview.createCount()).isEqualTo(1);
        assertThat(preview.skipCount()).isEqualTo(1);
        assertThat(preview.contacts())
                .anySatisfy(
                        item -> {
                            assertThat(item.phone()).isEqualTo("11911111111");
                            assertThat(item.action()).isEqualTo("skip");
                            assertThat(item.existingClientName()).isEqualTo("Ana Cadastro");
                        });
    }

    @Test
    void confirmCreatesOnlyPhonesPresentOnConnectedBookAndSkipsExisting() {
        when(whatsAppClient.requireConnectedImportSession())
                .thenReturn(new ConnectedImportSession("sabrina-decker", "5511987654321"));
        when(whatsAppClient.findContactsForConnectedSession())
                .thenReturn(
                        List.of(
                                new WhatsAppContact(
                                        "5511911111111", "Ana", "5511911111111@s.whatsapp.net"),
                                new WhatsAppContact(
                                        "5511922222222", "Bia", "5511922222222@s.whatsapp.net")));
        Client existing = new Client();
        existing.setName("Ana");
        existing.setPhone("11911111111");
        when(clientRepository.findAllByOrderByNameAsc()).thenReturn(List.of(existing));
        when(clientRepository.save(org.mockito.ArgumentMatchers.any(Client.class)))
                .thenAnswer(
                        invocation -> {
                            Client client = invocation.getArgument(0);
                            return client;
                        });

        WhatsAppContactImportResultResponse result =
                service.confirm(
                        new WhatsAppContactImportRequest(
                                "sabrina-decker",
                                "5511987654321",
                                List.of("11911111111", "11922222222", "11999990000")));

        assertThat(result.created()).isEqualTo(1);
        assertThat(result.skipped()).isEqualTo(1);
        assertThat(result.rejected()).isEqualTo(1);
        ArgumentCaptor<Client> saved = ArgumentCaptor.forClass(Client.class);
        verify(clientRepository).save(saved.capture());
        assertThat(saved.getValue().getName()).isEqualTo("Bia");
        assertThat(saved.getValue().getPhone()).isEqualTo("11922222222");
        assertThat(existing.getName()).isEqualTo("Ana");
    }

    @Test
    void confirmRefusesWhenPreviewPhoneNoLongerConnected() {
        when(whatsAppClient.requireConnectedImportSession())
                .thenReturn(new ConnectedImportSession("sabrina-decker", "5511987654321"));

        assertThatThrownBy(
                        () ->
                                service.confirm(
                                        new WhatsAppContactImportRequest(
                                                "sabrina-decker",
                                                "5511911111111",
                                                List.of("11922222222"))))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(
                        ex -> {
                            ResponseStatusException status = (ResponseStatusException) ex;
                            assertThat(status.getStatusCode().value()).isEqualTo(409);
                            assertThat(status.getReason()).contains("número conectado");
                        });
        verify(whatsAppClient, never()).findContactsForConnectedSession();
        verify(clientRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void confirmRefusesWhenPreviewInstanceDoesNotMatch() {
        when(whatsAppClient.requireConnectedImportSession())
                .thenReturn(new ConnectedImportSession("sabrina-decker", "5511987654321"));

        assertThatThrownBy(
                        () ->
                                service.confirm(
                                        new WhatsAppContactImportRequest(
                                                "carol", "5511987654321", List.of("11922222222"))))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode().value())
                .isEqualTo(409);
        verify(clientRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }
}
