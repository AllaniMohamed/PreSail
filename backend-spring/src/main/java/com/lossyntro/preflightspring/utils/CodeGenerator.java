package com.lossyntro.preflightspring.utils;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;

public final class CodeGenerator {
    private CodeGenerator(){
        throw new UnsupportedOperationException("Utility class; do not instantiate.");
    }
    public static String generateReferralCode(){
        UUID init = UUID.randomUUID();
        String initStr = init.toString()
                .replace("-","")
                .substring(5,25);
        byte[] codeBytes = initStr.getBytes(StandardCharsets.UTF_8);
        String code = Base64.getEncoder().encodeToString(codeBytes);
        return "Preflight_" + code;
    }

    public static String generateUnsubscribeToken(){
        UUID init = UUID.randomUUID();
        String initStr = (init + init.toString())
                .replace("-","")
                .substring(15,40);
        byte[] codeBytes = initStr.getBytes(StandardCharsets.US_ASCII);
        return Base64.getEncoder().encodeToString(codeBytes);
    }
}
