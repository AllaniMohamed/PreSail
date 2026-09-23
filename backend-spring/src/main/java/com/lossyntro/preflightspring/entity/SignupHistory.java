package com.lossyntro.preflightspring.entity;

import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.CreationTimestamp;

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

    @CreationTimestamp
    @Column(name = "first_signup_at", updatable = false)
    private Instant firstSignupAt = Instant.now();
}
