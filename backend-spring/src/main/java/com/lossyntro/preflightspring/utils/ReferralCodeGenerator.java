package com.lossyntro.preflightspring.utils;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;

public final class ReferralCodeGenerator {
    private ReferralCodeGenerator(){
        throw new UnsupportedOperationException("Utility class; do not instantiate.");
    }
    public static String generate(){
        UUID init = UUID.randomUUID();
        String initStr = init.toString()
                .replace("-","")
                .substring(5,25);
        byte[] codeBytes = initStr.getBytes(StandardCharsets.UTF_8);
        String code = Base64.getEncoder().encodeToString(codeBytes);
        return "Preflight_" + code;
    }
}
