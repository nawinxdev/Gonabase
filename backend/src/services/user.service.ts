import { IUserRepository } from "../repositories/user.repository.js";
import { IOAuthRepository } from "../repositories/oauth.repository.js";
import { ISessionRepository } from "../repositories/session.repository.js";
import { IRefreshTokenRepository } from "../repositories/refresh-token.repository.js";
import { ITrustedDeviceRepository } from "../repositories/trusted-device.repository.js";
import { PublicUser, toPublicUser } from "../types/auth.types.js";
import { UpdatePasswordInput } from "../schemas/advanced-auth.schemas.js";
import { NotFoundError, UnauthorizedError, ValidationError } from "../utils/errors.js";
import { hashPassword, verifyPassword } from "../utils/crypto.js";
import { TransactionRunner } from "./auth.service.js";

export class UserService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly oauthRepository: IOAuthRepository,
    private readonly sessionRepository: ISessionRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly trustedDeviceRepository: ITrustedDeviceRepository,
    private readonly withTransaction: TransactionRunner,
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
      // Revoke other sessions and all trusted devices when password changes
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
}
