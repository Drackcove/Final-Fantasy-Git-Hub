import express from 'express'
import { MongoServerError, ObjectId } from 'mongodb'
import { ExpressAuth, getSession } from '@auth/express'
import { authConfig } from './auth.js'
import {
  ensureCharacterStatRecords,
  ensureCharacterInventoryRecord,
  getCharacterLifePathCollection,
  getCharacterInventoryCollection,
  ensureCharacterSkillRecords,
  getCharactersCollection,
  getItemsCollection,
  getLifePathQuestionsCollection,
  getRolesCollection,
  saveCharacterStatValues,
  saveCharacterSkillValues,
  getSkillsCollection,
  getSkillTemplatesCollection,
  getSkillVariantsCollection,
  getStatTemplatesCollection,
  getUsersCollection,
} from './db.js'
import type { CharacterBuildMethod } from './models/character.js'
import {
  InvalidItemInputError,
  parseItemInput,
  type ItemDocument,
  type ItemWriteData,
} from './models/item.js'
import {
  characterLifePathFields,
  groupLifePathQuestionOptions,
} from './models/life-path-question.js'
import {
  parseCharacterSkillValues,
  type CharacterSkillValues,
} from './models/character-skills.js'
import { getSkillVariantNames, SKILL_VARIANT_COLLECTIONS } from './models/skill.js'
import {
  parseSkillTemplate,
  validateSkillAllocation,
  type SkillTemplate,
} from './models/skill-template.js'
import {
  areCharacterStatValuesEqual,
  assignCharacterStats,
  getCompleteStatValues,
  hasCompleteStatValues,
  parseCharacterStatValues,
  parseCompletePackageStatValues,
  StatTemplateSelectionError,
  type CharacterStatValues,
} from './models/stat-template.js'
import { hashPassword } from './password.js'

const characterBuildMethods = new Set<string>([
  'streetrat',
  'edgerunner',
  'complete-package',
  'custom',
])

const characterBuildFields = new Map<number, string>([
  [1, 'role'],
  [2, 'lifepath'],
  [3, 'statistics'],
  [4, 'derivedStatistics'],
  [5, 'skills'],
  [6, 'weapons'],
  [7, 'outfit'],
  [8, 'cyberware'],
])

function isCharacterBuildMethod(value: unknown): value is CharacterBuildMethod {
  return typeof value === 'string' && characterBuildMethods.has(value)
}

function isRoleName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 80
}

const asyncHandler = (
  handler: (req: express.Request, res: express.Response) => Promise<void>,
): express.RequestHandler => (req, res, next) => {
  void handler(req, res).catch(next)
}

const requireSameOrigin: express.RequestHandler = (req, res, next) => {
  const origin = req.get('origin')
  let originUrl: URL

  try {
    if (!origin) throw new Error('Missing Origin header')
    originUrl = new URL(origin)
  } catch {
    res.status(403).json({ error: 'Request origin is not allowed.' })
    return
  }

  const allowedOrigins = new Set([`${req.protocol}://${req.get('host')}`])
  if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.add('http://localhost:5173')
    allowedOrigins.add('http://127.0.0.1:5173')
    allowedOrigins.add('http://localhost:5174')
    allowedOrigins.add('http://127.0.0.1:5174')
  }

  const configuredOrigin = process.env.AUTH_URL?.trim()
  if (configuredOrigin) {
    try {
      allowedOrigins.add(new URL(configuredOrigin).origin)
    } catch {
      res.status(500).json({ error: 'The configured public origin is invalid.' })
      return
    }
  }

  if (!allowedOrigins.has(originUrl.origin)) {
    res.status(403).json({ error: 'Request origin is not allowed.' })
    return
  }

  next()
}

async function getAuthenticatedUser(req: express.Request) {
  const session = await getSession(req, authConfig)
  const email = session?.user?.email
  if (typeof email !== 'string' || !email) return null

  return getUsersCollection().findOne({ email }, { projection: { _id: 1 } })
}

type AdministratorResult =
  | { user: { _id: ObjectId; email: string } }
  | { status: 401 | 403 | 503; error: string }

