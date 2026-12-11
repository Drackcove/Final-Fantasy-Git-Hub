import type { Document } from 'mongodb'
import {
  CHARACTER_SKILL_NAMES,
  createDefaultCharacterSkillValues,
  MULTI_VERSION_CHARACTER_SKILL_NAMES,
  parseCharacterSkillValues,
  type CharacterSkillName,
  type CharacterSkillValues,
  type MultiVersionCharacterSkillName,
} from './character-skills.js'
import type { CharacterBuildMethod } from './character.js'

export const SKILL_POINT_BUDGET = 86
export const COMPLETE_PACKAGE_REQUIRED_SKILLS = [
  'Athletics',
  'Brawling',
  'Concentration',
  'Conversation',
  'Education',
  'Evasion',
  'First Aid',
  'Human Perception',
  'Perception',
  'Persuasion',
  'Stealth',
] as const

export type SkillTemplateDocument = Document & {
  role: string
} & Partial<CharacterSkillValues>

export type SkillTemplate = {
  role: string
} & Partial<CharacterSkillValues>

function isCharacterSkillName(value: string): value is CharacterSkillName {
  return CHARACTER_SKILL_NAMES.some((skill) => skill === value)
}

function isMultiVersionSkill(
  skill: CharacterSkillName,
): skill is MultiVersionCharacterSkillName {
  return MULTI_VERSION_CHARACTER_SKILL_NAMES.some((multiVersionSkill) => multiVersionSkill === skill)
}

function isValidSkillRank(value: number) {
  return Number.isInteger(value) && value >= 0
}

export function parseSkillTemplate(value: unknown): SkillTemplate | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null

  const rawTemplate = value as Record<string, unknown>
  const role = typeof rawTemplate.role === 'string' ? rawTemplate.role.trim() : ''
  if (!role) return null

  const skillFields = Object.keys(rawTemplate).filter((key) => key !== '_id' && key !== 'role')
  if (!skillFields.length || skillFields.some((skill) => !isCharacterSkillName(skill))) return null

  const rawValues = {
    ...createDefaultCharacterSkillValues(),
    ...Object.fromEntries(skillFields.map((skill) => [skill, rawTemplate[skill]])),
  }
  const values = parseCharacterSkillValues(rawValues)
  if (!values) return null

  for (const skill of skillFields) {
    if (isMultiVersionSkill(skill as CharacterSkillName)) {
      if (!values[skill as MultiVersionCharacterSkillName].every(({ value: rank }) =>
        isValidSkillRank(rank),
      )) {
        return null
      }
    } else if (!isValidSkillRank(values[skill as CharacterSkillName] as number)) {
      return null
    }
  }

  const template = { role } as SkillTemplate
  for (const skill of skillFields) {
    Object.assign(template, { [skill]: values[skill as CharacterSkillName] })
  }
  return template
}

export function getSkillTemplateNames(template: SkillTemplate): CharacterSkillName[] {
  return CHARACTER_SKILL_NAMES.filter((skill) =>
    Object.prototype.hasOwnProperty.call(template, skill),
  )
}

export function createTemplateSkillValues(
  template: SkillTemplate,
  useTemplateValues: boolean,
): CharacterSkillValues {
  const values = createDefaultCharacterSkillValues()
  for (const skill of getSkillTemplateNames(template)) {
    if (isMultiVersionSkill(skill)) {
      const entries = template[skill] ?? []
      values[skill] = entries.map(({ name, value }) => ({
        name,
        value: useTemplateValues ? value : 0,
      }))
    } else {
      values[skill] = useTemplateValues ? template[skill] ?? 0 : 0
    }
  }
  return values
}

export function areCharacterSkillValuesEqual(first: unknown, second: unknown): boolean {
  const firstValues = parseCharacterSkillValues(first)
  const secondValues = parseCharacterSkillValues(second)
  if (!firstValues || !secondValues) return false

  return CHARACTER_SKILL_NAMES.every((skill) => {
    if (!isMultiVersionSkill(skill)) return firstValues[skill] === secondValues[skill]
    const firstEntries = [...firstValues[skill]]
      .sort((firstEntry, secondEntry) => firstEntry.name.localeCompare(secondEntry.name))
    const secondEntries = [...secondValues[skill]]
      .sort((firstEntry, secondEntry) => firstEntry.name.localeCompare(secondEntry.name))
    return firstEntries.length === secondEntries.length &&
      firstEntries.every((entry, index) =>
        entry.name === secondEntries[index]?.name &&
        entry.value === secondEntries[index]?.value,
      )
  })
}

