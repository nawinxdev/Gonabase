import { env } from "../config/env.js";
import { IUserRepository } from "../repositories/user.repository.js";
import { IVerificationTokenRepository } from "../repositories/verification-token.repository.js";
import { TokenService } from "./token.service.js";
import { IEmailService } from "./email.service.js";
import { AuthService, TransactionRunner } from "./auth.service.js";
import { LoginHistoryService } from "./login-history.service.js";
import { LoginFlowResult, RequestMeta } from "../types/auth.types.js";
import { NotFoundError, UnauthorizedError } from "../utils/errors.js";
import {
  constantTimeEqualsHex,
  generateNumericOtp,
  hashWithPepper,
} from "../utils/crypto.js";

const MS_PER_MINUTE = 60 * 1000;

export class PasswordlessService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly verificationTokenRepository: IVerificationTokenRepository,
    private readonly tokenService: TokenService,
    private readonly emailService: IEmailService,
    private readonly authService: AuthService,
    private readonly loginHistoryService: LoginHistoryService,
    private readonly withTransaction: TransactionRunner,
  ) {}

  async requestEmailOtp(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepository.findByEmail(normalizedEmail);

    if (!user) {
      throw new NotFoundError("Email ID does not exist", "EMAIL_NOT_FOUND");
    }

    if (user.status === "suspended") {
      return;
    }

    const code = generateNumericOtp(6);
    const codeHash = hashWithPepper(code, env.JWT_ACCESS_SECRET);
    const expiresAt = new Date(Date.now() + env.OTP_TTL_MINUTES * MS_PER_MINUTE);

    await this.withTransaction(async (tx) => {
      await this.verificationTokenRepository.invalidateAllForUser(
        user.id,
        "email_otp",
        tx,
      );
      await this.verificationTokenRepository.create(
        {
          userId: user.id,
          tokenType: "email_otp",
          tokenHash: codeHash,
          expiresAt,
          maxAttempts: 5,
        },
        tx,
      );
    });

    await this.emailService.sendOtpEmail(user.email, code);
  }

  async verifyEmailOtp(
    email: string,
    code: string,
    meta: RequestMeta,
  ): Promise<LoginFlowResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepository.findByEmail(normalizedEmail);

    if (!user) {
      throw new UnauthorizedError("Invalid or expired verification code", "INVALID_OTP");
    }

    const presentedHash = hashWithPepper(code, env.JWT_ACCESS_SECRET);

    const outcome = await this.withTransaction(async (tx) => {
      const activeToken =
        await this.verificationTokenRepository.findLatestActiveForUserForUpdate(
          user.id,
          "email_otp",
          tx,
        );

      if (!activeToken) {
        return { status: "missing" as const };
      }

      if (!constantTimeEqualsHex(activeToken.token_hash, presentedHash)) {
        const updated = await this.verificationTokenRepository.incrementAttempts(
          activeToken.id,
          tx,
        );
        await this.loginHistoryService.recordEvent(
          {
            userId: user.id,
            emailAttempted: normalizedEmail,
            eventType: "login_failed",
            authMethod: "otp",
            status: "failed",
            failureReason: "Invalid email OTP code",
            meta,
          },
          tx,
        );
        const exhausted = Boolean(
          updated && updated.attempts >= updated.max_attempts,
        );
        return { status: "mismatch" as const, exhausted };
      }

      await this.verificationTokenRepository.markUsed(activeToken.id, tx);
      await this.verificationTokenRepository.invalidateAllForUser(
        user.id,
        "email_otp",
        tx,
      );

      // Proving mailbox ownership via OTP verifies the email address if pending
      let verifiedUser = user;
      if (!user.email_verified) {
        verifiedUser =
          (await this.userRepository.markEmailVerified(user.id, tx)) ?? user;
      }

      return { status: "ok" as const, user: verifiedUser };
    });

    if (outcome.status === "missing") {
      throw new UnauthorizedError("Invalid or expired verification code", "INVALID_OTP");
    }

    if (outcome.status === "mismatch") {
      throw new UnauthorizedError(
        outcome.exhausted
          ? "Too many invalid attempts. Request a new sign-in code."
          : "Invalid verification code",
        "INVALID_OTP",
      );
    }

    return this.authService.completePrimaryLogin(outcome.user, "otp", meta);
  }

  async requestMagicLink(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepository.findByEmail(normalizedEmail);

    if (!user) {
      throw new NotFoundError("Email ID does not exist", "EMAIL_NOT_FOUND");
    }

    if (user.status === "suspended") {
      return;
    }

    const { rawToken, tokenHash } = this.tokenService.generateOpaqueToken();
    const expiresAt = new Date(Date.now() + env.MAGIC_LINK_TTL_MINUTES * MS_PER_MINUTE);

    await this.withTransaction(async (tx) => {
      await this.verificationTokenRepository.invalidateAllForUser(
        user.id,
        "magic_link",
        tx,
      );
      await this.verificationTokenRepository.create(
        {
          userId: user.id,
          tokenType: "magic_link",
          tokenHash,
          expiresAt,
          maxAttempts: 1,
        },
        tx,
      );
    });

    await this.emailService.sendMagicLinkEmail(user.email, rawToken);
  }

  async verifyMagicLink(rawToken: string, meta: RequestMeta): Promise<LoginFlowResult> {
    const tokenHash = this.tokenService.hashOpaqueToken(rawToken);

    const verifiedUser = await this.withTransaction(async (tx) => {
      const record = await this.verificationTokenRepository.findValidByHashForUpdate(
        tokenHash,
        "magic_link",
        tx,
      );
      if (!record) {
        return null;
      }

      await this.verificationTokenRepository.markUsed(record.id, tx);
      await this.verificationTokenRepository.invalidateAllForUser(
        record.user_id,
        "magic_link",
        tx,
      );

      const user = await this.userRepository.findById(record.user_id, tx);
      if (!user) return null;

      if (!user.email_verified) {
        return (await this.userRepository.markEmailVerified(user.id, tx)) ?? user;
      }
      return user;
    });

    if (!verifiedUser) {
      throw new UnauthorizedError(
        "Invalid or expired magic sign-in link",
        "INVALID_MAGIC_LINK",
      );
    }

    return this.authService.completePrimaryLogin(verifiedUser, "magic_link", meta);
  }
}