async function getAdministrator(req: express.Request): Promise<AdministratorResult> {
  const session = await getSession(req, authConfig)
  const email = session?.user?.email
  if (typeof email !== 'string' || !email.trim()) {
    return { status: 401, error: 'Sign in required.' }
  }

  const allowedEmails = new Set(
    (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  )
  if (!allowedEmails.size) {
    return { status: 503, error: 'Administratum access is not configured. Set ADMIN_EMAILS in the API environment.' }
  }

  const normalizedEmail = email.trim().toLowerCase()
  if (!allowedEmails.has(normalizedEmail)) {
    return { status: 403, error: 'This account is not authorized to use Administratum.' }
  }

  const user = await getUsersCollection().findOne(
    { email: normalizedEmail },
    { projection: { _id: 1 } },
  )
  if (!user) return { status: 401, error: 'Sign in required.' }
  return { user: { _id: user._id, email: normalizedEmail } }
}

function sendAdministratorError(res: express.Response, result: Exclude<AdministratorResult, { user: unknown }>) {
  res.status(result.status).json({ error: result.error })
}

function serializeItem(item: ItemDocument) {
  const { _id, ...fields } = item
  return {
    ...fields,
    id: _id.toHexString(),
    ...(item.component ? { component: item.component.toHexString() } : {}),
    ...(item.requirements ? { requirements: item.requirements.toHexString() } : {}),
  }
}

class ItemReferenceResolutionError extends Error {}

async function resolveItemFields(
  item: ItemDocument,
  ancestors = new Set<string>(),
): Promise<Record<string, unknown>> {
  const id = item._id.toHexString()
  if (ancestors.has(id)) throw new ItemReferenceResolutionError('The item component chain contains a cycle.')
  const nextAncestors = new Set(ancestors).add(id)
  const ownFields = serializeItem(item)
  if (!item.component) return ownFields

  const component = await getItemsCollection().findOne({ _id: item.component })
  if (!component) {
    throw new ItemReferenceResolutionError('The referenced component no longer exists.')
  }
  const inheritedFields = await resolveItemFields(component, nextAncestors)
  const inheritedAttributes = inheritedFields.customAttributes
  const ownAttributes = ownFields.customAttributes
  const inheritedItemFields = { ...inheritedFields }
  const ownItemFields = { ...ownFields }
  delete inheritedItemFields.customAttributes
  delete ownItemFields.customAttributes
  const customAttributes = {
    ...(typeof inheritedAttributes === 'object' && inheritedAttributes !== null && !Array.isArray(inheritedAttributes)
      ? inheritedAttributes
      : {}),
    ...(typeof ownAttributes === 'object' && ownAttributes !== null && !Array.isArray(ownAttributes)
      ? ownAttributes
      : {}),
  }
  return {
    ...inheritedItemFields,
    ...ownItemFields,
    ...(Object.keys(customAttributes).length ? { customAttributes } : {}),
    id,
  }
}

async function validateItemReferences(
  item: ItemWriteData,
  currentId?: ObjectId,
) {
  const items = getItemsCollection()
  if (item.component) {
    if (currentId?.equals(item.component)) {
      throw new InvalidItemInputError('An item cannot reference itself as its component.')
    }

    let reference = await items.findOne({ _id: item.component })
    if (!reference) throw new InvalidItemInputError('Choose an existing item as the component.')
    const visited = new Set<string>()
    while (reference) {
      const referenceId = reference._id.toHexString()
      if (currentId?.equals(reference._id)) {
        throw new InvalidItemInputError('The component reference would create a cycle.')
      }
      if (visited.has(referenceId)) {
        throw new InvalidItemInputError('The selected component already has a cyclic reference.')
      }
      visited.add(referenceId)
      if (!reference.component) break
      reference = await items.findOne({ _id: reference.component })
      if (!reference) throw new InvalidItemInputError('The component chain contains a missing item.')
    }
  }

  if (item.requirements && !(await items.findOne({ _id: item.requirements }, { projection: { _id: 1 } }))) {
    throw new InvalidItemInputError('Choose an existing item for cyberware requirements.')
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function findSkillTemplate(role: string): Promise<SkillTemplate | null> {
  const document = await getSkillTemplatesCollection().findOne(
    { role: role.trim() },
    { collation: { locale: 'en', strength: 2 } },
  )
  return document ? parseSkillTemplate(document) : null
}

export function createApp() {
  const app = express()
  app.set('trust proxy', true)

  app.use('/auth/*', ExpressAuth(authConfig))

  app.get('/api/auth-status', (_req, res) => {
    const required = ['AUTH_SECRET', 'MONGODB_URI']
    const missing = required.filter((key) => {
      const value = process.env[key]?.trim() ?? ''
      return (
        !value ||
        value.startsWith('replace-with-') ||
        (key === 'MONGODB_URI' &&
          !value.startsWith('mongodb://') &&
          !value.startsWith('mongodb+srv://')) ||
        (key === 'AUTH_SECRET' && value.length < 32)
      )
    })
    res.json({ configured: missing.length === 0, missing })
  })

  app.post(
    '/api/register',
    requireSameOrigin,
    express.json({ limit: '10kb' }),
    asyncHandler(async (req, res) => {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Send registration details as JSON.' })
        return
      }

      const body = req.body as Record<string, unknown>
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''

      if (
        name.length < 1 ||
        name.length > 80 ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < 12 ||
        password.length > 128
      ) {
        res.status(400).json({
          error: 'Enter a name, valid email, and password between 12 and 128 characters.',
        })
        return
      }

      const users = getUsersCollection()
      if (await users.findOne(
        { $or: [{ email }, { username: name }] },
        { projection: { _id: 1 } },
      )) {
        res.status(409).json({ error: 'An account with that email or username already exists.' })
        return
      }

      const { passwordHash, passwordSalt } = await hashPassword(password)
      try {
        await users.insertOne({
          username: name,
          name,
          email,
          passwordHash,
          passwordSalt,
          createdAt: new Date(),
        })
      } catch (error) {
        if (error instanceof MongoServerError && error.code === 11000) {
          res.status(409).json({ error: 'An account with that email or username already exists.' })
          return
        }
        throw error
      }

      res.status(201).json({ user: { name, email } })
    }),
  )

  app.get('/api/session', asyncHandler(async (req, res) => {
    const session = await getSession(req, authConfig)
    res.json(session)
  }))

  app.get('/api/roles', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    const roles = await getRolesCollection()
      .find(
        {},
        { projection: { _id: 0, name: 1, image: 1, roleAbility: 1 } },
      )
      .sort({ name: 1 })
      .toArray()
    res.json({
      roles: roles.map((role) => ({
        name: role.name,
        image: role.image,
        roleAbility: role.roleAbility,
      })),
    })
  }))

  app.get('/api/skills', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    const skills = await getSkillsCollection()
      .find(
        {},
        { projection: { _id: 0, name: 1, type: 1, description: 1, stat: 1, cost: 1 } },
      )
      .sort({ type: 1, name: 1 })
      .toArray()
    const variants = Object.fromEntries(
      await Promise.all(
        Object.entries(SKILL_VARIANT_COLLECTIONS).map(async ([skill, collectionName]) => {
          const documents = await getSkillVariantsCollection(collectionName).find({}).toArray()
          return [skill, getSkillVariantNames(documents)]
        }),
      ),
    )
    res.json({ skills, variants })
  }))

  app.get('/api/skill-templates/:role', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    if (!isRoleName(req.params.role)) {
      res.status(400).json({ error: 'Choose a valid character role.' })
      return
    }

    const document = await getSkillTemplatesCollection().findOne(
      { role: req.params.role.trim() },
      { collation: { locale: 'en', strength: 2 } },
    )
    if (!document) {
      res.status(404).json({ error: 'No skill template is configured for this role.' })
      return
    }

    const template = parseSkillTemplate(document)
    if (!template) {
      res.status(409).json({ error: 'The skill template for this role is invalid.' })
      return
    }
    res.json({ template })
  }))

  app.get('/api/admin/session', asyncHandler(async (req, res) => {
    const authorization = await getAdministrator(req)
    if (!('user' in authorization)) {
      sendAdministratorError(res, authorization)
      return
    }
    res.json({ user: { email: authorization.user.email } })
  }))

  app.get('/api/admin/items', asyncHandler(async (req, res) => {
    const authorization = await getAdministrator(req)
    if (!('user' in authorization)) {
      sendAdministratorError(res, authorization)
      return
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : ''
    if (search.length > 100) {
      res.status(400).json({ error: 'Search text must be 100 characters or fewer.' })
      return
    }
    const filter = search
      ? {
          $or: ['name', 'type', 'description'].map((field) => ({
            [field]: { $regex: escapeRegex(search), $options: 'i' },
          })),
        }
      : {}
    const items = await getItemsCollection().find(filter).sort({ name: 1 }).toArray()
    res.json({ items: items.map(serializeItem) })
  }))

  app.get('/api/admin/items/:id', asyncHandler(async (req, res) => {
    const authorization = await getAdministrator(req)
    if (!('user' in authorization)) {
      sendAdministratorError(res, authorization)
      return
    }
    if (!ObjectId.isValid(req.params.id)) {
      res.status(404).json({ error: 'Item not found.' })
      return
    }

    const item = await getItemsCollection().findOne({ _id: new ObjectId(req.params.id) })
    if (!item) {
      res.status(404).json({ error: 'Item not found.' })
      return
    }
    try {
      res.json({ item: serializeItem(item), effective: await resolveItemFields(item) })
    } catch (error) {
      if (error instanceof ItemReferenceResolutionError) {
        res.status(409).json({ error: error.message })
        return
      }
      throw error
    }
  }))

  app.post(
    '/api/admin/items',
    requireSameOrigin,
    express.json({ limit: '20kb' }),
    asyncHandler(async (req, res) => {
      const authorization = await getAdministrator(req)
      if (!('user' in authorization)) {
        sendAdministratorError(res, authorization)
        return
      }
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Send item details as JSON.' })
        return
      }

      try {
        const item = parseItemInput(req.body)
        await validateItemReferences(item)
        const result = await getItemsCollection().insertOne(item)
        const savedItem = await getItemsCollection().findOne({ _id: result.insertedId })
        if (!savedItem) throw new Error('The saved item could not be loaded.')
        res.status(201).json({ item: serializeItem(savedItem) })
      } catch (error) {
        if (error instanceof InvalidItemInputError) {
          res.status(400).json({ error: error.message })
          return
        }
        throw error
      }
    }),
  )

  app.patch(
    '/api/admin/items/:id',
    requireSameOrigin,
    express.json({ limit: '20kb' }),
    asyncHandler(async (req, res) => {
      const authorization = await getAdministrator(req)
      if (!('user' in authorization)) {
        sendAdministratorError(res, authorization)
        return
      }
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Send item details as JSON.' })
        return
      }
      if (!ObjectId.isValid(req.params.id)) {
        res.status(404).json({ error: 'Item not found.' })
        return
      }

      const id = new ObjectId(req.params.id)
      try {
        const item = parseItemInput(req.body)
        await validateItemReferences(item, id)
        const result = await getItemsCollection().replaceOne(
          { _id: id },
          { ...item, _id: id },
        )
        if (result.matchedCount !== 1) {
          res.status(404).json({ error: 'Item not found.' })
          return
        }
        const savedItem = await getItemsCollection().findOne({ _id: id })
        if (!savedItem) throw new Error('The updated item could not be loaded.')
        res.json({ item: serializeItem(savedItem) })
      } catch (error) {
        if (error instanceof InvalidItemInputError) {
          res.status(400).json({ error: error.message })
          return
        }
        throw error
      }
    }),
  )

  app.get('/api/items', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }
    const items = await getItemsCollection().find({}).sort({ name: 1 }).toArray()
    res.json({ items: items.map(serializeItem) })
  }))

  app.get('/api/items/:id', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }
    if (!ObjectId.isValid(req.params.id)) {
      res.status(404).json({ error: 'Item not found.' })
      return
    }
    const item = await getItemsCollection().findOne({ _id: new ObjectId(req.params.id) })
    if (!item) {
      res.status(404).json({ error: 'Item not found.' })
      return
    }
    try {
      res.json({ item: serializeItem(item), effective: await resolveItemFields(item) })
    } catch (error) {
      if (error instanceof ItemReferenceResolutionError) {
        res.status(409).json({ error: error.message })
        return
      }
      throw error
    }
  }))

  app.get('/api/lifepath-questions', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    const questions = await getLifePathQuestionsCollection()
      .find(
        { question: { $in: characterLifePathFields }, answer: { $type: 'string', $ne: '' } },
        { projection: { _id: 0, question: 1, answer: 1, description: 1 } },
      )
      .sort({ question: 1, answer: 1 })
      .toArray()
    res.json({ questions: groupLifePathQuestionOptions(questions) })
  }))

  app.get('/api/characters', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    const characters = await getCharactersCollection()
      .find({ ownerId: user._id })
      .sort({ createdAt: -1 })
      .toArray()
    res.json({
      characters: characters.map((character) => ({
        id: character._id.toHexString(),
        name: character.name,
        creationMethod: character.creationMethod,
        role: character.role,
        buildStatus: character.buildStatus ?? 'complete',
        buildStep: character.buildStep,
        createdAt: character.createdAt,
      })),
    })
  }))

  app.post(
    '/api/characters',
    requireSameOrigin,
    express.json({ limit: '10kb' }),
    asyncHandler(async (req, res) => {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Send character details as JSON.' })
        return
      }

      const body = req.body as { name?: unknown; creationMethod?: unknown } | null
      const name = typeof body?.name === 'string' ? body.name.trim() : ''
      if (!name || name.length > 80) {
        res.status(400).json({ error: 'Enter a character name up to 80 characters.' })
        return
      }

      if (!isCharacterBuildMethod(body?.creationMethod)) {
        res.status(400).json({ error: 'Choose a valid character build path.' })
        return
      }

      const creationMethod = body.creationMethod
      const user = await getAuthenticatedUser(req)
      if (!user) {
        res.status(401).json({ error: 'Sign in required.' })
        return
      }

      const now = new Date()
      const result = await getCharactersCollection().insertOne({
        ownerId: user._id,
        name,
        creationMethod,
        buildStatus: 'in-progress',
        buildStep: 1,
        buildData: {},
        createdAt: now,
        updatedAt: now,
      })
      await ensureCharacterSkillRecords(result.insertedId)
      await ensureCharacterStatRecords(result.insertedId)
      await ensureCharacterInventoryRecord(result.insertedId)

      res.status(201).json({
        character: {
          id: result.insertedId.toHexString(),
          name,
          creationMethod,
          buildStatus: 'in-progress',
          buildStep: 1,
          buildData: {},
          createdAt: now,
        },
      })
    }),
  )

  app.patch(
    '/api/characters/:id/builder',
    requireSameOrigin,
    express.json({ limit: '10kb' }),
    asyncHandler(async (req, res) => {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Send character progress as JSON.' })
        return
      }

      const user = await getAuthenticatedUser(req)
      if (!user) {
        res.status(401).json({ error: 'Sign in required.' })
        return
      }

      if (!ObjectId.isValid(req.params.id)) {
        res.status(404).json({ error: 'Character not found.' })
        return
      }

      const body = req.body as {
        step?: unknown
        data?: unknown
        continueAfterSave?: unknown
      } | null
      const step = body?.step
      const continueAfterSave = body?.continueAfterSave !== false
      const field = typeof step === 'number' ? characterBuildFields.get(step) : undefined
      const data = body?.data
      if (
        typeof step !== 'number' ||
        !Number.isInteger(step) ||
        !field ||
        typeof data !== 'object' ||
        data === null ||
        Array.isArray(data) ||
        Buffer.byteLength(JSON.stringify(data), 'utf8') > 8000
      ) {
        res.status(400).json({ error: 'The character step data is invalid.' })
        return
      }

      const stepData = data as Record<string, unknown>
      let selectedSkillValues: CharacterSkillValues | null = null
      if (step === 5) {
        selectedSkillValues = parseCharacterSkillValues(stepData.values)
        if (!selectedSkillValues) {
          res.status(400).json({ error: 'Enter a numeric value for every skill.' })
          return
        }
        stepData.values = selectedSkillValues
      }

      const characters = getCharactersCollection()
      const id = new ObjectId(req.params.id)
      const character = await characters.findOne({ _id: id, ownerId: user._id })
      if (!character) {
        res.status(404).json({ error: 'Character not found.' })
        return
      }
      if (character.buildStatus === 'complete') {
        res.status(409).json({ error: 'This character build is already complete.' })
        return
      }

      const currentStep = character.buildStep ?? 1
      if (step > currentStep) {
        res.status(409).json({ error: 'Complete the previous character step first.' })
        return
      }

      if (step === 5 && selectedSkillValues) {
        let template: SkillTemplate | undefined
        if (character.creationMethod === 'streetrat' || character.creationMethod === 'edgerunner') {
          if (!character.role) {
            res.status(409).json({ error: 'Choose a role before assigning skills.' })
            return
          }
          template = await findSkillTemplate(character.role) ?? undefined
          if (!template) {
            res.status(409).json({ error: 'No valid skill template is available for this role.' })
            return
          }
        }

        const costDocuments = await getSkillsCollection()
          .find({}, { projection: { _id: 0, name: 1, cost: 1 } })
          .toArray()
        const costs = Object.fromEntries(costDocuments.map(({ name, cost }) => [name, cost]))
        const allocationError = validateSkillAllocation(
          selectedSkillValues,
          character.creationMethod ?? 'custom',
          costs,
          template,
          continueAfterSave,
        )
        if (allocationError) {
          res.status(400).json({ error: allocationError })
          return
        }
      }

      let completePackageStats: ReturnType<typeof parseCompletePackageStatValues> = null
      if (step === 3 && character.creationMethod === 'complete-package') {
        completePackageStats = parseCompletePackageStatValues(stepData.values)
        if (!completePackageStats && continueAfterSave) {
          res.status(400).json({
            error: 'Allocate exactly 62 points, with each stat between 2 and 8, before continuing.',
          })
          return
        }
        if (completePackageStats) stepData.values = completePackageStats
      }

      if (
        step === 3 &&
        (character.creationMethod === 'streetrat' || character.creationMethod === 'edgerunner')
      ) {
        const assignedStats = getCompleteStatValues(character.buildData?.statistics)
        if (!assignedStats) {
          res.status(409).json({ error: 'Reroll the assigned stats before saving this step.' })
          return
        }
        if (!areCharacterStatValuesEqual(stepData.values, assignedStats)) {
          res.status(400).json({ error: 'Randomly assigned stats cannot be edited. Use the reroll button instead.' })
          return
        }
        stepData.values = assignedStats
      }

      let selectedRoleName: string | undefined
      if (step === 1) {
        if (!isRoleName(stepData.role)) {
          res.status(400).json({ error: 'Choose a valid character role.' })
          return
        }

        const roleName = stepData.role.trim()
        selectedRoleName = roleName
        const role = await getRolesCollection().findOne({
          name: roleName,
        }, { projection: { _id: 1 } })
        if (!role) {
          res.status(400).json({ error: 'Choose a role from your role collection.' })
          return
        }
        stepData.role = roleName
      }

      let assignedStats: CharacterStatValues | undefined
      if (
        step === 1 &&
        selectedRoleName &&
        (character.creationMethod === 'streetrat' || character.creationMethod === 'edgerunner') &&
        (character.role !== selectedRoleName || !hasCompleteStatValues(character.buildData?.statistics))
      ) {
        const templates = await getStatTemplatesCollection().find({ role: selectedRoleName }).toArray()
        try {
          assignedStats = assignCharacterStats(templates, character.creationMethod)
        } catch (error) {
          if (error instanceof StatTemplateSelectionError) {
            res.status(409).json({ error: error.message })
            return
          }
          throw error
        }
      }

      if (step === 2) {
        const answers = stepData.answers ?? {}
        if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) {
          res.status(400).json({ error: 'Choose an answer for each Lifepath question.' })
          return
        }

        const selectedAnswers = answers as Record<string, unknown>
        const fields = Object.keys(selectedAnswers)
        if (fields.some((question) => !characterLifePathFields.some((field) => field === question))) {
          res.status(400).json({ error: 'One or more Lifepath fields are invalid.' })
          return
        }

        const configuredQuestions = await getLifePathQuestionsCollection().distinct(
          'question',
          {
            question: { $in: characterLifePathFields },
            answer: { $type: 'string', $ne: '' },
          },
        )
        if (configuredQuestions.some((question) => typeof question === 'string' && !(question in selectedAnswers))) {
          res.status(400).json({ error: 'Choose an answer for each Lifepath question.' })
          return
        }

        for (const [question, answer] of Object.entries(selectedAnswers)) {
          if (typeof answer !== 'string' || answer.length > 1000) {
            res.status(400).json({ error: 'A Lifepath answer is invalid.' })
            return
          }

          const optionExists = await getLifePathQuestionsCollection().findOne(
            { question, answer },
            { projection: { _id: 1 } },
          )
          if (!optionExists) {
            res.status(400).json({ error: `Choose a listed option for ${question}.` })
            return
          }
        }

        stepData.answers = selectedAnswers
      }

      const nextStep = step === currentStep &&
        !(step === 3 && character.creationMethod === 'complete-package' && !completePackageStats)
        ? Math.min(step + 1, 8)
        : currentStep
      const updateFields: Record<string, unknown> = {
        [`buildData.${field}`]: stepData,
        buildStep: nextStep,
        updatedAt: new Date(),
      }
      if (step === 1) updateFields.role = stepData.role
      if (assignedStats) updateFields['buildData.statistics'] = { values: assignedStats }
      if (step === 8) updateFields.buildStatus = 'complete'

      const result = await characters.updateOne(
        { _id: id, ownerId: user._id, buildStep: currentStep, buildStatus: { $ne: 'complete' } },
        { $set: updateFields },
      )
      if (result.modifiedCount !== 1) {
        res.status(409).json({ error: 'Character progress changed. Reload and try again.' })
        return
      }

      const selectedStats = step === 3 ? parseCharacterStatValues(stepData.values) : null
      if (selectedSkillValues) await saveCharacterSkillValues(id, selectedSkillValues)
      if (assignedStats) {
        await saveCharacterStatValues(id, assignedStats)
      } else if (selectedStats) {
        await saveCharacterStatValues(id, selectedStats)
      }

      if (step === 2) {
        const selectedAnswers = stepData.answers as Record<string, string>
        const fields = Object.keys(selectedAnswers)
        if (fields.length) {
          const selectedFields = new Set(fields)
          const defaults = Object.fromEntries(
            characterLifePathFields
              .filter((question) => !selectedFields.has(question))
              .map((question) => [question, '']),
          )
          const lifePathFields = Object.fromEntries(Object.entries(selectedAnswers))
          await getCharacterLifePathCollection().updateOne(
            { characterId: id },
            { $set: lifePathFields, $setOnInsert: { characterId: id, ...defaults } },
            { upsert: true },
          )
        }
      }

      res.json({
        buildStatus: step === 8 ? 'complete' : 'in-progress',
        buildStep: nextStep,
        ...(assignedStats ? { statistics: assignedStats } : {}),
      })
    }),
  )

  app.post(
    '/api/characters/:id/builder/reroll-stats',
    requireSameOrigin,
    asyncHandler(async (req, res) => {
      const user = await getAuthenticatedUser(req)
      if (!user) {
        res.status(401).json({ error: 'Sign in required.' })
        return
      }

      if (!ObjectId.isValid(req.params.id)) {
        res.status(404).json({ error: 'Character not found.' })
        return
      }

      const id = new ObjectId(req.params.id)
      const character = await getCharactersCollection().findOne({ _id: id, ownerId: user._id })
      if (!character) {
        res.status(404).json({ error: 'Character not found.' })
        return
      }
      if (character.buildStatus === 'complete') {
        res.status(409).json({ error: 'This character build is already complete.' })
        return
      }
      if (character.creationMethod !== 'streetrat' && character.creationMethod !== 'edgerunner') {
        res.status(409).json({ error: 'Only Streetrat and Edgerunner stats can be rerolled.' })
        return
      }
      if (!character.role) {
        res.status(409).json({ error: 'Choose a role before rerolling stats.' })
        return
      }

      const templates = await getStatTemplatesCollection().find({ role: character.role }).toArray()
      let statistics: CharacterStatValues
      try {
        statistics = assignCharacterStats(templates, character.creationMethod)
      } catch (error) {
        if (error instanceof StatTemplateSelectionError) {
          res.status(409).json({ error: error.message })
          return
        }
        throw error
      }

      const result = await getCharactersCollection().updateOne(
        { _id: id, ownerId: user._id, buildStatus: { $ne: 'complete' } },
        { $set: { 'buildData.statistics': { values: statistics }, updatedAt: new Date() } },
      )
      if (result.matchedCount !== 1) {
        res.status(409).json({ error: 'Character progress changed. Reload and try again.' })
        return
      }

      await saveCharacterStatValues(id, statistics)
      res.json({ statistics })
    }),
  )

  app.post('/api/characters/:id/copy', requireSameOrigin, asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    if (!ObjectId.isValid(req.params.id)) {
      res.status(404).json({ error: 'Character not found.' })
      return
    }

    const characters = getCharactersCollection()
    const source = await characters.findOne({
      _id: new ObjectId(req.params.id),
      ownerId: user._id,
    })
    if (!source) {
      res.status(404).json({ error: 'Character not found.' })
      return
    }

    const now = new Date()
    const suffix = ' (Copy)'
    const name = `${source.name.slice(0, 80 - suffix.length)}${suffix}`
    const sourceInventory = await getCharacterInventoryCollection().findOne({
      characterId: source._id,
    })
    const result = await characters.insertOne({
      ownerId: user._id,
      name,
      ...(source.creationMethod ? { creationMethod: source.creationMethod } : {}),
      ...(source.role ? { role: source.role } : {}),
      buildStatus: source.buildStatus ?? 'complete',
      ...(source.buildStep ? { buildStep: source.buildStep } : {}),
      ...(source.buildData ? { buildData: source.buildData } : {}),
      createdAt: now,
      updatedAt: now,
    })
    await ensureCharacterSkillRecords(result.insertedId)
    await ensureCharacterStatRecords(result.insertedId)
    await ensureCharacterInventoryRecord(result.insertedId)
    if (sourceInventory?.items.length) {
      await getCharacterInventoryCollection().updateOne(
        { characterId: result.insertedId },
        { $set: { items: sourceInventory.items } },
      )
    }
    const copiedStats = getCompleteStatValues(source.buildData?.statistics)
    if (copiedStats) await saveCharacterStatValues(result.insertedId, copiedStats)

    res.status(201).json({
      character: {
        id: result.insertedId.toHexString(),
        name,
        creationMethod: source.creationMethod,
        role: source.role,
        buildStatus: source.buildStatus ?? 'complete',
        buildStep: source.buildStep,
        buildData: source.buildData,
        createdAt: now,
      },
    })
  }))

  app.delete('/api/characters/:id', requireSameOrigin, asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    if (!ObjectId.isValid(req.params.id)) {
      res.status(404).json({ error: 'Character not found.' })
      return
    }

    const result = await getCharactersCollection().deleteOne({
      _id: new ObjectId(req.params.id),
      ownerId: user._id,
    })
    if (result.deletedCount !== 1) {
      res.status(404).json({ error: 'Character not found.' })
      return
    }

    await getCharacterInventoryCollection().deleteOne({ characterId: new ObjectId(req.params.id) })
    res.json({ deleted: true })
  }))

  app.get('/api/characters/:id', asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    if (!ObjectId.isValid(req.params.id)) {
      res.status(404).json({ error: 'Character not found.' })
      return
    }

    const character = await getCharactersCollection().findOne({
      _id: new ObjectId(req.params.id),
      ownerId: user._id,
    })
    if (!character) {
      res.status(404).json({ error: 'Character not found.' })
      return
    }

    const inventory = await getCharacterInventoryCollection().findOne(
      { characterId: character._id },
      { projection: { _id: 0, items: 1 } },
    )
    res.json({
      character: {
        id: character._id.toHexString(),
        name: character.name,
        creationMethod: character.creationMethod,
        role: character.role,
        buildStatus: character.buildStatus ?? 'complete',
        buildStep: character.buildStep,
        buildData: character.buildData ?? {},
        inventory: {
          items: (inventory?.items ?? []).map((entry) => ({
            item: entry.item.toHexString(),
            equippedQty: entry.equippedQty,
            totalQty: entry.totalQty,
          })),
        },
        createdAt: character.createdAt,
      },
    })
  }))

  app.get('/api/deck', asyncHandler(async (req, res) => {
    const session = await getSession(req, authConfig)
    if (!session?.user) {
      res.status(401).json({ error: 'Sign in required.' })
      return
    }

    res.json({ user: session.user })
  }))

  app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(error)
      return
    }

    console.error('Request failed:', error)
    res.status(500).json({ error: 'The request could not be completed.' })
  })

  return app
}
