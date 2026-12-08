import { env } from "../config/env.js";
import { IOrganizationRepository } from "../repositories/organization.repository.js";
import { ISessionRepository } from "../repositories/session.repository.js";
import { IUserRepository } from "../repositories/user.repository.js";
import {
  ALL_ORG_PERMISSIONS,
  ConfigurableOrgRole,
  DEFAULT_ORG_ROLE_PERMISSIONS,
  MetadataMap,
  OrgPermission,
  OrgRole,
  OrganizationActivityLogWithActor,
  OrganizationEntity,
  OrganizationInvitationWithDetails,
  OrganizationMemberWithUser,
  PublicOrganization,
  PublicOrganizationActivityLog,
  PublicOrganizationInvitation,
  PublicOrganizationMember,
  RequestMeta,
  UserOrganizationSummary,
} from "../types/auth.types.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { TransactionRunner } from "./auth.service.js";
import { IEmailService } from "./email.service.js";
import { TokenService } from "./token.service.js";

const MS_PER_HOUR = 60 * 60 * 1000;

export function toPublicOrganization(org: OrganizationEntity): PublicOrganization {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    logoUrl: org.logo_url ?? null,
    metadata: org.metadata ?? {},
    createdBy: org.created_by ?? null,
    createdAt: org.created_at.toISOString(),
    updatedAt: org.updated_at.toISOString(),
  };
}

export function toPublicMember(member: OrganizationMemberWithUser): PublicOrganizationMember {
  return {
    id: member.id,
    organizationId: member.organization_id,
    userId: member.user_id,
    email: member.user_email,
    name: member.user_name ?? null,
    avatarUrl: member.user_avatar_url ?? null,
    status: member.user_status,
    role: member.role,
    invitedBy: member.invited_by ?? null,
    joinedAt: member.joined_at.toISOString(),
    updatedAt: member.updated_at.toISOString(),
  };
}

export function toPublicInvitation(
  inv: OrganizationInvitationWithDetails,
): PublicOrganizationInvitation {
  const effectiveStatus =
    inv.status === "pending" && inv.expires_at.getTime() <= Date.now()
      ? "expired"
      : inv.status;
  return {
    id: inv.id,
    organizationId: inv.organization_id,
    organizationName: inv.organization_name,
    organizationSlug: inv.organization_slug,
    organizationLogoUrl: inv.organization_logo_url ?? null,
    email: inv.email,
    role: inv.role,
    status: effectiveStatus,
    inviterName: inv.inviter_name ?? null,
    inviterEmail: inv.inviter_email ?? null,
    expiresAt: inv.expires_at.toISOString(),
    respondedAt: inv.responded_at ? inv.responded_at.toISOString() : null,
    createdAt: inv.created_at.toISOString(),
  };
}

export function toPublicActivityLog(
  log: OrganizationActivityLogWithActor,
): PublicOrganizationActivityLog {
  return {
    id: log.id,
    organizationId: log.organization_id,
    actorUserId: log.actor_user_id ?? null,
    actorEmail: log.actor_email ?? null,
    actorName: log.actor_name ?? null,
    action: log.action,
    targetType: log.target_type ?? null,
    targetId: log.target_id ?? null,
    metadata: log.metadata ?? {},
    ipAddress: log.ip_address ?? null,
    createdAt: log.created_at.toISOString(),
  };
}

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base.length >= 2 ? base : `org-${Date.now().toString(36)}`;
}

export interface OrganizationServiceDeps {
  organizationRepository: IOrganizationRepository;
  userRepository: IUserRepository;
  sessionRepository: ISessionRepository;
  tokenService: TokenService;
  emailService: IEmailService;
  withTransaction: TransactionRunner;
}

export class OrganizationService {
  constructor(private readonly deps: OrganizationServiceDeps) {}

  async resolveRolePermissions(
    organizationId: string,
    role: OrgRole,
  ): Promise<OrgPermission[]> {
    if (role === "owner") {
      return [...ALL_ORG_PERMISSIONS];
    }
    const map = await this.deps.organizationRepository.getRolePermissionsMap(organizationId);
    return map[role] ?? [...DEFAULT_ORG_ROLE_PERMISSIONS[role]];
  }

