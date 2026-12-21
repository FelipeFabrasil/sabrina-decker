package com.sabrinadecker.scheduling.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PhoneNumbersTest {

    @Test
    void canonicalAddsCountryCodeAndMatchesLocalForm() {
        assertThat(PhoneNumbers.canonical("11988887777")).isEqualTo("5511988887777");
        assertThat(PhoneNumbers.same("11988887777", "5511988887777")).isTrue();
        assertThat(PhoneNumbers.localDisplay("5511988887777")).isEqualTo("11988887777");
    }
}
