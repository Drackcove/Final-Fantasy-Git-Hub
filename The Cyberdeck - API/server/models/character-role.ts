import type { Document, ObjectId } from 'mongodb'

export type CharacterRoleChoices = Record<string, string | number | boolean>

export type CharacterRoleDocument = Document & {
  characterId: ObjectId
  role: string
  choices: CharacterRoleChoices
}
