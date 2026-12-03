import nodemailer, { Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

export interface IEmailService {
  sendVerificationEmail(email: string, rawToken: string): Promise<void>;
  sendPasswordResetEmail(email: string, rawToken: string): Promise<void>;
  sendOtpEmail(email: string, code: string): Promise<void>;
  sendMagicLinkEmail(email: string, rawToken: string): Promise<void>;
  sendEmailChangeVerification(email: string, rawToken: string): Promise<void>;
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

  async sendOtpEmail(email: string, code: string): Promise<void> {
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject: `${code} is your GoNaBase sign-in code`,
      text: `Your GoNaBase sign-in verification code is: ${code}\n\nThis code expires in ${env.OTP_TTL_MINUTES} minutes. Do not share this code with anyone.`,
      html: `<p>Your <strong>GoNaBase</strong> sign-in verification code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;font-family:monospace;">${code}</p><p>This code expires in ${env.OTP_TTL_MINUTES} minutes. If you did not request this, ignore this email.</p>`,
    });
  }

  async sendMagicLinkEmail(email: string, rawToken: string): Promise<void> {
    const magicUrl = `${env.CLIENT_URL}/magic-link?token=${encodeURIComponent(rawToken)}`;
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject: "Your GoNaBase sign-in link",
      text: `Click the link below to sign in to GoNaBase:\n${magicUrl}\n\nThis single-use link expires in ${env.MAGIC_LINK_TTL_MINUTES} minutes.`,
      html: `<p>Click the link below to sign in to <strong>GoNaBase</strong>:</p><p><a href="${magicUrl}">Sign in to GoNaBase</a></p><p>This single-use link expires in ${env.MAGIC_LINK_TTL_MINUTES} minutes. If you did not request this, ignore this email.</p>`,
    });
  }

  async sendEmailChangeVerification(email: string, rawToken: string): Promise<void> {
    await this.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject: "Confirm your new GoNaBase email address",
      text: `Use this verification token to confirm your new email address:\n\n${rawToken}\n\nThis token expires in 1 hour.`,
      html: `<p>Use this verification token in your <strong>GoNaBase</strong> profile settings to confirm your new email address:</p><p style="font-family:monospace;font-size:14px;">${rawToken}</p><p>This token expires in 1 hour.</p>`,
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

  async sendOtpEmail(email: string, code: string): Promise<void> {
    logger.info({ email, code }, "[DEV EMAIL] Sign-in OTP code generated");
  }

  async sendMagicLinkEmail(email: string, rawToken: string): Promise<void> {
    const magicUrl = `${env.CLIENT_URL}/magic-link?token=${encodeURIComponent(rawToken)}`;
    logger.info(
      { email, token: rawToken, magicUrl },
      "[DEV EMAIL] Magic sign-in link generated",
    );
  }

  async sendEmailChangeVerification(email: string, rawToken: string): Promise<void> {
    logger.info(
      { email, token: rawToken },
      "[DEV EMAIL] Email change verification token generated",
    );
  }
}

export function createEmailService(): IEmailService {
  if (env.SMTP_HOST) {
    return new SmtpEmailService();
  }
  return new DevEmailService();
}
