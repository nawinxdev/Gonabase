import { createDatabase, DatabaseClient } from "./config/database.js";
import { UserRepository, IUserRepository } from "./repositories/user.repository.js";
import { SessionRepository, ISessionRepository } from "./repositories/session.repository.js";
import {
  RefreshTokenRepository,
  IRefreshTokenRepository,
} from "./repositories/refresh-token.repository.js";
import {
  VerificationTokenRepository,
  IVerificationTokenRepository,
} from "./repositories/verification-token.repository.js";
import { TokenService } from "./services/token.service.js";
import { createEmailService, IEmailService } from "./services/email.service.js";
import { AuthService, TransactionRunner } from "./services/auth.service.js";
import { SessionService } from "./services/session.service.js";
import { UserService } from "./services/user.service.js";
import { AuthController } from "./controllers/auth.controller.js";
import { SessionController } from "./controllers/session.controller.js";
import { UserController } from "./controllers/user.controller.js";
import {
  createAuthMiddleware,
  createOptionalAuthMiddleware,
} from "./middleware/auth.middleware.js";
import { RequestHandler } from "express";

export interface AppContainer {
  db?: DatabaseClient;
  healthCheck: () => Promise<boolean>;
  close: () => Promise<void>;
  userRepository: IUserRepository;
  sessionRepository: ISessionRepository;
  refreshTokenRepository: IRefreshTokenRepository;
  verificationTokenRepository: IVerificationTokenRepository;
  tokenService: TokenService;
  emailService: IEmailService;
  authService: AuthService;
  sessionService: SessionService;
  userService: UserService;
  authController: AuthController;
  sessionController: SessionController;
  userController: UserController;
  authenticate: RequestHandler;
  optionalAuthenticate: RequestHandler;
}

export interface ContainerOverrides {
  db?: DatabaseClient;
  userRepository?: IUserRepository;
  sessionRepository?: ISessionRepository;
  refreshTokenRepository?: IRefreshTokenRepository;
  verificationTokenRepository?: IVerificationTokenRepository;
  tokenService?: TokenService;
  emailService?: IEmailService;
  withTransaction?: TransactionRunner;
  healthCheck?: () => Promise<boolean>;
}

export function createContainer(overrides: ContainerOverrides = {}): AppContainer {
  const needsRealDb =
    !overrides.userRepository ||
    !overrides.sessionRepository ||
    !overrides.refreshTokenRepository ||
    !overrides.verificationTokenRepository;

  const db = overrides.db ?? (needsRealDb ? createDatabase() : undefined);

  const userRepository = overrides.userRepository ?? new UserRepository(db!);
  const sessionRepository = overrides.sessionRepository ?? new SessionRepository(db!);
  const refreshTokenRepository =
    overrides.refreshTokenRepository ?? new RefreshTokenRepository(db!);
  const verificationTokenRepository =
    overrides.verificationTokenRepository ?? new VerificationTokenRepository(db!);

  const tokenService = overrides.tokenService ?? new TokenService();
  const emailService = overrides.emailService ?? createEmailService();

  const withTransaction: TransactionRunner =
    overrides.withTransaction ??
    (db
      ? (fn) => db.withTransaction((client) => fn(client))
      : (fn) => fn(undefined));

  const authService = new AuthService({
    userRepository,
    sessionRepository,
    refreshTokenRepository,
    verificationTokenRepository,
    tokenService,
    emailService,
    withTransaction,
  });

  const sessionService = new SessionService(
    sessionRepository,
    refreshTokenRepository,
    withTransaction,
  );

  const userService = new UserService(userRepository);

  const authController = new AuthController(authService);
  const sessionController = new SessionController(sessionService);
  const userController = new UserController(userService);

  const authenticate = createAuthMiddleware(tokenService, sessionRepository);
  const optionalAuthenticate = createOptionalAuthMiddleware(
    tokenService,
    sessionRepository,
  );

  return {
    db,
    healthCheck: overrides.healthCheck ?? (db ? () => db.healthCheck() : async () => true),
    close: db ? () => db.close() : async () => undefined,
    userRepository,
    sessionRepository,
    refreshTokenRepository,
    verificationTokenRepository,
    tokenService,
    emailService,
    authService,
    sessionService,
    userService,
    authController,
    sessionController,
    userController,
    authenticate,
    optionalAuthenticate,
  };
}
