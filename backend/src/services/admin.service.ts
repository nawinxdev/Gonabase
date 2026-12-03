import {
  AdminUsersStats,
  IUserRepository,
} from "../repositories/user.repository.js";
import { IOAuthRepository } from "../repositories/oauth.repository.js";
import { ISessionRepository } from "../repositories/session.repository.js";
import { IRefreshTokenRepository } from "../repositories/refresh-token.repository.js";
import { ITrustedDeviceRepository } from "../repositories/trusted-device.repository.js";
import { AdminUser, toAdminUser } from "../types/auth.types.js";
import {
  AdminListUsersQuery,
  AdminUpdateUserInput,
} from "../schemas/identity.schemas.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { TransactionRunner } from "./auth.service.js";

export class AdminService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly oauthRepository: IOAuthRepository,
    private readonly sessionRepository: ISessionRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly trustedDeviceRepository: ITrustedDeviceRepository,
    private readonly withTransaction: TransactionRunner,
  ) {}

  async getStats(): Promise<AdminUsersStats> {
    return this.userRepository.adminGetStats();
  }

  async listUsers(query: AdminListUsersQuery): Promise<{
    items: AdminUser[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    stats: AdminUsersStats;
  }> {
    const [result, stats] = await Promise.all([
      this.userRepository.adminListUsers({
        search: query.search,
        role: query.role,
        status: query.status,
        verified: query.verified,
        mfa: query.mfa,
        sort: query.sort,
        page: query.page,
        limit: query.limit,
      }),
      this.userRepository.adminGetStats(),
    ]);

    const items = await Promise.all(
      result.items.map(async (u) => {
        const accounts = await this.oauthRepository.findAccountsByUserId(u.id);
        return toAdminUser(
          u,
          accounts.map((a) => a.provider),
        );
      }),
    );

    return {
      items,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
      stats,
    };
  }

  async getUser(userId: string): Promise<AdminUser> {
    const [user, accounts] = await Promise.all([
      this.userRepository.findById(userId),
      this.oauthRepository.findAccountsByUserId(userId),
    ]);
    if (!user) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }
    return toAdminUser(
      user,
      accounts.map((a) => a.provider),
    );
  }

  async updateUser(
    actingAdminId: string,
    targetUserId: string,
    input: AdminUpdateUserInput,
  ): Promise<AdminUser> {
    if (actingAdminId === targetUserId && input.role && input.role !== "admin") {
      throw new ValidationError("Administrators cannot demote themselves");
    }

    const [updated, accounts] = await Promise.all([
      this.userRepository.adminUpdateUser(targetUserId, {
        name: input.name,
        role: input.role,
        publicMetadata: input.publicMetadata,
        privateMetadata: input.privateMetadata,
      }),
      this.oauthRepository.findAccountsByUserId(targetUserId),
    ]);

    if (!updated) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return toAdminUser(
      updated,
      accounts.map((a) => a.provider),
    );
  }

  async suspendUser(
    actingAdminId: string,
    targetUserId: string,
    reason: string,
  ): Promise<AdminUser> {
    if (actingAdminId === targetUserId) {
      throw new ValidationError("You cannot suspend your own administrator account");
    }

    const updated = await this.withTransaction(async (tx) => {
      const user = await this.userRepository.adminSuspendUser(targetUserId, reason, tx);
      if (!user) return null;

      await this.refreshTokenRepository.revokeAllForUser(targetUserId, tx);
      await this.sessionRepository.revokeAllForUser(targetUserId, tx);
      await this.trustedDeviceRepository.revokeAllForUser(targetUserId, tx);
      return user;
    });

    if (!updated) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    const accounts = await this.oauthRepository.findAccountsByUserId(targetUserId);
    return toAdminUser(
      updated,
      accounts.map((a) => a.provider),
    );
  }

  async unsuspendUser(targetUserId: string): Promise<AdminUser> {
    const [updated, accounts] = await Promise.all([
      this.userRepository.adminUnsuspendUser(targetUserId),
      this.oauthRepository.findAccountsByUserId(targetUserId),
    ]);

    if (!updated) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }

    return toAdminUser(
      updated,
      accounts.map((a) => a.provider),
    );
  }

  async deleteUser(actingAdminId: string, targetUserId: string): Promise<void> {
    if (actingAdminId === targetUserId) {
      throw new ValidationError("You cannot delete your own administrator account from admin panel");
    }

    const deleted = await this.withTransaction(async (tx) => {
      await this.refreshTokenRepository.revokeAllForUser(targetUserId, tx);
      await this.sessionRepository.revokeAllForUser(targetUserId, tx);
      await this.trustedDeviceRepository.revokeAllForUser(targetUserId, tx);
      return this.userRepository.deleteById(targetUserId, tx);
    });

    if (!deleted) {
      throw new NotFoundError("User not found", "USER_NOT_FOUND");
    }
  }
}
