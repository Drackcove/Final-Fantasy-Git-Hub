import type { Document, ObjectId } from 'mongodb'

export type CharacterStatusDocument = Document & {
  characterId: ObjectId
  status: string
  expiresAt?: Date
}
