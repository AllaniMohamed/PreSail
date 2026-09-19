package com.lossyntro.preflightspring.service;

import com.lossyntro.preflightspring.entity.GithubInstallation;
import com.lossyntro.preflightspring.repository.GithubInstallationRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import java.nio.file.Files;
import java.nio.file.Path;

@Service
@RequiredArgsConstructor
public class GithubAppService {

    private final GithubInstallationRepository installationRepository;

    @Value("${github.app.id}")
    private String appId;

    @Value("${github.app.slug}")
    private String appSlug;

    // Base64 of the App's .pem file: `base64 -w0 app.private-key.pem`.
    // Keeps newlines out of .env / properties. Empty = App not configured.
    @Value("${github.app.private-key-file}")
    private String appPrivateKeyFile;

    private PrivateKey appKey;
    private RestTemplate github;
    // In-memory ONLY -- installation tokens expire in 1h, persisting them is
    // pointless. Keyed by installation id. Concurrent mints are harmless
    // (both tokens valid, last write wins), so no locking needed.
    private final Map<Long, CachedToken> tokenCache = new ConcurrentHashMap<>();

    private record CachedToken(String token, Instant expiresAt) {}

    /** Answer to "which credential, if any, can read this repo?" */
    public record RepoAccess(String token, String installUrl, String notFound, String serviceError) {
        public static RepoAccess withToken(String t)      { return new RepoAccess(t, null, null, null); }
        public static RepoAccess installRequired(String u){ return new RepoAccess(null, u, null, null); }
        public static RepoAccess notAccessible(String m)  { return new RepoAccess(null, null, m, null); }
        public static RepoAccess serviceError(String m)   { return new RepoAccess(null, null, null, m); }
    }

    @PostConstruct
    void init() throws Exception {
        // The pre-check is synchronous inside /api/scan -- a hung GitHub call
        // must not hang the user's request. (GithubApiService's per-call
        // `new RestTemplate()` has NO timeouts; worth fixing there too.)
        SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
        f.setConnectTimeout(3_000);
        f.setReadTimeout(6_000);
        github = new RestTemplate(f);

        if (appPrivateKeyFile != null) {
            String key = Files.readString(Path.of(appPrivateKeyFile));
            if(!key.isBlank()) appKey = loadRsaPrivateKey(key);
        }
    }

    private static PrivateKey loadRsaPrivateKey(String pem) throws Exception {
        boolean pkcs1 = pem.contains("BEGIN RSA PRIVATE KEY");

        String body = pem
                .replace("-----BEGIN RSA PRIVATE KEY-----", "")
                .replace("-----END RSA PRIVATE KEY-----", "")
                .replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "")
                .replaceAll("\\s", "");

