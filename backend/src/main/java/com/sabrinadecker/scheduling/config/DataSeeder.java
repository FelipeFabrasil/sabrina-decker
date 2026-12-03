package com.sabrinadecker.scheduling.config;

import com.sabrinadecker.scheduling.domain.OwnerUser;
import com.sabrinadecker.scheduling.domain.ServiceOffering;
import com.sabrinadecker.scheduling.repository.OwnerUserRepository;
import com.sabrinadecker.scheduling.repository.ServiceOfferingRepository;
import java.math.BigDecimal;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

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
        List<SeedService> defaults = List.of(
                new SeedService("Esmaltação em gel", "Esmaltação em gel nas unhas", 60, "80.00"),
                new SeedService("Spa dos pés", "Tratamento spa para os pés", 75, "100.00"),
                new SeedService("Alongamento F1 em gel", "Alongamento F1 em gel", 120, "180.00"),
                new SeedService("Acrílico", "Alongamento ou manutenção em acrílico", 120, "200.00"));

        for (SeedService seed : defaults) {
            if (serviceOfferingRepository.findByNameIgnoreCase(seed.name()).isPresent()) {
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
    }

    private record SeedService(String name, String description, int durationMinutes, String price) {}
}
