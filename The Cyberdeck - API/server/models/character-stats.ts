import type { Document, ObjectId } from 'mongodb'
import {
  CHARACTER_STAT_NAMES,
  type CharacterStatValues,
} from './stat-template.js'

export function createDefaultCharacterStatValues(): CharacterStatValues {
  const values = {} as CharacterStatValues
  for (const stat of CHARACTER_STAT_NAMES) values[stat] = 0
  return values
}

export type CharacterStatsDocument = Document & {
  characterId: ObjectId
  starting: boolean
} & CharacterStatValues
