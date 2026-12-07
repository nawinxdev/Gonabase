import { Queryable } from "../config/database.js";
import {
  ApiKeyScope,
  ApiKeyType,
  AppAuthEventStatus,
  AppEnvironment,
  ApplicationApiKeyEntity,
  ApplicationAuthEventEntity,
  ApplicationEntity,
  ApplicationSettings,
  ApplicationUsageAnalytics,
  DEFAULT_APPLICATION_SETTINGS,
  MetadataMap,
} from "../types/auth.types.js";

export interface CreateApplicationParams {
  ownerUserId: string;
  organizationId?: string | null;
  name: string;
  slug: string;
  environment: AppEnvironment;
  description?: string | null;
  settings?: ApplicationSettings;
}

export interface UpdateApplicationParams {
  name?: string;
  description?: string | null;
  environment?: AppEnvironment;
  settings?: ApplicationSettings;
  allowedDomains?: string[];
  redirectUrls?: string[];
}

export interface CreateApiKeyParams {
  applicationId: string;
  createdBy: string;
  name: string;
  keyType: ApiKeyType;
  keyPrefix: string;
  keyHash: string;
  publishableKey?: string | null;
  scopes: ApiKeyScope[];
  expiresAt?: Date | null;
}

export interface RecordApiUsageParams {
  applicationId: string;
  apiKeyId?: string | null;
  keyType?: ApiKeyType | null;
  method: string;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  ipAddress?: string | null;
}

export interface RecordAppAuthEventParams {
  applicationId: string;
  userId?: string | null;
  email?: string | null;
  eventType: string;
  authMethod?: string | null;
  status: AppAuthEventStatus;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: MetadataMap;
}

export interface FindAppAuthEventsParams {
  applicationId: string;
  page: number;
  limit: number;
  eventType?: string;
  status?: AppAuthEventStatus;
  search?: string;
}

