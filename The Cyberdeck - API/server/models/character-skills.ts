import type { Document, ObjectId } from 'mongodb'

export const CHARACTER_SKILL_NAMES = [
  'Concentration',
  'Conceal/Reveal Object',
  'Lip Reading',
  'Perception',
  'Tracking',
  'Athletics',
  'Contortionist',
  'Dance',
  'Endurance',
  'Resist Torture/Drugs',
  'Stealth',
  'Drive Land Vehicle',
  'Pilot Air Vehicle',
  'Pilot Sea Vehicle',
  'Riding',
  'Accounting',
  'Animal Handling',
  'Bureaucracy',
  'Business',
  'Composition',
  'Criminology',
  'Cryptography',
  'Deduction',
  'Education',
  'Gamble',
  'Language',
  'Library Search',
  'Local Expert',
  'Science',
  'Tactics',
  'Wilderness Survival',
  'Brawling',
  'Evasion',
  'Martial Arts',
  'Melee Weapon',
  'Acting',
  'Play Instrument',
  'Archery',
  'Autofire',
  'Handgun',
  'Heavy Weapons',
  'Shoulder Arms',
  'Bribery',
  'Conversation',
  'Human Perception',
  'Interrogation',
  'Persuasion',
  'Personal Grooming',
  'Streetwise',
  'Trading',
  'Wardrobe & Style',
  'Air Vehicle Tech',
  'Basic Tech',
  'Cybertech',
  'Demolitions',
  'Electronics/Security Tech',
  'First Aid',
  'Forgery',
  'Land Vehicle Tech',
  'Paint/Draw/Sculpt',
  'Paramedic',
  'Photography/Film',
  'Pick Lock',
  'Pick Pocket',
  'Sea Vehicle Tech',
  'Weaponstech',
] as const

export type CharacterSkillName = (typeof CHARACTER_SKILL_NAMES)[number]
export const MULTI_VERSION_CHARACTER_SKILL_NAMES = [
  'Language',
  'Local Expert',
  'Science',
  'Play Instrument',
  'Martial Arts',
] as const

export type MultiVersionCharacterSkillName = (typeof MULTI_VERSION_CHARACTER_SKILL_NAMES)[number]
export type CharacterSkillSubskillValue = {
  name: string
  value: number
}
export type CharacterSkillValues =
  Omit<Record<CharacterSkillName, number>, MultiVersionCharacterSkillName> &
  Record<MultiVersionCharacterSkillName, CharacterSkillSubskillValue[]>

function isMultiVersionSkill(
  skill: CharacterSkillName,
): skill is MultiVersionCharacterSkillName {
  return MULTI_VERSION_CHARACTER_SKILL_NAMES.some((multiVersionSkill) => multiVersionSkill === skill)
}

export function createDefaultCharacterSkillValues(): CharacterSkillValues {
  const values = {} as CharacterSkillValues
  for (const skill of CHARACTER_SKILL_NAMES) {
    if (isMultiVersionSkill(skill)) values[skill] = []
    else values[skill] = 0
  }
  return values
}

function parseCharacterSubskillValues(value: unknown): CharacterSkillSubskillValue[] | null {
  if (!Array.isArray(value)) return null

  const subskills: CharacterSkillSubskillValue[] = []
  const names = new Set<string>()
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return null
    const rawEntry = entry as Record<string, unknown>
    const name = typeof rawEntry.name === 'string' ? rawEntry.name.trim() : ''
    const rawValue = rawEntry.value
    if (
      !name ||
      names.has(name.toLocaleLowerCase()) ||
      (typeof rawValue !== 'number' && typeof rawValue !== 'string') ||
      (typeof rawValue === 'string' && !rawValue.trim())
    ) {
      return null
    }

    const skillValue = Number(rawValue)
    if (!Number.isFinite(skillValue)) return null
    names.add(name.toLocaleLowerCase())
    subskills.push({ name, value: skillValue })
  }
  return subskills
}

export function parseCharacterSkillValues(value: unknown): CharacterSkillValues | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null

  const rawValues = value as Record<string, unknown>
  const skills = {} as CharacterSkillValues
  for (const skill of CHARACTER_SKILL_NAMES) {
    const rawValue = rawValues[skill]
    if (isMultiVersionSkill(skill)) {
      const subskills = parseCharacterSubskillValues(rawValue)
      if (!subskills) return null
      skills[skill] = subskills
      continue
    }

    if (
      (typeof rawValue !== 'number' && typeof rawValue !== 'string') ||
      (typeof rawValue === 'string' && !rawValue.trim())
    ) {
      return null
    }

    const skillValue = Number(rawValue)
    if (!Number.isFinite(skillValue)) return null
    skills[skill] = skillValue
  }
  return skills
}

export type CharacterSkillsDocument = Document & {
  characterId: ObjectId
  starting: boolean
} & CharacterSkillValues
