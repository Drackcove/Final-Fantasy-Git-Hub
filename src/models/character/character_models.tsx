export type Character = {
  id: string
  name: string
  createdAt: string
  creationMethod?: CharacterBuildMethod
  role?: CharacterRole
  buildStatus?: 'in-progress' | 'complete'
  buildStep?: number
  buildData?: Partial<Record<CharacterBuildField, Record<string, unknown>>>
}
export type CharacterBuildMethod = (typeof CHARACTER_BUILD_METHODS)[number]['value']
export type CharacterRole = (typeof CHARACTER_ROLES)[number]
export type CharacterBuildField = (typeof CHARACTER_BUILD_STEPS)[number]['field']

export const CHARACTER_BUILD_METHODS = [
  { value: 'streetrat', label: 'Streetrat' },
  { value: 'edgerunner', label: 'Edgerunner' },
  { value: 'complete-package', label: 'Complete Package' },
  { value: 'custom', label: 'Custom' },
] as const

export const CHARACTER_ROLES = [
  'Rockerboy',
  'Solo',
  'Netrunner',
  'Tech',
  'Medtech',
  'Media',
  'Exec',
  'Lawman',
  'Fixer',
  'Nomad',
] as const


export const CHARACTER_STAT_NAMES = ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'] as const

export const CHARACTER_ROLE_ACCENTS: Record<CharacterRole, string> = {
  Rockerboy: '#f083ad',
  Solo: '#ed805c',
  Netrunner: '#63c9e8',
  Tech: '#dfa94e',
  Medtech: '#e27878',
  Media: '#b28be8',
  Exec: '#a5b8c5',
  Lawman: '#72c7b1',
  Fixer: '#d8bd69',
  Nomad: '#c98c5d',
}
export const CHARACTER_BUILD_STEPS = [
  { field: 'role', title: 'Pick a role' },
  { field: 'lifepath', title: 'Run your Lifepath' },
  { field: 'statistics', title: 'Buy Statistics' },
  { field: 'derivedStatistics', title: 'Calculate Derived Statistics' },
  { field: 'skills', title: 'Set your skills' },
  { field: 'weapons', title: 'Record Weapons' },
  { field: 'outfit', title: 'Record outfit' },
  { field: 'cyberware', title: 'Record Cyberware' },
] as const