  async createOrganization(
    userId: string,
    sessionId: string,
    input: { name: string; slug?: string; logoUrl?: string | null; metadata?: MetadataMap },
    meta: RequestMeta,
  ): Promise<{
    organization: PublicOrganization;
    role: OrgRole;
    permissions: OrgPermission[];
    accessToken: string;
  }> {
    const user = await this.deps.userRepository.findById(userId);
    if (!user || user.status === "suspended") {
      throw new ForbiddenError("Account is not active", "ACCOUNT_SUSPENDED");
    }

    const desiredSlug = input.slug ? input.slug.toLowerCase() : slugifyName(input.name);
    const existingSlug = await this.deps.organizationRepository.findBySlug(desiredSlug);
    if (existingSlug) {
      throw new ConflictError(
        "An organization with this slug already exists",
        "ORG_SLUG_TAKEN",
      );
    }

    const org = await this.deps.withTransaction(async (tx) => {
      const created = await this.deps.organizationRepository.create(
        {
          name: input.name.trim(),
          slug: desiredSlug,
          logoUrl: input.logoUrl ?? null,
          metadata: input.metadata ?? {},
          createdBy: userId,
        },
        tx,
      );

      await this.deps.organizationRepository.addMember(
        {
          organizationId: created.id,
          userId,
          role: "owner",
          invitedBy: userId,
        },
        tx,
      );

      await this.deps.organizationRepository.seedDefaultRolePermissions(created.id, tx);
      await this.deps.sessionRepository.updateActiveOrganization(sessionId, created.id, tx);

      await this.deps.organizationRepository.recordActivity(
        {
          organizationId: created.id,
          actorUserId: userId,
          action: "org.created",
          targetType: "organization",
          targetId: created.id,
          metadata: { name: created.name, slug: created.slug },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      return created;
    });

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: user.id,
      sid: sessionId,
      email: user.email,
      emailVerified: user.email_verified,
      role: user.role ?? "user",
      orgId: org.id,
      orgRole: "owner",
    });

    return {
      organization: toPublicOrganization(org),
      role: "owner",
      permissions: [...ALL_ORG_PERMISSIONS],
      accessToken,
    };
  }

  async listUserOrganizations(userId: string): Promise<UserOrganizationSummary[]> {
    const memberships = await this.deps.organizationRepository.listUserMemberships(userId);
    const results: UserOrganizationSummary[] = [];

    for (const row of memberships) {
      const permissions = await this.resolveRolePermissions(
        row.organization.id,
        row.membership.role,
      );
      results.push({
        organization: toPublicOrganization(row.organization),
        role: row.membership.role,
        permissions,
        joinedAt: row.membership.joined_at.toISOString(),
        memberCount: row.memberCount,
      });
    }
    return results;
  }

