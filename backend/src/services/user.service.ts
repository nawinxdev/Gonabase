import { IUserRepository } from "../repositories/user.repository.js";
import { IOAuthRepository } from "../repositories/oauth.repository.js";
import { ISessionRepository } from "../repositories/session.repository.js";
import { IRefreshTokenRepository } from "../repositories/refresh-token.repository.js";
import { ITrustedDeviceRepository } from "../repositories/trusted-device.repository.js";
import { IVerificationTokenRepository } from "../repositories/verification-token.repository.js";
import { TokenService } from "./token.service.js";
import { IEmailService } from "./email.service.js";
import { PublicUser, toPublicUser } from "../types/auth.types.js";
import { UpdatePasswordInput } from "../schemas/advanced-auth.schemas.js";
import {
  DeleteAccountInput,
  RequestEmailChangeInput,
  UpdateProfileInput,
} from "../schemas/identity.schemas.js";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import { hashPassword, verifyPassword } from "../utils/crypto.js";
import { TransactionRunner } from "./auth.service.js";
import { IAvatarStorageService } from "./avatar-storage.service.js";

const EMAIL_CHANGE_TTL_MS = 60 * 60 * 1000;

export class UserService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly oauthRepository: IOAuthRepository,
    private readonly sessionRepository: ISessionRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly trustedDeviceRepository: ITrustedDeviceRepository,
    private readonly verificationTokenRepository: IVerificationTokenRepository,
    private readonly tokenService: TokenService,
    private readonly emailService: IEmailService,
    private readonly withTransaction: TransactionRunner,
    private readonly avatarStorage?: IAvatarStorageService,
  ) {}

  async getProfile(userId: string): Promise<PublicUser> {
    const [user, accounts] = await Promise.all([
      this.userRepository.findById(userId),
      this.oauthRepository.findAccountsByUserId(userId),
    ]);

    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return toPublicUser(
      user,
      accounts.map((a) => a.provider),
    );
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<PublicUser> {
    const [updated, accounts] = await Promise.all([
      this.userRepository.updateProfile(userId, {
        name: input.name,
        bio: input.bio,
        phone: input.phone,
        location: input.location,
        publicMetadata: input.publicMetadata,
      }),
      this.oauthRepository.findAccountsByUserId(userId),
    ]);

    if (!updated) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return toPublicUser(
      updated,
      accounts.map((a) => a.provider),
    );
  }

  async uploadAvatar(userId: string, dataUrl: string): Promise<PublicUser> {
    let storedAvatarUrl = dataUrl;
    if (this.avatarStorage?.isConfigured()) {
      storedAvatarUrl = await this.avatarStorage.uploadAvatar(userId, dataUrl);
    } else if (dataUrl.length > 700_000) {
      throw new ValidationError(
        "Avatar image must be smaller than 500 KB when cloud storage is not configured",
      );
    }

    const [updated, accounts] = await Promise.all([
      this.userRepository.setAvatarUrl(userId, storedAvatarUrl),
      this.oauthRepository.findAccountsByUserId(userId),
    ]);

    if (!updated) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return toPublicUser(
      updated,
      accounts.map((a) => a.provider),
    );
  }

  async removeAvatar(userId: string): Promise<PublicUser> {
    const existing = await this.userRepository.findById(userId);
    if (!existing) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    if (this.avatarStorage?.isConfigured()) {
      await this.avatarStorage.deleteAvatar(userId, existing.avatar_url);
    }

    const [updated, accounts] = await Promise.all([
      this.userRepository.setAvatarUrl(userId, null),
      this.oauthRepository.findAccountsByUserId(userId),
    ]);

    if (!updated) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return toPublicUser(
      updated,
      accounts.map((a) => a.provider),
    );
  }

  async requestEmailChange(
    userId: string,
    input: RequestEmailChangeInput,
  ): Promise<{ pendingEmail: string }> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    if (user.password_hash) {
      if (!input.currentPassword) {
        throw new ValidationError("Current password is required to change email", [
          { field: "currentPassword", message: "Current password is required" },
        ]);
      }
      const ok = await verifyPassword(user.password_hash, input.currentPassword);
      if (!ok) {
        throw new UnauthorizedError("Current password is incorrect", "INVALID_CREDENTIALS");
      }
    }

    const normalizedNewEmail = input.newEmail.trim().toLowerCase();
    if (normalizedNewEmail === user.email.toLowerCase()) {
      throw new ValidationError("New email must be different from your current email", [
        { field: "newEmail", message: "Enter a different email address" },
      ]);
    }

    const existing = await this.userRepository.findByEmail(normalizedNewEmail);
    if (existing) {
      throw new ConflictError("An account with this email already exists", "EMAIL_EXISTS");
    }

    const { rawToken, tokenHash } = this.tokenService.generateOpaqueToken();
    const expiresAt = new Date(Date.now() + EMAIL_CHANGE_TTL_MS);

    await this.withTransaction(async (tx) => {
      await this.userRepository.setPendingEmail(user.id, normalizedNewEmail, tx);
      await this.verificationTokenRepository.invalidateAllForUser(
        user.id,
        "email_change",
        tx,
      );
      await this.verificationTokenRepository.create(
        {
          userId: user.id,
          tokenType: "email_change",
          tokenHash,
          expiresAt,
        },
        tx,
      );
    });

    await this.emailService.sendEmailChangeVerification(normalizedNewEmail, rawToken);

    return { pendingEmail: normalizedNewEmail };
  }

  async confirmEmailChange(userId: string, rawToken: string): Promise<PublicUser> {
    const tokenHash = this.tokenService.hashOpaqueToken(rawToken);

    const updatedUser = await this.withTransaction(async (tx) => {
      const tokenRecord = await this.verificationTokenRepository.findValidByHashForUpdate(
        tokenHash,
        "email_change",
        tx,
      );
      if (!tokenRecord || tokenRecord.user_id !== userId) {
        throw new ValidationError("Invalid or expired email change token");
      }

      const user = await this.userRepository.findById(userId, tx);
      if (!user || !user.pending_email) {
        throw new ValidationError("No pending email change found");
      }

      const conflict = await this.userRepository.findByEmail(user.pending_email, tx);
      if (conflict && conflict.id !== userId) {
        throw new ConflictError(
          "An account with this email already exists",
          "EMAIL_EXISTS",
        );
      }

      await this.verificationTokenRepository.markUsed(tokenRecord.id, tx);
      await this.verificationTokenRepository.invalidateAllForUser(
        userId,
        "email_change",
        tx,
      );

      return this.userRepository.confirmPendingEmail(userId, tx);
    });

    if (!updatedUser) {
      throw new ValidationError("Could not confirm email change");
    }

    const accounts = await this.oauthRepository.findAccountsByUserId(userId);
    return toPublicUser(
      updatedUser,
      accounts.map((a) => a.provider),
    );
  }

  async updatePassword(
    userId: string,
    currentSessionId: string,
    input: UpdatePasswordInput,
  ): Promise<void> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    if (user.password_hash) {
      if (!input.currentPassword) {
        throw new ValidationError("Current password is required", [
          { field: "currentPassword", message: "Current password is required" },
        ]);
      }
      const valid = await verifyPassword(user.password_hash, input.currentPassword);
      if (!valid) {
        throw new UnauthorizedError("Current password is incorrect", "INVALID_CREDENTIALS");
      }
    }

    const newHash = await hashPassword(input.newPassword);

    await this.withTransaction(async (tx) => {
      await this.userRepository.updatePasswordHash(userId, newHash, tx);
      const activeSessions = await this.sessionRepository.findActiveByUserId(userId, tx);
      for (const s of activeSessions) {
        if (s.id !== currentSessionId) {
          await this.refreshTokenRepository.revokeAllForSession(s.id, tx);
        }
      }
      await this.sessionRepository.revokeOtherSessions(userId, currentSessionId, tx);
      await this.trustedDeviceRepository.revokeAllForUser(userId, tx);
    });
  }

  async deleteAccount(userId: string, input: DeleteAccountInput): Promise<void> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    if (user.password_hash) {
      if (!input.password) {
        throw new ValidationError("Password is required to delete your account", [
          { field: "password", message: "Enter your password to confirm deletion" },
        ]);
      }
      const valid = await verifyPassword(user.password_hash, input.password);
      if (!valid) {
        throw new UnauthorizedError("Password is incorrect", "INVALID_CREDENTIALS");
      }
    }

    await this.withTransaction(async (tx) => {
      await this.refreshTokenRepository.revokeAllForUser(userId, tx);
      await this.sessionRepository.revokeAllForUser(userId, tx);
      await this.trustedDeviceRepository.revokeAllForUser(userId, tx);
      await this.userRepository.deleteById(userId, tx);
    });
  }
}
