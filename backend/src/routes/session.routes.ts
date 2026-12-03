import { Router, RequestHandler } from "express";
import { SessionController } from "../controllers/session.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { sessionIdParamSchema } from "../schemas/auth.schemas.js";

export function createSessionRouter(
  sessionController: SessionController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate);

  router.get("/", sessionController.listSessions);
  router.post("/revoke-others", sessionController.terminateOtherSessions);
  router.delete(
    "/:sessionId",
    validate(sessionIdParamSchema),
    sessionController.terminateSession,
  );

  return router;
}
