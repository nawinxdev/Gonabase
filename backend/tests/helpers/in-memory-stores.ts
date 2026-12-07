import crypto from "node:crypto";
import {
  AdminListUsersParams,
  AdminUpdateUserParams,
  AdminUsersStats,
  CreateUserParams,
  IUserRepository,
  UpdateProfileParams,
} from "../../src/repositories/user.repository.js";
import {
  CreateSessionParams,
  ISessionRepository,
} from "../../src/repositories/session.repository.js";
import {
  CreateRefreshTokenParams,
  IRefreshTokenRepository,
} from "../../src/repositories/refresh-token.repository.js";
import {
  CreateVerificationTokenParams,
  IVerificationTokenRepository,
} from "../../src/repositories/verification-token.repository.js";
import {
  CreateOAuthAccountParams,
  CreateOAuthExchangeCodeParams,
  CreateOAuthStateParams,
  IOAuthRepository,
} from "../../src/repositories/oauth.repository.js";
import {
  CreateMfaChallengeParams,
  IMfaRepository,
} from "../../src/repositories/mfa.repository.js";
import {
  CreateTrustedDeviceParams,
  ITrustedDeviceRepository,
} from "../../src/repositories/trusted-device.repository.js";
import {
  FindLoginHistoryParams,
  ILoginHistoryRepository,
  PaginatedLoginHistory,
  RecordLoginHistoryParams,
} from "../../src/repositories/login-history.repository.js";
import { IEmailService, OrgInvitationEmailParams } from "../../src/services/email.service.js";
import {
  AddMemberParams,
  CreateInvitationParams,
  CreateOrganizationParams,
  FindActivityParams,
  IOrganizationRepository,
  PaginatedActivityLogs,
  RecordActivityParams,
  UpdateOrganizationParams,
  UserMembershipRow,
} from "../../src/repositories/organization.repository.js";
import {
  CreateApiKeyParams,
  CreateApplicationParams,
  FindAppAuthEventsParams,
  IApplicationRepository,
  PaginatedAppAuthEvents,
  RecordApiUsageParams,
  RecordAppAuthEventParams,
  UpdateApplicationParams,
} from "../../src/repositories/application.repository.js";
import {
  ApiKeyType,
  ApplicationApiKeyEntity,
  ApplicationAuthEventEntity,
  ApplicationEntity,
  ApplicationUsageAnalytics,
  ConfigurableOrgRole,
  DEFAULT_APPLICATION_SETTINGS,
  DEFAULT_ORG_ROLE_PERMISSIONS,
  LoginHistoryEntity,
  MfaChallengeEntity,
  MfaRecoveryCodeEntity,
  OAuthAccountEntity,
  OAuthExchangeCodeEntity,
  OAuthProvider,
  OAuthStateEntity,
  OrgPermission,
  OrgRole,
  OrganizationActivityLogEntity,
  OrganizationActivityLogWithActor,
  OrganizationEntity,
  OrganizationInvitationEntity,
  OrganizationInvitationStatus,
  OrganizationInvitationWithDetails,
  OrganizationMemberEntity,
  OrganizationMemberWithUser,
  RefreshTokenEntity,
  SessionEntity,
  TrustedDeviceEntity,
  UserEntity,
  VerificationTokenEntity,
  VerificationTokenType,
} from "../../src/types/auth.types.js";

export class InMemoryUserRepository implements IUserRepository {
  private users = new Map<string, UserEntity>();

  async create(params: CreateUserParams): Promise<UserEntity> {
    const lower = params.email.toLowerCase();
    for (const existing of this.users.values()) {
      if (existing.email.toLowerCase() === lower) {
        const err = new Error("duplicate key value violates unique constraint") as Error & {
          code: string;
          constraint: string;
        };
        err.code = "23505";
        err.constraint = "users_email_lower_uidx";
        throw err;
      }
    }

    const now = new Date();
    const verified = params.emailVerified ?? false;
    const user: UserEntity = {
      id: crypto.randomUUID(),
      email: lower,
      name: params.name ?? null,
      password_hash: params.passwordHash,
      email_verified: verified,
      email_verified_at: verified ? now : null,
      mfa_enabled: false,
      mfa_secret_encrypted: null,
      mfa_enabled_at: null,
      mfa_last_totp_step: null,
      role: params.role ?? "user",
      status: "active",
      suspended_at: null,
      suspended_reason: null,
      avatar_url: null,
      bio: null,
      phone: null,
      location: null,
      pending_email: null,
      public_metadata: {},
      private_metadata: {},
      is_developer: params.isDeveloper ?? false,
      developer_company: params.developerCompany ?? null,
      developer_onboarded_at: params.isDeveloper ? now : null,
      created_at: now,
      updated_at: now,
    };
    this.users.set(user.id, user);
    return { ...user };
  }

