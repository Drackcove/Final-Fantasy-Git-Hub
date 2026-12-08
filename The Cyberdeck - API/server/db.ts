import 'dotenv/config'
import { MongoClient } from 'mongodb'
import type { CharacterDocument } from './models/character.js'
import type { RoleDocument } from './models/role.js'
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
export function getRolesCollection() {
  return mongoClient.db(databaseName).collection<RoleDocument>('roles')
}

export async function connectToMongo() {
  await mongoClient.connect()
  const users = getUsersCollection()
  await users.createIndex({ email: 1 }, { unique: true })
  await users.createIndex({ username: 1 }, { unique: true })
  await getCharactersCollection().createIndex({ ownerId: 1, createdAt: -1 })
}
