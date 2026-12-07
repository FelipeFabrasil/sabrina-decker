package com.sabrinadecker.scheduling.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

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
    void fetchPairingCodeUsesNumberQueryParam() {
        server.expect(requestTo("http://evolution.test/instance/connectionState/sabrina-decker"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(
                        withSuccess(
                                "{\"instance\":{\"instanceName\":\"sabrina-decker\",\"state\":\"close\"}}",
                                MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://evolution.test/instance/connect/sabrina-decker?number=5511987654321"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("apikey", "test-key"))
                .andRespond(
                        withSuccess(
                                "{\"pairingCode\":\"WZYEH1YY\",\"count\":1}",
                                MediaType.APPLICATION_JSON));

        EvolutionWhatsAppClient.QrSnapshot qr = client.fetchPairingCode("11987654321");
        assertThat(qr.pairingCode()).isEqualTo("WZYEH1YY");
        assertThat(qr.qrBase64()).isNull();
        server.verify();
    }

    @Test
    void requireBrazilWhatsAppNumberNormalizesDdd() {
        assertThat(EvolutionWhatsAppClient.requireBrazilWhatsAppNumber("(11) 98765-4321"))
                .isEqualTo("5511987654321");
        assertThat(EvolutionWhatsAppClient.requireBrazilWhatsAppNumber("5511987654321"))
                .isEqualTo("5511987654321");
    }
}
