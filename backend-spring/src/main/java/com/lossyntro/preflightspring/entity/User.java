package com.lossyntro.preflightspring.entity;

import jakarta.persistence.*;
import lombok.Data;

import java.time.Instant;

@Entity
@Table(name = "users")
@Data
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "github_id", nullable = false, unique = true)
    private Long githubId;              // GitHub's numeric id -- immutable, use this for lookups

    @Column(name = "name", nullable = false)
    private String name;         // display only -- can change, never look up by this

    @Column(name = "email")
    private String email;

    @Column(name = "avatar_url")
    private String avatarUrl;

    @Column(name = "github_access_token_encrypted", columnDefinition = "TEXT")
    private String githubAccessTokenEncrypted;

    @Column(name = "credits")
    private Integer credits = 3;

    @Column(name = "created_at")
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at")
    private Instant updatedAt = Instant.now();
}