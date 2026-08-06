package com.lossyntro.preflightspring.dto;

import lombok.*;

@Getter
@Setter
@AllArgsConstructor
public class CurrentLogin {
    private String name;
    private String email;
    private String avatarUrl;
    private Integer credits;
}
