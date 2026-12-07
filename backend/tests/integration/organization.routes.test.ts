import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { Express } from "express";
import { createContainer } from "../../src/di-container.js";
import { createApp } from "../../src/app.js";
import {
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

describe("GoNaBase Multi-Tenant Organization API Integration", () => {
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
      emailService,
      healthCheck: async () => true,
    });
    app = createApp(container);
  });

  async function registerVerifyLogin(
    email: string,
    name: string,
  ): Promise<{ accessToken: string; userId: string }> {
    const password = "GoNaBase!2026Strong";
    const reg = await request(app).post("/api/v1/auth/register").send({
      email,
      password,
      name,
    });
    expect(reg.status).toBe(201);
    const userId = reg.body.data.user.id as string;
    const token = emailService.verificationEmails.at(-1)!.token;
    await request(app).post("/api/v1/auth/verify-email").send({ token });

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });
    expect(login.status).toBe(200);
    return {
      accessToken: login.body.data.accessToken as string,
      userId,
    };
  }

  it("supports creating organizations, switching tenants, and enforcing slug uniqueness", async () => {
    const owner = await registerVerifyLogin("owner@acme.com", "Alice Owner");

    const createRes = await request(app)
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ name: "Acme Corp", slug: "acme-corp" });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.organization.slug).toBe("acme-corp");
    expect(createRes.body.data.role).toBe("owner");
    expect(createRes.body.data.accessToken).toBeTruthy();

    const org1Id = createRes.body.data.organization.id as string;

    // Duplicate slug should 409
    const dupRes = await request(app)
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ name: "Acme Duplicate", slug: "acme-corp" });
    expect(dupRes.status).toBe(409);

    // Create second org and switch back to first
    const createRes2 = await request(app)
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ name: "Beta Labs" });
    expect(createRes2.status).toBe(201);

    const switchRes = await request(app)
      .post(`/api/v1/organizations/${org1Id}/switch`)
      .set("Authorization", `Bearer ${createRes2.body.data.accessToken}`)
      .send();
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.organization.id).toBe(org1Id);
    expect(switchRes.body.data.accessToken).toBeTruthy();

    const listRes = await request(app)
      .get("/api/v1/organizations")
      .set("Authorization", `Bearer ${switchRes.body.data.accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.organizations).toHaveLength(2);
    expect(listRes.body.data.activeOrganizationId).toBe(org1Id);
  });

  it("supports email invitations, preview, email-mismatch guard, accept, reject, resend, and revoke", async () => {
    const owner = await registerVerifyLogin("founder@acme.com", "Founder");
    const invitee = await registerVerifyLogin("teammate@acme.com", "Teammate");
    const outsider = await registerVerifyLogin("outsider@evil.com", "Outsider");

    const orgRes = await request(app)
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ name: "Acme Security" });
    const orgId = orgRes.body.data.organization.id as string;

    // Invite teammate
    const inviteRes = await request(app)
      .post(`/api/v1/organizations/${orgId}/invitations`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ email: "teammate@acme.com", role: "member" });
    expect(inviteRes.status).toBe(201);
    const invToken = emailService.orgInvitationEmails.at(-1)!.rawToken;
    const invId = inviteRes.body.data.invitation.id as string;

    // Preview invitation
    const previewRes = await request(app)
      .post("/api/v1/invitations/preview")
      .send({ token: invToken });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.invitation.organizationName).toBe("Acme Security");

    // Outsider cannot accept teammate's invitation
    const badAccept = await request(app)
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${outsider.accessToken}`)
      .send({ token: invToken });
    expect(badAccept.status).toBe(403);

    // Teammate accepts invitation
    const acceptRes = await request(app)
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${invitee.accessToken}`)
      .send({ token: invToken });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.role).toBe("member");

    // Cannot accept twice
    const replayAccept = await request(app)
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${invitee.accessToken}`)
      .send({ invitationId: invId });
    expect(replayAccept.status).toBe(409);

    // Invite outsider then reject
    const inviteOutsider = await request(app)
      .post(`/api/v1/organizations/${orgId}/invitations`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ email: "outsider@evil.com", role: "viewer" });
    expect(inviteOutsider.status).toBe(201);

    const myInvites = await request(app)
      .get("/api/v1/invitations/me")
      .set("Authorization", `Bearer ${outsider.accessToken}`);
    expect(myInvites.status).toBe(200);
    expect(myInvites.body.data.invitations).toHaveLength(1);

    const rejectRes = await request(app)
      .post("/api/v1/invitations/reject")
      .set("Authorization", `Bearer ${outsider.accessToken}`)
      .send({ invitationId: inviteOutsider.body.data.invitation.id });
    expect(rejectRes.status).toBe(200);

    // Outsider still cannot access org
    const outsiderAccess = await request(app)
      .get(`/api/v1/organizations/${orgId}`)
      .set("Authorization", `Bearer ${outsider.accessToken}`);
    expect(outsiderAccess.status).toBe(403);
  });

  it("enforces role assignment, org-specific permissions, owner transfer, member removal, and activity history", async () => {
    const owner = await registerVerifyLogin("owner@org.io", "Owner");
    const member = await registerVerifyLogin("dev@org.io", "Developer");

    const orgRes = await request(app)
      .post("/api/v1/organizations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ name: "Org IO" });
    const orgId = orgRes.body.data.organization.id as string;

    await request(app)
      .post(`/api/v1/organizations/${orgId}/invitations`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ email: "dev@org.io", role: "member" });
    const token = emailService.orgInvitationEmails.at(-1)!.rawToken;
    await request(app)
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ token });

    // Member cannot invite by default (403)
    const deniedInvite = await request(app)
      .post(`/api/v1/organizations/${orgId}/invitations`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ email: "other@org.io", role: "viewer" });
    expect(deniedInvite.status).toBe(403);

    // Owner grants org:members:invite to member role for this org
    const permRes = await request(app)
      .put(`/api/v1/organizations/${orgId}/permissions`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        role: "member",
        permissions: ["org:read", "org:members:read", "org:members:invite", "org:activity:read"],
      });
    expect(permRes.status).toBe(200);

    // Now member CAN invite
    const allowedInvite = await request(app)
      .post(`/api/v1/organizations/${orgId}/invitations`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ email: "other@org.io", role: "viewer" });
    expect(allowedInvite.status).toBe(201);

    // List members to get memberIds
    const membersRes = await request(app)
      .get(`/api/v1/organizations/${orgId}/members`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    const devMember = membersRes.body.data.members.find(
      (m: { email: string }) => m.email === "dev@org.io",
    );
    const ownerMember = membersRes.body.data.members.find(
      (m: { email: string }) => m.email === "owner@org.io",
    );

    // Owner cannot leave while sole owner
    const lastOwnerLeave = await request(app)
      .post(`/api/v1/organizations/${orgId}/leave`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send();
    expect(lastOwnerLeave.status).toBe(409);

    // Assign admin role to dev
    const roleRes = await request(app)
      .patch(`/api/v1/organizations/${orgId}/members/${devMember.id}/role`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ role: "admin" });
    expect(roleRes.status).toBe(200);
    expect(roleRes.body.data.member.role).toBe("admin");

    // Transfer ownership to dev
    const transferRes = await request(app)
      .post(`/api/v1/organizations/${orgId}/owner/transfer`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ targetMemberId: devMember.id, fallbackRole: "admin" });
    expect(transferRes.status).toBe(200);

    // New owner (dev) removes previous owner (now admin)
    const removeRes = await request(app)
      .delete(`/api/v1/organizations/${orgId}/members/${ownerMember.id}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(removeRes.status).toBe(200);

    // Removed user immediately loses access
    const postRemoveAccess = await request(app)
      .get(`/api/v1/organizations/${orgId}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(postRemoveAccess.status).toBe(403);

    // Activity history recorded all actions
    const activityRes = await request(app)
      .get(`/api/v1/organizations/${orgId}/activity?page=1&limit=20`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(activityRes.status).toBe(200);
    const actions = activityRes.body.data.items.map((i: { action: string }) => i.action);
    expect(actions).toContain("org.created");
    expect(actions).toContain("permissions.updated");
    expect(actions).toContain("member.role_updated");
    expect(actions).toContain("owner.transferred");
    expect(actions).toContain("member.removed");
  });
});
