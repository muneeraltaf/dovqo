import type { User } from './user'

export interface StoredUser extends User {
  passwordHash: string
  salt: string
  createdAt: string
}

export interface Session {
  id: string
  userId: string
  createdAt: string
  expiresAt: string
}

export interface PasswordReset {
  id: string
  userId: string
  tokenHash: string
  expiresAt: string
  usedAt?: string
  createdAt: string
}
