export type CharacterInventoryItem = {
  item: string
  equippedQty: number
  totalQty: number
}

export type CharacterInventory = {
  items: CharacterInventoryItem[]
}