  async findById(id: string): Promise<UserEntity | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    const lower = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === lower) {
        return { ...user };
      }
    }
    return null;
  }

  async markEmailVerified(userId: string): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.email_verified = true;
    user.email_verified_at = user.email_verified_at ?? new Date();
    user.updated_at = new Date();
    return { ...user };
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.password_hash = passwordHash;
    user.updated_at = new Date();
    return { ...user };
  }

  async setMfaSecret(
    userId: string,
    encryptedSecret: string | null,
  ): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.mfa_secret_encrypted = encryptedSecret;
    user.updated_at = new Date();
    return { ...user };
  }

  async enableMfa(userId: string, lastTotpStep: number): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.mfa_enabled = true;
    user.mfa_enabled_at = user.mfa_enabled_at ?? new Date();
    user.mfa_last_totp_step = lastTotpStep;
    user.updated_at = new Date();
    return { ...user };
  }

  async disableMfa(userId: string): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.mfa_enabled = false;
    user.mfa_secret_encrypted = null;
    user.mfa_enabled_at = null;
    user.mfa_last_totp_step = null;
    user.updated_at = new Date();
    return { ...user };
  }

  async updateLastTotpStep(userId: string, step: number): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    user.mfa_last_totp_step = step;
    user.updated_at = new Date();
  }

  async updateProfile(
    userId: string,
    params: UpdateProfileParams,
  ): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    if (params.name !== undefined) user.name = params.name;
    if (params.bio !== undefined) user.bio = params.bio;
    if (params.phone !== undefined) user.phone = params.phone;
    if (params.location !== undefined) user.location = params.location;
    if (params.publicMetadata !== undefined) {
      user.public_metadata = { ...params.publicMetadata };
    }
    user.updated_at = new Date();
    return { ...user };
  }

  async setAvatarUrl(userId: string, avatarUrl: string | null): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.avatar_url = avatarUrl;
    user.updated_at = new Date();
    return { ...user };
  }

  async setPendingEmail(
    userId: string,
    pendingEmail: string | null,
  ): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.pending_email = pendingEmail ? pendingEmail.toLowerCase() : null;
    user.updated_at = new Date();
    return { ...user };
  }

  async confirmPendingEmail(userId: string): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user || !user.pending_email) return null;
    user.email = user.pending_email.toLowerCase();
    user.pending_email = null;
    user.email_verified = true;
    user.email_verified_at = user.email_verified_at ?? new Date();
    user.updated_at = new Date();
    return { ...user };
  }

  async deleteById(userId: string): Promise<boolean> {
    return this.users.delete(userId);
  }

  async adminListUsers(
    params: AdminListUsersParams,
  ): Promise<{ items: UserEntity[]; total: number; page: number; limit: number }> {
    const q = params.search?.trim().toLowerCase();
    const filtered = Array.from(this.users.values()).filter((u) => {
      if (
        q &&
        !u.email.toLowerCase().includes(q) &&
        !(u.name ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (params.role && u.role !== params.role) return false;
      if (params.status && u.status !== params.status) return false;
      if (params.verified !== undefined && u.email_verified !== params.verified) {
        return false;
      }
      if (params.mfa !== undefined && u.mfa_enabled !== params.mfa) return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (params.sort === "oldest") {
        return a.created_at.getTime() - b.created_at.getTime();
      }
      if (params.sort === "email") {
        return a.email.localeCompare(b.email);
      }
      return b.created_at.getTime() - a.created_at.getTime();
    });

    const offset = (params.page - 1) * params.limit;
    return {
      items: filtered.slice(offset, offset + params.limit).map((u) => ({ ...u })),
      total: filtered.length,
      page: params.page,
      limit: params.limit,
    };
  }

  async adminGetStats(): Promise<AdminUsersStats> {
    const all = Array.from(this.users.values());
    return {
      totalUsers: all.length,
      activeUsers: all.filter((u) => u.status === "active").length,
      suspendedUsers: all.filter((u) => u.status === "suspended").length,
      adminUsers: all.filter((u) => u.role === "admin").length,
      mfaEnabledUsers: all.filter((u) => u.mfa_enabled).length,
    };
  }

  async adminUpdateUser(
    userId: string,
    params: AdminUpdateUserParams,
  ): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    if (params.name !== undefined) user.name = params.name;
    if (params.role !== undefined) user.role = params.role;
    if (params.publicMetadata !== undefined) {
      user.public_metadata = { ...params.publicMetadata };
    }
    if (params.privateMetadata !== undefined) {
      user.private_metadata = { ...params.privateMetadata };
    }
    user.updated_at = new Date();
    return { ...user };
  }

  async adminSuspendUser(userId: string, reason: string): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.status = "suspended";
    user.suspended_at = new Date();
    user.suspended_reason = reason;
    user.updated_at = new Date();
    return { ...user };
  }

  async adminUnsuspendUser(userId: string): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.status = "active";
    user.suspended_at = null;
    user.suspended_reason = null;
    user.updated_at = new Date();
    return { ...user };
  }

  async setDeveloperStatus(
    userId: string,
    isDeveloper: boolean,
    companyName?: string | null,
  ): Promise<UserEntity | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.is_developer = isDeveloper;
    if (companyName !== undefined && companyName !== null) {
      user.developer_company = companyName;
    }
    user.developer_onboarded_at = isDeveloper
      ? user.developer_onboarded_at ?? new Date()
      : null;
    user.updated_at = new Date();
    return { ...user };
  }
}

export class InMemorySessionRepository implements ISessionRepository {
  private sessions = new Map<string, SessionEntity>();

  async create(params: CreateSessionParams): Promise<SessionEntity> {
    const now = new Date();
    const session: SessionEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
      auth_method: params.authMethod ?? "password",
      device_name: params.deviceName ?? null,
      browser: params.browser ?? null,
      os: params.os ?? null,
      device_type: params.deviceType ?? null,
      trusted_device_id: params.trustedDeviceId ?? null,
      active_organization_id: params.activeOrganizationId ?? null,
      expires_at: params.expiresAt,
      revoked_at: null,
      last_used_at: now,
      created_at: now,
    };
    this.sessions.set(session.id, session);
    return { ...session };
  }

  async findById(id: string): Promise<SessionEntity | null> {
    const session = this.sessions.get(id);
    return session ? { ...session } : null;
  }

  async findActiveById(id: string): Promise<SessionEntity | null> {
    const session = this.sessions.get(id);
    if (!session || session.revoked_at !== null || session.expires_at.getTime() <= Date.now()) {
      return null;
    }
    return { ...session };
  }

  async findActiveByUserId(userId: string): Promise<SessionEntity[]> {
    const now = Date.now();
    return Array.from(this.sessions.values())
      .filter(
        (s) => s.user_id === userId && s.revoked_at === null && s.expires_at.getTime() > now,
      )
      .sort((a, b) => b.last_used_at.getTime() - a.last_used_at.getTime())
      .map((s) => ({ ...s }));
  }

  async touchLastUsed(id: string, expiresAt?: Date): Promise<void> {
    const session = this.sessions.get(id);
    if (!session) return;
    session.last_used_at = new Date();
    if (expiresAt) {
      session.expires_at = expiresAt;
    }
  }

  async revokeById(id: string): Promise<boolean> {
    const session = this.sessions.get(id);
    if (!session || session.revoked_at !== null) return false;
    session.revoked_at = new Date();
    return true;
  }

  async revokeOtherSessions(userId: string, keepSessionId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const session of this.sessions.values()) {
      if (
        session.user_id === userId &&
        session.id !== keepSessionId &&
        session.revoked_at === null
      ) {
        session.revoked_at = now;
        count++;
      }
    }
    return count;
  }

  async revokeAllForUser(userId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const session of this.sessions.values()) {
      if (session.user_id === userId && session.revoked_at === null) {
        session.revoked_at = now;
        count++;
      }
    }
    return count;
  }

  async updateActiveOrganization(
    sessionId: string,
    organizationId: string | null,
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.active_organization_id = organizationId;
    }
  }

  async clearActiveOrganizationForOrgUsers(
    organizationId: string,
    userIds?: string[],
  ): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.active_organization_id !== organizationId) continue;
      if (userIds && userIds.length > 0 && !userIds.includes(session.user_id)) continue;
      session.active_organization_id = null;
    }
  }
}

