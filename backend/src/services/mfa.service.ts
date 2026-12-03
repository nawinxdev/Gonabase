import * as OTPAuth from "otpauth";
import QRCode from "qrcode";
import { env } from "../config/env.js";
import { IUserRepository } from "../repositories/user.repository.js";
import { IMfaRepository } from "../repositories/mfa.repository.js";
import { ITrustedDeviceRepository } from "../repositories/trusted-device.repository.js";
import { TokenService } from "./token.service.js";
import { AuthService, TransactionRunner } from "./auth.service.js";
import { LoginHistoryService } from "./login-history.service.js";
import {
  LoginFlowResult,
  RequestMeta,
  UserEntity,
} from "../types/auth.types.js";
import {
  MfaReauthInput,
  MfaVerifyLoginInput,
} from "../schemas/advanced-auth.schemas.js";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import {
  constantTimeEqualsHex,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  hashWithPepper,
  normalizeRecoveryCode,
  verifyPassword,
} from "../utils/crypto.js";
import { parseDeviceMeta } from "../utils/device.js";

const TOTP_PERIOD_SECONDS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface MfaVerifyLoginResult {
  login: Extract<LoginFlowResult, { mfaRequired: false }>;
  trustedDeviceToken?: string;
}

export class MfaService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly mfaRepository: IMfaRepository,
    private readonly trustedDeviceRepository: ITrustedDeviceRepository,
    private readonly tokenService: TokenService,
    private readonly authService: AuthService,
    private readonly loginHistoryService: LoginHistoryService,
    private readonly withTransaction: TransactionRunner,
  ) {}

  private buildTotp(email: string, base32Secret: string): OTPAuth.TOTP {
    return new OTPAuth.TOTP({
      issuer: "GoNaBase",
      label: email,
      algorithm: "SHA1",
      digits: 6,
      period: TOTP_PERIOD_SECONDS,
      secret: OTPAuth.Secret.fromBase32(base32Secret),
    });
  }

  private validateTotpStep(
    email: string,
    encryptedSecret: string,
    code: string,
    lastUsedStep: number | null,
  ): number {
    const base32Secret = decryptSecret(encryptedSecret, env.MFA_ENCRYPTION_KEY);
    const totp = this.buildTotp(email, base32Secret);
    const delta = totp.validate({ token: code, window: 1 });
    if (delta === null) {
      throw new UnauthorizedError("Invalid authenticator code", "INVALID_MFA_CODE");
    }

    const currentStep = Math.floor(Date.now() / 1000 / TOTP_PERIOD_SECONDS);
    const matchedStep = currentStep + delta;

    // Replay protection: never allow the same 30s TOTP step twice
    if (lastUsedStep !== null && matchedStep <= lastUsedStep) {
      throw new UnauthorizedError(
        "This authenticator code was already used. Wait for the next code.",
        "MFA_CODE_REPLAYED",
      );
    }

    return matchedStep;
  }

  private async verifyReauthFactor(
    user: UserEntity,
    reauth: MfaReauthInput,
  ): Promise<void> {
    if (reauth.password && user.password_hash) {
      const ok = await verifyPassword(user.password_hash, reauth.password);
      if (!ok) {
        throw new UnauthorizedError("Current password is incorrect", "INVALID_CREDENTIALS");
      }
      return;
    }

    if (reauth.code && user.mfa_enabled && user.mfa_secret_encrypted) {
      const normalized = reauth.code.replace(/\s+/g, "");
      if (/^\d{6}$/.test(normalized)) {
        const matchedStep = this.validateTotpStep(
          user.email,
          user.mfa_secret_encrypted,
          normalized,
          user.mfa_last_totp_step,
        );
        await this.userRepository.updateLastTotpStep(user.id, matchedStep);
        return;
      }
    }

    throw new UnauthorizedError(
      "Re-authentication failed. Provide a valid password or 6-digit authenticator code.",
      "REAUTH_REQUIRED",
    );
  }

  async getStatus(userId: string): Promise<{
    mfaEnabled: boolean;
    mfaEnabledAt: string | null;
    recoveryCodesRemaining: number;
  }> {
    const [user, recoveryCodesRemaining] = await Promise.all([
      this.userRepository.findById(userId),
      this.mfaRepository.countRemainingRecoveryCodes(userId),
    ]);

    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return {
      mfaEnabled: user.mfa_enabled,
      mfaEnabledAt: user.mfa_enabled_at ? user.mfa_enabled_at.toISOString() : null,
      recoveryCodesRemaining,
    };
  }

  async initiateTotpSetup(userId: string): Promise<{
    otpauthUrl: string;
    manualSecret: string;
    qrCodeDataUrl: string;
  }> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }
    if (user.mfa_enabled) {
      throw new ConflictError(
        "Two-factor authentication is already enabled",
        "MFA_ALREADY_ENABLED",
      );
    }

    const secret = new OTPAuth.Secret({ size: 20 });
    const manualSecret = secret.base32;
    const totp = this.buildTotp(user.email, manualSecret);
    const otpauthUrl = totp.toString();

    const encryptedSecret = encryptSecret(manualSecret, env.MFA_ENCRYPTION_KEY);
    await this.userRepository.setMfaSecret(user.id, encryptedSecret);

    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
      margin: 1,
      width: 220,
    });

    return {
      otpauthUrl,
      manualSecret,
      qrCodeDataUrl,
    };
  }

  async verifyAndEnableTotp(
    userId: string,
    code: string,
  ): Promise<{ recoveryCodes: string[] }> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }
    if (user.mfa_enabled) {
      throw new ConflictError(
        "Two-factor authentication is already enabled",
        "MFA_ALREADY_ENABLED",
      );
    }
    if (!user.mfa_secret_encrypted) {
      throw new ValidationError("Start TOTP setup before verifying a code");
    }

    const matchedStep = this.validateTotpStep(
      user.email,
      user.mfa_secret_encrypted,
      code,
      null,
    );

    const recoveryCodes = generateRecoveryCodes(10);
    const codeHashes = recoveryCodes.map((c) =>
      hashWithPepper(normalizeRecoveryCode(c), env.MFA_ENCRYPTION_KEY),
    );

    await this.withTransaction(async (tx) => {
      await this.userRepository.enableMfa(user.id, matchedStep, tx);
      await this.mfaRepository.replaceRecoveryCodes(user.id, codeHashes, tx);
    });

    return { recoveryCodes };
  }

  async regenerateRecoveryCodes(
    userId: string,
    reauth: MfaReauthInput,
  ): Promise<{ recoveryCodes: string[] }> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }
    if (!user.mfa_enabled) {
      throw new ValidationError("Enable TOTP MFA before generating recovery codes");
    }

    await this.verifyReauthFactor(user, reauth);

    const recoveryCodes = generateRecoveryCodes(10);
    const codeHashes = recoveryCodes.map((c) =>
      hashWithPepper(normalizeRecoveryCode(c), env.MFA_ENCRYPTION_KEY),
    );

    await this.mfaRepository.replaceRecoveryCodes(user.id, codeHashes);
    return { recoveryCodes };
  }

  async disableMfa(userId: string, reauth: MfaReauthInput): Promise<void> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }
    if (!user.mfa_enabled) {
      throw new ValidationError("Two-factor authentication is not enabled");
    }

    await this.verifyReauthFactor(user, reauth);

    await this.withTransaction(async (tx) => {
      await this.userRepository.disableMfa(user.id, tx);
      await this.mfaRepository.deleteAllRecoveryCodesForUser(user.id, tx);
      await this.trustedDeviceRepository.revokeAllForUser(user.id, tx);
    });
  }

  async verifyMfaChallenge(
    input: MfaVerifyLoginInput,
    meta: RequestMeta,
  ): Promise<MfaVerifyLoginResult> {
    const challengeHash = this.tokenService.hashOpaqueToken(input.challengeToken);

    const result = await this.withTransaction(async (tx) => {
      const challenge = await this.mfaRepository.findValidChallengeForUpdate(
        challengeHash,
        tx,
      );
      if (!challenge) {
        return { status: "invalid_challenge" as const };
      }

      const user = await this.userRepository.findById(challenge.user_id, tx);
      if (!user || !user.mfa_enabled || !user.mfa_secret_encrypted) {
        return { status: "invalid_challenge" as const };
      }

      if (input.method === "totp") {
        let matchedStep: number;
        try {
          matchedStep = this.validateTotpStep(
            user.email,
            user.mfa_secret_encrypted,
            input.code,
            user.mfa_last_totp_step,
          );
        } catch (err) {
          const updated = await this.mfaRepository.incrementChallengeAttempts(
            challenge.id,
            tx,
          );
          await this.loginHistoryService.recordEvent(
            {
              userId: user.id,
              emailAttempted: user.email,
              eventType: "mfa_failed",
              authMethod: "totp",
              status: "failed",
              failureReason:
                err instanceof UnauthorizedError ? err.message : "Invalid TOTP code",
              meta,
            },
            tx,
          );
          const exhausted = Boolean(
            updated && updated.attempts >= updated.max_attempts,
          );
          return {
            status: "bad_code" as const,
            code: err instanceof UnauthorizedError ? err.code : "INVALID_MFA_CODE",
            message:
              exhausted
                ? "Too many invalid MFA attempts. Please sign in again."
                : err instanceof UnauthorizedError
                  ? err.message
                  : "Invalid authenticator code",
          };
        }

        await this.userRepository.updateLastTotpStep(user.id, matchedStep, tx);
        await this.mfaRepository.markChallengeConsumed(challenge.id, tx);
        return {
          status: "verified" as const,
          user,
          authMethod: challenge.auth_method,
          historyEventType: "mfa_success" as const,
          historyMethod: "totp" as const,
        };
      }

      // Recovery code branch
      const normalized = normalizeRecoveryCode(input.code);
      const presentedHash = hashWithPepper(normalized, env.MFA_ENCRYPTION_KEY);
      const activeCodes = await this.mfaRepository.findActiveRecoveryCodesForUserForUpdate(
        user.id,
        tx,
      );
      const matched = activeCodes.find((rc) =>
        constantTimeEqualsHex(rc.code_hash, presentedHash),
      );

      if (!matched) {
        const updated = await this.mfaRepository.incrementChallengeAttempts(
          challenge.id,
          tx,
        );
        await this.loginHistoryService.recordEvent(
          {
            userId: user.id,
            emailAttempted: user.email,
            eventType: "mfa_failed",
            authMethod: "recovery_code",
            status: "failed",
            failureReason: "Invalid backup recovery code",
            meta,
          },
          tx,
        );
        const exhausted = Boolean(
          updated && updated.attempts >= updated.max_attempts,
        );
        return {
          status: "bad_code" as const,
          code: "INVALID_RECOVERY_CODE",
          message: exhausted
            ? "Too many invalid MFA attempts. Please sign in again."
            : "Invalid or already used backup recovery code",
        };
      }

      await this.mfaRepository.markRecoveryCodeUsed(matched.id, tx);
      await this.mfaRepository.markChallengeConsumed(challenge.id, tx);
      return {
        status: "verified" as const,
        user,
        authMethod: challenge.auth_method,
        historyEventType: "mfa_recovery_used" as const,
        historyMethod: "recovery_code" as const,
      };
    });

    if (result.status === "invalid_challenge") {
      throw new UnauthorizedError(
        "MFA challenge is invalid or expired. Please sign in again.",
        "INVALID_MFA_CHALLENGE",
      );
    }

    if (result.status === "bad_code") {
      throw new UnauthorizedError(result.message, result.code);
    }

    let trustedDeviceId: string | null = null;
    let trustedDeviceToken: string | undefined;

    if (input.rememberDevice) {
      const pair = this.tokenService.generateOpaqueToken();
      trustedDeviceToken = pair.rawToken;
      const device = parseDeviceMeta(meta.userAgent);
      const expiresAt = new Date(Date.now() + env.TRUSTED_DEVICE_TTL_DAYS * MS_PER_DAY);

      const createdDevice = await this.trustedDeviceRepository.create({
        userId: result.user.id,
        tokenHash: pair.tokenHash,
        deviceName: device.deviceName,
        browser: device.browser,
        os: device.os,
        deviceType: device.deviceType,
        ipAddress: meta.ipAddress,
        expiresAt,
      });
      trustedDeviceId = createdDevice.id;
    }

    const login = await this.authService.issueSessionForUser(
      result.user,
      result.authMethod,
      meta,
      trustedDeviceId,
      result.historyEventType,
      result.historyMethod,
    );

    return {
      login,
      trustedDeviceToken,
    };
  }
}
