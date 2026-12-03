import { Queryable } from "../config/database.js";
import { TrustedDeviceEntity } from "../types/auth.types.js";

export interface CreateTrustedDeviceParams {
  userId: string;
  tokenHash: string;
  deviceName: string;
  browser: string | null;
  os: string | null;
  deviceType: string | null;
  ipAddress: string | null;
  expiresAt: Date;
}

const DEVICE_COLUMNS = `
  id, user_id, token_hash, device_name, browser, os, device_type,
  host(ip_address) AS ip_address, last_used_at, expires_at, revoked_at, created_at
`;

export interface ITrustedDeviceRepository {
  create(params: CreateTrustedDeviceParams, tx?: Queryable): Promise<TrustedDeviceEntity>;
  findValidByTokenHash(
    userId: string,
    tokenHash: string,
    tx?: Queryable,
  ): Promise<TrustedDeviceEntity | null>;
  listActiveByUserId(userId: string, tx?: Queryable): Promise<TrustedDeviceEntity[]>;
  renameById(
    id: string,
    userId: string,
    deviceName: string,
    tx?: Queryable,
  ): Promise<TrustedDeviceEntity | null>;
  touchLastUsed(id: string, ipAddress: string | null, tx?: Queryable): Promise<void>;
  revokeById(id: string, userId: string, tx?: Queryable): Promise<boolean>;
  revokeAllForUser(userId: string, tx?: Queryable): Promise<number>;
}

export class TrustedDeviceRepository implements ITrustedDeviceRepository {
  constructor(private readonly db: Queryable) {}

  async create(
    params: CreateTrustedDeviceParams,
    tx?: Queryable,
  ): Promise<TrustedDeviceEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<TrustedDeviceEntity>(
      `
      INSERT INTO trusted_devices (
        user_id, token_hash, device_name, browser, os, device_type, ip_address, expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::inet, $8)
      RETURNING ${DEVICE_COLUMNS}
      `,
      [
        params.userId,
        params.tokenHash,
        params.deviceName,
        params.browser,
        params.os,
        params.deviceType,
        params.ipAddress,
        params.expiresAt,
      ],
    );
    return rows[0]!;
  }

  async findValidByTokenHash(
    userId: string,
    tokenHash: string,
    tx?: Queryable,
  ): Promise<TrustedDeviceEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<TrustedDeviceEntity>(
      `
      SELECT ${DEVICE_COLUMNS}
      FROM trusted_devices
      WHERE user_id = $1
        AND token_hash = $2
        AND revoked_at IS NULL
        AND expires_at > NOW()
      `,
      [userId, tokenHash],
    );
    return rows[0] ?? null;
  }

  async listActiveByUserId(
    userId: string,
    tx?: Queryable,
  ): Promise<TrustedDeviceEntity[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<TrustedDeviceEntity>(
      `
      SELECT ${DEVICE_COLUMNS}
      FROM trusted_devices
      WHERE user_id = $1
        AND revoked_at IS NULL
        AND expires_at > NOW()
      ORDER BY last_used_at DESC
      `,
      [userId],
    );
    return rows;
  }

  async renameById(
    id: string,
    userId: string,
    deviceName: string,
    tx?: Queryable,
  ): Promise<TrustedDeviceEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<TrustedDeviceEntity>(
      `
      UPDATE trusted_devices
      SET device_name = $3
      WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
      RETURNING ${DEVICE_COLUMNS}
      `,
      [id, userId, deviceName],
    );
    return rows[0] ?? null;
  }

  async touchLastUsed(
    id: string,
    ipAddress: string | null,
    tx?: Queryable,
  ): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `
      UPDATE trusted_devices
      SET last_used_at = NOW(),
          ip_address = COALESCE($2::inet, ip_address)
      WHERE id = $1
      `,
      [id, ipAddress],
    );
  }

  async revokeById(id: string, userId: string, tx?: Queryable): Promise<boolean> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `
      UPDATE trusted_devices
      SET revoked_at = NOW()
      WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
      `,
      [id, userId],
    );
    return (rowCount ?? 0) > 0;
  }

  async revokeAllForUser(userId: string, tx?: Queryable): Promise<number> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(
      `
      UPDATE trusted_devices
      SET revoked_at = NOW()
      WHERE user_id = $1 AND revoked_at IS NULL
      `,
      [userId],
    );
    return rowCount ?? 0;
  }
}