  async switchOrganization(
    userId: string,
    sessionId: string,
    organizationId: string,
  ): Promise<{
    organization: PublicOrganization;
    role: OrgRole;
    permissions: OrgPermission[];
    accessToken: string;
  }> {
    const user = await this.deps.userRepository.findById(userId);
    if (!user || user.status === "suspended") {
      throw new ForbiddenError("Account is not active", "ACCOUNT_SUSPENDED");
    }

    const org = await this.deps.organizationRepository.findById(organizationId);
    if (!org) {
      throw new NotFoundError("Organization not found", "ORG_NOT_FOUND");
    }

    const membership = await this.deps.organizationRepository.findMember(
      organizationId,
      userId,
    );
    if (!membership) {
      throw new ForbiddenError(
        "You are not a member of this organization",
        "ORG_ACCESS_DENIED",
      );
    }

    await this.deps.sessionRepository.updateActiveOrganization(sessionId, org.id);
    const permissions = await this.resolveRolePermissions(org.id, membership.role);

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: user.id,
      sid: sessionId,
      email: user.email,
      emailVerified: user.email_verified,
      role: user.role ?? "user",
      orgId: org.id,
      orgRole: membership.role,
    });

    return {
      organization: toPublicOrganization(org),
      role: membership.role,
      permissions,
      accessToken,
    };
  }

  async updateOrganization(
    organizationId: string,
    actorUserId: string,
    input: { name?: string; slug?: string; logoUrl?: string | null; metadata?: MetadataMap },
    meta: RequestMeta,
  ): Promise<PublicOrganization> {
    if (input.slug) {
      const existing = await this.deps.organizationRepository.findBySlug(input.slug);
      if (existing && existing.id !== organizationId) {
        throw new ConflictError(
          "An organization with this slug already exists",
          "ORG_SLUG_TAKEN",
        );
      }
    }

    const updated = await this.deps.withTransaction(async (tx) => {
      const org = await this.deps.organizationRepository.update(
        organizationId,
        {
          name: input.name?.trim(),
          slug: input.slug?.toLowerCase(),
          logoUrl: input.logoUrl,
          metadata: input.metadata,
        },
        tx,
      );
      if (!org) {
        throw new NotFoundError("Organization not found", "ORG_NOT_FOUND");
      }

      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "org.updated",
          targetType: "organization",
          targetId: organizationId,
          metadata: {
            updatedFields: Object.keys(input).join(","),
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      return org;
    });

    return toPublicOrganization(updated);
  }

  async deleteOrganization(
    organizationId: string,
    actorUserId: string,
    sessionId: string,
  ): Promise<{ accessToken: string }> {
    const actorMember = await this.deps.organizationRepository.findMember(
      organizationId,
      actorUserId,
    );
    if (!actorMember || actorMember.role !== "owner") {
      throw new ForbiddenError(
        "Only the organization owner can delete the organization",
        "OWNER_REQUIRED",
      );
    }

    const user = await this.deps.userRepository.findById(actorUserId);
    if (!user) {
      throw new NotFoundError("User not found");
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.sessionRepository.clearActiveOrganizationForOrgUsers(
        organizationId,
        undefined,
        tx,
      );
      const deleted = await this.deps.organizationRepository.deleteById(organizationId, tx);
      if (!deleted) {
        throw new NotFoundError("Organization not found", "ORG_NOT_FOUND");
      }
    });

    const remaining = await this.deps.organizationRepository.listUserMemberships(actorUserId);
    const nextOrg = remaining[0] ?? null;
    if (nextOrg) {
      await this.deps.sessionRepository.updateActiveOrganization(
        sessionId,
        nextOrg.organization.id,
      );
    }

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: user.id,
      sid: sessionId,
      email: user.email,
      emailVerified: user.email_verified,
      role: user.role ?? "user",
      orgId: nextOrg?.organization.id ?? null,
      orgRole: nextOrg?.membership.role ?? null,
    });

    return { accessToken };
  }

  async listMembers(organizationId: string): Promise<PublicOrganizationMember[]> {
    const members = await this.deps.organizationRepository.listMembers(organizationId);
    return members.map(toPublicMember);
  }

  async inviteMember(
    organizationId: string,
    actorUserId: string,
    input: { email: string; role: ConfigurableOrgRole },
    meta: RequestMeta,
  ): Promise<PublicOrganizationInvitation> {
    const org = await this.deps.organizationRepository.findById(organizationId);
    if (!org) {
      throw new NotFoundError("Organization not found", "ORG_NOT_FOUND");
    }

    const inviter = await this.deps.userRepository.findById(actorUserId);
    if (!inviter) {
      throw new NotFoundError("Inviter not found");
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const existingUser = await this.deps.userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      const existingMember = await this.deps.organizationRepository.findMember(
        organizationId,
        existingUser.id,
      );
      if (existingMember) {
        throw new ConflictError(
          "This user is already a member of the organization",
          "ALREADY_ORG_MEMBER",
        );
      }
    }

    const existingPending =
      await this.deps.organizationRepository.findPendingInvitationByOrgAndEmail(
        organizationId,
        normalizedEmail,
      );
    if (existingPending) {
      if (existingPending.expires_at.getTime() > Date.now()) {
        throw new ConflictError(
          "A pending invitation already exists for this email",
          "INVITATION_ALREADY_PENDING",
        );
      }
      await this.deps.organizationRepository.updateInvitationStatus(
        existingPending.id,
        "expired",
      );
    }

    const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken();
    const expiresAt = new Date(
      Date.now() + env.ORG_INVITATION_TTL_HOURS * MS_PER_HOUR,
    );

    const invitation = await this.deps.withTransaction(async (tx) => {
      const created = await this.deps.organizationRepository.createInvitation(
        {
          organizationId,
          email: normalizedEmail,
          role: input.role,
          tokenHash,
          invitedBy: actorUserId,
          expiresAt,
        },
        tx,
      );

      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "member.invited",
          targetType: "invitation",
          targetId: created.id,
          metadata: { email: normalizedEmail, role: input.role },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      // Send inside the transaction so SMTP failures roll back the invitation and audit log.
      await this.deps.emailService.sendOrganizationInvitationEmail({
        email: normalizedEmail,
        organizationName: org.name,
        inviterName: inviter.name || inviter.email,
        role: input.role,
        rawToken,
        expiresHours: env.ORG_INVITATION_TTL_HOURS,
      });

      return created;
    });

    const details = await this.deps.organizationRepository.findInvitationById(invitation.id);
    return toPublicInvitation(details!);
  }

  async listOrganizationInvitations(
    organizationId: string,
  ): Promise<PublicOrganizationInvitation[]> {
    const list =
      await this.deps.organizationRepository.listOrganizationInvitations(organizationId);
    return list.map(toPublicInvitation);
  }

  async resendInvitation(
    organizationId: string,
    invitationId: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<PublicOrganizationInvitation> {
    const existing = await this.deps.organizationRepository.findInvitationById(invitationId);
    if (!existing || existing.organization_id !== organizationId) {
      throw new NotFoundError("Invitation not found", "INVITATION_NOT_FOUND");
    }
    if (existing.status !== "pending") {
      throw new ValidationError("Only pending invitations can be resent");
    }

    const inviter = await this.deps.userRepository.findById(actorUserId);
    const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken();
    const expiresAt = new Date(
      Date.now() + env.ORG_INVITATION_TTL_HOURS * MS_PER_HOUR,
    );

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.refreshInvitationToken(
        invitationId,
        tokenHash,
        expiresAt,
        tx,
      );

      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "invitation.resent",
          targetType: "invitation",
          targetId: invitationId,
          metadata: { email: existing.email },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      await this.deps.emailService.sendOrganizationInvitationEmail({
        email: existing.email,
        organizationName: existing.organization_name,
        inviterName: inviter?.name || inviter?.email || "A teammate",
        role: existing.role,
        rawToken,
        expiresHours: env.ORG_INVITATION_TTL_HOURS,
      });
    });

    const updated = await this.deps.organizationRepository.findInvitationById(invitationId);
    return toPublicInvitation(updated!);
  }

  async revokeInvitation(
    organizationId: string,
    invitationId: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<void> {
    const existing = await this.deps.organizationRepository.findInvitationById(invitationId);
    if (!existing || existing.organization_id !== organizationId) {
      throw new NotFoundError("Invitation not found", "INVITATION_NOT_FOUND");
    }
    if (existing.status !== "pending") {
      throw new ValidationError("Only pending invitations can be revoked");
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.updateInvitationStatus(
        invitationId,
        "revoked",
        tx,
      );
      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "invitation.revoked",
          targetType: "invitation",
          targetId: invitationId,
          metadata: { email: existing.email },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });
  }

  async listMyPendingInvitations(userEmail: string): Promise<PublicOrganizationInvitation[]> {
    const rows =
      await this.deps.organizationRepository.listPendingInvitationsForEmail(userEmail);
    return rows.map(toPublicInvitation);
  }

  async previewInvitationByToken(rawToken: string): Promise<PublicOrganizationInvitation> {
    const tokenHash = this.deps.tokenService.hashOpaqueToken(rawToken);
    const inv =
      await this.deps.organizationRepository.findInvitationByTokenHash(tokenHash);
    if (!inv) {
      throw new NotFoundError("Invitation not found or invalid", "INVITATION_NOT_FOUND");
    }
    return toPublicInvitation(inv);
  }

  private async resolveInvitationForAction(
    userId: string,
    input: { token?: string; invitationId?: string },
  ): Promise<{
    invitation: OrganizationInvitationWithDetails;
    userEmail: string;
    userRole: "user" | "admin";
    emailVerified: boolean;
  }> {
    const user = await this.deps.userRepository.findById(userId);
    if (!user || user.status === "suspended") {
      throw new ForbiddenError("Account is not active", "ACCOUNT_SUSPENDED");
    }
    if (!user.email_verified) {
      throw new ForbiddenError(
        "Email address must be verified before responding to invitations",
        "EMAIL_NOT_VERIFIED",
      );
    }

    const inv = input.token
      ? await this.deps.organizationRepository.findInvitationByTokenHash(
          this.deps.tokenService.hashOpaqueToken(input.token),
        )
      : await this.deps.organizationRepository.findInvitationById(input.invitationId!);

    if (!inv) {
      throw new NotFoundError("Invitation not found", "INVITATION_NOT_FOUND");
    }

    if (inv.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenError(
        "This invitation was sent to a different email address",
        "INVITATION_EMAIL_MISMATCH",
      );
    }

    if (inv.status !== "pending") {
      throw new ConflictError(
        `Invitation has already been ${inv.status}`,
        "INVITATION_NOT_PENDING",
      );
    }

    if (inv.expires_at.getTime() <= Date.now()) {
      await this.deps.organizationRepository.updateInvitationStatus(inv.id, "expired");
      throw new ValidationError("This invitation has expired");
    }

    return {
      invitation: inv,
      userEmail: user.email,
      userRole: user.role ?? "user",
      emailVerified: user.email_verified,
    };
  }

  async acceptInvitation(
    userId: string,
    sessionId: string,
    input: { token?: string; invitationId?: string },
    meta: RequestMeta,
  ): Promise<{
    organization: PublicOrganization;
    role: OrgRole;
    permissions: OrgPermission[];
    accessToken: string;
  }> {
    const { invitation, userEmail, userRole, emailVerified } =
      await this.resolveInvitationForAction(userId, input);

    const existingMember = await this.deps.organizationRepository.findMember(
      invitation.organization_id,
      userId,
    );
    if (existingMember) {
      await this.deps.organizationRepository.updateInvitationStatus(
        invitation.id,
        "accepted",
      );
      throw new ConflictError(
        "You are already a member of this organization",
        "ALREADY_ORG_MEMBER",
      );
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.updateInvitationStatus(
        invitation.id,
        "accepted",
        tx,
      );

      await this.deps.organizationRepository.addMember(
        {
          organizationId: invitation.organization_id,
          userId,
          role: invitation.role,
          invitedBy: invitation.invited_by,
        },
        tx,
      );

      await this.deps.sessionRepository.updateActiveOrganization(
        sessionId,
        invitation.organization_id,
        tx,
      );

      await this.deps.organizationRepository.recordActivity(
        {
          organizationId: invitation.organization_id,
          actorUserId: userId,
          action: "invitation.accepted",
          targetType: "member",
          targetId: userId,
          metadata: { email: userEmail, role: invitation.role },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    const org = await this.deps.organizationRepository.findById(invitation.organization_id);
    const permissions = await this.resolveRolePermissions(
      invitation.organization_id,
      invitation.role,
    );

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: userId,
      sid: sessionId,
      email: userEmail,
      emailVerified,
      role: userRole,
      orgId: invitation.organization_id,
      orgRole: invitation.role,
    });

    return {
      organization: toPublicOrganization(org!),
      role: invitation.role,
      permissions,
      accessToken,
    };
  }

  async rejectInvitation(
    userId: string,
    input: { token?: string; invitationId?: string },
    meta: RequestMeta,
  ): Promise<void> {
    const { invitation, userEmail } = await this.resolveInvitationForAction(userId, input);

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.updateInvitationStatus(
        invitation.id,
        "rejected",
        tx,
      );
      await this.deps.organizationRepository.recordActivity(
        {
          organizationId: invitation.organization_id,
          actorUserId: userId,
          action: "invitation.rejected",
          targetType: "invitation",
          targetId: invitation.id,
          metadata: { email: userEmail },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });
  }

  async updateMemberRole(
    organizationId: string,
    actorUserId: string,
    actorRole: OrgRole,
    memberId: string,
    newRole: ConfigurableOrgRole,
    meta: RequestMeta,
  ): Promise<PublicOrganizationMember> {
    const target = await this.deps.organizationRepository.findMemberById(
      organizationId,
      memberId,
    );
    if (!target) {
      throw new NotFoundError("Organization member not found", "MEMBER_NOT_FOUND");
    }

    if (target.role === "owner") {
      throw new ForbiddenError(
        "Cannot change the organization owner's role. Use ownership transfer instead.",
        "OWNER_ROLE_IMMUTABLE",
      );
    }

    if (actorRole !== "owner" && (target.role === "admin" || newRole === "admin")) {
      throw new ForbiddenError(
        "Only the organization owner can assign or modify admin roles",
        "OWNER_REQUIRED_FOR_ADMIN",
      );
    }

    const previousRole = target.role;
    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.updateMemberRole(
        organizationId,
        memberId,
        newRole,
        tx,
      );

      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "member.role_updated",
          targetType: "member",
          targetId: target.user_id,
          metadata: {
            email: target.user_email,
            previousRole,
            newRole,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    const updated = await this.deps.organizationRepository.findMemberById(
      organizationId,
      memberId,
    );
    return toPublicMember(updated!);
  }

  async removeMember(
    organizationId: string,
    actorUserId: string,
    actorRole: OrgRole,
    memberId: string,
    meta: RequestMeta,
  ): Promise<void> {
    const target = await this.deps.organizationRepository.findMemberById(
      organizationId,
      memberId,
    );
    if (!target) {
      throw new NotFoundError("Organization member not found", "MEMBER_NOT_FOUND");
    }

    if (target.role === "owner") {
      throw new ForbiddenError(
        "Cannot remove the organization owner. Transfer ownership first.",
        "CANNOT_REMOVE_OWNER",
      );
    }

    if (target.user_id === actorUserId) {
      throw new ValidationError("Use the leave organization action to remove yourself");
    }

    if (actorRole !== "owner" && target.role === "admin") {
      throw new ForbiddenError(
        "Only the organization owner can remove an admin",
        "OWNER_REQUIRED_FOR_ADMIN",
      );
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.removeMember(organizationId, memberId, tx);
      await this.deps.sessionRepository.clearActiveOrganizationForOrgUsers(
        organizationId,
        [target.user_id],
        tx,
      );
      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "member.removed",
          targetType: "member",
          targetId: target.user_id,
          metadata: { email: target.user_email, role: target.role },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });
  }

  async leaveOrganization(
    organizationId: string,
    userId: string,
    sessionId: string,
    meta: RequestMeta,
  ): Promise<{ accessToken: string }> {
    const member = await this.deps.organizationRepository.findMember(
      organizationId,
      userId,
    );
    if (!member) {
      throw new NotFoundError("Membership not found", "MEMBER_NOT_FOUND");
    }

    if (member.role === "owner") {
      const ownerCount = await this.deps.organizationRepository.countOwners(organizationId);
      if (ownerCount <= 1) {
        throw new ConflictError(
          "You are the sole owner. Transfer ownership or delete the organization before leaving.",
          "LAST_OWNER_CANNOT_LEAVE",
        );
      }
    }

    const user = await this.deps.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found");
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.removeMember(organizationId, member.id, tx);
      await this.deps.sessionRepository.clearActiveOrganizationForOrgUsers(
        organizationId,
        [userId],
        tx,
      );
      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId: userId,
          action: "member.left",
          targetType: "member",
          targetId: userId,
          metadata: { email: user.email, role: member.role },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    const remaining = await this.deps.organizationRepository.listUserMemberships(userId);
    const nextOrg = remaining[0] ?? null;
    if (nextOrg) {
      await this.deps.sessionRepository.updateActiveOrganization(
        sessionId,
        nextOrg.organization.id,
      );
    }

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: user.id,
      sid: sessionId,
      email: user.email,
      emailVerified: user.email_verified,
      role: user.role ?? "user",
      orgId: nextOrg?.organization.id ?? null,
      orgRole: nextOrg?.membership.role ?? null,
    });

    return { accessToken };
  }

  async transferOwnership(
    organizationId: string,
    actorUserId: string,
    sessionId: string,
    input: { targetMemberId: string; fallbackRole: "admin" | "member" },
    meta: RequestMeta,
  ): Promise<{ accessToken: string }> {
    const actorMember = await this.deps.organizationRepository.findMember(
      organizationId,
      actorUserId,
    );
    if (!actorMember || actorMember.role !== "owner") {
      throw new ForbiddenError(
        "Only the organization owner can transfer ownership",
        "OWNER_REQUIRED",
      );
    }

    const target = await this.deps.organizationRepository.findMemberById(
      organizationId,
      input.targetMemberId,
    );
    if (!target) {
      throw new NotFoundError("Target member not found", "MEMBER_NOT_FOUND");
    }
    if (target.user_id === actorUserId) {
      throw new ValidationError("You are already the owner of this organization");
    }

    const actorUser = await this.deps.userRepository.findById(actorUserId);
    if (!actorUser) {
      throw new NotFoundError("User not found");
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.updateMemberRole(
        organizationId,
        target.id,
        "owner",
        tx,
      );
      await this.deps.organizationRepository.updateMemberRole(
        organizationId,
        actorMember.id,
        input.fallbackRole,
        tx,
      );
      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "owner.transferred",
          targetType: "member",
          targetId: target.user_id,
          metadata: {
            newOwnerEmail: target.user_email,
            previousOwnerFallbackRole: input.fallbackRole,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: actorUser.id,
      sid: sessionId,
      email: actorUser.email,
      emailVerified: actorUser.email_verified,
      role: actorUser.role ?? "user",
      orgId: organizationId,
      orgRole: input.fallbackRole,
    });

    return { accessToken };
  }

  async getPermissionMatrix(organizationId: string): Promise<{
    allPermissions: readonly OrgPermission[];
    roles: Record<OrgRole, OrgPermission[]>;
  }> {
    const configurable =
      await this.deps.organizationRepository.getRolePermissionsMap(organizationId);
    return {
      allPermissions: ALL_ORG_PERMISSIONS,
      roles: {
        owner: [...ALL_ORG_PERMISSIONS],
        admin: configurable.admin,
        member: configurable.member,
        viewer: configurable.viewer,
      },
    };
  }

  async updateRolePermissions(
    organizationId: string,
    actorUserId: string,
    role: ConfigurableOrgRole,
    permissions: OrgPermission[],
    meta: RequestMeta,
  ): Promise<Record<OrgRole, OrgPermission[]>> {
    const ownerOnlyPerms = new Set<OrgPermission>(["org:delete", "org:owner:transfer"]);
    const filteredPermissions = Array.from(
      new Set(permissions.filter((p) => !ownerOnlyPerms.has(p))),
    );

    await this.deps.withTransaction(async (tx) => {
      await this.deps.organizationRepository.upsertRolePermissions(
        organizationId,
        role,
        filteredPermissions,
        tx,
      );
      await this.deps.organizationRepository.recordActivity(
        {
          organizationId,
          actorUserId,
          action: "permissions.updated",
          targetType: "role",
          targetId: role,
          metadata: {
            role,
            permissionsCount: filteredPermissions.length,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    const matrix = await this.getPermissionMatrix(organizationId);
    return matrix.roles;
  }

  async listActivityHistory(
    organizationId: string,
    query: { page: number; limit: number; action?: string; actorId?: string },
  ): Promise<{
    items: PublicOrganizationActivityLog[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const result = await this.deps.organizationRepository.listActivity({
      organizationId,
      page: query.page,
      limit: query.limit,
      action: query.action,
      actorId: query.actorId,
    });

    return {
      items: result.items.map(toPublicActivityLog),
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    };
  }
}
