import nodemailer, { Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

export interface OrgInvitationEmailParams {
  email: string;
  organizationName: string;
  inviterName: string;
  role: string;
  rawToken: string;
  expiresHours: number;
}

export interface IEmailService {
  sendVerificationEmail(email: string, rawToken: string): Promise<void>;
  sendPasswordResetEmail(email: string, rawToken: string): Promise<void>;
  sendOtpEmail(email: string, code: string): Promise<void>;
  sendMagicLinkEmail(email: string, rawToken: string): Promise<void>;
  sendEmailChangeVerification(email: string, rawToken: string): Promise<void>;
  sendOrganizationInvitationEmail(params: OrgInvitationEmailParams): Promise<void>;
}

interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseFromAddress(from: string): { name?: string; email: string } {
  const match = from.match(/^(?:"?([^"]*)"?\s)?<([^>]+)>$/);
  if (match && match[2]) {
    return {
      ...(match[1]?.trim() ? { name: match[1].trim() } : {}),
      email: match[2].trim(),
    };
  }
  return { email: from.trim() };
}

function buildVerificationEmail(email: string, rawToken: string): EmailMessage {
  const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
  return {
    to: email,
    subject: "Verify your GoNaBase account",
    text: `Welcome to GoNaBase!\n\nPlease verify your email address by visiting:\n${verifyUrl}\n\nThis link expires in ${env.EMAIL_VERIFICATION_TTL_HOURS} hours.`,
    html: `<p>Welcome to <strong>GoNaBase</strong>!</p><p>Please verify your email address by clicking the link below:</p><p><a href="${verifyUrl}">Verify Email</a></p><p>This link expires in ${env.EMAIL_VERIFICATION_TTL_HOURS} hours.</p>`,
  };
}

function buildPasswordResetEmail(email: string, rawToken: string): EmailMessage {
  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
  return {
    to: email,
    subject: "Reset your GoNaBase password",
    text: `You requested a password reset for your GoNaBase account.\n\nReset your password here:\n${resetUrl}\n\nThis link expires in ${env.PASSWORD_RESET_TTL_HOURS} hour(s). If you did not request this, you can safely ignore this email.`,
    html: `<p>You requested a password reset for your <strong>GoNaBase</strong> account.</p><p><a href="${resetUrl}">Reset Password</a></p><p>This link expires in ${env.PASSWORD_RESET_TTL_HOURS} hour(s). If you did not request this, you can safely ignore this email.</p>`,
  };
}

function buildOtpEmail(email: string, code: string): EmailMessage {
  return {
    to: email,
    subject: `${code} is your GoNaBase sign-in code`,
    text: `Your GoNaBase sign-in verification code is: ${code}\n\nThis code expires in ${env.OTP_TTL_MINUTES} minutes. Do not share this code with anyone.`,
    html: `<p>Your <strong>GoNaBase</strong> sign-in verification code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;font-family:monospace;">${code}</p><p>This code expires in ${env.OTP_TTL_MINUTES} minutes. If you did not request this, ignore this email.</p>`,
  };
}

function buildMagicLinkEmail(email: string, rawToken: string): EmailMessage {
  const magicUrl = `${env.CLIENT_URL}/magic-link?token=${encodeURIComponent(rawToken)}`;
  return {
    to: email,
    subject: "Your GoNaBase sign-in link",
    text: `Click the link below to sign in to GoNaBase:\n${magicUrl}\n\nThis single-use link expires in ${env.MAGIC_LINK_TTL_MINUTES} minutes.`,
    html: `<p>Click the link below to sign in to <strong>GoNaBase</strong>:</p><p><a href="${magicUrl}">Sign in to GoNaBase</a></p><p>This single-use link expires in ${env.MAGIC_LINK_TTL_MINUTES} minutes. If you did not request this, ignore this email.</p>`,
  };
}

function buildEmailChangeVerification(email: string, rawToken: string): EmailMessage {
  return {
    to: email,
    subject: "Confirm your new GoNaBase email address",
    text: `Use this verification token to confirm your new email address:\n\n${rawToken}\n\nThis token expires in 1 hour.`,
    html: `<p>Use this verification token in your <strong>GoNaBase</strong> profile settings to confirm your new email address:</p><p style="font-family:monospace;font-size:14px;">${rawToken}</p><p>This token expires in 1 hour.</p>`,
  };
}

function buildOrgInvitationEmail(params: OrgInvitationEmailParams): EmailMessage {
  const acceptUrl = `${env.CLIENT_URL}/invitations/accept?token=${encodeURIComponent(params.rawToken)}`;
  const safeOrg = escapeHtml(params.organizationName);
  const safeInviter = escapeHtml(params.inviterName);
  const safeRole = escapeHtml(params.role);

  return {
    to: params.email,
    subject: `You're invited to join ${params.organizationName} on GoNaBase`,
    text: `${params.inviterName} invited you to join ${params.organizationName} as ${params.role}.\n\nAccept or decline the invitation here:\n${acceptUrl}\n\nThis invitation expires in ${params.expiresHours} hours.`,
    html: `<p><strong>${safeInviter}</strong> invited you to join <strong>${safeOrg}</strong> as <strong>${safeRole}</strong>.</p><p><a href="${acceptUrl}">Review Invitation</a></p><p>This invitation expires in ${params.expiresHours} hours.</p>`,
  };
}

abstract class BaseTemplateEmailService implements IEmailService {
  protected abstract dispatch(message: EmailMessage): Promise<void>;

  async sendVerificationEmail(email: string, rawToken: string): Promise<void> {
    await this.dispatch(buildVerificationEmail(email, rawToken));
  }

  async sendPasswordResetEmail(email: string, rawToken: string): Promise<void> {
    await this.dispatch(buildPasswordResetEmail(email, rawToken));
  }

  async sendOtpEmail(email: string, code: string): Promise<void> {
    await this.dispatch(buildOtpEmail(email, code));
  }

  async sendMagicLinkEmail(email: string, rawToken: string): Promise<void> {
    await this.dispatch(buildMagicLinkEmail(email, rawToken));
  }

  async sendEmailChangeVerification(email: string, rawToken: string): Promise<void> {
    await this.dispatch(buildEmailChangeVerification(email, rawToken));
  }

  async sendOrganizationInvitationEmail(params: OrgInvitationEmailParams): Promise<void> {
    await this.dispatch(buildOrgInvitationEmail(params));
  }
}

export class BrevoHttpEmailService extends BaseTemplateEmailService {
  constructor(private readonly apiKey: string) {
    super();
  }

  protected async dispatch(message: EmailMessage): Promise<void> {
    const sender = parseFromAddress(env.EMAIL_FROM);
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "api-key": this.apiKey,
      },
      body: JSON.stringify({
        sender: {
          email: sender.email,
          name: sender.name ?? "GoNaBase",
        },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      logger.error({ status: res.status, body }, "Brevo HTTP email delivery failed");
      throw new Error(`Brevo email API failed with status ${res.status}`);
    }
  }
}

export class ResendHttpEmailService extends BaseTemplateEmailService {
  constructor(private readonly apiKey: string) {
    super();
  }

  protected async dispatch(message: EmailMessage): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      logger.error({ status: res.status, body }, "Resend HTTP email delivery failed");
      throw new Error(`Resend email API failed with status ${res.status}`);
    }
  }
}

