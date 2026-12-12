import type { Document, ObjectId } from 'mongodb'

export type CharacterInventoryItem = {
  item: ObjectId
  equippedQty: number
  totalQty: number
}

export type CharacterInventoryDocument = Document & {
  characterId: ObjectId
  items: CharacterInventoryItem[]
}
