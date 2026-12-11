import { CHARACTER_STAT_NAMES } from './character_options'

export type CharacterStatName = (typeof CHARACTER_STAT_NAMES)[number]
export type CharacterStatValues = Record<CharacterStatName, number>

export type CharacterStats = {
  starting: boolean
} & CharacterStatValues
