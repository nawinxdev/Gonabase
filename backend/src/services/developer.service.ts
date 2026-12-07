import crypto from "node:crypto";
import { IApplicationRepository } from "../repositories/application.repository.js";
import { IUserRepository } from "../repositories/user.repository.js";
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
  PublicApplication,
  PublicApplicationApiKey,
  PublicApplicationAuthEvent,
  PublicUser,
  RequestMeta,
  toPublicUser,
} from "../types/auth.types.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { AuthService, TransactionRunner } from "./auth.service.js";
import { TokenService } from "./token.service.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function envPrefix(env: AppEnvironment): string {
  if (env === "production") return "live";
  if (env === "staging") return "stg";
  return "dev";
}

function slugifyAppName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base.length >= 2 ? base : `app-${Date.now().toString(36)}`;
}

export function toPublicApplication(app: ApplicationEntity): PublicApplication {
  return {
    id: app.id,
    ownerUserId: app.owner_user_id,
    organizationId: app.organization_id ?? null,
    name: app.name,
    slug: app.slug,
    environment: app.environment,
    description: app.description ?? null,
    allowedDomains: Array.isArray(app.allowed_domains) ? app.allowed_domains : [],
    redirectUrls: Array.isArray(app.redirect_urls) ? app.redirect_urls : [],
    settings: { ...DEFAULT_APPLICATION_SETTINGS, ...(app.settings ?? {}) },
    createdAt: app.created_at.toISOString(),
    updatedAt: app.updated_at.toISOString(),
  };
}

export function toPublicApiKey(key: ApplicationApiKeyEntity): PublicApplicationApiKey {
  const isExpired = key.expires_at ? key.expires_at.getTime() <= Date.now() : false;
  const status = key.revoked_at ? "revoked" : isExpired ? "expired" : "active";
  return {
    id: key.id,
    applicationId: key.application_id,
    name: key.name,
    keyType: key.key_type,
    keyPrefix: key.key_prefix,
    publishableKey: key.key_type === "publishable" ? key.publishable_key : null,
    scopes: Array.isArray(key.scopes) ? key.scopes : [],
    status,
    lastUsedAt: key.last_used_at ? key.last_used_at.toISOString() : null,
    expiresAt: key.expires_at ? key.expires_at.toISOString() : null,
    revokedAt: key.revoked_at ? key.revoked_at.toISOString() : null,
    createdAt: key.created_at.toISOString(),
  };
}

export function toPublicAuthEvent(
  event: ApplicationAuthEventEntity,
): PublicApplicationAuthEvent {
  return {
    id: event.id,
    applicationId: event.application_id,
    userId: event.user_id ?? null,
    email: event.email ?? null,
    eventType: event.event_type,
    authMethod: event.auth_method ?? null,
    status: event.status,
    reason: event.reason ?? null,
    ipAddress: event.ip_address ?? null,
    userAgent: event.user_agent ?? null,
    metadata: event.metadata ?? {},
    createdAt: event.created_at.toISOString(),
  };
}

export interface DeveloperServiceDeps {
  applicationRepository: IApplicationRepository;
  userRepository: IUserRepository;
  authService: AuthService;
  tokenService: TokenService;
  withTransaction: TransactionRunner;
}

export class DeveloperService {
  constructor(private readonly deps: DeveloperServiceDeps) {}

  private generateKeyMaterial(
    keyType: ApiKeyType,
    environment: AppEnvironment,
  ): { rawKey: string; keyPrefix: string; keyHash: string } {
    const prefix = `${keyType === "publishable" ? "pk" : "sk"}_${envPrefix(environment)}_`;
    const randomPart = crypto.randomBytes(24).toString("base64url");
    const rawKey = `${prefix}${randomPart}`;
    const keyPrefix = rawKey.slice(0, prefix.length + 8);
    const keyHash = this.deps.tokenService.hashOpaqueToken(rawKey);
    return { rawKey, keyPrefix, keyHash };
  }