export class InMemoryRefreshTokenRepository implements IRefreshTokenRepository {
  private tokens = new Map<string, RefreshTokenEntity>();

  async create(params: CreateRefreshTokenParams): Promise<RefreshTokenEntity> {
    const record: RefreshTokenEntity = {
      id: crypto.randomUUID(),
      session_id: params.sessionId,
      user_id: params.userId,
      token_hash: params.tokenHash,
      replaced_by_token_id: null,
      expires_at: params.expiresAt,
      revoked_at: null,
      created_at: new Date(),
    };
    this.tokens.set(record.id, record);
    return { ...record };
  }

  async findByTokenHash(tokenHash: string): Promise<RefreshTokenEntity | null> {
    for (const token of this.tokens.values()) {
      if (token.token_hash === tokenHash) {
        return { ...token };
      }
    }
    return null;
  }

  async findByTokenHashForUpdate(tokenHash: string): Promise<RefreshTokenEntity | null> {
    return this.findByTokenHash(tokenHash);
  }

  async markRotated(tokenId: string, replacedByTokenId: string): Promise<void> {
    const token = this.tokens.get(tokenId);
    if (!token) return;
    token.revoked_at = new Date();
    token.replaced_by_token_id = replacedByTokenId;
  }

  async revokeAllForSession(sessionId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const token of this.tokens.values()) {
      if (token.session_id === sessionId && token.revoked_at === null) {
        token.revoked_at = now;
        count++;
      }
    }
    return count;
  }

  async revokeAllForUser(userId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const token of this.tokens.values()) {
      if (token.user_id === userId && token.revoked_at === null) {
        token.revoked_at = now;
        count++;
      }
    }
    return count;
  }

  async updateActiveOrganization(
    sessionId: string,
    organizationId: string | null,
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.active_organization_id = organizationId;
    }
  }

  async clearActiveOrganizationForOrgUsers(
    organizationId: string,
    userIds?: string[],
  ): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.active_organization_id !== organizationId) continue;
      if (userIds && userIds.length > 0 && !userIds.includes(session.user_id)) continue;
      session.active_organization_id = null;
    }
  }
}

export class InMemoryVerificationTokenRepository
  implements IVerificationTokenRepository
{
  private tokens = new Map<string, VerificationTokenEntity>();

  async create(
    params: CreateVerificationTokenParams,
  ): Promise<VerificationTokenEntity> {
    const record: VerificationTokenEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      token_type: params.tokenType,
      token_hash: params.tokenHash,
      attempts: 0,
      max_attempts: params.maxAttempts ?? 5,
      expires_at: params.expiresAt,
      used_at: null,
      created_at: new Date(),
    };
    this.tokens.set(record.id, record);
    return { ...record };
  }

  async findValidByHash(
    tokenHash: string,
    tokenType: VerificationTokenType,
  ): Promise<VerificationTokenEntity | null> {
    const now = Date.now();
    for (const token of this.tokens.values()) {
      if (
        token.token_hash === tokenHash &&
        token.token_type === tokenType &&
        token.used_at === null &&
        token.expires_at.getTime() > now
      ) {
        return { ...token };
      }
    }
    return null;
  }

  async findValidByHashForUpdate(
    tokenHash: string,
    tokenType: VerificationTokenType,
  ): Promise<VerificationTokenEntity | null> {
    return this.findValidByHash(tokenHash, tokenType);
  }

  async findLatestActiveForUserForUpdate(
    userId: string,
    tokenType: VerificationTokenType,
  ): Promise<VerificationTokenEntity | null> {
    const now = Date.now();
    const matches = Array.from(this.tokens.values())
      .filter(
        (t) =>
          t.user_id === userId &&
          t.token_type === tokenType &&
          t.used_at === null &&
          t.expires_at.getTime() > now,
      )
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
    return matches[0] ? { ...matches[0] } : null;
  }

  async incrementAttempts(id: string): Promise<VerificationTokenEntity | null> {
    const token = this.tokens.get(id);
    if (!token) return null;
    token.attempts += 1;
    if (token.attempts >= token.max_attempts) {
      token.used_at = new Date();
    }
    return { ...token };
  }

  async markUsed(id: string): Promise<void> {
    const token = this.tokens.get(id);
    if (token) {
      token.used_at = new Date();
    }
  }

  async invalidateAllForUser(
    userId: string,
    tokenType: VerificationTokenType,
  ): Promise<void> {
    const now = new Date();
    for (const token of this.tokens.values()) {
      if (
        token.user_id === userId &&
        token.token_type === tokenType &&
        token.used_at === null
      ) {
        token.used_at = now;
      }
    }
  }
}

export class InMemoryOAuthRepository implements IOAuthRepository {
  private accounts = new Map<string, OAuthAccountEntity>();
  private states = new Map<string, OAuthStateEntity>();
  private exchangeCodes = new Map<string, OAuthExchangeCodeEntity>();

  async findAccountByProviderId(
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<OAuthAccountEntity | null> {
    for (const acc of this.accounts.values()) {
      if (acc.provider === provider && acc.provider_account_id === providerAccountId) {
        return { ...acc };
      }
    }
    return null;
  }

  async findAccountsByUserId(userId: string): Promise<OAuthAccountEntity[]> {
    return Array.from(this.accounts.values())
      .filter((a) => a.user_id === userId)
      .map((a) => ({ ...a }));
  }

  async linkAccount(params: CreateOAuthAccountParams): Promise<OAuthAccountEntity> {
    const now = new Date();
    const record: OAuthAccountEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      provider: params.provider,
      provider_account_id: params.providerAccountId,
      provider_email: params.providerEmail,
      created_at: now,
      updated_at: now,
    };
    this.accounts.set(record.id, record);
    return { ...record };
  }

