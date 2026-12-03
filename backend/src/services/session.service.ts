import { ISessionRepository } from "../repositories/session.repository.js";
import { IRefreshTokenRepository } from "../repositories/refresh-token.repository.js";
import { PublicSession } from "../types/auth.types.js";
import { NotFoundError } from "../utils/errors.js";
import { TransactionRunner } from "./auth.service.js";
import { parseDeviceMeta } from "../utils/device.js";

export class SessionService {
  constructor(
    private readonly sessionRepository: ISessionRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly withTransaction: TransactionRunner,
  ) {}

  async listUserSessions(
    userId: string,
    currentSessionId: string,
  ): Promise<PublicSession[]> {
    const sessions = await this.sessionRepository.findActiveByUserId(userId);
    return sessions.map((session) => {
      const fallback = parseDeviceMeta(session.user_agent);
      return {
        id: session.id,
        ipAddress: session.ip_address,
        userAgent: session.user_agent,
        authMethod: session.auth_method ?? "password",
        deviceName: session.device_name ?? fallback.deviceName,
        browser: session.browser ?? fallback.browser,
        os: session.os ?? fallback.os,
        deviceType: session.device_type ?? fallback.deviceType,
        isTrustedDevice: Boolean(session.trusted_device_id),
        expiresAt: session.expires_at.toISOString(),
        lastUsedAt: session.last_used_at.toISOString(),
        createdAt: session.created_at.toISOString(),
        isCurrent: session.id === currentSessionId,
      };
    });
  }

  async terminateSession(userId: string, sessionId: string): Promise<void> {
    const session = await this.sessionRepository.findActiveById(sessionId);
    if (!session || session.user_id !== userId) {
      throw new NotFoundError("Active session not found", "SESSION_NOT_FOUND");
    }

    await this.withTransaction(async (tx) => {
      await this.refreshTokenRepository.revokeAllForSession(sessionId, tx);
      await this.sessionRepository.revokeById(sessionId, tx);
    });
  }

  async terminateOtherSessions(
    userId: string,
    currentSessionId: string,
  ): Promise<{ revokedSessions: number }> {
    const active = await this.sessionRepository.findActiveByUserId(userId);
    const others = active.filter((s) => s.id !== currentSessionId);

    if (others.length === 0) {
      return { revokedSessions: 0 };
    }

    const revokedSessions = await this.withTransaction(async (tx) => {
      for (const s of others) {
        await this.refreshTokenRepository.revokeAllForSession(s.id, tx);
      }
      return this.sessionRepository.revokeOtherSessions(userId, currentSessionId, tx);
    });

    return { revokedSessions };
  }
}
