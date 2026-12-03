import type {
  AuthMethod,
  LoginHistoryEventType,
  LoginHistoryStatus,
  MfaMethod,
} from "@/types/auth"

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—"
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso))
}

const AUTH_METHOD_LABELS: Record<AuthMethod | MfaMethod, string> = {
  password: "Password",
  google: "Google",
  github: "GitHub",
  otp: "Email OTP",
  magic_link: "Magic link",
  totp: "Authenticator",
  recovery_code: "Recovery code",
}

export function formatAuthMethod(method: AuthMethod | MfaMethod): string {
  return AUTH_METHOD_LABELS[method] ?? method
}

const EVENT_TYPE_LABELS: Record<LoginHistoryEventType, string> = {
  login_success: "Signed in",
  login_failed: "Sign-in failed",
  mfa_challenge: "MFA challenge",
  mfa_success: "MFA verified",
  mfa_failed: "MFA failed",
  mfa_recovery_used: "Recovery code used",
  account_locked: "Account locked",
  oauth_linked: "Provider linked",
  oauth_unlinked: "Provider unlinked",
}

export function formatEventType(eventType: LoginHistoryEventType): string {
  return EVENT_TYPE_LABELS[eventType] ?? eventType
}

export function getStatusBadgeVariant(
  status: LoginHistoryStatus,
): "secondary" | "destructive" | "outline" {
  if (status === "success") return "secondary"
  if (status === "failed" || status === "blocked") return "destructive"
  return "outline"
}
