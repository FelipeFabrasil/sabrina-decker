package com.sabrinadecker.scheduling.config;

import com.sabrinadecker.scheduling.domain.OwnerUser;
import com.sabrinadecker.scheduling.domain.ServiceOffering;
import com.sabrinadecker.scheduling.repository.OwnerUserRepository;
import com.sabrinadecker.scheduling.repository.ServiceOfferingRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    /** Legacy seed names replaced by the official price table. */
    private static final List<String> OUTDATED_SEED_NAMES = List.of(
            "Esmaltação em gel",
            "Alongamento F1 em gel",
            "Acrílico");

    private final OwnerUserRepository ownerUserRepository;
    private final ServiceOfferingRepository serviceOfferingRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.owner.email}")
    private String ownerEmail;

    @Value("${app.owner.password}")
    private String ownerPassword;

    @Value("${app.owner.name}")
    private String ownerName;

    public DataSeeder(
            OwnerUserRepository ownerUserRepository,
            ServiceOfferingRepository serviceOfferingRepository,
            PasswordEncoder passwordEncoder) {
        this.ownerUserRepository = ownerUserRepository;
        this.serviceOfferingRepository = serviceOfferingRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        seedOwner();
        seedServices();
    }

    private void seedOwner() {
        if (ownerUserRepository.existsByEmailIgnoreCase(ownerEmail)) {
            return;
        }
        OwnerUser owner = new OwnerUser();
        owner.setEmail(ownerEmail);
        owner.setName(ownerName);
        owner.setPasswordHash(passwordEncoder.encode(ownerPassword));
        ownerUserRepository.save(owner);
        log.info("Owner account seeded: {}", ownerEmail);
    }

    private void seedServices() {
        // Official Sabrina Decker price table (tabela de valores).
        List<SeedService> defaults = List.of(
                new SeedService("Mão e Pé", "Manicure e pedicure", 90, "73.00"),
                new SeedService("Mão", "Manicure", 45, "35.00"),
                new SeedService("Pé", "Pedicure", 45, "38.00"),
                new SeedService(
                        "Esmaltação em gel na mão", "Esmaltação em gel nas unhas das mãos", 60, "80.00"),
                new SeedService(
                        "Esmaltação em gel no pé", "Esmaltação em gel nas unhas dos pés", 60, "75.00"),
                new SeedService(
                        "Blindagem + esmaltação em gel",
                        "Blindagem com esmaltação em gel",
                        75,
                        "80.00"),
                new SeedService("Spa dos pés", "Tratamento spa para os pés", 75, "90.00"),
                new SeedService("Somente cutícula", "Somente cutícula", 30, "25.00"),
                new SeedService("Somente esmaltar", "Somente esmaltação", 20, "25.00"),
                new SeedService(
                        "Alongamento molde F1 no gel",
                        "Alongamento com molde F1 em gel",
                        120,
                        "150.00"),
                new SeedService("Manutenção", "Manutenção de alongamento", 90, "100.00"));

        Set<String> officialNames =
                defaults.stream().map(s -> s.name().toLowerCase()).collect(Collectors.toSet());

        for (SeedService seed : defaults) {
            Optional<ServiceOffering> existing =
                    serviceOfferingRepository.findByNameIgnoreCase(seed.name());
            if (existing.isPresent()) {
                ServiceOffering service = existing.get();
                service.setDescription(seed.description());
                service.setDurationMinutes(seed.durationMinutes());
                service.setPrice(new BigDecimal(seed.price()));
                service.setActive(true);
                serviceOfferingRepository.save(service);
                log.info("Service updated from price table: {}", seed.name());
                continue;
            }
            ServiceOffering service = new ServiceOffering();
            service.setName(seed.name());
            service.setDescription(seed.description());
            service.setDurationMinutes(seed.durationMinutes());
            service.setPrice(new BigDecimal(seed.price()));
            service.setActive(true);
            serviceOfferingRepository.save(service);
            log.info("Service seeded: {}", seed.name());
        }

        for (String outdatedName : OUTDATED_SEED_NAMES) {
            if (officialNames.contains(outdatedName.toLowerCase())) {
                continue;
            }
            serviceOfferingRepository
                    .findByNameIgnoreCase(outdatedName)
                    .ifPresent(
                            service -> {
                                if (service.isActive()) {
                                    service.setActive(false);
                                    serviceOfferingRepository.save(service);
                                    log.info("Outdated seed service deactivated: {}", outdatedName);
                                }
                            });
        }
    }

    private record SeedService(String name, String description, int durationMinutes, String price) {}
}
