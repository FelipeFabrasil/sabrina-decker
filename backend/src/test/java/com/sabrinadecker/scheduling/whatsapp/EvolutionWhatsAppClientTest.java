package com.sabrinadecker.scheduling.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class EvolutionWhatsAppClientTest {

    private EvolutionProperties properties;
    private RestClient.Builder builder;
    private MockRestServiceServer server;
    private EvolutionWhatsAppClient client;

    @BeforeEach
    void setUp() {
        properties = new EvolutionProperties();
        properties.setEnabled(true);
        properties.setBaseUrl("http://evolution.test");
        properties.setApiKey("test-key");
        properties.setInstance("sabrina-decker");

        builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new EvolutionWhatsAppClient(properties, builder);
        client.pairingAttempts = 3;
        client.pairingRetryMs = 0;
    }

    @Test
    void connectionStateOpenMapsToConnected() {
        server.expect(requestTo("http://evolution.test/instance/connectionState/sabrina-decker"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("apikey", "test-key"))
                .andRespond(
                        withSuccess(
                                "{\"instance\":{\"instanceName\":\"sabrina-decker\",\"state\":\"open\"}}",
                                MediaType.APPLICATION_JSON));

        EvolutionWhatsAppClient.ConnectionSnapshot snapshot = client.connectionState();
        assertThat(snapshot.connected()).isTrue();
        assertThat(snapshot.statusLabel()).isEqualTo("conectado");
        assertThat(snapshot.instance()).isEqualTo("sabrina-decker");
        server.verify();
    }

    @Test
    void sendTextBlockedWhenDisconnected() {
        server.expect(requestTo("http://evolution.test/instance/connectionState/sabrina-decker"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"instance\":{\"instanceName\":\"sabrina-decker\",\"state\":\"close\"}}",
                                MediaType.APPLICATION_JSON));

        EvolutionWhatsAppClient.SendResult result = client.sendText("11999998888", "oi");
        assertThat(result.sent()).isFalse();
        assertThat(result.mode()).isEqualTo("disconnected");
        assertThat(result.detail()).contains("Conectar WhatsApp");
        server.verify();
    }

    @Test
    void fetchQrReturnsBase64FromConnect() {
        server.expect(requestTo("http://evolution.test/instance/connectionState/sabrina-decker"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"instance\":{\"instanceName\":\"sabrina-decker\",\"state\":\"close\"}}",
                                MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://evolution.test/instance/connect/sabrina-decker"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"pairingCode\":\"ABCD1234\",\"base64\":\"data:image/png;base64,aaa\",\"count\":1}",
                                MediaType.APPLICATION_JSON));

        EvolutionWhatsAppClient.QrSnapshot qr = client.fetchQr();
        assertThat(qr.qrBase64()).isEqualTo("data:image/png;base64,aaa");
        assertThat(qr.pairingCode()).isEqualTo("ABCD1234");
        assertThat(qr.instance()).isEqualTo("sabrina-decker");
        server.verify();
    }

    @Test
    void onlyConfiguredInstanceNameIsUsed() {
        assertThat(properties.getInstance()).isEqualTo("sabrina-decker");
        server.expect(requestTo("http://evolution.test/instance/connectionState/sabrina-decker"))
                .andRespond(
                        withSuccess(
                                "{\"instance\":{\"instanceName\":\"sabrina-decker\",\"state\":\"open\"}}",
                                MediaType.APPLICATION_JSON));
        client.connectionState();
        server.verify();
    }

    @Test
    void fetchPairingCodeTopLevelPairingCode() {
        expectCloseThenLogoutPrepare();
        server.expect(requestTo("http://evolution.test/instance/connect/sabrina-decker?number=5541996047556"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("apikey", "test-key"))
                .andRespond(
                        withSuccess(
                                "{\"pairingCode\":\"WZYEH1YY\",\"code\":\"2@qr-payload\",\"count\":1}",
                                MediaType.APPLICATION_JSON));

        EvolutionWhatsAppClient.QrSnapshot qr = client.fetchPairingCode("41996047556");
        assertThat(qr.pairingCode()).isEqualTo("WZYEH1YY");
        assertThat(qr.qrBase64()).isNull();
        server.verify();
    }

    @Test
    void fetchPairingCodeNestedUnderQrcode() {
        expectCloseThenLogoutPrepare();
        server.expect(requestTo("http://evolution.test/instance/connect/sabrina-decker?number=5511987654321"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"qrcode\":{\"pairingCode\":\"nestcode\",\"base64\":\"data:image/png;base64,x\"},\"count\":1}",
                                MediaType.APPLICATION_JSON));

        EvolutionWhatsAppClient.QrSnapshot qr = client.fetchPairingCode("11987654321");
        assertThat(qr.pairingCode()).isEqualTo("NESTCODE");
        server.verify();
    }

    @Test
    void fetchPairingCodeRetriesWhenFirstResponseOnlyHasCount() {
        expectCloseThenLogoutPrepare();
        server.expect(requestTo("http://evolution.test/instance/connect/sabrina-decker?number=5511987654321"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"pairingCode\":null,\"code\":\"2@only-qr\",\"count\":1}",
                                MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://evolution.test/instance/connect/sabrina-decker?number=5511987654321"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"pairingCode\":\"RETRYOK1\",\"count\":2}",
                                MediaType.APPLICATION_JSON));

        EvolutionWhatsAppClient.QrSnapshot qr = client.fetchPairingCode("11987654321");
        assertThat(qr.pairingCode()).isEqualTo("RETRYOK1");
        server.verify();
    }

    @Test
    void fetchPairingCodeThrowsWhenNeverReceivesEightCharCode() {
        expectCloseThenLogoutPrepare();
        for (int i = 0; i < 3; i++) {
            server.expect(requestTo("http://evolution.test/instance/connect/sabrina-decker?number=5511987654321"))
                    .andExpect(method(HttpMethod.GET))
                    .andRespond(
                            withSuccess(
                                    "{\"pairingCode\":null,\"code\":\"2@still-qr\",\"count\":1}",
                                    MediaType.APPLICATION_JSON));
        }

        assertThatThrownBy(() -> client.fetchPairingCode("11987654321"))
                .isInstanceOf(EvolutionWhatsAppClient.EvolutionClientException.class)
                .hasMessageContaining("Código de pareamento");
        server.verify();
    }

    @Test
    void extractPairingCodeIgnoresQrCodeField() {
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode body = mapper.createObjectNode();
        body.put("pairingCode", (String) null);
        body.put("code", "2@y8eK+bjtEjUWy9/FOM");
        body.put("count", 1);
        assertThat(EvolutionWhatsAppClient.extractPairingCode(body)).isNull();

        body.put("pairingCode", "AbCd1234");
        assertThat(EvolutionWhatsAppClient.extractPairingCode(body)).isEqualTo("ABCD1234");
    }

    @Test
    void extractPairingCodeAcceptsEightCharInCodeFieldOnly() {
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode body = mapper.createObjectNode();
        body.put("code", "PHONEOK1");
        assertThat(EvolutionWhatsAppClient.extractPairingCode(body)).isEqualTo("PHONEOK1");
    }

    @Test
    void requireBrazilWhatsAppNumberNormalizesDddIncludingParana() {
        assertThat(EvolutionWhatsAppClient.requireBrazilWhatsAppNumber("(11) 98765-4321"))
                .isEqualTo("5511987654321");
        assertThat(EvolutionWhatsAppClient.requireBrazilWhatsAppNumber("5511987654321"))
                .isEqualTo("5511987654321");
        assertThat(EvolutionWhatsAppClient.requireBrazilWhatsAppNumber("41996047556"))
                .isEqualTo("5541996047556");
    }

    private void expectCloseThenLogoutPrepare() {
        // connectionState for fetchPairingCode
        server.expect(requestTo("http://evolution.test/instance/connectionState/sabrina-decker"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"instance\":{\"instanceName\":\"sabrina-decker\",\"state\":\"close\"}}",
                                MediaType.APPLICATION_JSON));
        // prepareInstanceForPhonePairing → logout
        server.expect(requestTo("http://evolution.test/instance/logout/sabrina-decker"))
                .andExpect(method(HttpMethod.DELETE))
                .andRespond(withSuccess("{\"status\":\"SUCCESS\"}", MediaType.APPLICATION_JSON));
        // logout() ends with connectionState()
        server.expect(requestTo("http://evolution.test/instance/connectionState/sabrina-decker"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"instance\":{\"instanceName\":\"sabrina-decker\",\"state\":\"close\"}}",
                                MediaType.APPLICATION_JSON));
        // tryRestart
        server.expect(requestTo("http://evolution.test/instance/restart/sabrina-decker"))
                .andExpect(method(HttpMethod.PUT))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
    }
}
