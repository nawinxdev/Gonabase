import crypto from "node:crypto";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

export interface IAvatarStorageService {
  isConfigured(): boolean;
  uploadAvatar(userId: string, dataUrl: string): Promise<string>;
  deleteAvatar(userId: string, currentAvatarUrl?: string | null): Promise<void>;
}

interface CloudinaryUploadResponse {
  secure_url?: string;
  error?: { message?: string };
}

interface CloudinaryDestroyResponse {
  result?: string;
  error?: { message?: string };
}

/**
 * Signed REST client for Cloudinary avatar uploads and deletions.
 * Falls back to disabled when CLOUDINARY_* env vars are not provided.
 */
export class CloudinaryAvatarStorageService implements IAvatarStorageService {
  private readonly cloudName = env.CLOUDINARY_CLOUD_NAME;
  private readonly apiKey = env.CLOUDINARY_API_KEY;
  private readonly apiSecret = env.CLOUDINARY_API_SECRET;
  private readonly folder = env.CLOUDINARY_FOLDER;

  isConfigured(): boolean {
    return Boolean(this.cloudName && this.apiKey && this.apiSecret);
  }

  private signParams(params: Record<string, string>): string {
    const sorted = Object.keys(params)
      .sort()
      .map((key) => `${key}=${params[key]}`)
      .join("&");

    return crypto
      .createHash("sha1")
      .update(`${sorted}${this.apiSecret}`)
      .digest("hex");
  }

  async uploadAvatar(userId: string, dataUrl: string): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("Cloudinary storage is not configured");
    }

    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = `avatar_${userId}`;
    const transformation = "c_fill,g_face,w_512,h_512,f_auto,q_auto";

    const signedParams: Record<string, string> = {
      folder: this.folder,
      invalidate: "true",
      overwrite: "true",
      public_id: publicId,
      timestamp,
      transformation,
    };
    const signature = this.signParams(signedParams);

    const body = new URLSearchParams({
      ...signedParams,
      file: dataUrl,
      api_key: this.apiKey!,
      signature,
    });

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName!)}/image/upload`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      },
    );

    const payload = (await response.json()) as CloudinaryUploadResponse;
    if (!response.ok || !payload.secure_url) {
      const reason = payload.error?.message || `HTTP ${response.status}`;
      logger.error({ userId, reason }, "Cloudinary avatar upload failed");
      throw new Error(`Could not upload avatar to cloud storage: ${reason}`);
    }

    return payload.secure_url;
  }

  async deleteAvatar(userId: string, currentAvatarUrl?: string | null): Promise<void> {
    if (!this.isConfigured()) {
      return;
    }

    if (
      currentAvatarUrl &&
      !currentAvatarUrl.includes(`res.cloudinary.com/${this.cloudName}/`)
    ) {
      return;
    }

    const timestamp = String(Math.floor(Date.now() / 1000));
    const publicId = `${this.folder}/avatar_${userId}`;
    const signedParams: Record<string, string> = {
      invalidate: "true",
      public_id: publicId,
      timestamp,
    };
    const signature = this.signParams(signedParams);

    const body = new URLSearchParams({
      ...signedParams,
      api_key: this.apiKey!,
      signature,
    });

    try {
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName!)}/image/destroy`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        },
      );
      const payload = (await response.json()) as CloudinaryDestroyResponse;
      if (!response.ok) {
        logger.warn(
          { userId, reason: payload.error?.message || response.status },
          "Cloudinary avatar delete returned non-OK status",
        );
      }
    } catch (err) {
      logger.warn({ userId, err }, "Failed to delete avatar from Cloudinary");
    }
  }
}
