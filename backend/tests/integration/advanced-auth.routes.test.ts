import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { Express } from "express";
import * as OTPAuth from "otpauth";
import { createContainer } from "../../src/di-container.js";
import { createApp } from "../../src/app.js";
import {
  IOAuthProviderClient,
  OAuthUserProfile,
} from "../../src/services/oauth-client.service.js";
import { OAuthProvider } from "../../src/types/auth.types.js";
import {
  InMemoryLoginHistoryRepository,
  InMemoryMfaRepository,
  InMemoryOAuthRepository,
  InMemoryRefreshTokenRepository,
  InMemorySessionRepository,
  InMemoryTrustedDeviceRepository,
  InMemoryUserRepository,
  InMemoryVerificationTokenRepository,
  MockEmailService,
} from "../helpers/in-memory-stores.js";

class MockOAuthProviderClient implements IOAuthProviderClient {
  public nextProfile: OAuthUserProfile = {
    provider: "google",
    providerAccountId: "google-sub-123",
    email: "oauth-user@gonabase.com",
    emailVerified: true,
    name: "OAuth User",
  };

  public lastAuthorizeParams: {
    provider: OAuthProvider;
    state: string;
    codeChallenge: string;
    nonce?: string;
  } | null = null;

  isConfigured(_provider: OAuthProvider): boolean {
    return true;
  }

  buildAuthorizationUrl(params: {
    provider: OAuthProvider;
    state: string;
    codeChallenge: string;
    nonce?: string;
  }): string {
    this.lastAuthorizeParams = params;
    return `https://idp.example.test/${params.provider}/auth?state=${encodeURIComponent(params.state)}&code_challenge=${encodeURIComponent(params.codeChallenge)}`;
  }

  async exchangeCodeAndFetchProfile(params: {
    provider: OAuthProvider;
    code: string;
    codeVerifier: string;
    expectedNonce?: string | null;
  }): Promise<OAuthUserProfile> {
    return {
      ...this.nextProfile,
      provider: params.provider,
    };
  }
}

function extractCookie(
  setCookieHeader: string[] | string | undefined,
  name: string,
): string | null {
  if (!setCookieHeader) return null;
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const match = cookies.find((c) => c.startsWith(`${name}=`));
  return match ?? null;
}

