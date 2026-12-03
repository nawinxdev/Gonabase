import { Request, Response, NextFunction } from "express";
import { SessionService } from "../services/session.service.js";
import { ApiResponse } from "../utils/response.js";
import { clearRefreshTokenCookie } from "../utils/cookies.js";

export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  listSessions = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const sessions = await this.sessionService.listUserSessions(
        req.auth!.userId,
        req.auth!.sessionId,
      );
      ApiResponse.success(res, { sessions });
    } catch (error) {
      next(error);
    }
  };

  terminateSession = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const sessionId = String(req.params.sessionId);
      await this.sessionService.terminateSession(req.auth!.userId, sessionId);

      if (sessionId === req.auth!.sessionId) {
        clearRefreshTokenCookie(res);
      }

      ApiResponse.success(res, null, "Session terminated");
    } catch (error) {
      next(error);
    }
  };

  terminateOtherSessions = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.sessionService.terminateOtherSessions(
        req.auth!.userId,
        req.auth!.sessionId,
      );
      ApiResponse.success(res, result, "Other sessions terminated");
    } catch (error) {
      next(error);
    }
  };
}
