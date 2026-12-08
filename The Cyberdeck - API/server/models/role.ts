import type { Document } from 'mongodb'

export type RoleDocument = Document & {
  name: string
  image: string
  roleAbility: string
}
