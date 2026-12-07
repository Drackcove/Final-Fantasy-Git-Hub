import type { Document, ObjectId } from 'mongodb'

export type CharacterBuildMethod = 'streetrat' | 'edgerunner' | 'complete-package' | 'custom'
export type CharacterRole =
  | 'Rockerboy'
  | 'Solo'
  | 'Netrunner'
  | 'Tech'
  | 'Medtech'
  | 'Media'
  | 'Exec'
  | 'Lawman'
  | 'Fixer'
  | 'Nomad'

export type CharacterBuildStatus = 'in-progress' | 'complete'

export type CharacterDocument = Document & {
  ownerId: ObjectId
  name: string
  creationMethod?: CharacterBuildMethod
  role?: CharacterRole
  buildStatus?: CharacterBuildStatus
  buildStep?: number
  buildData?: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}