  async unlinkAccount(userId: string, provider: OAuthProvider): Promise<boolean> {
    for (const [id, acc] of this.accounts.entries()) {
      if (acc.user_id === userId && acc.provider === provider) {
        this.accounts.delete(id);
        return true;
      }
    }
    return false;
  }

  async createState(params: CreateOAuthStateParams): Promise<OAuthStateEntity> {
    const record: OAuthStateEntity = {
      id: crypto.randomUUID(),
      provider: params.provider,
      state_hash: params.stateHash,
      code_verifier: params.codeVerifier,
      nonce: params.nonce,
      intent: params.intent,
      linking_user_id: params.linkingUserId,
      expires_at: params.expiresAt,
      used_at: null,
      created_at: new Date(),
    };
    this.states.set(record.id, record);
    return { ...record };
  }

  async consumeStateForUpdate(
    stateHash: string,
    provider: OAuthProvider,
  ): Promise<OAuthStateEntity | null> {
    const now = Date.now();
    for (const state of this.states.values()) {
      if (
        state.state_hash === stateHash &&
        state.provider === provider &&
        state.used_at === null &&
        state.expires_at.getTime() > now
      ) {
        state.used_at = new Date();
        return { ...state };
      }
    }
    return null;
  }

  async createExchangeCode(
    params: CreateOAuthExchangeCodeParams,
  ): Promise<OAuthExchangeCodeEntity> {
    const record: OAuthExchangeCodeEntity = {
      id: crypto.randomUUID(),
      code_hash: params.codeHash,
      user_id: params.userId,
      provider: params.provider,
      intent: params.intent,
      expires_at: params.expiresAt,
      used_at: null,
      created_at: new Date(),
    };
    this.exchangeCodes.set(record.id, record);
    return { ...record };
  }

  async consumeExchangeCodeForUpdate(
    codeHash: string,
  ): Promise<OAuthExchangeCodeEntity | null> {
    const now = Date.now();
    for (const code of this.exchangeCodes.values()) {
      if (
        code.code_hash === codeHash &&
        code.used_at === null &&
        code.expires_at.getTime() > now
      ) {
        code.used_at = new Date();
        return { ...code };
      }
    }
    return null;
  }
}

export class InMemoryMfaRepository implements IMfaRepository {
  private challenges = new Map<string, MfaChallengeEntity>();
  private recoveryCodes = new Map<string, MfaRecoveryCodeEntity>();

  async createChallenge(params: CreateMfaChallengeParams): Promise<MfaChallengeEntity> {
    const record: MfaChallengeEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      challenge_hash: params.challengeHash,
      auth_method: params.authMethod,
      attempts: 0,
      max_attempts: params.maxAttempts ?? 5,
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
      expires_at: params.expiresAt,
      consumed_at: null,
      created_at: new Date(),
    };
    this.challenges.set(record.id, record);
    return { ...record };
  }

  async findValidChallengeForUpdate(
    challengeHash: string,
  ): Promise<MfaChallengeEntity | null> {
    const now = Date.now();
    for (const ch of this.challenges.values()) {
      if (
        ch.challenge_hash === challengeHash &&
        ch.consumed_at === null &&
        ch.expires_at.getTime() > now
      ) {
        return { ...ch };
      }
    }
    return null;
  }

  async incrementChallengeAttempts(id: string): Promise<MfaChallengeEntity | null> {
    const ch = this.challenges.get(id);
    if (!ch) return null;
    ch.attempts += 1;
    if (ch.attempts >= ch.max_attempts) {
      ch.consumed_at = new Date();
    }
    return { ...ch };
  }

  async markChallengeConsumed(id: string): Promise<void> {
    const ch = this.challenges.get(id);
    if (ch) {
      ch.consumed_at = new Date();
    }
  }

  async replaceRecoveryCodes(userId: string, codeHashes: string[]): Promise<void> {
    for (const [id, rc] of this.recoveryCodes.entries()) {
      if (rc.user_id === userId) {
        this.recoveryCodes.delete(id);
      }
    }
    for (const hash of codeHashes) {
      const record: MfaRecoveryCodeEntity = {
        id: crypto.randomUUID(),
        user_id: userId,
        code_hash: hash,
        used_at: null,
        created_at: new Date(),
      };
      this.recoveryCodes.set(record.id, record);
    }
  }

  async findActiveRecoveryCodesForUserForUpdate(
    userId: string,
  ): Promise<MfaRecoveryCodeEntity[]> {
    return Array.from(this.recoveryCodes.values())
      .filter((rc) => rc.user_id === userId && rc.used_at === null)
      .map((rc) => ({ ...rc }));
  }

  async markRecoveryCodeUsed(id: string): Promise<void> {
    const rc = this.recoveryCodes.get(id);
    if (rc && rc.used_at === null) {
      rc.used_at = new Date();
    }
  }

  async countRemainingRecoveryCodes(userId: string): Promise<number> {
    return Array.from(this.recoveryCodes.values()).filter(
      (rc) => rc.user_id === userId && rc.used_at === null,
    ).length;
  }

  async deleteAllRecoveryCodesForUser(userId: string): Promise<void> {
    for (const [id, rc] of this.recoveryCodes.entries()) {
      if (rc.user_id === userId) {
        this.recoveryCodes.delete(id);
      }
    }
  }
}

export class InMemoryTrustedDeviceRepository implements ITrustedDeviceRepository {
  private devices = new Map<string, TrustedDeviceEntity>();

