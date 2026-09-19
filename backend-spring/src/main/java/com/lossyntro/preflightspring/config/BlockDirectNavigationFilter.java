package com.lossyntro.preflightspring.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

@Component
public class BlockDirectNavigationFilter extends OncePerRequestFilter {

    // /api/auth/login is deliberately a real <a href> the user clicks --
    // that IS a "navigate" request, and it's supposed to be.
    private static final Set<String> ALLOWED_NAVIGATIONS = Set.of("/api/auth/login","/api/github-app/setup");

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {

        String path = req.getRequestURI();
        boolean isBrowserFacingApi = path.startsWith("/api/") && !path.startsWith("/api/internal/");

        if (isBrowserFacingApi && !ALLOWED_NAVIGATIONS.contains(path)) {
            if ("navigate".equalsIgnoreCase(req.getHeader("Sec-Fetch-Mode"))) {
                res.sendError(HttpServletResponse.SC_NOT_FOUND);
                return;
            }
        }
        chain.doFilter(req, res);
    }
}
