import 'dotenv/config'
import { MongoClient } from 'mongodb'
import type { ObjectId } from 'mongodb'
import type { CharacterDocument } from './models/character.js'
import type { CharacterInventoryDocument } from './models/character-inventory.js'
import type { CharacterLifePathDocument } from './models/character-lifepath.js'
import type { CharacterLifePathNpcDocument } from './models/character-lifepath-npc.js'
import type { CharacterRoleDocument } from './models/character-role.js'
import type {
  CharacterSkillValues,
  CharacterSkillsDocument,
} from './models/character-skills.js'
import {
  createDefaultCharacterSkillValues,
  MULTI_VERSION_CHARACTER_SKILL_NAMES,
} from './models/character-skills.js'
import type { CharacterStatsDocument } from './models/character-stats.js'
import { createDefaultCharacterStatValues } from './models/character-stats.js'
import type { CharacterStatusDocument } from './models/character-status.js'
import type { LifePathQuestionDocument } from './models/life-path-question.js'
import type { RoleDocument } from './models/role.js'
import type {
  SkillDocument,
  SkillVariantCollectionName,
  SkillVariantDocument,
} from './models/skill.js'
import type { SkillTemplateDocument } from './models/skill-template.js'
import type { ItemDocument } from './models/item.js'
import {
  getCompleteStatValues,
  type CharacterStatValues,
  type StatTemplateDocument,
} from './models/stat-template.js'
import type { UserDocument } from './models/user.js'

const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017'
const configuredDatabaseName = process.env.MONGODB_DATABASE?.trim()
const uriDatabaseName = decodeURIComponent(new URL(mongoUri).pathname.replace(/^\/+/, ''))

export const databaseName = configuredDatabaseName || uriDatabaseName || 'drackcove_cyberdeck'
export const mongoClient = new MongoClient(mongoUri, {
  serverSelectionTimeoutMS: 5000,
})

export function getUsersCollection() {
  return mongoClient.db(databaseName).collection<UserDocument>('users')
}

export function getCharactersCollection() {
  return mongoClient.db(databaseName).collection<CharacterDocument>('characters')
}

export function getItemsCollection() {
  return mongoClient.db(databaseName).collection<ItemDocument>('Items')
}

export function getCharacterInventoryCollection() {
  return mongoClient.db(databaseName).collection<CharacterInventoryDocument>('charInventory')
}

export async function ensureCharacterInventoryRecord(characterId: ObjectId) {
  await getCharacterInventoryCollection().updateOne(
    { characterId },
    { $setOnInsert: { characterId, items: [] } },
    { upsert: true },
  )
}
export function getRolesCollection() {
  return mongoClient.db(databaseName).collection<RoleDocument>('roles')
}

export function getSkillsCollection() {
  return mongoClient.db(databaseName).collection<SkillDocument>('skills')
}

export function getSkillTemplatesCollection() {
  return mongoClient.db(databaseName).collection<SkillTemplateDocument>('skillTemplates')
}

export function getSkillVariantsCollection(collectionName: SkillVariantCollectionName) {
  return mongoClient.db(databaseName).collection<SkillVariantDocument>(collectionName)
}

export function getCharacterLifePathCollection() {
  return mongoClient.db(databaseName).collection<CharacterLifePathDocument>('charLifePath')
}

export function getCharacterLifePathNpcsCollection() {
  return mongoClient.db(databaseName).collection<CharacterLifePathNpcDocument>('charLifePathNPCS')
}

export function getCharacterRolesCollection() {
  return mongoClient.db(databaseName).collection<CharacterRoleDocument>('charRole')
}

export function getCharacterSkillsCollection() {
  return mongoClient.db(databaseName).collection<CharacterSkillsDocument>('charSkills')
}