  async create(params: CreateTrustedDeviceParams): Promise<TrustedDeviceEntity> {
    const now = new Date();
    const record: TrustedDeviceEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      token_hash: params.tokenHash,
      device_name: params.deviceName,
      browser: params.browser,
      os: params.os,
      device_type: params.deviceType,
      ip_address: params.ipAddress,
      last_used_at: now,
      expires_at: params.expiresAt,
      revoked_at: null,
      created_at: now,
    };
    this.devices.set(record.id, record);
    return { ...record };
  }

  async findValidByTokenHash(
    userId: string,
    tokenHash: string,
  ): Promise<TrustedDeviceEntity | null> {
    const now = Date.now();
    for (const d of this.devices.values()) {
      if (
        d.user_id === userId &&
        d.token_hash === tokenHash &&
        d.revoked_at === null &&
        d.expires_at.getTime() > now
      ) {
        return { ...d };
      }
    }
    return null;
  }

  async listActiveByUserId(userId: string): Promise<TrustedDeviceEntity[]> {
    const now = Date.now();
    return Array.from(this.devices.values())
      .filter(
        (d) => d.user_id === userId && d.revoked_at === null && d.expires_at.getTime() > now,
      )
      .sort((a, b) => b.last_used_at.getTime() - a.last_used_at.getTime())
      .map((d) => ({ ...d }));
  }

  async renameById(
    id: string,
    userId: string,
    deviceName: string,
  ): Promise<TrustedDeviceEntity | null> {
    const d = this.devices.get(id);
    if (!d || d.user_id !== userId || d.revoked_at !== null) return null;
    d.device_name = deviceName;
    return { ...d };
  }

  async touchLastUsed(id: string, ipAddress: string | null): Promise<void> {
    const d = this.devices.get(id);
    if (!d) return;
    d.last_used_at = new Date();
    if (ipAddress) d.ip_address = ipAddress;
  }

  async revokeById(id: string, userId: string): Promise<boolean> {
    const d = this.devices.get(id);
    if (!d || d.user_id !== userId || d.revoked_at !== null) return false;
    d.revoked_at = new Date();
    return true;
  }

  async revokeAllForUser(userId: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const d of this.devices.values()) {
      if (d.user_id === userId && d.revoked_at === null) {
        d.revoked_at = now;
        count++;
      }
    }
    return count;
  }

  async updateActiveOrganization(
    sessionId: string,
    organizationId: string | null,
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.active_organization_id = organizationId;
    }
  }

  async clearActiveOrganizationForOrgUsers(
    organizationId: string,
    userIds?: string[],
  ): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.active_organization_id !== organizationId) continue;
      if (userIds && userIds.length > 0 && !userIds.includes(session.user_id)) continue;
      session.active_organization_id = null;
    }
  }
}

export class InMemoryLoginHistoryRepository implements ILoginHistoryRepository {
  private entries: LoginHistoryEntity[] = [];

  async record(params: RecordLoginHistoryParams): Promise<LoginHistoryEntity> {
    const entry: LoginHistoryEntity = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      email_attempted: params.emailAttempted ?? null,
      event_type: params.eventType,
      auth_method: params.authMethod,
      status: params.status,
      failure_reason: params.failureReason ?? null,
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
      browser: params.browser ?? null,
      os: params.os ?? null,
      device_type: params.deviceType ?? null,
      session_id: params.sessionId ?? null,
      created_at: new Date(),
    };
    this.entries.push(entry);
    return { ...entry };
  }

  async findPaginatedByUserId(
    params: FindLoginHistoryParams,
  ): Promise<PaginatedLoginHistory> {
    const filtered = this.entries
      .filter((e) => {
        if (e.user_id !== params.userId) return false;
        if (params.status && e.status !== params.status) return false;
        if (params.authMethod && e.auth_method !== params.authMethod) return false;
        return true;
      })
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());

    const offset = (params.page - 1) * params.limit;
    return {
      items: filtered.slice(offset, offset + params.limit).map((e) => ({ ...e })),
      total: filtered.length,
      page: params.page,
      limit: params.limit,
    };
  }
}

export class MockEmailService implements IEmailService {
  public verificationEmails: Array<{ email: string; token: string }> = [];
  public passwordResetEmails: Array<{ email: string; token: string }> = [];
  public otpEmails: Array<{ email: string; code: string }> = [];
  public magicLinkEmails: Array<{ email: string; token: string }> = [];
  public emailChangeEmails: Array<{ email: string; token: string }> = [];
  public orgInvitationEmails: Array<OrgInvitationEmailParams> = [];

  async sendVerificationEmail(email: string, rawToken: string): Promise<void> {
    this.verificationEmails.push({ email, token: rawToken });
  }

  async sendPasswordResetEmail(email: string, rawToken: string): Promise<void> {
    this.passwordResetEmails.push({ email, token: rawToken });
  }

  async sendOtpEmail(email: string, code: string): Promise<void> {
    this.otpEmails.push({ email, code });
  }

  async sendMagicLinkEmail(email: string, rawToken: string): Promise<void> {
    this.magicLinkEmails.push({ email, token: rawToken });
  }

  async sendEmailChangeVerification(email: string, rawToken: string): Promise<void> {
    this.emailChangeEmails.push({ email, token: rawToken });
  }

  async sendOrganizationInvitationEmail(params: OrgInvitationEmailParams): Promise<void> {
    this.orgInvitationEmails.push(params);
  }
}

export class InMemoryOrganizationRepository implements IOrganizationRepository {
  private orgs = new Map<string, OrganizationEntity>();
  private members = new Map<string, OrganizationMemberEntity>();
  private rolePerms = new Map<string, Record<ConfigurableOrgRole, OrgPermission[]>>();
  private invitations = new Map<string, OrganizationInvitationEntity>();
  private activities: OrganizationActivityLogEntity[] = [];

  constructor(private readonly userRepo: InMemoryUserRepository) {}

  async create(params: CreateOrganizationParams): Promise<OrganizationEntity> {
    const now = new Date();
    const org: OrganizationEntity = {
      id: crypto.randomUUID(),
      name: params.name,
      slug: params.slug.toLowerCase(),
      logo_url: params.logoUrl ?? null,
      metadata: params.metadata ? { ...params.metadata } : {},
      created_by: params.createdBy,
      created_at: now,
      updated_at: now,
    };
    this.orgs.set(org.id, org);
    return { ...org };
  }

  async findById(id: string): Promise<OrganizationEntity | null> {
    const org = this.orgs.get(id);
    return org ? { ...org } : null;
  }

  async findBySlug(slug: string): Promise<OrganizationEntity | null> {
    const lower = slug.toLowerCase();
    for (const org of this.orgs.values()) {
      if (org.slug.toLowerCase() === lower) return { ...org };
    }
    return null;
  }

