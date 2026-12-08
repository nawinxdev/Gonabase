import { env } from "../config/env.js";
import { Queryable } from "../config/database.js";
import { IUserRepository } from "../repositories/user.repository.js";
import { ISessionRepository } from "../repositories/session.repository.js";
import { IRefreshTokenRepository } from "../repositories/refresh-token.repository.js";
import { IVerificationTokenRepository } from "../repositories/verification-token.repository.js";
import { IOAuthRepository } from "../repositories/oauth.repository.js";
import { IMfaRepository } from "../repositories/mfa.repository.js";
import { ITrustedDeviceRepository } from "../repositories/trusted-device.repository.js";
import { IOrganizationRepository } from "../repositories/organization.repository.js";
import { TokenService } from "./token.service.js";
import { IEmailService } from "./email.service.js";
import { LoginHistoryService } from "./login-history.service.js";
import {
  AuthMethod,
  LoginFlowResult,
  PublicUser,
  RequestMeta,
  toPublicUser,
  UserEntity,
} from "../types/auth.types.js";
import {
  RegisterInput,
  LoginInput,
  ResetPasswordInput,
} from "../schemas/auth.schemas.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import {
  getDummyPasswordHash,
  hashPassword,
  verifyPassword,
} from "../utils/crypto.js";
import { parseDeviceMeta } from "../utils/device.js";
import { logger } from "../utils/logger.js";

export type TransactionRunner = <T>(fn: (tx?: Queryable) => Promise<T>) => Promise<T>;

export interface AuthServiceDeps {
  userRepository: IUserRepository;
  sessionRepository: ISessionRepository;
  refreshTokenRepository: IRefreshTokenRepository;
  verificationTokenRepository: IVerificationTokenRepository;
  oauthRepository: IOAuthRepository;
  mfaRepository: IMfaRepository;
  trustedDeviceRepository: ITrustedDeviceRepository;
  organizationRepository?: IOrganizationRepository;
  tokenService: TokenService;
  emailService: IEmailService;
  loginHistoryService: LoginHistoryService;
  withTransaction: TransactionRunner;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const MAX_FAILED_LOGIN_ATTEMPTS = 10;
const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000;

interface FailedLoginState {
  count: number;
  lockedUntil: number | null;
}

export class AuthService {
  private readonly failedLogins = new Map<string, FailedLoginState>();

  constructor(private readonly deps: AuthServiceDeps) {}

  private assertNotLocked(normalizedEmail: string): boolean {
    const state = this.failedLogins.get(normalizedEmail);
    if (!state || !state.lockedUntil) return false;
    if (state.lockedUntil > Date.now()) {
      throw new TooManyRequestsError(
        "Account temporarily locked due to too many failed login attempts. Try again in 15 minutes.",
      );
    }
    this.failedLogins.delete(normalizedEmail);
    return false;
  }

  private recordFailedLogin(normalizedEmail: string): boolean {
    const prev = this.failedLogins.get(normalizedEmail) ?? {
      count: 0,
      lockedUntil: null,
    };
    const nextCount = prev.count + 1;
    const locked = nextCount >= MAX_FAILED_LOGIN_ATTEMPTS;
    this.failedLogins.set(normalizedEmail, {
      count: nextCount,
      lockedUntil: locked ? Date.now() + ACCOUNT_LOCKOUT_MS : null,
    });
    return locked;
  }

  private clearFailedLogins(normalizedEmail: string): void {
    this.failedLogins.delete(normalizedEmail);
  }

