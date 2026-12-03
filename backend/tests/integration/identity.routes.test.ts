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

describe("GoNaBase Identity & Admin Management API Integration", () => {
  let app: Express;
  let emailService: MockEmailService;
  let userRepo: InMemoryUserRepository;

  const userPayload = {
    email: "member@gonabase.com",
    password: "GoNaBase!2026Strong",
    name: "Member One",
  };

  const adminPayload = {
    email: "admin@gonabase.com",
    password: "GoNaBase!2026Strong",
    name: "Platform Admin",
  };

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
      emailService,
      healthCheck: async () => true,
    });
    app = createApp(container);
  });

  async function registerVerifyLogin(
    payload: { email: string; password: string; name?: string },
    promoteAdmin = false,
  ): Promise<{ accessToken: string; userId: string }> {
    const reg = await request(app).post("/api/v1/auth/register").send(payload);
    const userId = reg.body.data.user.id as string;
    const token = emailService.verificationEmails.at(-1)!.token;
    await request(app).post("/api/v1/auth/verify-email").send({ token });

    if (promoteAdmin) {
      await userRepo.adminUpdateUser(userId, { role: "admin" });
    }

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: payload.email, password: payload.password });
    expect(login.status).toBe(200);
    return {
      accessToken: login.body.data.accessToken as string,
      userId,
    };
  }

  it("supports user profile update, avatar upload/removal, verified email change, password update, and account deletion", async () => {
    const { accessToken } = await registerVerifyLogin(userPayload);

    // Update profile & publicMetadata
    const patchRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        name: "Updated Name",
        bio: "Full-stack engineer",
        phone: "+1-555-0100",
        location: "Bengaluru, IN",
        publicMetadata: { team: "platform", tier: "pro" },
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.name).toBe("Updated Name");
    expect(patchRes.body.data.user.bio).toBe("Full-stack engineer");
    expect(patchRes.body.data.user.publicMetadata).toEqual({
      team: "platform",
      tier: "pro",
    });

    // Security S-01 & S-02: forged avatar magic bytes and prototype pollution keys are rejected
    const forgedAvatar = await request(app)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        dataUrl: `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`,
      });
    expect(forgedAvatar.status).toBe(400);

    const protoMeta = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ publicMetadata: { constructor: "bad" } });
    expect(protoMeta.status).toBe(400);

    // Avatar upload + removal
    const validPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const avatarRes = await request(app)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ dataUrl: validPngDataUrl });
    expect(avatarRes.status).toBe(200);
    expect(avatarRes.body.data.user.avatarUrl).toBe(validPngDataUrl);

    const removeAvatarRes = await request(app)
      .delete("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(removeAvatarRes.status).toBe(200);
    expect(removeAvatarRes.body.data.user.avatarUrl).toBeNull();

    // Request email change + confirm
    const emailReq = await request(app)
      .post("/api/v1/users/me/email")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        newEmail: "new-member@gonabase.com",
        currentPassword: userPayload.password,
      });
    expect(emailReq.status).toBe(200);
    expect(emailReq.body.data.pendingEmail).toBe("new-member@gonabase.com");

    const changeToken = emailService.emailChangeEmails[0]!.token;
    const emailConfirm = await request(app)
      .post("/api/v1/users/me/email/confirm")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ token: changeToken });
    expect(emailConfirm.status).toBe(200);
    expect(emailConfirm.body.data.user.email).toBe("new-member@gonabase.com");
    expect(emailConfirm.body.data.user.pendingEmail).toBeNull();

    // Update password
    const newPassword = "NewStrong!Password2026";
    const passRes = await request(app)
      .post("/api/v1/users/me/password")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        currentPassword: userPayload.password,
        newPassword,
      });
    expect(passRes.status).toBe(200);

    // Self-service account deletion
    const delRes = await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ password: newPassword, confirmation: "DELETE" });
    expect(delRes.status).toBe(200);

    // Token is immediately rejected after deletion
    const meAfterDelete = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(meAfterDelete.status).toBe(401);
  });

  it("enforces admin RBAC, user search/filtering, public & private metadata, suspension, and deletion", async () => {
    const member = await registerVerifyLogin(userPayload, false);
    const admin = await registerVerifyLogin(adminPayload, true);

    // Regular user cannot access admin endpoints
    const forbidden = await request(app)
      .get("/api/v1/admin/users")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe("ADMIN_REQUIRED");

    // Admin searches and filters users
    const searchRes = await request(app)
      .get("/api/v1/admin/users")
      .query({ search: "member", role: "user", status: "active" })
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.total).toBe(1);
    expect(searchRes.body.data.stats.totalUsers).toBe(2);

    // Admin updates public + private metadata
    const metaRes = await request(app)
      .patch(`/api/v1/admin/users/${member.userId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        publicMetadata: { plan: "enterprise" },
        privateMetadata: { internalRiskScore: 12, notes: "VIP" },
      });
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.data.user.privateMetadata).toEqual({
      internalRiskScore: 12,
      notes: "VIP",
    });

    // Private metadata is NOT exposed on /users/me
    const meRes = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.publicMetadata).toEqual({ plan: "enterprise" });
    expect(meRes.body.data.user.privateMetadata).toBeUndefined();

    // Admin suspends user -> active sessions revoked & login blocked
    const suspendRes = await request(app)
      .post(`/api/v1/admin/users/${member.userId}/suspend`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ reason: "Chargeback investigation" });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.user.status).toBe("suspended");

    const blockedMe = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(blockedMe.status).toBe(401);

    const blockedLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: userPayload.email, password: userPayload.password });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.code).toBe("ACCOUNT_SUSPENDED");

    // Admin unsuspends user -> login works again
    const unsuspendRes = await request(app)
      .post(`/api/v1/admin/users/${member.userId}/unsuspend`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(unsuspendRes.status).toBe(200);
    expect(unsuspendRes.body.data.user.status).toBe("active");

    const restoredLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: userPayload.email, password: userPayload.password });
    expect(restoredLogin.status).toBe(200);

    // Admin deletes user
    const adminDelete = await request(app)
      .delete(`/api/v1/admin/users/${member.userId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminDelete.status).toBe(200);
  });
});
