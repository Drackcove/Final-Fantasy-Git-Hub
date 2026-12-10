import type { Document, ObjectId } from 'mongodb'

export type CharacterLifePathNpcDocument = Document & {
  characterId: ObjectId
  name: string
  type: string
  description: string
}
