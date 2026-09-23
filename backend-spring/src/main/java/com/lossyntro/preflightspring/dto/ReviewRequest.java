package com.lossyntro.preflightspring.dto;

public record ReviewRequest(
        Integer rating, String message, boolean includeProfile
) {}
