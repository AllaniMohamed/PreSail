package com.lossyntro.preflightspring.entity;

import jakarta.persistence.*;
import lombok.Data;

import java.util.UUID;

@Entity
@Table(name = "referral_codes")
@Data
public class ReferralCode {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "related_github_id", nullable = false)
    private Long relatedGithubId;

    @Column(name = "user_code", unique = true, nullable = false)
    private String userCode;

    @Column(name = "usage")
    private Integer usage = 0;

    @Column(name = "valid")
    private Boolean valid = true;
}
