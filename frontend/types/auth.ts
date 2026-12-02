export interface FieldError {
  field: string
  message: string
}

export interface ApiSuccessResponse<T> {
  status: "success"
  message?: string
  data: T
}

export interface ApiErrorResponse {
  status: "error"
  code: string
  message: string
  errors?: FieldError[]
}

export interface PublicUser {
  id: string
  email: string
  name: string | null
  emailVerified: boolean
  emailVerifiedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface PublicSession {
  id: string
  ipAddress: string | null
  userAgent: string | null
  expiresAt: string
  lastUsedAt: string
  createdAt: string
  isCurrent: boolean
}

export interface LoginResponseData {
  accessToken: string
  sessionId: string
  user: PublicUser
}

export interface RefreshResponseData {
  accessToken: string
  sessionId: string
}
