import { ObjectId, type Document } from 'mongodb'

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

export type ItemType = (typeof ITEM_TYPES)[number] | string
export type ItemQuality = (typeof ITEM_QUALITIES)[number]
export type WeaponType = (typeof WEAPON_TYPES)[number]
export type ProgramClass = (typeof PROGRAM_CLASSES)[number]
export type PriceCategory =
  | 'Cheap'
  | 'Everyday'
  | 'Costly'
  | 'Premium'
  | 'Expensive'
  | 'Very Expensive'
  | 'Luxury'
  | 'Super Luxury'
export type CustomAttributeValue = string | number | boolean

export type ItemFields = {
  name: string
  type: ItemType
  price?: number
  priceCat?: PriceCategory
  description?: string
  customAttributes?: Record<string, CustomAttributeValue>
  quality: ItemQuality
  baseqty: number
  component?: ObjectId
  cyberType?: string
  install?: string
  humanityloss?: string
  requirements?: ObjectId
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
  weapontype?: WeaponType
  rangeA?: number
  rangeB?: number
  rangeC?: number
  rangeD?: number
  rangeE?: number
  rangeH?: number
  class?: ProgramClass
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

export type ItemDocument = Document & ItemFields
export type ItemWriteData = ItemFields

export class InvalidItemInputError extends Error {}

const knownItemTypes = new Map(ITEM_TYPES.map((type) => [type.toLocaleLowerCase(), type]))

export function normalizeItemType(value: string): ItemType {
  return knownItemTypes.get(value.toLocaleLowerCase()) ?? value
}

export function getPriceCategory(price: number): PriceCategory {
  if (price < 20) return 'Cheap'
  if (price < 50) return 'Everyday'
  if (price < 100) return 'Costly'
  if (price < 500) return 'Premium'
  if (price < 1000) return 'Expensive'
  if (price < 5000) return 'Very Expensive'
  if (price < 10000) return 'Luxury'
  return 'Super Luxury'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isChoice<T extends string>(
  value: unknown,
  options: readonly T[],
): value is T {
  return typeof value === 'string' && options.some((option) => option === value)
}

function readText(
  input: Record<string, unknown>,
  field: string,
  maxLength = 2000,
): string | undefined {
  const value = input[field]
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') throw new InvalidItemInputError(`${field} must be text.`)
  const text = value.trim()
  if (text.length > maxLength) {
    throw new InvalidItemInputError(`${field} must be ${maxLength} characters or fewer.`)
  }
  return text || undefined
}

function readNumber(
  input: Record<string, unknown>,
  field: string,
  options: { minimum?: number; integer?: boolean } = {},
): number | undefined {
  const value = input[field]
  if (value === undefined || value === null || value === '') return undefined
  const parsed = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN
  if (
    !Number.isFinite(parsed) ||
    (options.integer && !Number.isInteger(parsed)) ||
    (options.minimum !== undefined && parsed < options.minimum)
  ) {
    throw new InvalidItemInputError(`${field} must be a valid${options.integer ? ' whole' : ''} number.`)
  }
  return parsed
}

function readBoolean(input: Record<string, unknown>, field: string): boolean | undefined {
  const value = input[field]
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'boolean') throw new InvalidItemInputError(`${field} must be true or false.`)
  return value
}

function readObjectId(input: Record<string, unknown>, field: string): ObjectId | undefined {
  const value = input[field]
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw new InvalidItemInputError(`${field} must reference a valid item.`)
  }
  return new ObjectId(value)
}

function readCustomAttributes(value: unknown): Record<string, CustomAttributeValue> | undefined {
  if (value === undefined || value === null) return undefined
  if (!isRecord(value)) {
    throw new InvalidItemInputError('Custom attributes must be an object of text, number, or boolean values.')
  }

  const entries = Object.entries(value)
  if (entries.length > 50) {
    throw new InvalidItemInputError('An item can have no more than 50 custom attributes.')
  }

  const names = new Set<string>()
  const attributes: Array<[string, CustomAttributeValue]> = []
  for (const [rawName, rawValue] of entries) {
    const name = rawName.trim()
    if (
      !name ||
      name.length > 80 ||
      name.startsWith('$') ||
      name.includes('.') ||
      name.includes('\0') ||
      ['__proto__', 'constructor', 'prototype'].includes(name.toLowerCase())
    ) {
      throw new InvalidItemInputError(
        'Custom attribute names must be 1 to 80 characters and cannot contain periods or begin with $.',
      )
    }
    const normalizedName = name.toLocaleLowerCase()
    if (names.has(normalizedName)) {
      throw new InvalidItemInputError(`Custom attribute "${name}" is duplicated.`)
    }
    names.add(normalizedName)

    if (typeof rawValue === 'string') {
      if (rawValue.length > 5000) {
        throw new InvalidItemInputError(`Custom attribute "${name}" must be 5000 characters or fewer.`)
      }
      attributes.push([name, rawValue])
    } else if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
      attributes.push([name, rawValue])
    } else if (typeof rawValue === 'boolean') {
      attributes.push([name, rawValue])
    } else {
      throw new InvalidItemInputError(
        `Custom attribute "${name}" must be text, a number, or true/false.`,
      )
    }
  }

  return attributes.length ? Object.fromEntries(attributes) : undefined
}

