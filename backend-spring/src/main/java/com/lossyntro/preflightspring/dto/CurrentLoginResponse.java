package com.lossyntro.preflightspring.dto;

import lombok.*;

import java.time.Instant;

@Getter
@Setter
@AllArgsConstructor
public class CurrentLoginResponse {
    private Long githubId;
    private String name;
    private String email;
    private String avatarUrl;
    private Instant createdAt;
    private Integer credits;
}
