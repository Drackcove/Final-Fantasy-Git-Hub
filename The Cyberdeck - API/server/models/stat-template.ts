import type { Document } from 'mongodb'
import type { CharacterBuildMethod } from './character.js'

export const CHARACTER_STAT_NAMES = [
  'INT',
  'REF',
  'DEX',
  'TECH',
  'COOL',
  'WILL',
  'LUCK',
  'MOVE',
  'BODY',
  'EMP',
] as const

export type CharacterStatName = (typeof CHARACTER_STAT_NAMES)[number]
export type CharacterStatValues = Record<CharacterStatName, number>

export type StatTemplateDocument = Document & {
  role: string
  roll: number
} & CharacterStatValues

export class StatTemplateSelectionError extends Error {}

export function parseCharacterStatValues(value: unknown): CharacterStatValues | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null

  const rawValues = value as Record<string, unknown>
  const stats = {} as CharacterStatValues
  for (const stat of CHARACTER_STAT_NAMES) {
    const rawValue = rawValues[stat]
    if (
      (typeof rawValue !== 'number' && typeof rawValue !== 'string') ||
      (typeof rawValue === 'string' && !rawValue.trim())
    ) {
      return null
    }

    const statValue = Number(rawValue)
    if (!Number.isFinite(statValue)) return null
    stats[stat] = statValue
  }
  return stats
}

export function areCharacterStatValuesEqual(first: unknown, second: unknown): boolean {
  const firstStats = parseCharacterStatValues(first)
  const secondStats = parseCharacterStatValues(second)
  return firstStats !== null &&
    secondStats !== null &&
    CHARACTER_STAT_NAMES.every((stat) => firstStats[stat] === secondStats[stat])
}

export function getCompleteStatValues(statistics: unknown): CharacterStatValues | null {
  if (typeof statistics !== 'object' || statistics === null || Array.isArray(statistics)) {
    return null
  }
  return parseCharacterStatValues((statistics as Record<string, unknown>).values)
}

export function hasCompleteStatValues(statistics: unknown): boolean {
  return getCompleteStatValues(statistics) !== null
}

export function parseCompletePackageStatValues(value: unknown): CharacterStatValues | null {
  const stats = parseCharacterStatValues(value)
  if (!stats) return null

  let total = 0
  for (const stat of CHARACTER_STAT_NAMES) {
    const statValue = stats[stat]
    if (!Number.isInteger(statValue) || statValue < 2 || statValue > 8) return null
    total += statValue
  }

  return total === 62 ? stats : null
}

function isUsableTemplate(template: StatTemplateDocument) {
  return Number.isFinite(template.roll) &&
    CHARACTER_STAT_NAMES.every((stat) => Number.isFinite(template[stat]))
}

export function assignCharacterStats(
  templates: ReadonlyArray<StatTemplateDocument>,
  method: CharacterBuildMethod,
  random: () => number = Math.random,
): CharacterStatValues {
  const usableTemplates = templates.filter(isUsableTemplate)
  if (!usableTemplates.length) {
    throw new StatTemplateSelectionError('No valid stat templates are available for this role.')
  }

  if (method === 'streetrat') {
    const template = usableTemplates[Math.floor(random() * usableTemplates.length)]
    return Object.fromEntries(
      CHARACTER_STAT_NAMES.map((stat) => [stat, template[stat]]),
    ) as CharacterStatValues
  }

  const availableRolls = new Set(usableTemplates.map(({ roll }) => roll))
  if (availableRolls.size < CHARACTER_STAT_NAMES.length) {
    throw new StatTemplateSelectionError(
      'Edgerunner stats require at least 10 valid templates with distinct roll values for this role.',
    )
  }

  const selected: CharacterStatValues = {} as CharacterStatValues
  let remainingTemplates = [...usableTemplates]
  for (const stat of CHARACTER_STAT_NAMES) {
    const template = remainingTemplates[Math.floor(random() * remainingTemplates.length)]
    selected[stat] = template[stat]
    remainingTemplates = remainingTemplates.filter(({ roll }) => roll !== template.roll)
  }
  return selected
}