  /**
   * Shared primary login completion used by Password, OAuth, Email OTP, and Magic Link.
   * Enforces email verification, checks 30-day trusted devices, issues MFA challenge if required,
   * or atomically creates session + refresh token + login history entry.
   */
  async completePrimaryLogin(
    user: UserEntity,
    authMethod: AuthMethod,
    meta: RequestMeta,
  ): Promise<LoginFlowResult> {
    if (user.status === "suspended") {
      await this.deps.loginHistoryService.recordEvent({
        userId: user.id,
        emailAttempted: user.email,
        eventType: "login_failed",
        authMethod,
        status: "blocked",
        failureReason: user.suspended_reason ?? "Account suspended",
        meta,
      });
      throw new ForbiddenError(
        user.suspended_reason
          ? `Account suspended: ${user.suspended_reason}`
          : "Your account has been suspended by an administrator.",
        "ACCOUNT_SUSPENDED",
      );
    }

    if (!user.email_verified) {
      throw new ForbiddenError(
        "Please verify your email address before logging in",
        "EMAIL_NOT_VERIFIED",
      );
    }

    let matchedTrustedDeviceId: string | null = null;
    if (user.mfa_enabled && meta.trustedDeviceToken) {
      const tokenHash = this.deps.tokenService.hashOpaqueToken(meta.trustedDeviceToken);
      const trusted = await this.deps.trustedDeviceRepository.findValidByTokenHash(
        user.id,
        tokenHash,
      );
      if (trusted) {
        matchedTrustedDeviceId = trusted.id;
        await this.deps.trustedDeviceRepository.touchLastUsed(trusted.id, meta.ipAddress);
      }
    }

    if (user.mfa_enabled && !matchedTrustedDeviceId) {
      const { rawToken: challengeToken, tokenHash: challengeHash } =
        this.deps.tokenService.generateOpaqueToken();
      const expiresAt = new Date(Date.now() + env.MFA_CHALLENGE_TTL_MINUTES * MS_PER_MINUTE);

      await this.deps.withTransaction(async (tx) => {
        await this.deps.mfaRepository.createChallenge(
          {
            userId: user.id,
            challengeHash,
            authMethod,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            expiresAt,
          },
          tx,
        );

        await this.deps.loginHistoryService.recordEvent(
          {
            userId: user.id,
            emailAttempted: user.email,
            eventType: "mfa_challenge",
            authMethod,
            status: "mfa_required",
            meta,
          },
          tx,
        );
      });

      return {
        mfaRequired: true,
        challengeToken,
        methods: ["totp", "recovery_code"],
      };
    }

    return this.issueSessionForUser(user, authMethod, meta, matchedTrustedDeviceId);
  }

  /**
   * Atomically creates a session, refresh token, access JWT, and login_history row.
   */
  async issueSessionForUser(
    user: UserEntity,
    authMethod: AuthMethod,
    meta: RequestMeta,
    trustedDeviceId: string | null = null,
    historyEventType: "login_success" | "mfa_success" | "mfa_recovery_used" = "login_success",
    historyAuthMethod?: "totp" | "recovery_code",
  ): Promise<Extract<LoginFlowResult, { mfaRequired: false }>> {
    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY);
    const { rawToken: refreshToken, tokenHash } =
      this.deps.tokenService.generateOpaqueToken();
    const device = parseDeviceMeta(meta.userAgent);

    let defaultOrgId: string | null = null;
    let defaultOrgRole: "owner" | "admin" | "member" | "viewer" | null = null;
    if (this.deps.organizationRepository) {
      try {
        const memberships = await this.deps.organizationRepository.listUserMemberships(user.id);
        if (memberships.length > 0) {
          defaultOrgId = memberships[0]!.organization.id;
          defaultOrgRole = memberships[0]!.membership.role;
        }
      } catch (err) {
        const pgCode = (err as { code?: string })?.code;
        if (pgCode !== "42P01" && pgCode !== "42703") {
          throw err;
        }
        logger.warn({ err }, "Organization tables not yet migrated; skipping default org resolution");
      }
    }