export class SmtpEmailService extends BaseTemplateEmailService {
  private readonly transporter: Transporter;

  constructor() {
    super();
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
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

  protected async dispatch(message: EmailMessage): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: env.EMAIL_FROM,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
    } catch (error) {
      if (env.NODE_ENV === "development") {
        logger.warn(
          {
            err: error,
            to: message.to,
            subject: message.subject,
            text: message.text,
          },
          "[DEV EMAIL FALLBACK] SMTP delivery failed in development; logged email instead",
        );
        return;
      }
      throw error;
    }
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

  async sendOrganizationInvitationEmail(params: OrgInvitationEmailParams): Promise<void> {
    const acceptUrl = `${env.CLIENT_URL}/invitations/accept?token=${encodeURIComponent(params.rawToken)}`;
    logger.info(
      {
        email: params.email,
        organizationName: params.organizationName,
        role: params.role,
        token: params.rawToken,
        acceptUrl,
      },
      "[DEV EMAIL] Organization invitation generated",
    );
  }
}

export function createEmailService(): IEmailService {
  if (env.BREVO_API_KEY) {
    return new BrevoHttpEmailService(env.BREVO_API_KEY);
  }
  if (env.RESEND_API_KEY) {
    return new ResendHttpEmailService(env.RESEND_API_KEY);
  }
  if (env.SMTP_HOST) {
    return new SmtpEmailService();
  }
  return new DevEmailService();
}
