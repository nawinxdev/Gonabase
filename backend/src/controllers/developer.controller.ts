import { Request, Response, NextFunction } from "express";
import { IApplicationRepository } from "../repositories/application.repository.js";
import { IUserRepository } from "../repositories/user.repository.js";
import { DeveloperService, toPublicApplication } from "../services/developer.service.js";
import { TokenService } from "../services/token.service.js";
import { AppAuthEventStatus, RequestMeta, toPublicUser } from "../types/auth.types.js";
import { NotFoundError, UnauthorizedError, ValidationError } from "../utils/errors.js";
import { ApiResponse } from "../utils/response.js";

function extractRequestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent:
      typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : null,
  };
}

export class DeveloperController {
  constructor(
    private readonly developerService: DeveloperService,
    private readonly applicationRepository: IApplicationRepository,
    private readonly userRepository: IUserRepository,
    private readonly tokenService: TokenService,
  ) {}

  registerDeveloper = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.developerService.registerDeveloper(req.body);
      ApiResponse.success(
        res,
        result,
        "Developer account created. Check your email to verify your address.",
        201,
      );
    } catch (error) {
      next(error);
    }
  };

  enrollDeveloper = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.developerService.enrollDeveloper(
        req.auth!.userId,
        req.body?.companyName,
      );
      ApiResponse.success(res, result, "Developer mode enabled");
    } catch (error) {
      next(error);
    }
  };

  createApplication = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.developerService.createApplication(
        req.auth!.userId,
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, result, "Application created", 201);
    } catch (error) {
      next(error);
    }
  };

  listApplications = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const applications = await this.developerService.listApplications(
        req.auth!.userId,
      );
      ApiResponse.success(res, { applications });
    } catch (error) {
      next(error);
    }
  };

  getApplication = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const application = await this.developerService.getApplication(
        req.auth!.userId,
        String(req.params.appId),
      );
      ApiResponse.success(res, { application });
    } catch (error) {
      next(error);
    }
  };

  updateApplicationSettings = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const application = await this.developerService.updateApplicationSettings(
        req.auth!.userId,
        String(req.params.appId),
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { application }, "Application settings updated");
    } catch (error) {
      next(error);
    }
  };

  updateAllowedDomains = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const application = await this.developerService.updateAllowedDomains(
        req.auth!.userId,
        String(req.params.appId),
        req.body.allowedDomains,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { application }, "Allowed domains updated");
    } catch (error) {
      next(error);
    }
  };

  updateRedirectUrls = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const application = await this.developerService.updateRedirectUrls(
        req.auth!.userId,
        String(req.params.appId),
        req.body.redirectUrls,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, { application }, "Redirect URLs updated");
    } catch (error) {
      next(error);
    }
  };

  deleteApplication = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.developerService.deleteApplication(
        req.auth!.userId,
        String(req.params.appId),
      );
      ApiResponse.success(res, null, "Application deleted");
    } catch (error) {
      next(error);
    }
  };

  listApiKeys = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const apiKeys = await this.developerService.listApiKeys(
        req.auth!.userId,
        String(req.params.appId),
      );
      ApiResponse.success(res, { apiKeys });
    } catch (error) {
      next(error);
    }
  };

  createApiKey = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.developerService.createApiKey(
        req.auth!.userId,
        String(req.params.appId),
        req.body,
        extractRequestMeta(req),
      );
      ApiResponse.success(res, result, "API key generated", 201);
    } catch (error) {
      next(error);
    }
  };

  rotateApiKey = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.developerService.rotateApiKey(
        req.auth!.userId,
        String(req.params.appId),
        String(req.params.keyId),
        extractRequestMeta(req),
      );
      ApiResponse.success(res, result, "API key rotated");
    } catch (error) {
      next(error);
    }
  };

  revokeApiKey = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.developerService.revokeApiKey(
        req.auth!.userId,
        String(req.params.appId),
        String(req.params.keyId),
        extractRequestMeta(req),
      );
      ApiResponse.success(res, null, "API key revoked");
    } catch (error) {
      next(error);
    }
  };

  getUsageAnalytics = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const range =
        (req.query.range as "24h" | "7d" | "30d" | undefined) ?? "7d";
      const analytics = await this.developerService.getUsageAnalytics(
        req.auth!.userId,
        String(req.params.appId),
        range,
      );
      ApiResponse.success(res, { analytics });
    } catch (error) {
      next(error);
    }
  };

  listAuthEvents = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const q = req.query as unknown as {
        page?: number;
        limit?: number;
        eventType?: string;
        status?: AppAuthEventStatus;
        search?: string;
      };
      const result = await this.developerService.listAuthEvents(
        req.auth!.userId,
        String(req.params.appId),
        {
          page: Number(q.page ?? 1),
          limit: Number(q.limit ?? 20),
          eventType: q.eventType,
          status: q.status,
          search: q.search,
        },
      );
      ApiResponse.success(res, result);
    } catch (error) {
      next(error);
    }
  };

  // --- Reusable SDK Gateway Endpoints ---

  sdkGetAppConfig = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const pub = toPublicApplication(req.appContext!.application);
      ApiResponse.success(res, {
        application: {
          id: pub.id,
          name: pub.name,
          slug: pub.slug,
          environment: pub.environment,
          settings: {
            allowPasswordLogin: pub.settings.allowPasswordLogin,
            allowOAuth: pub.settings.allowOAuth,
            allowPasswordless: pub.settings.allowPasswordless,
            requireEmailVerification: pub.settings.requireEmailVerification,
            requireMfa: pub.settings.requireMfa,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  };

  sdkValidateRedirect = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const redirectUri =
        typeof req.body?.redirectUri === "string" ? req.body.redirectUri.trim() : "";
      if (!redirectUri) {
        throw new ValidationError("redirectUri is required");
      }
      const allowed = req.appContext!.application.redirect_urls;
      const valid = allowed.length === 0 || allowed.includes(redirectUri);
      if (!valid) {
        throw new ValidationError("Redirect URL is not allowed for this application");
      }
      ApiResponse.success(res, { valid: true, redirectUri });
    } catch (error) {
      next(error);
    }
  };

  sdkVerifyToken = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
      if (!token) {
        throw new ValidationError("token is required");
      }
      const payload = this.tokenService.verifyAccessToken(token);
      await this.applicationRepository.recordAuthEvent({
        applicationId: req.appContext!.application.id,
        userId: payload.sub,
        email: payload.email,
        eventType: "sdk.token_verified",
        status: "success",
        ipAddress: req.ip ?? null,
        userAgent:
          typeof req.headers["user-agent"] === "string"
            ? req.headers["user-agent"]
            : null,
      });
      ApiResponse.success(res, {
        valid: true,
        claims: {
          userId: payload.sub,
          sessionId: payload.sid,
          email: payload.email,
          emailVerified: payload.emailVerified,
          orgId: payload.orgId ?? null,
          orgRole: payload.orgRole ?? null,
        },
      });
    } catch (error) {
      if (req.appContext) {
        void this.applicationRepository.recordAuthEvent({
          applicationId: req.appContext.application.id,
          eventType: "sdk.token_verified",
          status: "failed",
          reason: error instanceof Error ? error.message : "Invalid token",
          ipAddress: req.ip ?? null,
        });
      }
      if (error instanceof ValidationError) {
        next(error);
        return;
      }
      next(new UnauthorizedError("Invalid or expired access token", "INVALID_TOKEN"));
    }
  };

  sdkGetUser = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = await this.userRepository.findById(String(req.params.userId));
      if (!user) {
        throw new NotFoundError("User not found", "USER_NOT_FOUND");
      }
      ApiResponse.success(res, { user: toPublicUser(user) });
    } catch (error) {
      next(error);
    }
  };
}
