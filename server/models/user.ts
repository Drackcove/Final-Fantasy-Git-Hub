import type { Document } from 'mongodb'

export type UserDocument = Document & {
  username: string
  email: string
  password?: string
  name?: string
  passwordHash?: string
  passwordSalt?: string
  createdAt?: Date
  __v?: number
  // Existing records contain both object and array shapes; keep this opaque until its schema is known.
  characters?: Record<string, unknown> | unknown[]
}
