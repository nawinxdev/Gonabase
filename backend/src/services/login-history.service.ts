import { Queryable } from "../config/database.js";
import { ILoginHistoryRepository } from "../repositories/login-history.repository.js";
import {
  LoginHistoryAuthMethod,
  LoginHistoryEventType,
  LoginHistoryStatus,
  PublicLoginHistoryItem,
  RequestMeta,
} from "../types/auth.types.js";
import { LoginHistoryQuery } from "../schemas/advanced-auth.schemas.js";
import { parseDeviceMeta } from "../utils/device.js";

export interface RecordEventInput {
  userId: string | null;
  emailAttempted?: string | null;
  eventType: LoginHistoryEventType;
  authMethod: LoginHistoryAuthMethod;
  status: LoginHistoryStatus;
  failureReason?: string | null;
  meta: RequestMeta;
  sessionId?: string | null;
}

export class LoginHistoryService {
  constructor(private readonly loginHistoryRepository: ILoginHistoryRepository) {}

  async recordEvent(input: RecordEventInput, tx?: Queryable): Promise<void> {
    const device = parseDeviceMeta(input.meta.userAgent);
    await this.loginHistoryRepository.record(
      {
        userId: input.userId,
        emailAttempted: input.emailAttempted ?? null,
        eventType: input.eventType,
        authMethod: input.authMethod,
        status: input.status,
        failureReason: input.failureReason ?? null,
        ipAddress: input.meta.ipAddress,
        userAgent: input.meta.userAgent,
        browser: device.browser,
        os: device.os,
        deviceType: device.deviceType,
        sessionId: input.sessionId ?? null,
      },
      tx,
    );
  }

  async listUserHistory(
    userId: string,
    query: LoginHistoryQuery,
  ): Promise<{
    items: PublicLoginHistoryItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const result = await this.loginHistoryRepository.findPaginatedByUserId({
      userId,
      page: query.page,
      limit: query.limit,
      status: query.status,
      authMethod: query.authMethod,
    });

    return {
      items: result.items.map((item) => ({
        id: item.id,
        eventType: item.event_type,
        authMethod: item.auth_method,
        status: item.status,
        failureReason: item.failure_reason,
        ipAddress: item.ip_address,
        browser: item.browser,
        os: item.os,
        deviceType: item.device_type,
        createdAt: item.created_at.toISOString(),
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    };
  }
}