    const [session, oauthAccounts] = await Promise.all([
      this.deps.withTransaction(async (tx) => {
        const createdSession = await this.deps.sessionRepository.create(
          {
            userId: user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            authMethod,
            deviceName: device.deviceName,
            browser: device.browser,
            os: device.os,
            deviceType: device.deviceType,
            trustedDeviceId,
            activeOrganizationId: defaultOrgId,
            expiresAt,
          },
          tx,
        );

        await this.deps.refreshTokenRepository.create(
          {
            sessionId: createdSession.id,
            userId: user.id,
            tokenHash,
            expiresAt,
          },
          tx,
        );

        await this.deps.loginHistoryService.recordEvent(
          {
            userId: user.id,
            emailAttempted: user.email,
            eventType: historyEventType,
            authMethod: historyAuthMethod ?? authMethod,
            status: "success",
            meta,
            sessionId: createdSession.id,
          },
          tx,
        );

        return createdSession;
      }),
      this.deps.oauthRepository.findAccountsByUserId(user.id),
    ]);

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: user.id,
      sid: session.id,
      email: user.email,
      emailVerified: user.email_verified,
      role: user.role ?? "user",
      ...(defaultOrgId ? { orgId: defaultOrgId, orgRole: defaultOrgRole } : {}),
    });

    return {
      mfaRequired: false,
      accessToken,
      refreshToken,
      user: toPublicUser(
        user,
        oauthAccounts.map((a) => a.provider),
      ),
      sessionId: session.id,
    };
  }

  async register(input: RegisterInput): Promise<{ user: PublicUser }> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const existingUser = await this.deps.userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictError("An account with this email already exists", "EMAIL_EXISTS");
    }

    const passwordHash = await hashPassword(input.password);
    const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken();
    const verificationExpiresAt = new Date(
      Date.now() + env.EMAIL_VERIFICATION_TTL_HOURS * MS_PER_HOUR,
    );

    let createdUser;
    try {
      createdUser = await this.deps.withTransaction(async (tx) => {
        const user = await this.deps.userRepository.create(
          {
            email: normalizedEmail,
            name: input.name ?? null,
            passwordHash,
            role: env.ADMIN_EMAILS.includes(normalizedEmail) ? "admin" : "user",
          },
          tx,
        );

        await this.deps.verificationTokenRepository.create(
          {
            userId: user.id,
            tokenType: "email_verification",
            tokenHash,
            expiresAt: verificationExpiresAt,
          },
          tx,
        );

        return user;
      });
    } catch (err) {
      const pgCode = (err as { code?: string }).code;
      if (pgCode === "23505") {
        throw new ConflictError("An account with this email already exists", "EMAIL_EXISTS");
      }
      throw err;
    }

    await this.deps.emailService.sendVerificationEmail(createdUser.email, rawToken);

    return { user: toPublicUser(createdUser) };
  }

  async verifyEmail(rawToken: string): Promise<{ user: PublicUser }> {
    const tokenHash = this.deps.tokenService.hashOpaqueToken(rawToken);
    const tokenRecord = await this.deps.verificationTokenRepository.findValidByHash(
      tokenHash,
      "email_verification",
    );

    if (!tokenRecord) {
      throw new ValidationError("Invalid or expired verification token");
    }

    const verifiedUser = await this.deps.withTransaction(async (tx) => {
      await this.deps.verificationTokenRepository.markUsed(tokenRecord.id, tx);
      await this.deps.verificationTokenRepository.invalidateAllForUser(
        tokenRecord.user_id,
        "email_verification",
        tx,
      );
      return this.deps.userRepository.markEmailVerified(tokenRecord.user_id, tx);
    });

    if (!verifiedUser) {
      throw new ValidationError("Invalid or expired verification token");
    }

    const accounts = await this.deps.oauthRepository.findAccountsByUserId(verifiedUser.id);
    return {
      user: toPublicUser(
        verifiedUser,
        accounts.map((a) => a.provider),
      ),
    };
  }

  async resendVerification(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.deps.userRepository.findByEmail(normalizedEmail);

    if (!user || user.email_verified) {
      return;
    }

    const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken();
    const expiresAt = new Date(
      Date.now() + env.EMAIL_VERIFICATION_TTL_HOURS * MS_PER_HOUR,
    );

    await this.deps.withTransaction(async (tx) => {
      await this.deps.verificationTokenRepository.invalidateAllForUser(
        user.id,
        "email_verification",
        tx,
      );
      await this.deps.verificationTokenRepository.create(
        {
          userId: user.id,
          tokenType: "email_verification",
          tokenHash,
          expiresAt,
        },
        tx,
      );
    });

    await this.deps.emailService.sendVerificationEmail(user.email, rawToken);
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<LoginFlowResult> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const user = await this.deps.userRepository.findByEmail(normalizedEmail);

    try {
      this.assertNotLocked(normalizedEmail);
    } catch (lockErr) {
      if (user) {
        await this.deps.loginHistoryService.recordEvent({
          userId: user.id,
          emailAttempted: normalizedEmail,
          eventType: "account_locked",
          authMethod: "password",
          status: "blocked",
          failureReason: "Account temporarily locked due to failed attempts",
          meta,
        });
      }
      throw lockErr;
    }

    if (!user) {
      this.recordFailedLogin(normalizedEmail);
      throw new NotFoundError("Email ID does not exist", "EMAIL_NOT_FOUND");
    }

    if (!user.password_hash) {
      // Mitigate timing-based checks for OAuth-only accounts
      const dummyHash = await getDummyPasswordHash();
      await verifyPassword(dummyHash, input.password);
      const justLocked = this.recordFailedLogin(normalizedEmail);

      await this.deps.loginHistoryService.recordEvent({
        userId: user.id,
        emailAttempted: normalizedEmail,
        eventType: justLocked ? "account_locked" : "login_failed",
        authMethod: "password",
        status: justLocked ? "blocked" : "failed",
        failureReason: "Password not configured; use OAuth or passwordless sign-in",
        meta,
      });

      throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
    }

    const isPasswordValid = await verifyPassword(user.password_hash, input.password);
    if (!isPasswordValid) {
      const justLocked = this.recordFailedLogin(normalizedEmail);
      await this.deps.loginHistoryService.recordEvent({
        userId: user.id,
        emailAttempted: normalizedEmail,
        eventType: justLocked ? "account_locked" : "login_failed",
        authMethod: "password",
        status: justLocked ? "blocked" : "failed",
        failureReason: "Invalid password",
        meta,
      });
      throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
    }

    this.clearFailedLogins(normalizedEmail);

    if (!user.email_verified) {
      await this.deps.loginHistoryService.recordEvent({
        userId: user.id,
        emailAttempted: normalizedEmail,
        eventType: "login_failed",
        authMethod: "password",
        status: "failed",
        failureReason: "Email not verified",
        meta,
      });
    }

    return this.completePrimaryLogin(user, "password", meta);
  }

  async refresh(rawRefreshToken: string): Promise<RefreshResult> {
    const tokenHash = this.deps.tokenService.hashOpaqueToken(rawRefreshToken);

    const outcome = await this.deps.withTransaction(async (tx) => {
      const existingToken =
        await this.deps.refreshTokenRepository.findByTokenHashForUpdate(tokenHash, tx);

      if (!existingToken) {
        return { status: "invalid" as const };
      }

      if (existingToken.revoked_at !== null) {
        logger.warn(
          {
            userId: existingToken.user_id,
            sessionId: existingToken.session_id,
            tokenId: existingToken.id,
          },
          "Refresh token reuse detected — revoking entire session",
        );

        await this.deps.refreshTokenRepository.revokeAllForSession(
          existingToken.session_id,
          tx,
        );
        await this.deps.sessionRepository.revokeById(existingToken.session_id, tx);

        return { status: "reuse" as const };
      }

      if (existingToken.expires_at.getTime() <= Date.now()) {
        return { status: "expired" as const };
      }

      const session = await this.deps.sessionRepository.findActiveById(
        existingToken.session_id,
        tx,
      );
      if (!session) {
        return { status: "session_revoked" as const };
      }

      const user = await this.deps.userRepository.findById(existingToken.user_id, tx);
      if (!user || user.status === "suspended") {
        return { status: "session_revoked" as const };
      }

      const newExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY);
      const { rawToken: nextRefreshToken, tokenHash: nextTokenHash } =
        this.deps.tokenService.generateOpaqueToken();

      const nextRecord = await this.deps.refreshTokenRepository.create(
        {
          sessionId: session.id,
          userId: user.id,
          tokenHash: nextTokenHash,
          expiresAt: newExpiresAt,
        },
        tx,
      );

      await this.deps.refreshTokenRepository.markRotated(
        existingToken.id,
        nextRecord.id,
        tx,
      );

      await this.deps.sessionRepository.touchLastUsed(session.id, newExpiresAt, tx);

      let activeOrgId: string | null = session.active_organization_id ?? null;
      let activeOrgRole: "owner" | "admin" | "member" | "viewer" | null = null;
      if (activeOrgId && this.deps.organizationRepository) {
        try {
          const membership = await this.deps.organizationRepository.findMember(
            activeOrgId,
            user.id,
            tx,
          );
          if (membership) {
            activeOrgRole = membership.role;
          } else {
            activeOrgId = null;
            await this.deps.sessionRepository.updateActiveOrganization(session.id, null, tx);
          }
        } catch (err) {
          const pgCode = (err as { code?: string })?.code;
          if (pgCode !== "42P01" && pgCode !== "42703") {
            throw err;
          }
          activeOrgId = null;
        }
      }

      const accessToken = this.deps.tokenService.signAccessToken({
        sub: user.id,
        sid: session.id,
        email: user.email,
        emailVerified: user.email_verified,
        role: user.role ?? "user",
        ...(activeOrgId ? { orgId: activeOrgId, orgRole: activeOrgRole } : {}),
      });

      return {
        status: "ok" as const,
        result: {
          accessToken,
          refreshToken: nextRefreshToken,
          sessionId: session.id,
        },
      };
    });

    if (outcome.status === "reuse") {
      throw new UnauthorizedError(
        "Refresh token reuse detected. Session has been revoked.",
        "REFRESH_TOKEN_REUSE",
      );
    }
    if (outcome.status === "expired") {
      throw new UnauthorizedError("Refresh token expired", "REFRESH_TOKEN_EXPIRED");
    }
    if (outcome.status === "session_revoked") {
      throw new UnauthorizedError("Session is no longer active", "SESSION_REVOKED");
    }
    if (outcome.status === "invalid") {
      throw new UnauthorizedError("Invalid refresh token", "INVALID_REFRESH_TOKEN");
    }

    return outcome.result;
  }

  async logout(rawRefreshToken?: string, sessionId?: string): Promise<void> {
    let targetSessionId = sessionId;

    if (!targetSessionId && rawRefreshToken) {
      const tokenHash = this.deps.tokenService.hashOpaqueToken(rawRefreshToken);
      const tokenRecord =
        await this.deps.refreshTokenRepository.findByTokenHash(tokenHash);
      targetSessionId = tokenRecord?.session_id;
    }

    if (!targetSessionId) {
      return;
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.refreshTokenRepository.revokeAllForSession(targetSessionId!, tx);
      await this.deps.sessionRepository.revokeById(targetSessionId!, tx);
    });
  }

  async logoutAll(userId: string): Promise<{ revokedSessions: number }> {
    const revokedSessions = await this.deps.withTransaction(async (tx) => {
      await this.deps.refreshTokenRepository.revokeAllForUser(userId, tx);
      return this.deps.sessionRepository.revokeAllForUser(userId, tx);
    });

    return { revokedSessions };
  }

  async forgotPassword(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.deps.userRepository.findByEmail(normalizedEmail);

    if (!user) {
      throw new NotFoundError("Email ID does not exist", "EMAIL_NOT_FOUND");
    }

    const { rawToken, tokenHash } = this.deps.tokenService.generateOpaqueToken();
    const expiresAt = new Date(
      Date.now() + env.PASSWORD_RESET_TTL_HOURS * MS_PER_HOUR,
    );

    await this.deps.withTransaction(async (tx) => {
      await this.deps.verificationTokenRepository.invalidateAllForUser(
        user.id,
        "password_reset",
        tx,
      );
      await this.deps.verificationTokenRepository.create(
        {
          userId: user.id,
          tokenType: "password_reset",
          tokenHash,
          expiresAt,
        },
        tx,
      );
    });

    await this.deps.emailService.sendPasswordResetEmail(user.email, rawToken);
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const tokenHash = this.deps.tokenService.hashOpaqueToken(input.token);
    const tokenRecord = await this.deps.verificationTokenRepository.findValidByHash(
      tokenHash,
      "password_reset",
    );

    if (!tokenRecord) {
      throw new ValidationError("Invalid or expired password reset token");
    }

    const newPasswordHash = await hashPassword(input.password);

    await this.deps.withTransaction(async (tx) => {
      await this.deps.userRepository.updatePasswordHash(
        tokenRecord.user_id,
        newPasswordHash,
        tx,
      );
      await this.deps.verificationTokenRepository.markUsed(tokenRecord.id, tx);
      await this.deps.verificationTokenRepository.invalidateAllForUser(
        tokenRecord.user_id,
        "password_reset",
        tx,
      );
      await this.deps.refreshTokenRepository.revokeAllForUser(tokenRecord.user_id, tx);
      await this.deps.sessionRepository.revokeAllForUser(tokenRecord.user_id, tx);
      await this.deps.trustedDeviceRepository.revokeAllForUser(tokenRecord.user_id, tx);
    });
  }
}
