import { RequestHandler } from "express";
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
import { OAuthRepository, IOAuthRepository } from "./repositories/oauth.repository.js";
import { MfaRepository, IMfaRepository } from "./repositories/mfa.repository.js";
import {
  TrustedDeviceRepository,
  ITrustedDeviceRepository,
} from "./repositories/trusted-device.repository.js";
import {
  LoginHistoryRepository,
  ILoginHistoryRepository,
} from "./repositories/login-history.repository.js";
import { TokenService } from "./services/token.service.js";
import { createEmailService, IEmailService } from "./services/email.service.js";
import { LoginHistoryService } from "./services/login-history.service.js";
import { AuthService, TransactionRunner } from "./services/auth.service.js";
import { OAuthService } from "./services/oauth.service.js";
import {
  HttpOAuthProviderClient,
  IOAuthProviderClient,
} from "./services/oauth-client.service.js";
import { PasswordlessService } from "./services/passwordless.service.js";
import { MfaService } from "./services/mfa.service.js";
import { SessionService } from "./services/session.service.js";
import { DeviceService } from "./services/device.service.js";
import { UserService } from "./services/user.service.js";
import { AdminService } from "./services/admin.service.js";
import { AuthController } from "./controllers/auth.controller.js";
import { OAuthController } from "./controllers/oauth.controller.js";
import { PasswordlessController } from "./controllers/passwordless.controller.js";
import { MfaController } from "./controllers/mfa.controller.js";
import { SessionController } from "./controllers/session.controller.js";
import { DeviceController } from "./controllers/device.controller.js";
import { UserController } from "./controllers/user.controller.js";
import { AdminController } from "./controllers/admin.controller.js";
import {
  createAuthMiddleware,
  createOptionalAuthMiddleware,
  createRequireAdminMiddleware,
} from "./middleware/auth.middleware.js";

export interface AppContainer {
  db?: DatabaseClient;
  healthCheck: () => Promise<boolean>;
  close: () => Promise<void>;
  userRepository: IUserRepository;
  sessionRepository: ISessionRepository;
  refreshTokenRepository: IRefreshTokenRepository;
  verificationTokenRepository: IVerificationTokenRepository;
  oauthRepository: IOAuthRepository;
  mfaRepository: IMfaRepository;
  trustedDeviceRepository: ITrustedDeviceRepository;
  loginHistoryRepository: ILoginHistoryRepository;
  tokenService: TokenService;
  emailService: IEmailService;
  oauthClient: IOAuthProviderClient;
  loginHistoryService: LoginHistoryService;
  authService: AuthService;
  oauthService: OAuthService;
  passwordlessService: PasswordlessService;
  mfaService: MfaService;
  sessionService: SessionService;
  deviceService: DeviceService;
  userService: UserService;
  adminService: AdminService;
  authController: AuthController;
  oauthController: OAuthController;
  passwordlessController: PasswordlessController;
  mfaController: MfaController;
  sessionController: SessionController;
  deviceController: DeviceController;
  userController: UserController;
  adminController: AdminController;
  authenticate: RequestHandler;
  optionalAuthenticate: RequestHandler;
  requireAdmin: RequestHandler;
}

export interface ContainerOverrides {
  db?: DatabaseClient;
  userRepository?: IUserRepository;
  sessionRepository?: ISessionRepository;
  refreshTokenRepository?: IRefreshTokenRepository;
  verificationTokenRepository?: IVerificationTokenRepository;
  oauthRepository?: IOAuthRepository;
  mfaRepository?: IMfaRepository;
  trustedDeviceRepository?: ITrustedDeviceRepository;
  loginHistoryRepository?: ILoginHistoryRepository;
  tokenService?: TokenService;
  emailService?: IEmailService;
  oauthClient?: IOAuthProviderClient;
  withTransaction?: TransactionRunner;
  healthCheck?: () => Promise<boolean>;
}

