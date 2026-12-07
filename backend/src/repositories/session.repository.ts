import { Queryable } from "../config/database.js";
import { AuthMethod, SessionEntity } from "../types/auth.types.js";

export interface CreateSessionParams {
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
  authMethod?: AuthMethod;
  deviceName?: string | null;
  browser?: string | null;
  os?: string | null;
  deviceType?: string | null;
  trustedDeviceId?: string | null;
  activeOrganizationId?: string | null;
  expiresAt: Date;
}

const SESSION_COLUMNS = `
  id, user_id, host(ip_address) AS ip_address, user_agent,
  auth_method, device_name, browser, os, device_type, trusted_device_id,
  active_organization_id, expires_at, revoked_at, last_used_at, created_at
`;

export interface ISessionRepository {
  create(params: CreateSessionParams, tx?: Queryable): Promise<SessionEntity>;
  findById(id: string, tx?: Queryable): Promise<SessionEntity | null>;
  findActiveById(id: string, tx?: Queryable): Promise<SessionEntity | null>;
  findActiveByUserId(userId: string, tx?: Queryable): Promise<SessionEntity[]>;
  touchLastUsed(id: string, expiresAt?: Date, tx?: Queryable): Promise<void>;
  revokeById(id: string, tx?: Queryable): Promise<boolean>;
  revokeOtherSessions(
    userId: string,
    keepSessionId: string,
    tx?: Queryable,
  ): Promise<number>;
  revokeAllForUser(userId: string, tx?: Queryable): Promise<number>;
  updateActiveOrganization(
    sessionId: string,
    organizationId: string | null,
    tx?: Queryable,
  ): Promise<void>;
  clearActiveOrganizationForOrgUsers(
    organizationId: string,
    userIds?: string[],
    tx?: Queryable,
  ): Promise<void>;
}

export class SessionRepository implements ISessionRepository {
  constructor(private readonly db: Queryable) {}

  async create(params: CreateSessionParams, tx?: Queryable): Promise<SessionEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<SessionEntity>(
      `
      INSERT INTO sessions (
        user_id, ip_address, user_agent, auth_method,
        device_name, browser, os, device_type, trusted_device_id,
        active_organization_id, expires_at
      )
      VALUES ($1, $2::inet, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id, user_id, host(ip_address) AS ip_address, user_agent,
        auth_method, device_name, browser, os, device_type, trusted_device_id,
        active_organization_id, expires_at, revoked_at, last_used_at, created_at
      `,
      [
        params.userId,
        params.ipAddress,
        params.userAgent,
        params.authMethod ?? "password",
        params.deviceName ?? null,
        params.browser ?? null,
        params.os ?? null,
        params.deviceType ?? null,
        params.trustedDeviceId ?? null,
        params.activeOrganizationId ?? null,
        params.expiresAt,
      ],
    );
    return rows[0]!;
  }

  async findById(id: string, tx?: Queryable): Promise<SessionEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<SessionEntity>(
      `SELECT id, user_id, host(ip_address) AS ip_address, user_agent, auth_method, device_name, browser, os, device_type, trusted_device_id, active_organization_id, expires_at, revoked_at, last_used_at, created_at FROM sessions WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async findActiveById(id: string, tx?: Queryable): Promise<SessionEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<SessionEntity>(
      `
      SELECT id, user_id, host(ip_address) AS ip_address, user_agent,
        auth_method, device_name, browser, os, device_type, trusted_device_id,
        active_organization_id, expires_at, revoked_at, last_used_at, created_at
      FROM sessions
      WHERE id = $1
        AND revoked_at IS NULL
        AND expires_at > NOW()
      `,
      [id],
    );
    return rows[0] ?? null;
  }

  async findActiveByUserId(userId: string, tx?: Queryable): Promise<SessionEntity[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<SessionEntity>(
      `
      SELECT id, user_id, host(ip_address) AS ip_address, user_agent,
        auth_method, device_name, browser, os, device_type, trusted_device_id,
        active_organization_id, expires_at, revoked_at, last_used_at, created_at
      FROM sessions
      WHERE user_id = $1
        AND revoked_at IS NULL
        AND expires_at > NOW()
      ORDER BY last_used_at DESC
      `,
      [userId],
    );
    return rows;
  }

  async touchLastUsed(id: string, expiresAt?: Date, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    if (expiresAt) {
      await runner.query(
        `
        UPDATE sessions
        SET last_used_at = NOW(), expires_at = $2
        WHERE id = $1
        `,
        [id, expiresAt],
      );
    } else {
      await runner.query(
        `
        UPDATE sessions
        SET last_used_at = NOW()
        WHERE id = $1
        `,
        [id],
      );
    }
  }

  async revokeById(id: string, tx?: Queryable): Promise<boolean> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `
      UPDATE sessions
      SET revoked_at = NOW()
      WHERE id = $1 AND revoked_at IS NULL
      `,
      [id],
    );
    return (rowCount ?? 0) > 0;
  }

  async revokeOtherSessions(
    userId: string,
    keepSessionId: string,
    tx?: Queryable,
  ): Promise<number> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `
      UPDATE sessions
      SET revoked_at = NOW()
      WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL
      `,
      [userId, keepSessionId],
    );
    return rowCount ?? 0;
  }

  async revokeAllForUser(userId: string, tx?: Queryable): Promise<number> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `
      UPDATE sessions
      SET revoked_at = NOW()
      WHERE user_id = $1 AND revoked_at IS NULL
      `,
      [userId],
    );
    return rowCount ?? 0;
  }

  async updateActiveOrganization(
    sessionId: string,
    organizationId: string | null,
    tx?: Queryable,
  ): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `
      UPDATE sessions
      SET active_organization_id = $2
      WHERE id = $1
      `,
      [sessionId, organizationId],
    );
  }

  async clearActiveOrganizationForOrgUsers(
    organizationId: string,
    userIds?: string[],
    tx?: Queryable,
  ): Promise<void> {
    const runner = tx ?? this.db;
    if (userIds && userIds.length > 0) {
      await runner.query(
        `
        UPDATE sessions
        SET active_organization_id = NULL
        WHERE active_organization_id = $1
          AND user_id = ANY($2::uuid[])
        `,
        [organizationId, userIds],
      );
      return;
    }

    await runner.query(
      `
      UPDATE sessions
      SET active_organization_id = NULL
      WHERE active_organization_id = $1
      `,
      [organizationId],
    );
  }
}