  async update(
    id: string,
    params: UpdateOrganizationParams,
  ): Promise<OrganizationEntity | null> {
    const org = this.orgs.get(id);
    if (!org) return null;
    if (params.name !== undefined) org.name = params.name;
    if (params.slug !== undefined) org.slug = params.slug.toLowerCase();
    if (params.logoUrl !== undefined) org.logo_url = params.logoUrl;
    if (params.metadata !== undefined) org.metadata = { ...params.metadata };
    org.updated_at = new Date();
    return { ...org };
  }

  async deleteById(id: string): Promise<boolean> {
    const existed = this.orgs.delete(id);
    for (const [k, m] of this.members) {
      if (m.organization_id === id) this.members.delete(k);
    }
    for (const [k, inv] of this.invitations) {
      if (inv.organization_id === id) this.invitations.delete(k);
    }
    this.rolePerms.delete(id);
    return existed;
  }

  async addMember(params: AddMemberParams): Promise<OrganizationMemberEntity> {
    const now = new Date();
    const member: OrganizationMemberEntity = {
      id: crypto.randomUUID(),
      organization_id: params.organizationId,
      user_id: params.userId,
      role: params.role,
      invited_by: params.invitedBy ?? null,
      joined_at: now,
      updated_at: now,
    };
    this.members.set(member.id, member);
    return { ...member };
  }

  async findMember(
    organizationId: string,
    userId: string,
  ): Promise<OrganizationMemberEntity | null> {
    for (const m of this.members.values()) {
      if (m.organization_id === organizationId && m.user_id === userId) {
        return { ...m };
      }
    }
    return null;
  }

  async findMemberById(
    organizationId: string,
    memberId: string,
  ): Promise<OrganizationMemberWithUser | null> {
    const m = this.members.get(memberId);
    if (!m || m.organization_id !== organizationId) return null;
    const u = await this.userRepo.findById(m.user_id);
    if (!u) return null;
    return {
      ...m,
      user_email: u.email,
      user_name: u.name,
      user_avatar_url: u.avatar_url,
      user_status: u.status,
    };
  }

  async listMembers(organizationId: string): Promise<OrganizationMemberWithUser[]> {
    const out: OrganizationMemberWithUser[] = [];
    for (const m of this.members.values()) {
      if (m.organization_id !== organizationId) continue;
      const u = await this.userRepo.findById(m.user_id);
      if (!u) continue;
      out.push({
        ...m,
        user_email: u.email,
        user_name: u.name,
        user_avatar_url: u.avatar_url,
        user_status: u.status,
      });
    }
    return out;
  }

  async listUserMemberships(userId: string): Promise<UserMembershipRow[]> {
    const out: UserMembershipRow[] = [];
    for (const m of this.members.values()) {
      if (m.user_id !== userId) continue;
      const org = this.orgs.get(m.organization_id);
      if (!org) continue;
      const memberCount = Array.from(this.members.values()).filter(
        (x) => x.organization_id === org.id,
      ).length;
      out.push({
        organization: { ...org },
        membership: { ...m },
        memberCount,
      });
    }
    return out;
  }

  async countOwners(organizationId: string): Promise<number> {
    return Array.from(this.members.values()).filter(
      (m) => m.organization_id === organizationId && m.role === "owner",
    ).length;
  }

  async updateMemberRole(
    organizationId: string,
    memberId: string,
    role: OrgRole,
  ): Promise<OrganizationMemberEntity | null> {
    const m = this.members.get(memberId);
    if (!m || m.organization_id !== organizationId) return null;
    m.role = role;
    m.updated_at = new Date();
    return { ...m };
  }

  async removeMember(organizationId: string, memberId: string): Promise<boolean> {
    const m = this.members.get(memberId);
    if (!m || m.organization_id !== organizationId) return false;
    return this.members.delete(memberId);
  }

  async seedDefaultRolePermissions(organizationId: string): Promise<void> {
    this.rolePerms.set(organizationId, {
      admin: [...DEFAULT_ORG_ROLE_PERMISSIONS.admin],
      member: [...DEFAULT_ORG_ROLE_PERMISSIONS.member],
      viewer: [...DEFAULT_ORG_ROLE_PERMISSIONS.viewer],
    });
  }

  async getRolePermissionsMap(
    organizationId: string,
  ): Promise<Record<ConfigurableOrgRole, OrgPermission[]>> {
    const existing = this.rolePerms.get(organizationId);
    if (!existing) {
      return {
        admin: [...DEFAULT_ORG_ROLE_PERMISSIONS.admin],
        member: [...DEFAULT_ORG_ROLE_PERMISSIONS.member],
        viewer: [...DEFAULT_ORG_ROLE_PERMISSIONS.viewer],
      };
    }
    return {
      admin: [...existing.admin],
      member: [...existing.member],
      viewer: [...existing.viewer],
    };
  }

  async upsertRolePermissions(
    organizationId: string,
    role: ConfigurableOrgRole,
    permissions: OrgPermission[],
  ): Promise<void> {
    const map = await this.getRolePermissionsMap(organizationId);
    map[role] = [...permissions];
    this.rolePerms.set(organizationId, map);
  }

  async createInvitation(
    params: CreateInvitationParams,
  ): Promise<OrganizationInvitationEntity> {
    const inv: OrganizationInvitationEntity = {
      id: crypto.randomUUID(),
      organization_id: params.organizationId,
      email: params.email.toLowerCase(),
      role: params.role,
      token_hash: params.tokenHash,
      status: "pending",
      invited_by: params.invitedBy,
      expires_at: params.expiresAt,
      responded_at: null,
      created_at: new Date(),
    };
    this.invitations.set(inv.id, inv);
    return { ...inv };
  }

  private async enrichInvitation(
    inv: OrganizationInvitationEntity,
  ): Promise<OrganizationInvitationWithDetails | null> {
    const org = this.orgs.get(inv.organization_id);
    if (!org) return null;
    const inviter = inv.invited_by ? await this.userRepo.findById(inv.invited_by) : null;
    return {
      ...inv,
      organization_name: org.name,
      organization_slug: org.slug,
      organization_logo_url: org.logo_url,
      inviter_name: inviter?.name ?? null,
      inviter_email: inviter?.email ?? null,
    };
  }

  async findInvitationByTokenHash(
    tokenHash: string,
  ): Promise<OrganizationInvitationWithDetails | null> {
    for (const inv of this.invitations.values()) {
      if (inv.token_hash === tokenHash) return this.enrichInvitation(inv);
    }
    return null;
  }

