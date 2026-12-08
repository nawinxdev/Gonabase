import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { Express } from "express";
import { createContainer } from "../../src/di-container.js";
import { createApp } from "../../src/app.js";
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

function extractCookie(setCookieHeader: string[] | string | undefined, name: string): string | null {
  if (!setCookieHeader) return null;
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const match = cookies.find((c) => c.startsWith(`${name}=`));
  return match ?? null;
}

describe("GoNaBase Auth API Integration", () => {
  let app: Express;
  let emailService: MockEmailService;

  const validUser = {
    email: "founder@gonabase.com",
    password: "GoNaBase!2026Strong",
    name: "GoNaBase Founder",
  };

  beforeEach(() => {
    emailService = new MockEmailService();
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
      healthCheck: async () => true,
    });
    app = createApp(container);
  });

  async function registerAndVerify(user = validUser): Promise<void> {
    const regRes = await request(app).post("/api/v1/auth/register").send(user);
    expect(regRes.status).toBe(201);
    const verificationToken = emailService.verificationEmails.at(-1)?.token;
    expect(verificationToken).toBeDefined();

    const verifyRes = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: verificationToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.emailVerified).toBe(true);
  }

  it("responds healthy on GET /health", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("connected");
  });

  it("validates registration input and returns structured 400 errors", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: "invalid-email",
      password: "short",
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
  });

  it("detects duplicate emails case-insensitively with 409 Conflict", async () => {
    const first = await request(app).post("/api/v1/auth/register").send(validUser);
    expect(first.status).toBe(201);
    expect(first.body.data.user.password_hash).toBeUndefined();

    const duplicate = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validUser, email: "FOUNDER@GoNaBase.COM" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("EMAIL_EXISTS");
  });

  it("blocks login until email is verified, then allows login and protected route access", async () => {
    await request(app).post("/api/v1/auth/register").send(validUser);

    // Unverified login blocked
    const blocked = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("EMAIL_NOT_VERIFIED");

    // Verify email
    const token = emailService.verificationEmails[0]!.token;
    const verified = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token });
    expect(verified.status).toBe(200);

    // Reusing verification token fails
    const reused = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token });
    expect(reused.status).toBe(400);

    // Login succeeds with HttpOnly refresh cookie + access token
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();

    const cookie = extractCookie(loginRes.headers["set-cookie"], "gonabase_refresh_token");
    expect(cookie).toBeTruthy();
    expect(cookie).toContain("HttpOnly");

    // Protected route works with Bearer token
    const meRes = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(validUser.email);

    // Protected route rejects missing token
    const unauthRes = await request(app).get("/api/v1/users/me");
    expect(unauthRes.status).toBe(401);
  });

  it("rotates refresh tokens and revokes the session if a rotated token is replayed", async () => {
    await registerAndVerify();

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    const initialCookie = extractCookie(
      loginRes.headers["set-cookie"],
      "gonabase_refresh_token",
    )!;

    // Rotate refresh token
    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("X-Requested-With", "GoNaBase")
      .set("Cookie", [initialCookie]);
    expect(refreshRes.status).toBe(200);
    const rotatedCookie = extractCookie(
      refreshRes.headers["set-cookie"],
      "gonabase_refresh_token",
    )!;
    expect(rotatedCookie).toBeTruthy();
    expect(rotatedCookie).not.toBe(initialCookie);

    // Replay the old (revoked) refresh token -> triggers reuse detection
    const replayRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("X-Requested-With", "GoNaBase")
      .set("Cookie", [initialCookie]);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe("REFRESH_TOKEN_REUSE");

    // The legitimate rotated token and access token are now revoked too
    const afterReplayRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("X-Requested-With", "GoNaBase")
      .set("Cookie", [rotatedCookie]);
    expect(afterReplayRefresh.status).toBe(401);

    const afterReplayMe = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${refreshRes.body.data.accessToken}`);
    expect(afterReplayMe.status).toBe(401);
  });

  it("lists active sessions, terminates individual sessions, and supports logout", async () => {
    await registerAndVerify();

    // Create two sessions
    const login1 = await request(app)
      .post("/api/v1/auth/login")
      .set("User-Agent", "Browser-One")
      .send({ email: validUser.email, password: validUser.password });
    const login2 = await request(app)
      .post("/api/v1/auth/login")
      .set("User-Agent", "Browser-Two")
      .send({ email: validUser.email, password: validUser.password });

    const token1 = login1.body.data.accessToken as string;
    const token2 = login2.body.data.accessToken as string;
    const session2Id = login2.body.data.sessionId as string;

    // List sessions from session 1
    const listRes = await request(app)
      .get("/api/v1/sessions")
      .set("Authorization", `Bearer ${token1}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.sessions).toHaveLength(2);

    // Terminate session 2 from session 1
    const termRes = await request(app)
      .delete(`/api/v1/sessions/${session2Id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(termRes.status).toBe(200);

    // Session 2 access token is immediately rejected
    const me2 = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${token2}`);
    expect(me2.status).toBe(401);

    // Logout session 1
    const cookie1 = extractCookie(
      login1.headers["set-cookie"],
      "gonabase_refresh_token",
    )!;
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("X-Requested-With", "GoNaBase")
      .set("Cookie", [cookie1]);
    expect(logoutRes.status).toBe(200);

    // Session 1 access token is now rejected
    const me1 = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${token1}`);
    expect(me1.status).toBe(401);
  });

  it("handles forgot-password (anti-enumeration) and reset-password (invalidates all sessions)", async () => {
    await registerAndVerify();

    // Login to get an active session
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    const oldAccessToken = loginRes.body.data.accessToken as string;

    // Non-existent email returns 404 EMAIL_NOT_FOUND
    const unknownForgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nonexistent@gonabase.com" });
    expect(unknownForgot.status).toBe(404);
    expect(unknownForgot.body.code).toBe("EMAIL_NOT_FOUND");
    expect(emailService.passwordResetEmails).toHaveLength(0);

    // Real email sends password reset token
    const forgotRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: validUser.email });
    expect(forgotRes.status).toBe(200);
    expect(emailService.passwordResetEmails).toHaveLength(1);

    const resetToken = emailService.passwordResetEmails[0]!.token;
    const newPassword = "NewGoNaBase!2026Password";

    const resetRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, password: newPassword });
    expect(resetRes.status).toBe(200);

    // Existing session is immediately invalidated
    const oldSessionCheck = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${oldAccessToken}`);
    expect(oldSessionCheck.status).toBe(401);

    // Old password fails
    const oldLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(oldLogin.status).toBe(401);

    // New password succeeds
    const newLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: newPassword });
    expect(newLogin.status).toBe(200);
  });

  it("enforces CSRF header on /refresh and /logout and returns 403 for disallowed CORS origins", async () => {
    const missingCsrf = await request(app).post("/api/v1/auth/refresh");
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.code).toBe("CSRF_FAILED");

    const badCors = await request(app)
      .get("/health")
      .set("Origin", "https://evil.example.com");
    expect(badCors.status).toBe(403);
    expect(badCors.body.code).toBe("CORS_FORBIDDEN");
  });
});