export async function ensureCharacterSkillRecords(characterId: ObjectId) {
  const skills = getCharacterSkillsCollection()
  const values = createDefaultCharacterSkillValues()
  await Promise.all(
    [true, false].map((starting) =>
      skills.updateOne(
        { characterId, starting },
        { $setOnInsert: { characterId, starting, ...values } },
        { upsert: true },
      ),
    ),
  )

  const records = await skills.find({ characterId }).toArray()
  await Promise.all(records.map(async (record) => {
    const subskillsToInitialize = MULTI_VERSION_CHARACTER_SKILL_NAMES
      .filter((skill) => !Array.isArray(record[skill]))
    if (subskillsToInitialize.length) {
      await skills.updateOne(
        { _id: record._id },
        { $set: Object.fromEntries(subskillsToInitialize.map((skill) => [skill, []])) },
      )
    }
  }))
}

export async function saveCharacterSkillValues(
  characterId: ObjectId,
  values: CharacterSkillValues,
) {
  await ensureCharacterSkillRecords(characterId)
  const skills = getCharacterSkillsCollection()
  await Promise.all(
    [true, false].map((starting) =>
      skills.updateOne({ characterId, starting }, { $set: values }),
    ),
  )
}

export function getCharacterStatsCollection() {
  return mongoClient.db(databaseName).collection<CharacterStatsDocument>('charStats')
}

export async function ensureCharacterStatRecords(characterId: ObjectId) {
  const stats = getCharacterStatsCollection()
  const values = createDefaultCharacterStatValues()
  await Promise.all(
    [true, false].map((starting) =>
      stats.updateOne(
        { characterId, starting },
        { $setOnInsert: { characterId, starting, ...values } },
        { upsert: true },
      ),
    ),
  )
}

export async function saveCharacterStatValues(
  characterId: ObjectId,
  values: CharacterStatValues,
) {
  await ensureCharacterStatRecords(characterId)
  const stats = getCharacterStatsCollection()
  await Promise.all(
    [true, false].map((starting) =>
      stats.updateOne({ characterId, starting }, { $set: values }),
    ),
  )
}

export function getCharacterStatusesCollection() {
  return mongoClient.db(databaseName).collection<CharacterStatusDocument>('charStatus')
}

export function getLifePathQuestionsCollection() {
  return mongoClient.db(databaseName).collection<LifePathQuestionDocument>('lifePathQuestions')
}

export function getStatTemplatesCollection() {
  return mongoClient.db(databaseName).collection<StatTemplateDocument>('statTemplates')
}

export async function connectToMongo() {
  await mongoClient.connect()
  const users = getUsersCollection()
  await users.createIndex({ email: 1 }, { unique: true })
  await users.createIndex({ username: 1 }, { unique: true })
  await getCharactersCollection().createIndex({ ownerId: 1, createdAt: -1 })
  await getItemsCollection().createIndex({ name: 1 })
  await getItemsCollection().createIndex({ type: 1, name: 1 })
  await getCharacterInventoryCollection().createIndex({ characterId: 1 }, { unique: true })
  await getSkillsCollection().createIndex({ type: 1, name: 1 })
  await getSkillTemplatesCollection().createIndex(
    { role: 1 },
    {
      name: 'role_case_insensitive_unique',
      unique: true,
      collation: { locale: 'en', strength: 2 },
    },
  )
  await getCharacterLifePathCollection().createIndex({ characterId: 1 })
  await getCharacterLifePathNpcsCollection().createIndex({ characterId: 1 })
  await getCharacterRolesCollection().createIndex({ characterId: 1 })
  const characterSkills = getCharacterSkillsCollection()
  await characterSkills.createIndex(
    { characterId: 1, starting: 1 },
    { unique: true },
  )
  const characterStats = getCharacterStatsCollection()
  await characterStats.createIndex(
    { characterId: 1, starting: 1 },
    { unique: true },
  )
  await getCharacterStatusesCollection().createIndex({ characterId: 1 })
  await getLifePathQuestionsCollection().createIndex({ question: 1, answer: 1 })
  await getStatTemplatesCollection().createIndex({ role: 1 })

  for await (const character of getCharactersCollection().find(
    {},
    { projection: { _id: 1, 'buildData.statistics': 1 } },
  )) {
    await ensureCharacterSkillRecords(character._id)
    await ensureCharacterStatRecords(character._id)
    await ensureCharacterInventoryRecord(character._id)
    const statValues = getCompleteStatValues(character.buildData?.statistics)
    if (statValues) await saveCharacterStatValues(character._id, statValues)
  }
}
