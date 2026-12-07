import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { Express } from "express";
import { createContainer } from "../../src/di-container.js";
import { createApp } from "../../src/app.js";
import {
  InMemoryApplicationRepository,
  InMemoryLoginHistoryRepository,
  InMemoryMfaRepository,
  InMemoryOAuthRepository,
  InMemoryOrganizationRepository,
  InMemoryRefreshTokenRepository,
  InMemorySessionRepository,
  InMemoryTrustedDeviceRepository,
  InMemoryUserRepository,
  InMemoryVerificationTokenRepository,
  MockEmailService,
} from "../helpers/in-memory-stores.js";

describe("GoNaBase Developer Platform & Reusable Auth API Integration", () => {
  let app: Express;
  let emailService: MockEmailService;
  let userRepo: InMemoryUserRepository;

  beforeEach(() => {
    emailService = new MockEmailService();
    userRepo = new InMemoryUserRepository();
    const container = createContainer({
      userRepository: userRepo,
      sessionRepository: new InMemorySessionRepository(),
      refreshTokenRepository: new InMemoryRefreshTokenRepository(),
      verificationTokenRepository: new InMemoryVerificationTokenRepository(),
      oauthRepository: new InMemoryOAuthRepository(),
      mfaRepository: new InMemoryMfaRepository(),
      trustedDeviceRepository: new InMemoryTrustedDeviceRepository(),
      loginHistoryRepository: new InMemoryLoginHistoryRepository(),
      organizationRepository: new InMemoryOrganizationRepository(userRepo),
      applicationRepository: new InMemoryApplicationRepository(),
      emailService,
      healthCheck: async () => true,
    });
    app = createApp(container);
  });

  it("supports developer registration, application creation, key generation/rotation/revocation, domains, redirects, SDK, analytics, and event logs", async () => {
    const devPassword = "GoNaBase!2026Strong";

    // 1. Developer registration
    const devReg = await request(app).post("/api/v1/developers/register").send({
      email: "dev@acme.io",
      password: devPassword,
      name: "Dev Founder",
      companyName: "Acme Auth",
    });
    expect(devReg.status).toBe(201);
    expect(devReg.body.data.user.isDeveloper).toBe(true);
    expect(devReg.body.data.user.developerCompany).toBe("Acme Auth");

    const verifyToken = emailService.verificationEmails.at(-1)!.token;
    await request(app).post("/api/v1/auth/verify-email").send({ token: verifyToken });

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "dev@acme.io", password: devPassword });
    expect(loginRes.status).toBe(200);
    const accessToken = loginRes.body.data.accessToken as string;
    const devUserId = loginRes.body.data.user.id as string;

    // 2. Non-developer cannot access /applications; enrolling unlocks it
    const regularReg = await request(app).post("/api/v1/auth/register").send({
      email: "regular@acme.io",
      password: devPassword,
      name: "Regular User",
    });
    expect(regularReg.status).toBe(201);
    await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: emailService.verificationEmails.at(-1)!.token });
    const regLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "regular@acme.io", password: devPassword });
    const regToken = regLogin.body.data.accessToken as string;

    const deniedApps = await request(app)
      .get("/api/v1/applications")
      .set("Authorization", `Bearer ${regToken}`);
    expect(deniedApps.status).toBe(403);

    const enrollRes = await request(app)
      .post("/api/v1/developers/enroll")
      .set("Authorization", `Bearer ${regToken}`)
      .send({ companyName: "Side Project" });
    expect(enrollRes.status).toBe(200);
    expect(enrollRes.body.data.user.isDeveloper).toBe(true);

    // 3. Create application (issues default publishable & secret keys)
    const createAppRes = await request(app)
      .post("/api/v1/applications")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        name: "Acme Web",
        environment: "production",
        description: "Primary customer portal",
      });
    expect(createAppRes.status).toBe(201);
    const appId = createAppRes.body.data.application.id as string;
    const pubKey = createAppRes.body.data.publishableKey.publishableKey as string;
    const rawSecretKey = createAppRes.body.data.secretKey.rawSecretKey as string;
    const secretKeyId = createAppRes.body.data.secretKey.key.id as string;

    expect(pubKey.startsWith("pk_live_")).toBe(true);
    expect(rawSecretKey.startsWith("sk_live_")).toBe(true);

    // 4. Configure allowed domains & redirect URLs
    const domRes = await request(app)
      .put(`/api/v1/applications/${appId}/domains`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ allowedDomains: ["https://app.acme.io"] });
    expect(domRes.status).toBe(200);
    expect(domRes.body.data.application.allowedDomains).toEqual(["https://app.acme.io"]);

    const redirRes = await request(app)
      .put(`/api/v1/applications/${appId}/redirects`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ redirectUrls: ["https://app.acme.io/callback"] });
    expect(redirRes.status).toBe(200);

    // 5. Update application settings
    const settingsRes = await request(app)
      .patch(`/api/v1/applications/${appId}/settings`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        settings: { requireMfa: true, allowPasswordless: false },
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.application.settings.requireMfa).toBe(true);

    // 6. SDK endpoints enforce allowed domains & redirect URLs
    const blockedOrigin = await request(app)
      .get("/api/v1/sdk/v1/app-config")
      .set("X-GoNaBase-Publishable-Key", pubKey)
      .set("Origin", "https://evil.example.com");
    expect(blockedOrigin.status).toBe(403);

    const allowedOrigin = await request(app)
      .get("/api/v1/sdk/v1/app-config")
      .set("X-GoNaBase-Publishable-Key", pubKey)
      .set("Origin", "https://app.acme.io");
    expect(allowedOrigin.status).toBe(200);
    expect(allowedOrigin.body.data.application.settings.requireMfa).toBe(true);

    const badRedirect = await request(app)
      .post("/api/v1/sdk/v1/auth/validate-redirect")
      .set("X-GoNaBase-Publishable-Key", pubKey)
      .set("Origin", "https://app.acme.io")
      .send({ redirectUri: "https://evil.example.com/steal" });
    expect(badRedirect.status).toBe(400);

    // 7. Secret key authenticates /sdk/v1/auth/verify-token & /sdk/v1/users/:userId
    const verifyJwtRes = await request(app)
      .post("/api/v1/sdk/v1/auth/verify-token")
      .set("X-API-Key", rawSecretKey)
      .send({ token: accessToken });
    expect(verifyJwtRes.status).toBe(200);
    expect(verifyJwtRes.body.data.claims.userId).toBe(devUserId);

    const sdkUserRes = await request(app)
      .get(`/api/v1/sdk/v1/users/${devUserId}`)
      .set("Authorization", `Bearer ${rawSecretKey}`);
    expect(sdkUserRes.status).toBe(200);
    expect(sdkUserRes.body.data.user.email).toBe("dev@acme.io");

    // 8. Rotate secret key — old key immediately rejected, new key works
    const rotateRes = await request(app)
      .post(`/api/v1/applications/${appId}/keys/${secretKeyId}/rotate`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(rotateRes.status).toBe(200);
    const newSecretKey = rotateRes.body.data.rawKey as string;
    const newSecretKeyId = rotateRes.body.data.apiKey.id as string;

    const oldKeyRejected = await request(app)
      .get(`/api/v1/sdk/v1/users/${devUserId}`)
      .set("X-API-Key", rawSecretKey);
    expect(oldKeyRejected.status).toBe(401);

    const newKeyWorks = await request(app)
      .get(`/api/v1/sdk/v1/users/${devUserId}`)
      .set("X-API-Key", newSecretKey);
    expect(newKeyWorks.status).toBe(200);

    // Revoke new key
    const revokeRes = await request(app)
      .delete(`/api/v1/applications/${appId}/keys/${newSecretKeyId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(revokeRes.status).toBe(200);

    // 9. Usage analytics & auth event logs
    const analyticsRes = await request(app)
      .get(`/api/v1/applications/${appId}/analytics?range=7d`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.analytics.totalRequests).toBeGreaterThanOrEqual(4);

    const eventsRes = await request(app)
      .get(`/api/v1/applications/${appId}/events?page=1&limit=20`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(eventsRes.status).toBe(200);
    const eventTypes = eventsRes.body.data.items.map(
      (i: { eventType: string }) => i.eventType,
    );
    expect(eventTypes).toContain("app.created");
    expect(eventTypes).toContain("sdk.token_verified");
    expect(eventTypes).toContain("api_key.rotated");
    expect(eventTypes).toContain("api_key.revoked");
  });
});
