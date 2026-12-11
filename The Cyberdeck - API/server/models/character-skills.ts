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
export type CharacterSkillValues = Record<CharacterSkillName, number>

export function createDefaultCharacterSkillValues(): CharacterSkillValues {
  const values = {} as CharacterSkillValues
  for (const skill of CHARACTER_SKILL_NAMES) values[skill] = 0
  return values
}

export type CharacterSkillsDocument = Document & {
  characterId: ObjectId
  starting: boolean
} & CharacterSkillValues
