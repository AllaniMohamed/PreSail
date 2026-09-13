package com.lossyntro.preflightspring.entity;

import jakarta.persistence.*;
import lombok.Data;

import java.time.Instant;

@Entity
@Table(name = "signup_history")
@Data
public class SignupHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "github_id", nullable = false, unique = true)
    private Long githubId;

    @Column(name = "first_granted_at", nullable = false)
    private Instant firstGrantedAt = Instant.now();
}