export interface PaginatedAppAuthEvents {
  items: ApplicationAuthEventEntity[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface IApplicationRepository {
  create(params: CreateApplicationParams, tx?: Queryable): Promise<ApplicationEntity>;
  findById(id: string, tx?: Queryable): Promise<ApplicationEntity | null>;
  findByOwnerAndSlug(
    ownerUserId: string,
    slug: string,
    tx?: Queryable,
  ): Promise<ApplicationEntity | null>;
  listByOwner(ownerUserId: string, tx?: Queryable): Promise<ApplicationEntity[]>;
  update(
    id: string,
    params: UpdateApplicationParams,
    tx?: Queryable,
  ): Promise<ApplicationEntity | null>;
  deleteById(id: string, tx?: Queryable): Promise<boolean>;

  createApiKey(
    params: CreateApiKeyParams,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity>;
  findApiKeyById(
    applicationId: string,
    keyId: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null>;
  findApiKeyByHash(
    keyHash: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null>;
  findApiKeyByPublishableValue(
    publishableKey: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null>;
  listApiKeys(applicationId: string, tx?: Queryable): Promise<ApplicationApiKeyEntity[]>;
  revokeApiKey(
    applicationId: string,
    keyId: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null>;
  touchApiKeyLastUsed(keyId: string, tx?: Queryable): Promise<void>;

  recordUsage(params: RecordApiUsageParams, tx?: Queryable): Promise<void>;
  getUsageAnalytics(
    applicationId: string,
    range: "24h" | "7d" | "30d",
    tx?: Queryable,
  ): Promise<ApplicationUsageAnalytics>;

  recordAuthEvent(
    params: RecordAppAuthEventParams,
    tx?: Queryable,
  ): Promise<ApplicationAuthEventEntity>;
  listAuthEvents(
    params: FindAppAuthEventsParams,
    tx?: Queryable,
  ): Promise<PaginatedAppAuthEvents>;
}

export class ApplicationRepository implements IApplicationRepository {
  constructor(private readonly db: Queryable) {}

  async create(
    params: CreateApplicationParams,
    tx?: Queryable,
  ): Promise<ApplicationEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationEntity>(
      `
      INSERT INTO applications (
        owner_user_id, organization_id, name, slug, environment, description, settings
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
      RETURNING id, owner_user_id, organization_id, name, slug, environment,
        description, allowed_domains, redirect_urls, settings, created_at, updated_at
      `,
      [
        params.ownerUserId,
        params.organizationId ?? null,
        params.name,
        params.slug.toLowerCase(),
        params.environment,
        params.description ?? null,
        JSON.stringify(params.settings ?? DEFAULT_APPLICATION_SETTINGS),
      ],
    );
    return rows[0]!;
  }

  async findById(id: string, tx?: Queryable): Promise<ApplicationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationEntity>(
      `
      SELECT id, owner_user_id, organization_id, name, slug, environment,
        description, allowed_domains, redirect_urls, settings, created_at, updated_at
      FROM applications
      WHERE id = $1
      `,
      [id],
    );
    return rows[0] ?? null;
  }

  async findByOwnerAndSlug(
    ownerUserId: string,
    slug: string,
    tx?: Queryable,
  ): Promise<ApplicationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationEntity>(
      `
      SELECT id, owner_user_id, organization_id, name, slug, environment,
        description, allowed_domains, redirect_urls, settings, created_at, updated_at
      FROM applications
      WHERE owner_user_id = $1 AND LOWER(slug) = LOWER($2)
      `,
      [ownerUserId, slug],
    );
    return rows[0] ?? null;
  }

  async listByOwner(ownerUserId: string, tx?: Queryable): Promise<ApplicationEntity[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationEntity>(
      `
      SELECT id, owner_user_id, organization_id, name, slug, environment,
        description, allowed_domains, redirect_urls, settings, created_at, updated_at
      FROM applications
      WHERE owner_user_id = $1
      ORDER BY created_at DESC
      `,
      [ownerUserId],
    );
    return rows;
  }

  async update(
    id: string,
    params: UpdateApplicationParams,
    tx?: Queryable,
  ): Promise<ApplicationEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationEntity>(
      `
      UPDATE applications
      SET
        name = CASE WHEN $2::boolean THEN $3 ELSE name END,
        description = CASE WHEN $4::boolean THEN $5 ELSE description END,
        environment = CASE WHEN $6::boolean THEN $7 ELSE environment END,
        settings = CASE WHEN $8::boolean THEN $9::jsonb ELSE settings END,
        allowed_domains = CASE WHEN $10::boolean THEN $11::jsonb ELSE allowed_domains END,
        redirect_urls = CASE WHEN $12::boolean THEN $13::jsonb ELSE redirect_urls END
      WHERE id = $1
      RETURNING id, owner_user_id, organization_id, name, slug, environment,
        description, allowed_domains, redirect_urls, settings, created_at, updated_at
      `,
      [
        id,
        params.name !== undefined,
        params.name ?? null,
        params.description !== undefined,
        params.description ?? null,
        params.environment !== undefined,
        params.environment ?? null,
        params.settings !== undefined,
        params.settings !== undefined ? JSON.stringify(params.settings) : null,
        params.allowedDomains !== undefined,
        params.allowedDomains !== undefined ? JSON.stringify(params.allowedDomains) : null,
        params.redirectUrls !== undefined,
        params.redirectUrls !== undefined ? JSON.stringify(params.redirectUrls) : null,
      ],
    );
    return rows[0] ?? null;
  }

  async deleteById(id: string, tx?: Queryable): Promise<boolean> {
    const runner = tx ?? this.db;
    const { rowCount } = await runner.query(`DELETE FROM applications WHERE id = $1`, [id]);
    return (rowCount ?? 0) > 0;
  }

  async createApiKey(
    params: CreateApiKeyParams,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationApiKeyEntity>(
      `
      INSERT INTO application_api_keys (
        application_id, created_by, name, key_type, key_prefix, key_hash,
        publishable_key, scopes, expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
      RETURNING id, application_id, created_by, name, key_type, key_prefix,
        key_hash, publishable_key, scopes, last_used_at, expires_at, revoked_at, created_at
      `,
      [
        params.applicationId,
        params.createdBy,
        params.name,
        params.keyType,
        params.keyPrefix,
        params.keyHash,
        params.publishableKey ?? null,
        JSON.stringify(params.scopes),
        params.expiresAt ?? null,
      ],
    );
    return rows[0]!;
  }

  async findApiKeyById(
    applicationId: string,
    keyId: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationApiKeyEntity>(
      `
      SELECT id, application_id, created_by, name, key_type, key_prefix,
        key_hash, publishable_key, scopes, last_used_at, expires_at, revoked_at, created_at
      FROM application_api_keys
      WHERE application_id = $1 AND id = $2
      `,
      [applicationId, keyId],
    );
    return rows[0] ?? null;
  }

  async findApiKeyByHash(
    keyHash: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationApiKeyEntity>(
      `
      SELECT id, application_id, created_by, name, key_type, key_prefix,
        key_hash, publishable_key, scopes, last_used_at, expires_at, revoked_at, created_at
      FROM application_api_keys
      WHERE key_hash = $1
      `,
      [keyHash],
    );
    return rows[0] ?? null;
  }

  async findApiKeyByPublishableValue(
    publishableKey: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationApiKeyEntity>(
      `
      SELECT id, application_id, created_by, name, key_type, key_prefix,
        key_hash, publishable_key, scopes, last_used_at, expires_at, revoked_at, created_at
      FROM application_api_keys
      WHERE publishable_key = $1
      `,
      [publishableKey],
    );
    return rows[0] ?? null;
  }

  async listApiKeys(
    applicationId: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity[]> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationApiKeyEntity>(
      `
      SELECT id, application_id, created_by, name, key_type, key_prefix,
        key_hash, publishable_key, scopes, last_used_at, expires_at, revoked_at, created_at
      FROM application_api_keys
      WHERE application_id = $1
      ORDER BY created_at DESC
      `,
      [applicationId],
    );
    return rows;
  }

  async revokeApiKey(
    applicationId: string,
    keyId: string,
    tx?: Queryable,
  ): Promise<ApplicationApiKeyEntity | null> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationApiKeyEntity>(
      `
      UPDATE application_api_keys
      SET revoked_at = COALESCE(revoked_at, NOW())
      WHERE application_id = $1 AND id = $2
      RETURNING id, application_id, created_by, name, key_type, key_prefix,
        key_hash, publishable_key, scopes, last_used_at, expires_at, revoked_at, created_at
      `,
      [applicationId, keyId],
    );
    return rows[0] ?? null;
  }

  async touchApiKeyLastUsed(keyId: string, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `UPDATE application_api_keys SET last_used_at = NOW() WHERE id = $1`,
      [keyId],
    );
  }

  async recordUsage(params: RecordApiUsageParams, tx?: Queryable): Promise<void> {
    const runner = tx ?? this.db;
    await runner.query(
      `
      INSERT INTO application_api_usage (
        application_id, api_key_id, key_type, method, endpoint, status_code, latency_ms, ip_address
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::inet)
      `,
      [
        params.applicationId,
        params.apiKeyId ?? null,
        params.keyType ?? null,
        params.method,
        params.endpoint,
        params.statusCode,
        params.latencyMs,
        params.ipAddress ?? null,
      ],
    );
  }

  async getUsageAnalytics(
    applicationId: string,
    range: "24h" | "7d" | "30d",
    tx?: Queryable,
  ): Promise<ApplicationUsageAnalytics> {
    const runner = tx ?? this.db;
    const hours = range === "24h" ? 24 : range === "7d" ? 24 * 7 : 24 * 30;
    const truncUnit = range === "24h" ? "hour" : "day";

    const summaryRes = await runner.query<{
      total: string;
      success_count: string;
      client_err: string;
      server_err: string;
      avg_latency: string | null;
      p95_latency: string | null;
      pub_count: string;
      sec_count: string;
    }>(
      `
      SELECT
        COUNT(*)::text AS total,
        COUNT(*) FILTER (WHERE status_code < 400)::text AS success_count,
        COUNT(*) FILTER (WHERE status_code >= 400 AND status_code < 500)::text AS client_err,
        COUNT(*) FILTER (WHERE status_code >= 500)::text AS server_err,
        COALESCE(ROUND(AVG(latency_ms))::text, '0') AS avg_latency,
        COALESCE(ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms))::text, '0') AS p95_latency,
        COUNT(*) FILTER (WHERE key_type = 'publishable')::text AS pub_count,
        COUNT(*) FILTER (WHERE key_type = 'secret')::text AS sec_count
      FROM application_api_usage
      WHERE application_id = $1
        AND created_at >= NOW() - ($2 * INTERVAL '1 hour')
      `,
      [applicationId, hours],
    );

    const row = summaryRes.rows[0];
    const totalRequests = Number.parseInt(row?.total ?? "0", 10);
    const successCount = Number.parseInt(row?.success_count ?? "0", 10);
    const clientErrorCount = Number.parseInt(row?.client_err ?? "0", 10);
    const serverErrorCount = Number.parseInt(row?.server_err ?? "0", 10);

    const bucketsRes = await runner.query<{
      bucket: Date;
      total: string;
      errors: string;
    }>(
      `
      SELECT
        date_trunc($3, created_at) AS bucket,
        COUNT(*)::text AS total,
        COUNT(*) FILTER (WHERE status_code >= 400)::text AS errors
      FROM application_api_usage
      WHERE application_id = $1
        AND created_at >= NOW() - ($2 * INTERVAL '1 hour')
      GROUP BY 1
      ORDER BY 1 ASC
      `,
      [applicationId, hours, truncUnit],
    );

    const topRes = await runner.query<{
      endpoint: string;
      method: string;
      count: string;
      avg_latency: string;
    }>(
      `
      SELECT
        endpoint,
        method,
        COUNT(*)::text AS count,
        ROUND(AVG(latency_ms))::text AS avg_latency
      FROM application_api_usage
      WHERE application_id = $1
        AND created_at >= NOW() - ($2 * INTERVAL '1 hour')
      GROUP BY endpoint, method
      ORDER BY COUNT(*) DESC
      LIMIT 10
      `,
      [applicationId, hours],
    );

    return {
      range,
      totalRequests,
      successCount,
      clientErrorCount,
      serverErrorCount,
      errorRate:
        totalRequests > 0
          ? Number((((clientErrorCount + serverErrorCount) / totalRequests) * 100).toFixed(2))
          : 0,
      avgLatencyMs: Number.parseInt(row?.avg_latency ?? "0", 10),
      p95LatencyMs: Number.parseInt(row?.p95_latency ?? "0", 10),
      publishableRequests: Number.parseInt(row?.pub_count ?? "0", 10),
      secretRequests: Number.parseInt(row?.sec_count ?? "0", 10),
      buckets: bucketsRes.rows.map((b) => ({
        bucket: b.bucket.toISOString(),
        total: Number.parseInt(b.total, 10),
        errors: Number.parseInt(b.errors, 10),
      })),
      topEndpoints: topRes.rows.map((t) => ({
        endpoint: t.endpoint,
        method: t.method,
        count: Number.parseInt(t.count, 10),
        avgLatencyMs: Number.parseInt(t.avg_latency, 10),
      })),
    };
  }

  async recordAuthEvent(
    params: RecordAppAuthEventParams,
    tx?: Queryable,
  ): Promise<ApplicationAuthEventEntity> {
    const runner = tx ?? this.db;
    const { rows } = await runner.query<ApplicationAuthEventEntity>(
      `
      INSERT INTO application_auth_events (
        application_id, user_id, email, event_type, auth_method, status,
        reason, ip_address, user_agent, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::inet, $9, $10::jsonb)
      RETURNING id, application_id, user_id, email, event_type, auth_method, status,
        reason, host(ip_address) AS ip_address, user_agent, metadata, created_at
      `,
      [
        params.applicationId,
        params.userId ?? null,
        params.email ?? null,
        params.eventType,
        params.authMethod ?? null,
        params.status,
        params.reason ?? null,
        params.ipAddress ?? null,
        params.userAgent ?? null,
        JSON.stringify(params.metadata ?? {}),
      ],
    );
    return rows[0]!;
  }

  async listAuthEvents(
    params: FindAppAuthEventsParams,
    tx?: Queryable,
  ): Promise<PaginatedAppAuthEvents> {
    const runner = tx ?? this.db;
    const offset = (params.page - 1) * params.limit;
    const eventType = params.eventType ?? null;
    const status = params.status ?? null;
    const search = params.search ? `%${params.search}%` : null;

    const countRes = await runner.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM application_auth_events
      WHERE application_id = $1
        AND ($2::text IS NULL OR event_type = $2)
        AND ($3::text IS NULL OR status = $3)
        AND ($4::text IS NULL OR email ILIKE $4 OR event_type ILIKE $4)
      `,
      [params.applicationId, eventType, status, search],
    );
    const total = Number.parseInt(countRes.rows[0]?.count ?? "0", 10);

    const dataRes = await runner.query<ApplicationAuthEventEntity>(
      `
      SELECT id, application_id, user_id, email, event_type, auth_method, status,
        reason, host(ip_address) AS ip_address, user_agent, metadata, created_at
      FROM application_auth_events
      WHERE application_id = $1
        AND ($2::text IS NULL OR event_type = $2)
        AND ($3::text IS NULL OR status = $3)
        AND ($4::text IS NULL OR email ILIKE $4 OR event_type ILIKE $4)
      ORDER BY created_at DESC
      LIMIT $5 OFFSET $6
      `,
      [params.applicationId, eventType, status, search, params.limit, offset],
    );

    return {
      items: dataRes.rows,
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    };
  }
}
