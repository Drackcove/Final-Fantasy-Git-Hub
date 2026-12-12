export const ITEM_TYPES = [
  'Weapon',
  'Cyberware',
  'Armor',
  'Program',
  'Food',
  'Service',
  'Clothing',
  'Attachment',
  'Drugs',
  'Architechture',
  'LifeStyle',
  'Real Estate',
  'Vehicles',
  'Pets',
  'Gear',
  'Cyberdeck',
] as const

export const ITEM_QUALITIES = ['poor', 'standard', 'excellent'] as const
export const COMMON_PRICES = [10, 20, 50, 100, 500, 1000, 5000, 10000] as const
export const WEAPON_TYPES = ['Melee', 'Ranged', 'Exotic Melee', 'Exotic Ranged'] as const
export const PROGRAM_CLASSES = [
  'Booster',
  'Defender',
  'Attacker',
  'Anti-Personel Black Ice',
  'Anti-Program Black Ice',
] as const
export const CLOTHING_FASHIONS = [
  'Generic Chic',
  'Leisurewear',
  'Urban Flash',
  'Businesswear',
  'High Fashion',
  'Bohemian',
  'bag Lady Chic',
  'gang Colors',
  'Nomad Leathers',
  'Asia Pop',
] as const

export type ItemQuality = (typeof ITEM_QUALITIES)[number]
export type Item = {
  id: string
  name: string
  type: string
  price?: number
  priceCat?: string
  description?: string
  customAttributes?: Record<string, string | number | boolean>
  quality: ItemQuality
  baseqty: number
  component?: string
  cyberType?: string
  install?: string
  humanityloss?: string
  requirements?: string
  optSlots?: number
  slots?: number
  sp?: number
  penalty?: number
  hands?: number
  rof?: number
  concealed?: boolean
  damage?: string
  skill?: string
  magazine?: number
  numAttachment?: number
  weapontype?: (typeof WEAPON_TYPES)[number]
  rangeA?: number
  rangeB?: number
  rangeC?: number
  rangeD?: number
  rangeE?: number
  rangeH?: number
  class?: (typeof PROGRAM_CLASSES)[number]
  ATK?: number
  DEF?: number
  REZ?: number
  PER?: number
  SPD?: number
  secEffect?: string
  secEffectDV?: number
  vehicleType?: string
  sdp?: number
  seats?: number
  combatSpeed?: number
  narrativeSpeed?: number
  fashion?: (typeof CLOTHING_FASHIONS)[number]
}

export type ItemInput = Omit<Item, 'id' | 'priceCat'>

export function getPriceCategory(price: number): string {
  if (price < 20) return 'Cheap'
  if (price < 50) return 'Everyday'
  if (price < 100) return 'Costly'
  if (price < 500) return 'Premium'
  if (price < 1000) return 'Expensive'
  if (price < 5000) return 'Very Expensive'
  if (price < 10000) return 'Luxury'
  return 'Super Luxury'
}

export function resolveItem(item: Item, items: readonly Item[]): Item {
  const itemsById = new Map(items.map((entry) => [entry.id, entry]))

  function resolve(current: Item, ancestors: ReadonlySet<string>): Item {
    if (ancestors.has(current.id)) {
      throw new Error(`Item component chain contains a cycle at "${current.name}".`)
    }

    const nextAncestors = new Set(ancestors).add(current.id)
    if (!current.component) return current
    const component = itemsById.get(current.component)
    if (!component) {
      throw new Error(`The component for "${current.name}" is missing from the item catalog.`)
    }
    return { ...resolve(component, nextAncestors), ...current }
  }

  return resolve(item, new Set())
}