  private async assertAppOwnership(
    appId: string,
    userId: string,
  ): Promise<ApplicationEntity> {
    const app = await this.deps.applicationRepository.findById(appId);
    if (!app) {
      throw new NotFoundError("Application not found", "APP_NOT_FOUND");
    }
    if (app.owner_user_id !== userId) {
      throw new ForbiddenError(
        "You do not have access to this application",
        "APP_ACCESS_DENIED",
      );
    }
    return app;
  }

  async registerDeveloper(input: {
    email: string;
    password: string;
    name: string;
    companyName?: string;
  }): Promise<{ user: PublicUser }> {
    const { user } = await this.deps.authService.register({
      email: input.email,
      password: input.password,
      name: input.name,
    });
    const updated = await this.deps.userRepository.setDeveloperStatus(
      user.id,
      true,
      input.companyName ?? null,
    );
    return { user: updated ? toPublicUser(updated) : user };
  }

  async enrollDeveloper(
    userId: string,
    companyName?: string,
  ): Promise<{ user: PublicUser }> {
    const existing = await this.deps.userRepository.findById(userId);
    if (!existing || existing.status === "suspended") {
      throw new ForbiddenError("Account is not active", "ACCOUNT_SUSPENDED");
    }
    const updated = await this.deps.userRepository.setDeveloperStatus(
      userId,
      true,
      companyName ?? null,
    );
    return { user: toPublicUser(updated!) };
  }

  async createApplication(
    userId: string,
    input: {
      name: string;
      slug?: string;
      environment: AppEnvironment;
      organizationId?: string | null;
      description?: string | null;
    },
    meta: RequestMeta,
  ): Promise<{
    application: PublicApplication;
    publishableKey: PublicApplicationApiKey;
    secretKey: { key: PublicApplicationApiKey; rawSecretKey: string };
  }> {
    const slug = input.slug ? input.slug.toLowerCase() : slugifyAppName(input.name);
    const existing = await this.deps.applicationRepository.findByOwnerAndSlug(userId, slug);
    if (existing) {
      throw new ConflictError(
        "You already have an application with this slug",
        "APP_SLUG_TAKEN",
      );
    }

    const pubMat = this.generateKeyMaterial("publishable", input.environment);
    const secMat = this.generateKeyMaterial("secret", input.environment);

    const created = await this.deps.withTransaction(async (tx) => {
      const app = await this.deps.applicationRepository.create(
        {
          ownerUserId: userId,
          organizationId: input.organizationId ?? null,
          name: input.name.trim(),
          slug,
          environment: input.environment,
          description: input.description ?? null,
          settings: { ...DEFAULT_APPLICATION_SETTINGS },
        },
        tx,
      );

      const pubKey = await this.deps.applicationRepository.createApiKey(
        {
          applicationId: app.id,
          createdBy: userId,
          name: "Default Publishable Key",
          keyType: "publishable",
          keyPrefix: pubMat.keyPrefix,
          keyHash: pubMat.keyHash,
          publishableKey: pubMat.rawKey,
          scopes: ["auth:read", "auth:write"],
        },
        tx,
      );

      const secKey = await this.deps.applicationRepository.createApiKey(
        {
          applicationId: app.id,
          createdBy: userId,
          name: "Default Secret Key",
          keyType: "secret",
          keyPrefix: secMat.keyPrefix,
          keyHash: secMat.keyHash,
          scopes: ["auth:read", "auth:write", "users:read", "sessions:read", "analytics:read"],
        },
        tx,
      );

      await this.deps.applicationRepository.recordAuthEvent(
        {
          applicationId: app.id,
          userId,
          eventType: "app.created",
          status: "success",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { environment: app.environment, slug: app.slug },
        },
        tx,
      );

      return { app, pubKey, secKey };
    });

    return {
      application: toPublicApplication(created.app),
      publishableKey: toPublicApiKey(created.pubKey),
      secretKey: {
        key: toPublicApiKey(created.secKey),
        rawSecretKey: secMat.rawKey,
      },
    };
  }

  async listApplications(userId: string): Promise<PublicApplication[]> {
    const apps = await this.deps.applicationRepository.listByOwner(userId);
    return apps.map(toPublicApplication);
  }

