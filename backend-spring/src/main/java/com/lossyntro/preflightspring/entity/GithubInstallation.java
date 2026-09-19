package com.lossyntro.preflightspring.entity;

import jakarta.persistence.*;
import lombok.Data;

import java.time.Instant;

@Entity
@Table(name = "github_installations")
@Data
public class GithubInstallation {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Stable across token mints; unique per installation. */
    @Column(nullable = false, unique = true)
    private Long installationId;

    /** login of the account/org the App is installed on. */
    private String accountLogin;

    /** numeric id of that account (same value the install URL's target_id uses). */
    private Long accountId;

    @Column(nullable = false) private Instant createdAt;
    private Instant updatedAt;

    @PrePersist void onCreate() { createdAt = Instant.now(); }
    @PreUpdate  void onUpdate() { updatedAt = Instant.now(); }
}