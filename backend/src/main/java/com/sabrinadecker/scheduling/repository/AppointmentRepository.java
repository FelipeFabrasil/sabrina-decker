package com.sabrinadecker.scheduling.repository;

import com.sabrinadecker.scheduling.domain.Appointment;
import com.sabrinadecker.scheduling.domain.AppointmentStatus;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    @Query("""
            select a from Appointment a
            join fetch a.client
            join fetch a.service
            order by a.startsAt asc
            """)
    List<Appointment> findAllWithDetails();

    @Query("""
            select a from Appointment a
            join fetch a.client
            join fetch a.service
            where a.status = :status
            and a.startsAt >= :from
            and a.startsAt < :to
            order by a.startsAt asc
            """)
    List<Appointment> findByStatusAndStartsAtBetween(
            AppointmentStatus status, LocalDateTime from, LocalDateTime to);
}
