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
