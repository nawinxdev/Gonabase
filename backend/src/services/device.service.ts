import { ITrustedDeviceRepository } from "../repositories/trusted-device.repository.js";
import { TokenService } from "./token.service.js";
import { PublicTrustedDevice } from "../types/auth.types.js";
import { NotFoundError } from "../utils/errors.js";

export class DeviceService {
  constructor(
    private readonly trustedDeviceRepository: ITrustedDeviceRepository,
    private readonly tokenService: TokenService,
  ) {}

  async listTrustedDevices(
    userId: string,
    currentDeviceToken?: string,
  ): Promise<PublicTrustedDevice[]> {
    const currentHash = currentDeviceToken
      ? this.tokenService.hashOpaqueToken(currentDeviceToken)
      : null;

    const devices = await this.trustedDeviceRepository.listActiveByUserId(userId);
    return devices.map((device) => ({
      id: device.id,
      deviceName: device.device_name,
      browser: device.browser,
      os: device.os,
      deviceType: device.device_type,
      ipAddress: device.ip_address,
      lastUsedAt: device.last_used_at.toISOString(),
      expiresAt: device.expires_at.toISOString(),
      createdAt: device.created_at.toISOString(),
      isCurrent: Boolean(currentHash && device.token_hash === currentHash),
    }));
  }

  async renameTrustedDevice(
    userId: string,
    deviceId: string,
    deviceName: string,
    currentDeviceToken?: string,
  ): Promise<PublicTrustedDevice> {
    const updated = await this.trustedDeviceRepository.renameById(
      deviceId,
      userId,
      deviceName,
    );
    if (!updated) {
      throw new NotFoundError("Trusted device not found", "DEVICE_NOT_FOUND");
    }

    const currentHash = currentDeviceToken
      ? this.tokenService.hashOpaqueToken(currentDeviceToken)
      : null;

    return {
      id: updated.id,
      deviceName: updated.device_name,
      browser: updated.browser,
      os: updated.os,
      deviceType: updated.device_type,
      ipAddress: updated.ip_address,
      lastUsedAt: updated.last_used_at.toISOString(),
      expiresAt: updated.expires_at.toISOString(),
      createdAt: updated.created_at.toISOString(),
      isCurrent: Boolean(currentHash && updated.token_hash === currentHash),
    };
  }

  async revokeTrustedDevice(userId: string, deviceId: string): Promise<void> {
    const revoked = await this.trustedDeviceRepository.revokeById(deviceId, userId);
    if (!revoked) {
      throw new NotFoundError("Trusted device not found", "DEVICE_NOT_FOUND");
    }
  }

  async revokeAllTrustedDevices(userId: string): Promise<{ revokedDevices: number }> {
    const revokedDevices = await this.trustedDeviceRepository.revokeAllForUser(userId);
    return { revokedDevices };
  }
}
