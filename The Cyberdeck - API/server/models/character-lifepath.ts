import type { Document, ObjectId } from 'mongodb'

export type CharacterLifePathDocument = Document & {
  characterId: ObjectId
  culture: string
  personaility: string
  style: string
  hairstyle: string
  values: string
  socialAttitude: string
  valuedPerson: string
  valuedPossesion: string
  familyBackground: string
  environment: string
  crisis: string
  goal: string
}