function getSkillRanks(values: CharacterSkillValues, skill: CharacterSkillName): number[] {
  if (isMultiVersionSkill(skill)) return values[skill].map(({ value }) => value)
  return [values[skill]]
}

function getAllocatedPoints(
  values: CharacterSkillValues,
  skills: readonly CharacterSkillName[],
  costs: Readonly<Record<string, number>>,
): number | null {
  let total = 0
  for (const skill of skills) {
    const cost = costs[skill]
    if (!Number.isInteger(cost) || cost <= 0) return null
    const ranks = getSkillRanks(values, skill)
    if (ranks.some((rank) => !isValidSkillRank(rank))) return null
    total += ranks.reduce((sum, rank) => sum + rank * cost, 0)
  }
  return total
}

function isAtMinimum(values: CharacterSkillValues, skill: CharacterSkillName): boolean {
  const ranks = getSkillRanks(values, skill)
  return ranks.length > 0 && ranks.every((rank) => rank >= 2)
}

export function validateSkillAllocation(
  values: CharacterSkillValues,
  method: CharacterBuildMethod,
  costs: Readonly<Record<string, number>>,
  template?: SkillTemplate,
  requireComplete = true,
): string | null {
  if (method === 'custom') return null

  const allValues = CHARACTER_SKILL_NAMES.flatMap((skill) => getSkillRanks(values, skill))
  if (allValues.some((rank) => !isValidSkillRank(rank))) {
    return 'Skill values must be non-negative whole numbers.'
  }

  if (method === 'streetrat') {
    if (!template || !areCharacterSkillValuesEqual(
      values,
      createTemplateSkillValues(template, true),
    )) {
      return 'Streetrat skill values must match the selected role template.'
    }
    return null
  }

  const selectedSkills = method === 'edgerunner'
    ? template ? getSkillTemplateNames(template) : []
    : CHARACTER_SKILL_NAMES

  if (method === 'edgerunner') {
    if (!template) return 'No valid skill template is available for this role.'
    const selected = new Set(selectedSkills)
    const hasUnselectedValues = CHARACTER_SKILL_NAMES.some((skill) =>
      !selected.has(skill) && getSkillRanks(values, skill).some((rank) => rank !== 0),
    )
    if (hasUnselectedValues) {
      return 'Edgerunner builds can only assign values to skills in the selected role template.'
    }
  }

  if (!requireComplete) return null

  const allocatedPoints = getAllocatedPoints(values, selectedSkills, costs)
  if (allocatedPoints === null) {
    return 'Skill costs must be configured as positive whole numbers for every available skill.'
  }
  if (allocatedPoints !== SKILL_POINT_BUDGET) {
    return `Spend exactly ${SKILL_POINT_BUDGET} skill points before continuing.`
  }

  if (method === 'edgerunner') {
    const belowMinimum = selectedSkills.some((skill) => !isAtMinimum(values, skill))
    if (belowMinimum) {
      return 'Edgerunner builds must have a value of at least 2 for every skill in the role template.'
    }
    return null
  }

  const missingRequiredSkills = COMPLETE_PACKAGE_REQUIRED_SKILLS
    .filter((skill) => !isAtMinimum(values, skill))
  const language = values.Language.find(({ name }) => name.toLocaleLowerCase() === 'streetslang')
  const localExpert = values['Local Expert']
    .find(({ name }) => name.toLocaleLowerCase() === 'your home')
  if (missingRequiredSkills.length || !language || language.value < 2 || !localExpert || localExpert.value < 2) {
    return 'Complete Package builds need a value of at least 2 in every required skill, Language (Streetslang), and Local Expert (Your Home).'
  }
  return null
}