export function parseItemInput(value: unknown): ItemWriteData {
  if (!isRecord(value)) throw new InvalidItemInputError('Send item fields as a JSON object.')

  const name = readText(value, 'name', 160)
  if (!name) throw new InvalidItemInputError('Item name is required.')
  const rawType = readText(value, 'type', 80)
  if (!rawType) throw new InvalidItemInputError('Item type is required.')
  const type = normalizeItemType(rawType)
  const component = readObjectId(value, 'component')
  const price = readNumber(value, 'price', { minimum: 0 })
  if (price === undefined && !component) {
    throw new InvalidItemInputError('Price is required unless the item inherits it from a component.')
  }

  const rawQuality = value.quality === undefined || value.quality === ''
    ? 'standard'
    : value.quality
  if (!isChoice(rawQuality, ITEM_QUALITIES)) {
    throw new InvalidItemInputError('Quality must be poor, standard, or excellent.')
  }
  const baseqty = readNumber(value, 'baseqty', { minimum: 1, integer: true }) ?? 1
  const description = readText(value, 'description', 10000)
  const customAttributes = readCustomAttributes(value.customAttributes)
  const item: ItemWriteData = {
    name,
    type,
    quality: rawQuality,
    baseqty,
    ...(price === undefined ? {} : { price, priceCat: getPriceCategory(price) }),
    ...(description ? { description } : {}),
    ...(customAttributes ? { customAttributes } : {}),
    ...(component ? { component } : {}),
  }

  if (type === 'Cyberware') {
    item.cyberType = readText(value, 'cyberType', 120)
    item.install = readText(value, 'install', 500)
    item.humanityloss = readText(value, 'humanityloss', 120)
    item.requirements = readObjectId(value, 'requirements')
    item.optSlots = readNumber(value, 'optSlots', { minimum: 0, integer: true })
    item.slots = readNumber(value, 'slots', { minimum: 0, integer: true })
  } else if (type === 'Armor') {
    item.sp = readNumber(value, 'sp', { minimum: 0, integer: true })
    item.penalty = readNumber(value, 'penalty', { integer: true })
  } else if (type === 'Weapon') {
    item.hands = readNumber(value, 'hands', { minimum: 0, integer: true })
    item.rof = readNumber(value, 'rof', { minimum: 0, integer: true })
    item.concealed = readBoolean(value, 'concealed')
    item.damage = readText(value, 'damage', 120)
    item.skill = readText(value, 'skill', 120)
    item.magazine = readNumber(value, 'magazine', { minimum: 0, integer: true })
    item.numAttachment = readNumber(value, 'numAttachment', { minimum: 0, integer: true })
    const rawWeaponType = readText(value, 'weapontype', 40)
    if (rawWeaponType && !isChoice(rawWeaponType, WEAPON_TYPES)) {
      throw new InvalidItemInputError('Weapon type must be Melee, Ranged, Exotic Melee, or Exotic Ranged.')
    }
    if (isChoice(rawWeaponType, WEAPON_TYPES)) item.weapontype = rawWeaponType
    if (rawWeaponType === 'Ranged' || rawWeaponType === 'Exotic Ranged') {
      item.rangeA = readNumber(value, 'rangeA', { minimum: 0 })
      item.rangeB = readNumber(value, 'rangeB', { minimum: 0 })
      item.rangeC = readNumber(value, 'rangeC', { minimum: 0 })
      item.rangeD = readNumber(value, 'rangeD', { minimum: 0 })
      item.rangeE = readNumber(value, 'rangeE', { minimum: 0 })
      item.rangeH = readNumber(value, 'rangeH', { minimum: 0 })
    }
  } else if (type === 'Program') {
    const rawClass = readText(value, 'class', 80)
    if (rawClass && !isChoice(rawClass, PROGRAM_CLASSES)) {
      throw new InvalidItemInputError('Choose a valid program class.')
    }
    if (isChoice(rawClass, PROGRAM_CLASSES)) item.class = rawClass
    item.ATK = readNumber(value, 'ATK', { minimum: 0, integer: true })
    item.DEF = readNumber(value, 'DEF', { minimum: 0, integer: true })
    item.REZ = readNumber(value, 'REZ', { minimum: 0, integer: true })
    if (rawClass === 'Anti-Personel Black Ice' || rawClass === 'Anti-Program Black Ice') {
      item.PER = readNumber(value, 'PER', { minimum: 0, integer: true })
      item.SPD = readNumber(value, 'SPD', { minimum: 0, integer: true })
    }
  } else if (type === 'Drugs') {
    item.secEffect = readText(value, 'secEffect', 2000)
    item.secEffectDV = readNumber(value, 'secEffectDV', { minimum: 0, integer: true })
  } else if (type === 'Vehicles') {
    item.vehicleType = readText(value, 'vehicleType', 120)
    item.sdp = readNumber(value, 'sdp', { minimum: 0, integer: true })
    item.seats = readNumber(value, 'seats', { minimum: 0, integer: true })
    item.combatSpeed = readNumber(value, 'combatSpeed', { minimum: 0 })
    item.narrativeSpeed = readNumber(value, 'narrativeSpeed', { minimum: 0 })
  } else if (type === 'Clothing') {
    const fashion = readText(value, 'fashion', 80)
    if (fashion && !isChoice(fashion, CLOTHING_FASHIONS)) {
      throw new InvalidItemInputError('Choose a valid clothing fashion.')
    }
    if (isChoice(fashion, CLOTHING_FASHIONS)) item.fashion = fashion
  }

  const parsedFields = item as Record<string, unknown>
  for (const field of Object.keys(parsedFields)) {
    if (parsedFields[field] === undefined) delete parsedFields[field]
  }
  return item
}