  async findInvitationById(id: string): Promise<OrganizationInvitationWithDetails | null> {
    const inv = this.invitations.get(id);
    return inv ? this.enrichInvitation(inv) : null;
  }

  async findPendingInvitationByOrgAndEmail(
    organizationId: string,
    email: string,
  ): Promise<OrganizationInvitationEntity | null> {
    const lower = email.toLowerCase();
    for (const inv of this.invitations.values()) {
      if (
        inv.organization_id === organizationId &&
        inv.email.toLowerCase() === lower &&
        inv.status === "pending"
      ) {
        return { ...inv };
      }
    }
    return null;
  }

  async listOrganizationInvitations(
    organizationId: string,
  ): Promise<OrganizationInvitationWithDetails[]> {
    const out: OrganizationInvitationWithDetails[] = [];
    for (const inv of this.invitations.values()) {
      if (inv.organization_id !== organizationId) continue;
      const enriched = await this.enrichInvitation(inv);
      if (enriched) out.push(enriched);
    }
    return out.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
  }

  async listPendingInvitationsForEmail(
    email: string,
  ): Promise<OrganizationInvitationWithDetails[]> {
    const lower = email.toLowerCase();
    const now = Date.now();
    const out: OrganizationInvitationWithDetails[] = [];
    for (const inv of this.invitations.values()) {
      if (
        inv.email.toLowerCase() === lower &&
        inv.status === "pending" &&
        inv.expires_at.getTime() > now
      ) {
        const enriched = await this.enrichInvitation(inv);
        if (enriched) out.push(enriched);
      }
    }
    return out.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
  }

  async updateInvitationStatus(
    id: string,
    status: OrganizationInvitationStatus,
  ): Promise<OrganizationInvitationEntity | null> {
    const inv = this.invitations.get(id);
    if (!inv) return null;
    inv.status = status;
    inv.responded_at = new Date();
    return { ...inv };
  }

  async refreshInvitationToken(
    id: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<OrganizationInvitationEntity | null> {
    const inv = this.invitations.get(id);
    if (!inv || inv.status !== "pending") return null;
    inv.token_hash = tokenHash;
    inv.expires_at = expiresAt;
    return { ...inv };
  }

  async recordActivity(params: RecordActivityParams): Promise<OrganizationActivityLogEntity> {
    const entry: OrganizationActivityLogEntity = {
      id: crypto.randomUUID(),
      organization_id: params.organizationId,
      actor_user_id: params.actorUserId,
      action: params.action,
      target_type: params.targetType ?? null,
      target_id: params.targetId ?? null,
      metadata: params.metadata ? { ...params.metadata } : {},
      ip_address: params.ipAddress ?? null,
      user_agent: params.userAgent ?? null,
      created_at: new Date(),
    };
    this.activities.push(entry);
    return { ...entry };
  }

  async listActivity(params: FindActivityParams): Promise<PaginatedActivityLogs> {
    const filtered = this.activities
      .filter((a) => {
        if (a.organization_id !== params.organizationId) return false;
        if (params.action && a.action !== params.action) return false;
        if (params.actorId && a.actor_user_id !== params.actorId) return false;
        return true;
      })
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());

    const offset = (params.page - 1) * params.limit;
    const slice = filtered.slice(offset, offset + params.limit);
    const items: OrganizationActivityLogWithActor[] = [];
    for (const log of slice) {
      const actor = log.actor_user_id
        ? await this.userRepo.findById(log.actor_user_id)
        : null;
      items.push({
        ...log,
        actor_email: actor?.email ?? null,
        actor_name: actor?.name ?? null,
      });
    }

    return {
      items,
      total: filtered.length,
      page: params.page,
      limit: params.limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / params.limit)),
    };
  }
}

export class InMemoryApplicationRepository implements IApplicationRepository {
  private apps = new Map<string, ApplicationEntity>();
  private keys = new Map<string, ApplicationApiKeyEntity>();
  private usage: Array<
    RecordApiUsageParams & { id: string; created_at: Date }
  > = [];
  private events: ApplicationAuthEventEntity[] = [];

  async create(params: CreateApplicationParams): Promise<ApplicationEntity> {
    const now = new Date();
    const app: ApplicationEntity = {
      id: crypto.randomUUID(),
      owner_user_id: params.ownerUserId,
      organization_id: params.organizationId ?? null,
      name: params.name,
      slug: params.slug.toLowerCase(),
      environment: params.environment,
      description: params.description ?? null,
      allowed_domains: [],
      redirect_urls: [],
      settings: params.settings ?? { ...DEFAULT_APPLICATION_SETTINGS },
      created_at: now,
      updated_at: now,
    };
    this.apps.set(app.id, app);
    return { ...app };
  }

  async findById(id: string): Promise<ApplicationEntity | null> {
    const app = this.apps.get(id);
    return app ? { ...app } : null;
  }

  async findByOwnerAndSlug(
    ownerUserId: string,
    slug: string,
  ): Promise<ApplicationEntity | null> {
    const lower = slug.toLowerCase();
    for (const app of this.apps.values()) {
      if (app.owner_user_id === ownerUserId && app.slug.toLowerCase() === lower) {
        return { ...app };
      }
    }
    return null;
  }

  async listByOwner(ownerUserId: string): Promise<ApplicationEntity[]> {
    return Array.from(this.apps.values())
      .filter((a) => a.owner_user_id === ownerUserId)
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
      .map((a) => ({ ...a }));
  }

  async update(
    id: string,
    params: UpdateApplicationParams,
  ): Promise<ApplicationEntity | null> {
    const app = this.apps.get(id);
    if (!app) return null;
    if (params.name !== undefined) app.name = params.name;
    if (params.description !== undefined) app.description = params.description;
    if (params.environment !== undefined) app.environment = params.environment;
    if (params.settings !== undefined) app.settings = { ...params.settings };
    if (params.allowedDomains !== undefined) app.allowed_domains = [...params.allowedDomains];
    if (params.redirectUrls !== undefined) app.redirect_urls = [...params.redirectUrls];
    app.updated_at = new Date();
    return { ...app };
  }

  async deleteById(id: string): Promise<boolean> {
    const existed = this.apps.delete(id);
    for (const [k, key] of this.keys) {
      if (key.application_id === id) this.keys.delete(k);
    }
    return existed;
  }

