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
import { IEmailService } from "../../src/services/email.service.js";
import {
  LoginHistoryEntity,
  MfaChallengeEntity,
  MfaRecoveryCodeEntity,
  OAuthAccountEntity,
  OAuthExchangeCodeEntity,
  OAuthProvider,
  OAuthStateEntity,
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
}
