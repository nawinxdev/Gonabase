import { z } from "zod"

const emailField = z
  .string()
  .trim()
  .min(1, "Email is required")
  .toLowerCase()
  .email("Enter a valid email address")
  .max(255, "Email must be at most 255 characters")

export const passwordRules = [
  { id: "length", label: "At least 10 characters", test: (v: string) => v.length >= 10 },
  { id: "lower", label: "One lowercase letter", test: (v: string) => /[a-z]/.test(v) },
  { id: "upper", label: "One uppercase letter", test: (v: string) => /[A-Z]/.test(v) },
  { id: "number", label: "One number", test: (v: string) => /[0-9]/.test(v) },
  {
    id: "special",
    label: "One special character",
    test: (v: string) => /[^A-Za-z0-9]/.test(v),
  },
] as const

const strongPasswordField = z
  .string()
  .min(10, "Password must be at least 10 characters long")
  .max(128, "Password must be at most 128 characters long")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character")

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(100, "Name must be at most 100 characters")
      .optional(),
    email: emailField,
    password: strongPasswordField,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export const loginSchema = z.object({
  email: emailField,
  password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password is too long"),
})

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(1, "Verification token is required"),
})

export const resendVerificationSchema = z.object({
  email: emailField,
})

export const forgotPasswordSchema = z.object({
  email: emailField,
})

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "Reset token is required"),
    password: strongPasswordField,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export const otpRequestSchema = z.object({
  email: emailField,
})

export const otpVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
})

export const magicLinkRequestSchema = z.object({
  email: emailField,
})

export const totpCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
})

export const renameDeviceSchema = z.object({
  deviceName: z
    .string()
    .trim()
    .min(1, "Device name is required")
    .max(80, "Device name must be at most 80 characters"),
})

export const updatePasswordSchema = z
  .object({
    currentPassword: z.string().optional(),
    newPassword: strongPasswordField,
    confirmNewPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  })

export const profileSchema = z.object({
  name: z.string().trim().max(100, "Name must be at most 100 characters"),
  bio: z.string().trim().max(500, "Bio must be at most 500 characters"),
  phone: z.string().trim().max(32, "Phone must be at most 32 characters"),
  location: z.string().trim().max(120, "Location must be at most 120 characters"),
})

export const requestEmailChangeSchema = z.object({
  newEmail: emailField,
  currentPassword: z.string().optional(),
})

export const confirmEmailChangeSchema = z.object({
  token: z.string().trim().min(1, "Verification token is required"),
})

export type RegisterFormValues = z.infer<typeof registerSchema>
export type LoginFormValues = z.infer<typeof loginSchema>
export type VerifyEmailFormValues = z.infer<typeof verifyEmailSchema>
export type ResendVerificationFormValues = z.infer<typeof resendVerificationSchema>
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>
export type OtpRequestFormValues = z.infer<typeof otpRequestSchema>
export type OtpVerifyFormValues = z.infer<typeof otpVerifySchema>
export type MagicLinkRequestFormValues = z.infer<typeof magicLinkRequestSchema>
export type TotpCodeFormValues = z.infer<typeof totpCodeSchema>
export type RenameDeviceFormValues = z.infer<typeof renameDeviceSchema>
export type UpdatePasswordFormValues = z.infer<typeof updatePasswordSchema>
export type ProfileFormValues = z.infer<typeof profileSchema>
export type RequestEmailChangeFormValues = z.infer<typeof requestEmailChangeSchema>
export type ConfirmEmailChangeFormValues = z.infer<typeof confirmEmailChangeSchema>
