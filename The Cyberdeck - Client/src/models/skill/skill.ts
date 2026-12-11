import {
  CHARACTER_SKILL_NAMES,
  type CharacterSkillName,
  type CharacterSkillValues,
} from '../character/character_skills'

export type Skill = {
  name: string
  type: string
  description: string
  stat: string
  cost: number
}

export type SkillGroup = {
  type: string
  skills: Skill[]
}

export type MultiVersionSkillName =
  | 'Language'
  | 'Local Expert'
  | 'Science'
  | 'Play Instrument'
  | 'Martial Arts'
export type SkillVariantOptions = Record<MultiVersionSkillName, string[]>
export type SkillTemplate = {
  role: string
} & Partial<CharacterSkillValues>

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

export function getSkillTemplateNames(template: SkillTemplate): CharacterSkillName[] {
  return CHARACTER_SKILL_NAMES.filter((skill) =>
    Object.prototype.hasOwnProperty.call(template, skill),
  )
}

export function groupSkillsByType(skills: readonly Skill[]): SkillGroup[] {
  const groupedSkills = new Map<string, Skill[]>()
  for (const skill of skills) {
    const group = groupedSkills.get(skill.type) ?? []
    group.push(skill)
    groupedSkills.set(skill.type, group)
  }

  return [...groupedSkills.entries()]
    .sort(([firstType], [secondType]) => firstType.localeCompare(secondType))
    .map(([type, group]) => ({
      type,
      skills: group.sort((first, second) => first.name.localeCompare(second.name)),
    }))
}
