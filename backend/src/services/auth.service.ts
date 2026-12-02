import { env } from "../config/env.js";
import { Queryable } from "../config/database.js";
import { IUserRepository } from "../repositories/user.repository.js";
import { ISessionRepository } from "../repositories/session.repository.js";
import { IRefreshTokenRepository } from "../repositories/refresh-token.repository.js";
import { IVerificationTokenRepository } from "../repositories/verification-token.repository.js";
import { TokenService } from "./token.service.js";
import { IEmailService } from "./email.service.js";
import {
  PublicUser,
  RequestMeta,
  toPublicUser,
} from "../types/auth.types.js";
import {
  RegisterInput,
  LoginInput,
  ResetPasswordInput,
} from "../schemas/auth.schemas.js";
import {
  ConflictError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import {
  getDummyPasswordHash,
  hashPassword,
  verifyPassword,
} from "../utils/crypto.js";
import { logger } from "../utils/logger.js";

export type TransactionRunner = <T>(fn: (tx?: Queryable) => Promise<T>) => Promise<T>;

export interface AuthServiceDeps {
  userRepository: IUserRepository;
  sessionRepository: ISessionRepository;
  refreshTokenRepository: IRefreshTokenRepository;
  verificationTokenRepository: IVerificationTokenRepository;
  tokenService: TokenService;
  emailService: IEmailService;
  withTransaction: TransactionRunner;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
  sessionId: string;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

const MS_PER_HOUR = 60 * 60 * 1000;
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

  private assertNotLocked(normalizedEmail: string): void {
    const state = this.failedLogins.get(normalizedEmail);
    if (!state || !state.lockedUntil) return;
    if (state.lockedUntil > Date.now()) {
      throw new TooManyRequestsError(
        "Account temporarily locked due to too many failed login attempts. Try again in 15 minutes.",
      );
    }
    this.failedLogins.delete(normalizedEmail);
  }

  private recordFailedLogin(normalizedEmail: string): void {
    const prev = this.failedLogins.get(normalizedEmail) ?? {
      count: 0,
      lockedUntil: null,
    };
    const nextCount = prev.count + 1;
    this.failedLogins.set(normalizedEmail, {
      count: nextCount,
      lockedUntil:
        nextCount >= MAX_FAILED_LOGIN_ATTEMPTS ? Date.now() + ACCOUNT_LOCKOUT_MS : null,
    });
  }

  private clearFailedLogins(normalizedEmail: string): void {
    this.failedLogins.delete(normalizedEmail);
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
      // Handle race condition where two registrations use the same email concurrently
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

    return { user: toPublicUser(verifiedUser) };
  }

  async resendVerification(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.deps.userRepository.findByEmail(normalizedEmail);

    // Anti-enumeration: silently succeed if user doesn't exist or is already verified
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

  async login(input: LoginInput, meta: RequestMeta): Promise<LoginResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.assertNotLocked(normalizedEmail);

    const user = await this.deps.userRepository.findByEmail(normalizedEmail);

    if (!user) {
      // Mitigate timing-based email enumeration
      const dummyHash = await getDummyPasswordHash();
      await verifyPassword(dummyHash, input.password);
      this.recordFailedLogin(normalizedEmail);
      throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
    }

    const isPasswordValid = await verifyPassword(user.password_hash, input.password);
    if (!isPasswordValid) {
      this.recordFailedLogin(normalizedEmail);
      throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
    }

    this.clearFailedLogins(normalizedEmail);

    if (!user.email_verified) {
      throw new ForbiddenError(
        "Please verify your email address before logging in",
        "EMAIL_NOT_VERIFIED",
      );
    }

    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY);
    const { rawToken: refreshToken, tokenHash } =
      this.deps.tokenService.generateOpaqueToken();

    const session = await this.deps.withTransaction(async (tx) => {
      const createdSession = await this.deps.sessionRepository.create(
        {
          userId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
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

      return createdSession;
    });

    const accessToken = this.deps.tokenService.signAccessToken({
      sub: user.id,
      sid: session.id,
      email: user.email,
      emailVerified: user.email_verified,
    });

    return {
      accessToken,
      refreshToken,
      user: toPublicUser(user),
      sessionId: session.id,
    };
  }

  async refresh(rawRefreshToken: string): Promise<RefreshResult> {
    const tokenHash = this.deps.tokenService.hashOpaqueToken(rawRefreshToken);

    const outcome = await this.deps.withTransaction(async (tx) => {
      // Row-level lock prevents concurrent refresh race conditions (TOCTOU)
      const existingToken =
        await this.deps.refreshTokenRepository.findByTokenHashForUpdate(tokenHash, tx);

      if (!existingToken) {
        return { status: "invalid" as const };
      }

      // Reuse detection: a previously revoked/rotated token was presented again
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

        // Return instead of throwing inside withTransaction so the revocation COMMITS!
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
      if (!user) {
        return { status: "invalid" as const };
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

      const accessToken = this.deps.tokenService.signAccessToken({
        sub: user.id,
        sid: session.id,
        email: user.email,
        emailVerified: user.email_verified,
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

    // Anti-enumeration: always return normally even if user does not exist
    if (!user) {
      return;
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
      // Terminate all existing sessions and refresh tokens upon password reset
      await this.deps.refreshTokenRepository.revokeAllForUser(tokenRecord.user_id, tx);
      await this.deps.sessionRepository.revokeAllForUser(tokenRecord.user_id, tx);
    });
  }
}
