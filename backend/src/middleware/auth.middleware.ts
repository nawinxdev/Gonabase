import { Request, Response, NextFunction, RequestHandler } from "express";
import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";
import { TokenService } from "../services/token.service.js";
import { ISessionRepository } from "../repositories/session.repository.js";
import { IUserRepository } from "../repositories/user.repository.js";

export function createAuthMiddleware(
  tokenService: TokenService,
  sessionRepository: ISessionRepository,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        throw new UnauthorizedError(
          "Missing or malformed authorization header",
          "MISSING_TOKEN",
        );
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        throw new UnauthorizedError("Access token is required", "MISSING_TOKEN");
      }

      const payload = tokenService.verifyAccessToken(token);

      // Verify the backing session is still active (supports immediate logout/termination)
      const session = await sessionRepository.findActiveById(payload.sid);
      if (!session || session.user_id !== payload.sub) {
        throw new UnauthorizedError("Session is no longer active", "SESSION_REVOKED");
      }

      req.auth = {
        userId: payload.sub,
        sessionId: payload.sid,
        email: payload.email,
        emailVerified: payload.emailVerified,
        role: payload.role ?? "user",
        orgId: payload.orgId ?? null,
        orgRole: payload.orgRole ?? null,
      };

      next();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        next(error);
        return;
      }
      next(new UnauthorizedError("Invalid or expired access token", "INVALID_TOKEN"));
    }
  };
}

export function createOptionalAuthMiddleware(
  tokenService: TokenService,
  sessionRepository: ISessionRepository,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        next();
        return;
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        next();
        return;
      }

      const payload = tokenService.verifyAccessToken(token);
      const session = await sessionRepository.findActiveById(payload.sid);
      if (session && session.user_id === payload.sub) {
        req.auth = {
          userId: payload.sub,
          sessionId: payload.sid,
          email: payload.email,
          emailVerified: payload.emailVerified,
          role: payload.role ?? "user",
          orgId: payload.orgId ?? null,
          orgRole: payload.orgRole ?? null,
        };
      }
    } catch {
      // Ignore invalid tokens on optional auth routes
    }
    next();
  };
}

export const requireVerifiedEmail: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  if (!req.auth) {
    next(new UnauthorizedError("Authentication required"));
    return;
  }

  if (!req.auth.emailVerified) {
    next(new ForbiddenError("Email address must be verified", "EMAIL_NOT_VERIFIED"));
    return;
  }

  next();
};

export function createRequireAdminMiddleware(
  userRepository: IUserRepository,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    try {
      const user = await userRepository.findById(req.auth.userId);
      if (!user || user.status === "suspended") {
        next(new ForbiddenError("Account is suspended", "ACCOUNT_SUSPENDED"));
        return;
      }
      if (user.role !== "admin") {
        next(new ForbiddenError("Administrator access required", "ADMIN_REQUIRED"));
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
