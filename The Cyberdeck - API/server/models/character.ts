import type { Document, ObjectId } from 'mongodb'

export type CharacterBuildMethod = 'streetrat' | 'edgerunner' | 'complete-package' | 'custom'
export type CharacterBuildStatus = 'in-progress' | 'complete'

export type CharacterDocument = Document & {
  ownerId: ObjectId
  name: string
  creationMethod?: CharacterBuildMethod
  role?: string
  buildStatus?: CharacterBuildStatus
  buildStep?: number
  buildData?: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}