  async createApiKey(params: CreateApiKeyParams): Promise<ApplicationApiKeyEntity> {
    const key: ApplicationApiKeyEntity = {
      id: crypto.randomUUID(),
      application_id: params.applicationId,
      created_by: params.createdBy,
      name: params.name,
      key_type: params.keyType,
      key_prefix: params.keyPrefix,
      key_hash: params.keyHash,
      publishable_key: params.publishableKey ?? null,
      scopes: [...params.scopes],
      last_used_at: null,
      expires_at: params.expiresAt ?? null,
      revoked_at: null,
      created_at: new Date(),
    };
    this.keys.set(key.id, key);
    return { ...key };
  }

  async findApiKeyById(
    applicationId: string,
    keyId: string,
  ): Promise<ApplicationApiKeyEntity | null> {
    const key = this.keys.get(keyId);
    if (!key || key.application_id !== applicationId) return null;
    return { ...key };
  }

  async findApiKeyByHash(keyHash: string): Promise<ApplicationApiKeyEntity | null> {
    for (const key of this.keys.values()) {
      if (key.key_hash === keyHash) return { ...key };
    }
    return null;
  }

  async findApiKeyByPublishableValue(
    publishableKey: string,
  ): Promise<ApplicationApiKeyEntity | null> {
    for (const key of this.keys.values()) {
      if (key.publishable_key === publishableKey) return { ...key };
    }
    return null;
  }

  async listApiKeys(applicationId: string): Promise<ApplicationApiKeyEntity[]> {
    return Array.from(this.keys.values())
      .filter((k) => k.application_id === applicationId)
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
      .map((k) => ({ ...k }));
  }

  async revokeApiKey(
    applicationId: string,
    keyId: string,
  ): Promise<ApplicationApiKeyEntity | null> {
    const key = this.keys.get(keyId);
    if (!key || key.application_id !== applicationId) return null;
    key.revoked_at = key.revoked_at ?? new Date();
    return { ...key };
  }

  async touchApiKeyLastUsed(keyId: string): Promise<void> {
    const key = this.keys.get(keyId);
    if (key) key.last_used_at = new Date();
  }

  async recordUsage(params: RecordApiUsageParams): Promise<void> {
    this.usage.push({
      ...params,
      id: crypto.randomUUID(),
      created_at: new Date(),
    });
  }

  async getUsageAnalytics(
    applicationId: string,
    range: "24h" | "7d" | "30d",
  ): Promise<ApplicationUsageAnalytics> {
    const hours = range === "24h" ? 24 : range === "7d" ? 24 * 7 : 24 * 30;
    const cutoff = Date.now() - hours * 60 * 60 * 1000;
    const rows = this.usage.filter(
      (u) => u.applicationId === applicationId && u.created_at.getTime() >= cutoff,
    );

    const totalRequests = rows.length;
    const successCount = rows.filter((r) => r.statusCode < 400).length;
    const clientErrorCount = rows.filter(
      (r) => r.statusCode >= 400 && r.statusCode < 500,
    ).length;
    const serverErrorCount = rows.filter((r) => r.statusCode >= 500).length;
    const latencies = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
    const avgLatencyMs =
      totalRequests > 0
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / totalRequests)
        : 0;
    const p95LatencyMs =
      totalRequests > 0
        ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))]!
        : 0;

    const endpointMap = new Map<
      string,
      { endpoint: string; method: string; count: number; totalLatency: number }
    >();
    for (const r of rows) {
      const k = `${r.method}:${r.endpoint}`;
      const prev = endpointMap.get(k) ?? {
        endpoint: r.endpoint,
        method: r.method,
        count: 0,
        totalLatency: 0,
      };
      prev.count++;
      prev.totalLatency += r.latencyMs;
      endpointMap.set(k, prev);
    }

    return {
      range,
      totalRequests,
      successCount,
      clientErrorCount,
      serverErrorCount,
      errorRate:
        totalRequests > 0
          ? Number((((clientErrorCount + serverErrorCount) / totalRequests) * 100).toFixed(2))
          : 0,
      avgLatencyMs,
      p95LatencyMs,
      publishableRequests: rows.filter((r) => r.keyType === ("publishable" as ApiKeyType)).length,
      secretRequests: rows.filter((r) => r.keyType === ("secret" as ApiKeyType)).length,
      buckets:
        totalRequests > 0
          ? [
              {
                bucket: new Date().toISOString(),
                total: totalRequests,
                errors: clientErrorCount + serverErrorCount,
              },
            ]
          : [],
      topEndpoints: Array.from(endpointMap.values())
        .map((e) => ({
          endpoint: e.endpoint,
          method: e.method,
          count: e.count,
          avgLatencyMs: Math.round(e.totalLatency / e.count),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    };
  }

  async recordAuthEvent(
    params: RecordAppAuthEventParams,
  ): Promise<ApplicationAuthEventEntity> {
    const event: ApplicationAuthEventEntity = {
      id: crypto.randomUUID(),
      application_id: params.applicationId,
      user_id: params.userId ?? null,
      email: params.email ?? null,
      event_type: params.eventType,
      auth_method: params.authMethod ?? null,
      status: params.status,
      reason: params.reason ?? null,
      ip_address: params.ipAddress ?? null,
      user_agent: params.userAgent ?? null,
      metadata: params.metadata ? { ...params.metadata } : {},
      created_at: new Date(),
    };
    this.events.push(event);
    return { ...event };
  }

  async listAuthEvents(
    params: FindAppAuthEventsParams,
  ): Promise<PaginatedAppAuthEvents> {
    const q = params.search?.trim().toLowerCase();
    const filtered = this.events
      .filter((e) => {
        if (e.application_id !== params.applicationId) return false;
        if (params.eventType && e.event_type !== params.eventType) return false;
        if (params.status && e.status !== params.status) return false;
        if (
          q &&
          !(e.email ?? "").toLowerCase().includes(q) &&
          !e.event_type.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());

    const offset = (params.page - 1) * params.limit;
    return {
      items: filtered.slice(offset, offset + params.limit).map((e) => ({ ...e })),
      total: filtered.length,
      page: params.page,
      limit: params.limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / params.limit)),
    };
  }
}
