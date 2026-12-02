import nodemailer, { Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

export interface IEmailService {
  sendVerificationEmail(email: string, rawToken: string): Promise<void>;
  sendPasswordResetEmail(email: string, rawToken: string): Promise<void>;
}

export class SmtpEmailService implements IEmailService {
  private readonly transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      ...(env.SMTP_USER && env.SMTP_PASS
        ? {
            auth: {
              user: env.SMTP_USER,
              pass: env.SMTP_PASS,
            },
          }
        : {}),
    });
  }

  async sendVerificationEmail(email: string, rawToken: string): Promise<void> {
    const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject: "Verify your GoNaBase account",
      text: `Welcome to GoNaBase!\n\nPlease verify your email address by visiting:\n${verifyUrl}\n\nThis link expires in ${env.EMAIL_VERIFICATION_TTL_HOURS} hours.`,
      html: `<p>Welcome to <strong>GoNaBase</strong>!</p><p>Please verify your email address by clicking the link below:</p><p><a href="${verifyUrl}">Verify Email</a></p><p>This link expires in ${env.EMAIL_VERIFICATION_TTL_HOURS} hours.</p>`,
    });
  }

  async sendPasswordResetEmail(email: string, rawToken: string): Promise<void> {
    const resetUrl = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject: "Reset your GoNaBase password",
      text: `You requested a password reset for your GoNaBase account.\n\nReset your password here:\n${resetUrl}\n\nThis link expires in ${env.PASSWORD_RESET_TTL_HOURS} hour(s). If you did not request this, you can safely ignore this email.`,
      html: `<p>You requested a password reset for your <strong>GoNaBase</strong> account.</p><p><a href="${resetUrl}">Reset Password</a></p><p>This link expires in ${env.PASSWORD_RESET_TTL_HOURS} hour(s). If you did not request this, you can safely ignore this email.</p>`,
    });
  }
}

export class DevEmailService implements IEmailService {
  async sendVerificationEmail(email: string, rawToken: string): Promise<void> {
    const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
    logger.info(
      { email, token: rawToken, verifyUrl },
      "[DEV EMAIL] Verification email generated",
    );
  }

  async sendPasswordResetEmail(email: string, rawToken: string): Promise<void> {
    const resetUrl = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
    logger.info(
      { email, token: rawToken, resetUrl },
      "[DEV EMAIL] Password reset email generated",
    );
  }
}

export function createEmailService(): IEmailService {
  if (env.SMTP_HOST) {
    return new SmtpEmailService();
  }
  return new DevEmailService();
}
