package com.lossyntro.preflightspring.entity;

import com.lossyntro.preflightspring.enums.CreditResetJobStatus;
import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

@Entity
@Table(name = "credits_reset_jobs", indexes = {
        @Index(name = "idx_due", columnList = "status, reset_at")
})
@Data
public class CreditResetJob {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long githubId;

    @Column(name = "reset_at", nullable = false)
    private Instant resetAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status")
    private CreditResetJobStatus status = CreditResetJobStatus.PENDING;

    @CreationTimestamp
    @Column(updatable = false)
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at")
    private Instant updatedAt = Instant.now();
}