describe("GoNaBase Advanced Auth API Integration", () => {
  let app: Express;
  let emailService: MockEmailService;
  let oauthClient: MockOAuthProviderClient;

  const baseUser = {
    email: "founder@gonabase.com",
    password: "GoNaBase!2026Strong",
    name: "GoNaBase Founder",
  };

  beforeEach(() => {
    emailService = new MockEmailService();
    oauthClient = new MockOAuthProviderClient();
    const container = createContainer({
      userRepository: new InMemoryUserRepository(),
      sessionRepository: new InMemorySessionRepository(),
      refreshTokenRepository: new InMemoryRefreshTokenRepository(),
      verificationTokenRepository: new InMemoryVerificationTokenRepository(),
      oauthRepository: new InMemoryOAuthRepository(),
      mfaRepository: new InMemoryMfaRepository(),
      trustedDeviceRepository: new InMemoryTrustedDeviceRepository(),
      loginHistoryRepository: new InMemoryLoginHistoryRepository(),
      emailService,
      oauthClient,
      healthCheck: async () => true,
    });
    app = createApp(container);
  });

  async function registerAndVerify(user = baseUser): Promise<void> {
    await request(app).post("/api/v1/auth/register").send(user);
    const token = emailService.verificationEmails.at(-1)!.token;
    await request(app).post("/api/v1/auth/verify-email").send({ token });
  }

  async function loginPassword(user = baseUser): Promise<{
    accessToken: string;
    sessionId: string;
    refreshCookie: string;
  }> {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0")
      .send({ email: user.email, password: user.password });
    expect(res.status).toBe(200);
    return {
      accessToken: res.body.data.accessToken as string,
      sessionId: res.body.data.sessionId as string,
      refreshCookie: extractCookie(res.headers["set-cookie"], "gonabase_refresh_token")!,
    };
  }

  function generateTotpCode(base32Secret: string, offsetSeconds = 0): string {
    const totp = new OTPAuth.TOTP({
      issuer: "GoNaBase",
      label: baseUser.email,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(base32Secret),
    });
    return totp.generate({ timestamp: Date.now() + offsetSeconds * 1000 });
  }

  it("supports Google & GitHub OAuth PKCE login, verified-email auto-linking, and unlink guard", async () => {
    const providersRes = await request(app).get("/api/v1/auth/providers");
    expect(providersRes.status).toBe(200);
    expect(providersRes.body.data.providers).toEqual({ google: true, github: true });

    // Start Google OAuth
    const startGoogle = await request(app).get("/api/v1/auth/oauth/google");
    expect(startGoogle.status).toBe(302);
    const state = oauthClient.lastAuthorizeParams!.state;

    // Callback creates new OAuth-only user and redirects with 60s exchange code
    oauthClient.nextProfile = {
      provider: "google",
      providerAccountId: "g-1001",
      email: "oauth-only@gonabase.com",
      emailVerified: true,
      name: "OAuth Only",
    };

    const callbackRes = await request(app)
      .get("/api/v1/auth/oauth/google/callback")
      .query({ code: "idp-auth-code", state });
    expect(callbackRes.status).toBe(302);

    const redirectLocation = callbackRes.headers.location as string;
    const exchangeCode = new URL(redirectLocation).searchParams.get("code")!;
    expect(exchangeCode).toBeTruthy();

    // Exchange code for tokens
    const exchangeRes = await request(app)
      .post("/api/v1/auth/oauth/exchange")
      .send({ code: exchangeCode });
    expect(exchangeRes.status).toBe(200);
    expect(exchangeRes.body.data.mfaRequired).toBe(false);
    expect(exchangeRes.body.data.user.hasPassword).toBe(false);
    expect(exchangeRes.body.data.user.linkedProviders).toEqual(["google"]);
    const oauthAccessToken = exchangeRes.body.data.accessToken as string;

    // Exchange code cannot be reused
    const reuseRes = await request(app)
      .post("/api/v1/auth/oauth/exchange")
      .send({ code: exchangeCode });
    expect(reuseRes.status).toBe(401);

    // Cannot unlink last login method when user has no password
    const unlinkBlocked = await request(app)
      .delete("/api/v1/auth/oauth/google")
      .set("Authorization", `Bearer ${oauthAccessToken}`);
    expect(unlinkBlocked.status).toBe(400);

    // Auto-link GitHub login with same verified email
    await request(app).get("/api/v1/auth/oauth/github");
    const ghState = oauthClient.lastAuthorizeParams!.state;
    oauthClient.nextProfile = {
      provider: "github",
      providerAccountId: "gh-2002",
      email: "oauth-only@gonabase.com",
      emailVerified: true,
      name: "GitHub User",
    };
    const ghCallback = await request(app)
      .get("/api/v1/auth/oauth/github/callback")
      .query({ code: "gh-code", state: ghState });
    const ghCode = new URL(ghCallback.headers.location as string).searchParams.get("code")!;
    const ghExchange = await request(app)
      .post("/api/v1/auth/oauth/exchange")
      .send({ code: ghCode });
    expect(ghExchange.status).toBe(200);
    expect(ghExchange.body.data.user.linkedProviders).toEqual(["google", "github"]);

    // Rejects unverified OAuth email
    await request(app).get("/api/v1/auth/oauth/google");
    const badState = oauthClient.lastAuthorizeParams!.state;
    oauthClient.nextProfile = {
      provider: "google",
      providerAccountId: "g-unverified",
      email: "unverified@gonabase.com",
      emailVerified: false,
      name: "Unverified",
    };
    const badCb = await request(app)
      .get("/api/v1/auth/oauth/google/callback")
      .query({ code: "bad", state: badState });
    expect(badCb.status).toBe(302);
    expect(badCb.headers.location).toContain("error=");
  });

  it("supports Email OTP login with 5-attempt lockout and Magic Link POST login", async () => {
    await registerAndVerify();

    // Unknown email returns 404 EMAIL_NOT_FOUND
    const unknownOtp = await request(app)
      .post("/api/v1/auth/otp/request")
      .send({ email: "ghost@gonabase.com" });
    expect(unknownOtp.status).toBe(404);
    expect(unknownOtp.body.code).toBe("EMAIL_NOT_FOUND");
    expect(emailService.otpEmails).toHaveLength(0);

    // Request OTP
    const reqOtp = await request(app)
      .post("/api/v1/auth/otp/request")
      .send({ email: baseUser.email });
    expect(reqOtp.status).toBe(200);
    expect(emailService.otpEmails).toHaveLength(1);
    const otpCode = emailService.otpEmails[0]!.code;
    const wrongOtp = otpCode === "000000" ? "111111" : "000000";

    // Wrong OTP 5 times invalidates the token
    for (let i = 0; i < 5; i += 1) {
      const badVerify = await request(app)
        .post("/api/v1/auth/otp/verify")
        .send({ email: baseUser.email, code: wrongOtp });
      expect(badVerify.status).toBe(401);
    }

    // Even the previously valid OTP is now rejected after 5 failed attempts
    const exhaustedVerify = await request(app)
      .post("/api/v1/auth/otp/verify")
      .send({ email: baseUser.email, code: otpCode });
    expect(exhaustedVerify.status).toBe(401);

    // Request a fresh OTP and sign in
    await request(app).post("/api/v1/auth/otp/request").send({ email: baseUser.email });
    const freshOtp = emailService.otpEmails[1]!.code;
    const okOtp = await request(app)
      .post("/api/v1/auth/otp/verify")
      .send({ email: baseUser.email, code: freshOtp });
    expect(okOtp.status).toBe(200);
    expect(okOtp.body.data.accessToken).toBeTruthy();

    // Magic link request + single-use POST verify
    const reqMagic = await request(app)
      .post("/api/v1/auth/magic-link/request")
      .send({ email: baseUser.email });
    expect(reqMagic.status).toBe(200);
    const magicToken = emailService.magicLinkEmails[0]!.token;

    const verifyMagic = await request(app)
      .post("/api/v1/auth/magic-link/verify")
      .send({ token: magicToken });
    expect(verifyMagic.status).toBe(200);
    expect(verifyMagic.body.data.accessToken).toBeTruthy();

    // Reusing magic link fails
    const reuseMagic = await request(app)
      .post("/api/v1/auth/magic-link/verify")
      .send({ token: magicToken });
    expect(reuseMagic.status).toBe(401);
  });

  it("enforces TOTP MFA across login methods, prevents TOTP replay, supports recovery codes and 30-day trusted devices", async () => {
    await registerAndVerify();
    const { accessToken } = await loginPassword();

    // Initiate TOTP setup
    const setupRes = await request(app)
      .post("/api/v1/mfa/totp/setup")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(setupRes.status).toBe(200);
    const manualSecret = setupRes.body.data.manualSecret as string;
    expect(setupRes.body.data.qrCodeDataUrl).toContain("data:image/png;base64");

    // Verify setup & obtain 10 recovery codes
    const setupCode = generateTotpCode(manualSecret);
    const enableRes = await request(app)
      .post("/api/v1/mfa/totp/verify-setup")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ code: setupCode });
    expect(enableRes.status).toBe(200);
    const recoveryCodes = enableRes.body.data.recoveryCodes as string[];
    expect(recoveryCodes).toHaveLength(10);

    // Password login now triggers MFA challenge
    const mfaLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: baseUser.email, password: baseUser.password });
    expect(mfaLogin.status).toBe(200);
    expect(mfaLogin.body.data.mfaRequired).toBe(true);
    const challengeToken = mfaLogin.body.data.challengeToken as string;

    // Replaying the setup TOTP step in the same 30s window is blocked!
    const replayRes = await request(app)
      .post("/api/v1/auth/mfa/verify")
      .send({
        challengeToken,
        method: "totp",
        code: setupCode,
        rememberDevice: false,
      });
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe("MFA_CODE_REPLAYED");

    // Use a single-use backup recovery code + rememberDevice=true
    const mfaComplete = await request(app)
      .post("/api/v1/auth/mfa/verify")
      .set("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari/605.1.15")
      .send({
        challengeToken,
        method: "recovery_code",
        code: recoveryCodes[0]!,
        rememberDevice: true,
      });
    expect(mfaComplete.status).toBe(200);
    expect(mfaComplete.body.data.mfaRequired).toBe(false);
    const trustedCookie = extractCookie(
      mfaComplete.headers["set-cookie"],
      "gonabase_trusted_device",
    );
    expect(trustedCookie).toBeTruthy();
    const mfaAuthedToken = mfaComplete.body.data.accessToken as string;

    // Subsequent Magic Link login WITH trusted device cookie skips MFA!
    await request(app)
      .post("/api/v1/auth/magic-link/request")
      .send({ email: baseUser.email });
    const magicToken = emailService.magicLinkEmails[0]!.token;
    const bypassedMfa = await request(app)
      .post("/api/v1/auth/magic-link/verify")
      .set("Cookie", [trustedCookie!])
      .send({ token: magicToken });
    expect(bypassedMfa.status).toBe(200);
    expect(bypassedMfa.body.data.mfaRequired).toBe(false);

    // Trusted device appears in /api/v1/devices and can be renamed and revoked
    const devicesRes = await request(app)
      .get("/api/v1/devices")
      .set("Authorization", `Bearer ${mfaAuthedToken}`)
      .set("Cookie", [trustedCookie!]);
    expect(devicesRes.status).toBe(200);
    expect(devicesRes.body.data.devices).toHaveLength(1);
    const deviceId = devicesRes.body.data.devices[0].id as string;

    const renameRes = await request(app)
      .patch(`/api/v1/devices/${deviceId}`)
      .set("Authorization", `Bearer ${mfaAuthedToken}`)
      .send({ deviceName: "Work MacBook Pro" });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.data.device.deviceName).toBe("Work MacBook Pro");

    const revokeDeviceRes = await request(app)
      .delete(`/api/v1/devices/${deviceId}`)
      .set("Authorization", `Bearer ${mfaAuthedToken}`);
    expect(revokeDeviceRes.status).toBe(200);

    // After revoking trusted device, Email OTP login requires MFA again
    await request(app).post("/api/v1/auth/otp/request").send({ email: baseUser.email });
    const otp = emailService.otpEmails[0]!.code;
    const otpRequiresMfa = await request(app)
      .post("/api/v1/auth/otp/verify")
      .set("Cookie", [trustedCookie!])
      .send({ email: baseUser.email, code: otp });
    expect(otpRequiresMfa.status).toBe(200);
    expect(otpRequiresMfa.body.data.mfaRequired).toBe(true);

    // MFA status shows 9 remaining recovery codes
    const statusRes = await request(app)
      .get("/api/v1/mfa/status")
      .set("Authorization", `Bearer ${mfaAuthedToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.mfaEnabled).toBe(true);
    expect(statusRes.body.data.recoveryCodesRemaining).toBe(9);
  });

  it("supports active device management (revoke-others) and paginated login history", async () => {
    await registerAndVerify();
    const s1 = await loginPassword();
    const s2 = await loginPassword();

    // Wrong password attempt creates a failed login_history record
    const wrongLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: baseUser.email, password: "WrongPassword!999" });
    expect(wrongLogin.status).toBe(401);

    // Revoke other sessions from s1
    const revokeOthers = await request(app)
      .post("/api/v1/sessions/revoke-others")
      .set("Authorization", `Bearer ${s1.accessToken}`);
    expect(revokeOthers.status).toBe(200);
    expect(revokeOthers.body.data.revokedSessions).toBe(1);

    // s2 is immediately invalidated, s1 stays active
    const s2Check = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${s2.accessToken}`);
    expect(s2Check.status).toBe(401);

    const s1Sessions = await request(app)
      .get("/api/v1/sessions")
      .set("Authorization", `Bearer ${s1.accessToken}`);
    expect(s1Sessions.status).toBe(200);
    expect(s1Sessions.body.data.sessions).toHaveLength(1);
    expect(s1Sessions.body.data.sessions[0].browser).toContain("Chrome");

    // Login history contains both success and failed events
    const historyRes = await request(app)
      .get("/api/v1/users/me/login-history")
      .set("Authorization", `Bearer ${s1.accessToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.total).toBe(3);

    const failedOnly = await request(app)
      .get("/api/v1/users/me/login-history?status=failed")
      .set("Authorization", `Bearer ${s1.accessToken}`);
    expect(failedOnly.status).toBe(200);
    expect(failedOnly.body.data.total).toBe(1);
    expect(failedOnly.body.data.items[0].eventType).toBe("login_failed");
  });
});