        byte[] der = Base64.getDecoder().decode(body);
        if (pkcs1) {
            der = wrapPkcs1InPkcs8(der);
        }
        return KeyFactory.getInstance("RSA")
                .generatePrivate(new PKCS8EncodedKeySpec(der));
    }

    /**
     * Wrap a PKCS#1 RSAPrivateKey DER blob in a PKCS#8 PrivateKeyInfo envelope
     * so the standard KeyFactory can consume it:
     *   PrivateKeyInfo ::= SEQUENCE {
     *     version             INTEGER (0),
     *     privateKeyAlgorithm AlgorithmIdentifier (rsaEncryption + NULL),
     *     privateKey          OCTET STRING (the PKCS#1 bytes)
     *   }
     */
    private static byte[] wrapPkcs1InPkcs8(byte[] pkcs1) {
        byte[] version = { 0x02, 0x01, 0x00 };
        byte[] algId = {
                0x30, 0x0d,
                0x06, 0x09, 0x2a, (byte) 0x86, 0x48, (byte) 0x86,
                (byte) 0xf7, 0x0d, 0x01, 0x01, 0x01,
                0x05, 0x00
        };
        byte[] octetString = derTlv((byte) 0x04, pkcs1);
        return derTlv((byte) 0x30, concat(version, algId, octetString));
    }

    private static byte[] derTlv(byte tag, byte[] content) {
        byte[] len = derLength(content.length);
        byte[] out = new byte[1 + len.length + content.length];
        out[0] = tag;
        System.arraycopy(len, 0, out, 1, len.length);
        System.arraycopy(content, 0, out, 1 + len.length, content.length);
        return out;
    }

    private static byte[] derLength(int len) {
        if (len < 0x80)     return new byte[] { (byte) len };
        if (len < 0x100)    return new byte[] { (byte) 0x81, (byte) len };
        if (len < 0x10000)  return new byte[] { (byte) 0x82, (byte) (len >> 8), (byte) len };
        return new byte[] { (byte) 0x83, (byte) (len >> 16), (byte) (len >> 8), (byte) len };
    }

    private static byte[] concat(byte[]... arrays) {
        int total = 0;
        for (byte[] a : arrays) total += a.length;
        byte[] out = new byte[total];
        int pos = 0;
        for (byte[] a : arrays) {
            System.arraycopy(a, 0, out, pos, a.length);
            pos += a.length;
        }
        return out;
    }

    public RepoAccess resolveRepoToken(String repoUrl, String userToken) {
        // App not configured (empty key): degrade to today's behavior --
        // public repos keep working, private ones 404 inside Flask.
        if (appKey == null) return RepoAccess.withToken(userToken);

        String[] or = parseOwnerRepo(repoUrl);
        if (or == null) return RepoAccess.withToken(userToken); // let Flask 400 it
        String repoApi = "https://api.github.com/repos/" + or[0] + "/" + or[1];

        try {
            // 1) Fast path. A 200 means public, or private the user's token
            //    can already see (would only happen with repo scope). 404 is
            //    ambiguous by design -- GitHub returns it for both private
            //    and nonexistent repos to avoid leaking existence.
            int s = repoStatus(repoApi, userToken);
            if (s == 200) return RepoAccess.withToken(userToken);
            if (s == 401) { // stored token revoked/expired -- retry anonymous
                if (repoStatus(repoApi, null) == 200) return RepoAccess.withToken(null);
            }

            // 2) Only the App JWT can answer "is the App installed on this
            //    repo?" for a repo we otherwise can't see.
            Map<String, Object> inst;
            try {
                inst = ghGetBody("https://api.github.com/repos/" + or[0] + "/" + or[1]
                        + "/installation", appJwt());
            } catch (HttpStatusCodeException e) {
                if (e.getStatusCode().value() == 404) {
                    return RepoAccess.installRequired(installUrl(or[0]));
                }
                throw e;
            }
            long installationId = ((Number) inst.get("id")).longValue();
            rememberInstallation(inst, installationId);

            // 3) Mint (or reuse) the 1h installation token.
            String token = installationToken(installationId);

            // 4) Confirm the token actually reaches this repo. Installations
            //    can be "only select repositories" -- without this check that
            //    case would loop the install prompt forever. Also settles
            //    private-vs-nonexistent for installed owners.
            if (repoStatus(repoApi, token) == 200) {
                return RepoAccess.withToken(token);
            }
            return RepoAccess.notAccessible(
                    "Repository not found, or the Preflight App installation doesn't include it. "
                            + "Open the installation settings on GitHub, add this repository, then re-run.");

        } catch (HttpStatusCodeException | ResourceAccessException e) {
            return RepoAccess.serviceError(
                    "Could not reach GitHub while checking repository access. Try again shortly.");
        }
    }

    // -- App JWT (RS256, hand-rolled: no new dependency needed) --------------

    private String appJwt() {
        try {
            long now = Instant.now().getEpochSecond();
            // 8 minutes: GitHub caps App JWTs at 10; the buffer absorbs
            // clock skew between us and GitHub.
            String input = b64u("{\"alg\":\"RS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.US_ASCII))
                    + "." + b64u(("{\"iat\":" + now + ",\"exp\":" + (now + 480)
                    + ",\"iss\":\"" + appId + "\"}").getBytes(StandardCharsets.US_ASCII));
            Signature sig = Signature.getInstance("SHA256withRSA");
            sig.initSign(appKey);
            sig.update(input.getBytes(StandardCharsets.US_ASCII));
            return input + "." + b64u(sig.sign());
        } catch (Exception e) {
            throw new IllegalStateException("Could not sign GitHub App JWT", e);
        }
    }

    private static String b64u(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    // -- installation tokens (cached ~1h) -------------------------------------

    private String installationToken(long installationId) {
        CachedToken ct = tokenCache.get(installationId);
        // 5-minute safety margin so a token never expires mid-scan.
        if (ct != null && ct.expiresAt().isAfter(Instant.now().plus(Duration.ofMinutes(5)))) {
            return ct.token();
        }
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(appJwt());
        h.set("Accept", "application/vnd.github+json");
        ResponseEntity<Map<String, Object>> resp = github.exchange(
                "https://api.github.com/app/installations/" + installationId + "/access_tokens",
                HttpMethod.POST, new HttpEntity<>(h),
                new ParameterizedTypeReference<Map<String, Object>>() {});
        Map<String, Object> body = resp.getBody();
        String token = (String) body.get("token");
        Instant expires = Instant.parse((String) body.get("expires_at"));
        tokenCache.put(installationId, new CachedToken(token, expires));
        return token;
    }

    // -- small helpers ---------------------------------------------------------

    private int repoStatus(String url, String token) {
        try {
            HttpHeaders h = new HttpHeaders();
            if (token != null) h.setBearerAuth(token);
            h.set("Accept", "application/vnd.github+json");
            github.exchange(url, HttpMethod.GET, new HttpEntity<>(h), String.class);
            return 200;
        } catch (HttpStatusCodeException e) {
            return e.getStatusCode().value();
        }
    }

    private Map<String, Object> ghGetBody(String url, String bearer) {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(bearer);
        h.set("Accept", "application/vnd.github+json");
        return github.exchange(url, HttpMethod.GET, new HttpEntity<>(h),
                new ParameterizedTypeReference<Map<String, Object>>() {}).getBody();
    }

    private String installUrl(String owner) {
        String base = "https://github.com/apps/" + appSlug + "/installations/new";
        try {
            // Pre-target the dialog to the owning account/org -- public,
            // unauthenticated, and only ever on the failure path.
            HttpHeaders h = new HttpHeaders();
            h.set("Accept", "application/vnd.github+json");
            Object id = github.exchange("https://api.github.com/users/" + owner,
                    HttpMethod.GET, new HttpEntity<>(h),
                    new ParameterizedTypeReference<Map<String, Object>>() {}).getBody().get("id");
            return base + "?target_id=" + id;
        } catch (Exception e) {
            return base;
        }
    }

    /** Audit trail only -- the live lookup stays authoritative; a DB hiccup
     *  must never block a scan. */
    private void rememberInstallation(Map<String, Object> installation, long installationId) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> account = (Map<String, Object>) installation.get("account");
            GithubInstallation row = installationRepository.findByInstallationId(installationId)
                    .orElseGet(GithubInstallation::new);
            row.setInstallationId(installationId);
            if (account != null) {
                row.setAccountLogin((String) account.get("login"));
                if (account.get("id") instanceof Number n) row.setAccountId(n.longValue());
            }
            installationRepository.save(row);
        } catch (Exception ignored) {}
    }

    private static String[] parseOwnerRepo(String repoUrl) {
        if (repoUrl == null) return null;
        String s = repoUrl.trim();
        int i = s.indexOf("github.com/");
        if (i < 0) return null;
        String path = s.substring(i + "github.com/".length())
                .replaceFirst("[?#].*$", "")
                .replaceFirst("\\.git$", "")
                .replaceAll("/+$", "");
        String[] parts = path.split("/");
        if (parts.length < 2 || parts[0].isBlank() || parts[1].isBlank()) return null;
        return new String[]{parts[0], parts[1]};
    }
}