export function createContainer(overrides: ContainerOverrides = {}): AppContainer {
  const needsRealDb =
    !overrides.userRepository ||
    !overrides.sessionRepository ||
    !overrides.refreshTokenRepository ||
    !overrides.verificationTokenRepository ||
    !overrides.oauthRepository ||
    !overrides.mfaRepository ||
    !overrides.trustedDeviceRepository ||
    !overrides.loginHistoryRepository;

  const db = overrides.db ?? (needsRealDb ? createDatabase() : undefined);

  const userRepository = overrides.userRepository ?? new UserRepository(db!);
  const sessionRepository = overrides.sessionRepository ?? new SessionRepository(db!);
  const refreshTokenRepository =
    overrides.refreshTokenRepository ?? new RefreshTokenRepository(db!);
  const verificationTokenRepository =
    overrides.verificationTokenRepository ?? new VerificationTokenRepository(db!);
  const oauthRepository = overrides.oauthRepository ?? new OAuthRepository(db!);
  const mfaRepository = overrides.mfaRepository ?? new MfaRepository(db!);
  const trustedDeviceRepository =
    overrides.trustedDeviceRepository ?? new TrustedDeviceRepository(db!);
  const loginHistoryRepository =
    overrides.loginHistoryRepository ?? new LoginHistoryRepository(db!);

  const tokenService = overrides.tokenService ?? new TokenService();
  const emailService = overrides.emailService ?? createEmailService();
  const oauthClient = overrides.oauthClient ?? new HttpOAuthProviderClient();

  const withTransaction: TransactionRunner =
    overrides.withTransaction ??
    (db ? (fn) => db.withTransaction((client) => fn(client)) : (fn) => fn(undefined));

  const loginHistoryService = new LoginHistoryService(loginHistoryRepository);

  const authService = new AuthService({
    userRepository,
    sessionRepository,
    refreshTokenRepository,
    verificationTokenRepository,
    oauthRepository,
    mfaRepository,
    trustedDeviceRepository,
    tokenService,
    emailService,
    loginHistoryService,
    withTransaction,
  });

  const oauthService = new OAuthService(
    userRepository,
    oauthRepository,
    tokenService,
    authService,
    loginHistoryService,
    oauthClient,
    withTransaction,
  );

  const passwordlessService = new PasswordlessService(
    userRepository,
    verificationTokenRepository,
    tokenService,
    emailService,
    authService,
    loginHistoryService,
    withTransaction,
  );

  const mfaService = new MfaService(
    userRepository,
    mfaRepository,
    trustedDeviceRepository,
    tokenService,
    authService,
    loginHistoryService,
    withTransaction,
  );

  const sessionService = new SessionService(
    sessionRepository,
    refreshTokenRepository,
    withTransaction,
  );

  const deviceService = new DeviceService(trustedDeviceRepository, tokenService);

  const userService = new UserService(
    userRepository,
    oauthRepository,
    sessionRepository,
    refreshTokenRepository,
    trustedDeviceRepository,
    verificationTokenRepository,
    tokenService,
    emailService,
    withTransaction,
  );

  const adminService = new AdminService(
    userRepository,
    oauthRepository,
    sessionRepository,
    refreshTokenRepository,
    trustedDeviceRepository,
    withTransaction,
  );

  const authController = new AuthController(authService);
  const oauthController = new OAuthController(oauthService);
  const passwordlessController = new PasswordlessController(passwordlessService);
  const mfaController = new MfaController(mfaService);
  const sessionController = new SessionController(sessionService);
  const deviceController = new DeviceController(deviceService);
  const userController = new UserController(userService, loginHistoryService);
  const adminController = new AdminController(adminService);

  const authenticate = createAuthMiddleware(tokenService, sessionRepository);
  const optionalAuthenticate = createOptionalAuthMiddleware(
    tokenService,
    sessionRepository,
  );
  const requireAdmin = createRequireAdminMiddleware(userRepository);

  return {
    db,
    healthCheck: overrides.healthCheck ?? (db ? () => db.healthCheck() : async () => true),
    close: db ? () => db.close() : async () => undefined,
    userRepository,
    sessionRepository,
    refreshTokenRepository,
    verificationTokenRepository,
    oauthRepository,
    mfaRepository,
    trustedDeviceRepository,
    loginHistoryRepository,
    tokenService,
    emailService,
    oauthClient,
    loginHistoryService,
    authService,
    oauthService,
    passwordlessService,
    mfaService,
    sessionService,
    deviceService,
    userService,
    adminService,
    authController,
    oauthController,
    passwordlessController,
    mfaController,
    sessionController,
    deviceController,
    userController,
    adminController,
    authenticate,
    optionalAuthenticate,
    requireAdmin,
  };
}
