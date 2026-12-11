import type { Document } from 'mongodb'

export const SKILL_VARIANT_COLLECTIONS = {
  Language: 'Language',
  'Local Expert': 'expertise',
  Science: 'sciences',
  'Play Instrument': 'instruments',
  'Martial Arts': 'martialArts',
} as const

export type MultiVersionSkillName = keyof typeof SKILL_VARIANT_COLLECTIONS
export type SkillVariantCollectionName = (typeof SKILL_VARIANT_COLLECTIONS)[MultiVersionSkillName]

export type SkillDocument = Document & {
  name: string
  type: string
  description: string
  stat: string
  cost: number
}

export type SkillVariantEntry = {
  name: string
  value?: number
}

export type SkillVariantDocument = Document & {
  name?: string
  language?: SkillVariantEntry[]
  expertise?: SkillVariantEntry[]
  sciences?: SkillVariantEntry[]
  instruments?: SkillVariantEntry[]
  martialArts?: SkillVariantEntry[]
}

export function getSkillVariantNames(
  documents: ReadonlyArray<SkillVariantDocument>,
): string[] {
  const names = new Set<string>()
  for (const document of documents) {
    if (typeof document.name === 'string' && document.name.trim()) {
      names.add(document.name.trim())
    }
    for (const value of Object.values(document)) {
      if (!Array.isArray(value)) continue
      for (const entry of value) {
        if (
          typeof entry === 'object' &&
          entry !== null &&
          !Array.isArray(entry) &&
          typeof entry.name === 'string' &&
          entry.name.trim()
        ) {
          names.add(entry.name.trim())
        }
      }
    }
  }
  return [...names].sort((first, second) => first.localeCompare(second))
}
