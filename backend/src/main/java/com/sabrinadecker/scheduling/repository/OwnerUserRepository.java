package com.sabrinadecker.scheduling.repository;

import com.sabrinadecker.scheduling.domain.OwnerUser;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OwnerUserRepository extends JpaRepository<OwnerUser, Long> {
    Optional<OwnerUser> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
}