  async getApplication(userId: string, appId: string): Promise<PublicApplication> {
    const app = await this.assertAppOwnership(appId, userId);
    return toPublicApplication(app);
  }

  async updateApplicationSettings(
    userId: string,
    appId: string,
    input: {
      name?: string;
      description?: string | null;
      environment?: AppEnvironment;
      settings?: Partial<ApplicationSettings>;
    },
    meta: RequestMeta,
  ): Promise<PublicApplication> {
    const existing = await this.assertAppOwnership(appId, userId);
    const mergedSettings: ApplicationSettings | undefined = input.settings
      ? {
          ...DEFAULT_APPLICATION_SETTINGS,
          ...(existing.settings ?? {}),
          ...input.settings,
        }
      : undefined;

    const updated = await this.deps.withTransaction(async (tx) => {
      const app = await this.deps.applicationRepository.update(
        appId,
        {
          name: input.name?.trim(),
          description: input.description,
          environment: input.environment,
          settings: mergedSettings,
        },
        tx,
      );
      await this.deps.applicationRepository.recordAuthEvent(
        {
          applicationId: appId,
          userId,
          eventType: "app.settings_updated",
          status: "success",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return app!;
    });

    return toPublicApplication(updated);
  }

  async updateAllowedDomains(
    userId: string,
    appId: string,
    allowedDomains: string[],
    meta: RequestMeta,
  ): Promise<PublicApplication> {
    await this.assertAppOwnership(appId, userId);
    const normalized = Array.from(
      new Set(allowedDomains.map((d) => d.trim().replace(/\/$/, "").toLowerCase())),
    );

    const updated = await this.deps.withTransaction(async (tx) => {
      const app = await this.deps.applicationRepository.update(
        appId,
        { allowedDomains: normalized },
        tx,
      );
      await this.deps.applicationRepository.recordAuthEvent(
        {
          applicationId: appId,
          userId,
          eventType: "app.domains_updated",
          status: "success",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { count: normalized.length },
        },
        tx,
      );
      return app!;
    });

    return toPublicApplication(updated);
  }

  async updateRedirectUrls(
    userId: string,
    appId: string,
    redirectUrls: string[],
    meta: RequestMeta,
  ): Promise<PublicApplication> {
    await this.assertAppOwnership(appId, userId);
    const normalized = Array.from(new Set(redirectUrls.map((u) => u.trim())));

    const updated = await this.deps.withTransaction(async (tx) => {
      const app = await this.deps.applicationRepository.update(
        appId,
        { redirectUrls: normalized },
        tx,
      );
      await this.deps.applicationRepository.recordAuthEvent(
        {
          applicationId: appId,
          userId,
          eventType: "app.redirects_updated",
          status: "success",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { count: normalized.length },
        },
        tx,
      );
      return app!;
    });

    return toPublicApplication(updated);
  }

  async deleteApplication(userId: string, appId: string): Promise<void> {
    await this.assertAppOwnership(appId, userId);
    await this.deps.applicationRepository.deleteById(appId);
  }

  async listApiKeys(userId: string, appId: string): Promise<PublicApplicationApiKey[]> {
    await this.assertAppOwnership(appId, userId);
    const keys = await this.deps.applicationRepository.listApiKeys(appId);
    return keys.map(toPublicApiKey);
  }

  async createApiKey(
    userId: string,
    appId: string,
    input: {
      name: string;
      keyType: ApiKeyType;
      scopes: ApiKeyScope[];
      expiresInDays?: number | null;
    },
    meta: RequestMeta,
  ): Promise<{ apiKey: PublicApplicationApiKey; rawKey: string }> {
    const app = await this.assertAppOwnership(appId, userId);
    const mat = this.generateKeyMaterial(input.keyType, app.environment);
    const expiresAt = input.expiresInDays
      ? new Date(Date.now() + input.expiresInDays * MS_PER_DAY)
      : null;

    const created = await this.deps.withTransaction(async (tx) => {
      const key = await this.deps.applicationRepository.createApiKey(
        {
          applicationId: appId,
          createdBy: userId,
          name: input.name.trim(),
          keyType: input.keyType,
          keyPrefix: mat.keyPrefix,
          keyHash: mat.keyHash,
          publishableKey: input.keyType === "publishable" ? mat.rawKey : null,
          scopes: Array.from(new Set(input.scopes)),
          expiresAt,
        },
        tx,
      );

      await this.deps.applicationRepository.recordAuthEvent(
        {
          applicationId: appId,
          userId,
          eventType: "api_key.created",
          status: "success",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { keyType: input.keyType, keyPrefix: mat.keyPrefix },
        },
        tx,
      );

      return key;
    });

    return {
      apiKey: toPublicApiKey(created),
      rawKey: mat.rawKey,
    };
  }

  async rotateApiKey(
    userId: string,
    appId: string,
    keyId: string,
    meta: RequestMeta,
  ): Promise<{ apiKey: PublicApplicationApiKey; rawKey: string }> {
    const app = await this.assertAppOwnership(appId, userId);
    const existing = await this.deps.applicationRepository.findApiKeyById(appId, keyId);
    if (!existing) {
      throw new NotFoundError("API key not found", "API_KEY_NOT_FOUND");
    }
    if (existing.revoked_at) {
      throw new ValidationError("Cannot rotate an already revoked API key");
    }

    const mat = this.generateKeyMaterial(existing.key_type, app.environment);

    const rotated = await this.deps.withTransaction(async (tx) => {
      await this.deps.applicationRepository.revokeApiKey(appId, keyId, tx);
      const next = await this.deps.applicationRepository.createApiKey(
        {
          applicationId: appId,
          createdBy: userId,
          name: existing.name,
          keyType: existing.key_type,
          keyPrefix: mat.keyPrefix,
          keyHash: mat.keyHash,
          publishableKey: existing.key_type === "publishable" ? mat.rawKey : null,
          scopes: existing.scopes,
          expiresAt: existing.expires_at,
        },
        tx,
      );

      await this.deps.applicationRepository.recordAuthEvent(
        {
          applicationId: appId,
          userId,
          eventType: "api_key.rotated",
          status: "success",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { previousPrefix: existing.key_prefix, newPrefix: mat.keyPrefix },
        },
        tx,
      );

      return next;
    });

    return {
      apiKey: toPublicApiKey(rotated),
      rawKey: mat.rawKey,
    };
  }

  async revokeApiKey(
    userId: string,
    appId: string,
    keyId: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.assertAppOwnership(appId, userId);
    const existing = await this.deps.applicationRepository.findApiKeyById(appId, keyId);
    if (!existing) {
      throw new NotFoundError("API key not found", "API_KEY_NOT_FOUND");
    }

    await this.deps.withTransaction(async (tx) => {
      await this.deps.applicationRepository.revokeApiKey(appId, keyId, tx);
      await this.deps.applicationRepository.recordAuthEvent(
        {
          applicationId: appId,
          userId,
          eventType: "api_key.revoked",
          status: "success",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { keyType: existing.key_type, keyPrefix: existing.key_prefix },
        },
        tx,
      );
    });
  }

  async getUsageAnalytics(
    userId: string,
    appId: string,
    range: "24h" | "7d" | "30d",
  ): Promise<ApplicationUsageAnalytics> {
    await this.assertAppOwnership(appId, userId);
    return this.deps.applicationRepository.getUsageAnalytics(appId, range);
  }

  async listAuthEvents(
    userId: string,
    appId: string,
    query: {
      page: number;
      limit: number;
      eventType?: string;
      status?: AppAuthEventStatus;
      search?: string;
    },
  ): Promise<{
    items: PublicApplicationAuthEvent[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    await this.assertAppOwnership(appId, userId);
    const result = await this.deps.applicationRepository.listAuthEvents({
      applicationId: appId,
      page: query.page,
      limit: query.limit,
      eventType: query.eventType,
      status: query.status,
      search: query.search,
    });
    return {
      items: result.items.map(toPublicAuthEvent),
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    };
  }
}
