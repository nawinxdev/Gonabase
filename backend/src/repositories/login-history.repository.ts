import { Queryable } from "../config/database.js";
import {
  LoginHistoryAuthMethod,
  LoginHistoryEntity,
  LoginHistoryEventType,
  LoginHistoryStatus,
} from "../types/auth.types.js";

export interface RecordLoginHistoryParams {
  userId: string | null;
  emailAttempted?: string | null;
  eventType: LoginHistoryEventType;
  authMethod: LoginHistoryAuthMethod;
  status: LoginHistoryStatus;
  failureReason?: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  browser?: string | null;
  os?: string | null;
  deviceType?: string | null;
  sessionId?: string | null;
}

export interface FindLoginHistoryParams {
  userId: string;
  page: number;
  limit: number;
  status?: LoginHistoryStatus;
  authMethod?: LoginHistoryAuthMethod;
}

export interface PaginatedLoginHistory {
  items: LoginHistoryEntity[];
  total: number;
  page: number;
  limit: number;
}

export interface ILoginHistoryRepository {
  record(params: RecordLoginHistoryParams, tx?: Queryable): Promise<LoginHistoryEntity>;
  findPaginatedByUserId(
    params: FindLoginHistoryParams,
    tx?: Queryable,
  ): Promise<PaginatedLoginHistory>;
}

export class LoginHistoryRepository implements ILoginHistoryRepository {
  constructor(private readonly db: Queryable) {}

  async record(
    params: RecordLoginHistoryParams,
    tx?: Queryable,
  ): Promise<LoginHistoryEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<LoginHistoryEntity>(
      `
      INSERT INTO login_history (
        user_id, email_attempted, event_type, auth_method, status,
        failure_reason, ip_address, user_agent, browser, os, device_type, session_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::inet, $8, $9, $10, $11, $12)
      RETURNING id, user_id, email_attempted, event_type, auth_method, status, failure_reason,
                host(ip_address) AS ip_address, user_agent, browser, os, device_type, session_id, created_at
      `,
      [
        params.userId,
        params.emailAttempted ?? null,
        params.eventType,
        params.authMethod,
        params.status,
        params.failureReason ?? null,
        params.ipAddress,
        params.userAgent,
        params.browser ?? null,
        params.os ?? null,
        params.deviceType ?? null,
        params.sessionId ?? null,
      ],
    );
    return rows[0]!;
  }

  async findPaginatedByUserId(
    params: FindLoginHistoryParams,
    tx?: Queryable,
  ): Promise<PaginatedLoginHistory> {
    const runner = tx ?? this.db;
    const conditions = ["user_id = $1"];
    const values: unknown[] = [params.userId];

    if (params.status) {
      values.push(params.status);
      conditions.push(`status = $${values.length}`);
    }
    if (params.authMethod) {
      values.push(params.authMethod);
      conditions.push(`auth_method = $${values.length}`);
    }

    const whereClause = conditions.join(" AND ");
    const offset = (params.page - 1) * params.limit;

    const countResult = await runner.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM login_history WHERE ${whereClause}`,
      values,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const listValues = [...values, params.limit, offset];
    const { rows } = await runner.query<LoginHistoryEntity>(
      `
      SELECT id, user_id, email_attempted, event_type, auth_method, status, failure_reason,
             host(ip_address) AS ip_address, user_agent, browser, os, device_type, session_id, created_at
      FROM login_history
      WHERE ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${listValues.length - 1} OFFSET $${listValues.length}
      `,
      listValues,
    );

    return {
      items: rows,
      total,
      page: params.page,
      limit: params.limit,
    };
  }
}
