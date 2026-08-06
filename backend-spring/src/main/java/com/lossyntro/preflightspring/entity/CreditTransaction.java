package com.lossyntro.preflightspring.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "credit_transactions",
        uniqueConstraints = @UniqueConstraint(columnNames = "job_id"))
@Data
public class CreditTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "job_id", nullable = false, unique = true)
    private String jobId;   // RQ job id -- the unique constraint IS the idempotency guard

    @Column(name = "delta", nullable = false)
    private Integer delta = -1;

    @Column(name = "created_at")
    private Instant createdAt = Instant.now();
}
