import type { CharacterBuildField, CharacterBuildMethod, CharacterRole } from './character_options'
import type { CharacterInventory } from './character_inventory'

export type Character = {
  id: string
  name: string
  createdAt: string
  creationMethod?: CharacterBuildMethod
  role?: CharacterRole
  buildStatus?: 'in-progress' | 'complete'
  buildStep?: number
  buildData?: Partial<Record<CharacterBuildField, Record<string, unknown>>>
  inventory?: CharacterInventory
}