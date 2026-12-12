import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { groupLifePathQuestionOptions } from './models/life-path-question.js'
import {
  CHARACTER_SKILL_NAMES,
  MULTI_VERSION_CHARACTER_SKILL_NAMES,
  createDefaultCharacterSkillValues,
  parseCharacterSkillValues,
} from './models/character-skills.js'
import { getSkillVariantNames, SKILL_VARIANT_COLLECTIONS } from './models/skill.js'
import { createDefaultCharacterStatValues } from './models/character-stats.js'
import {
  areCharacterStatValuesEqual,
  assignCharacterStats,
  CHARACTER_STAT_NAMES,
  parseCompletePackageStatValues,
  type StatTemplateDocument,
} from './models/stat-template.js'
import {
  createTemplateSkillValues,
  getSkillTemplateNames,
  parseSkillTemplate,
  SKILL_POINT_BUDGET,
  validateSkillAllocation,
} from './models/skill-template.js'
import {
  InvalidItemInputError,
  getPriceCategory,
  parseItemInput,
} from './models/item.js'

process.env.AUTH_SECRET = 'test-secret-with-more-than-thirty-two-characters'
process.env.AUTH_TRUST_HOST = 'true'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/cyberdeck_test'
process.env.ADMIN_EMAILS = ''

const { createApp } = await import('./app.js')
const server = createApp().listen(0, '127.0.0.1')
await new Promise<void>((resolve) => server.once('listening', resolve))
const address = server.address()
if (!address || typeof address === 'string') throw new Error('Test server did not start.')
const baseUrl = `http://127.0.0.1:${address.port}`

test('character skill defaults cover every listed skill at zero', () => {
  const values = createDefaultCharacterSkillValues()
  assert.deepEqual(Object.keys(values), [...CHARACTER_SKILL_NAMES])
  for (const skill of CHARACTER_SKILL_NAMES) {
    if (MULTI_VERSION_CHARACTER_SKILL_NAMES.some((multiVersionSkill) => multiVersionSkill === skill)) {
      assert.deepEqual(values[skill], [])
    } else {
      assert.equal(values[skill], 0)
    }
  }
})

test('character skill values require and parse every listed skill', () => {
  const rawValues = Object.fromEntries(CHARACTER_SKILL_NAMES.map((skill) => [
    skill,
    MULTI_VERSION_CHARACTER_SKILL_NAMES.some((multiVersionSkill) => multiVersionSkill === skill)
      ? [{ name: `${skill} custom`, value: '3' }]
      : '3',
  ]))
  const values = parseCharacterSkillValues(rawValues)
  assert.ok(values)
  assert.equal(values['Concentration'], 3)
  assert.equal(values['Weaponstech'], 3)
  assert.deepEqual(values.Language, [{ name: 'Language custom', value: 3 }])
  assert.equal(parseCharacterSkillValues({
    ...rawValues,
    Language: [{ name: 'English', value: 'invalid' }],
  }), null)
  assert.equal(parseCharacterSkillValues({
    ...rawValues,
    Science: [{ name: 'Physics', value: 2 }, { name: 'physics', value: 3 }],
  }), null)
  assert.equal(parseCharacterSkillValues({ ...rawValues, Handgun: 'invalid' }), null)
  assert.equal(parseCharacterSkillValues({ ...rawValues, Handgun: undefined }), null)
})

test('skill templates accept direct skill fields and set Streetrat or Edgerunner defaults', () => {
  const template = parseSkillTemplate({
    _id: 'template-id',
    role: 'rockerboy',
    Athletics: 2,
    Language: [
      { name: 'Streetslang', value: 2 },
      { name: 'English', value: 1 },
    ],
    'Local Expert': [{ name: 'Your Home', value: 2 }],
  })

  assert.ok(template)
  assert.deepEqual(getSkillTemplateNames(template), ['Athletics', 'Language', 'Local Expert'])
  const streetratValues = createTemplateSkillValues(template, true)
  const edgerunnerValues = createTemplateSkillValues(template, false)
  assert.equal(streetratValues.Athletics, 2)
  assert.deepEqual(streetratValues.Language, [
    { name: 'Streetslang', value: 2 },
    { name: 'English', value: 1 },
  ])
  assert.equal(edgerunnerValues.Athletics, 0)
  assert.deepEqual(edgerunnerValues.Language, [
    { name: 'Streetslang', value: 0 },
    { name: 'English', value: 0 },
  ])
  streetratValues.Language.reverse()
  assert.equal(validateSkillAllocation(streetratValues, 'streetrat', {}, template), null)
  streetratValues.Athletics = 3
  assert.match(
    validateSkillAllocation(streetratValues, 'streetrat', {}, template) ?? '',
    /must match the selected role template/,
  )
  assert.equal(parseSkillTemplate({ role: 'Solo', Unknown: 2 }), null)
  assert.equal(parseSkillTemplate({ role: 'Solo', Athletics: -1 }), null)
})

test('Edgerunner skill allocations enforce the 86 point budget and per-skill minimums', () => {
  const template = parseSkillTemplate({
    role: 'Solo',
    Athletics: 2,
    Handgun: 2,
  })
  assert.ok(template)

  const costs = Object.fromEntries(CHARACTER_SKILL_NAMES.map((skill) => [skill, 1]))
  costs.Handgun = 2
  const values = createTemplateSkillValues(template, false)
  values.Athletics = 82
  values.Handgun = 2

  assert.equal(
    validateSkillAllocation(values, 'edgerunner', costs, template),
    null,
  )
  values.Handgun = 1
  values.Athletics = 84
  assert.equal(
    validateSkillAllocation(values, 'edgerunner', costs, template),
    'Edgerunner builds must have a value of at least 2 for every skill in the role template.',
  )
  values.Handgun = 2
  values.Brawling = 1
  assert.equal(
    validateSkillAllocation(values, 'edgerunner', costs, template),
    'Edgerunner builds can only assign values to skills in the selected role template.',
  )
  assert.equal(SKILL_POINT_BUDGET, 86)
})

test('Complete Package allocations enforce required skills and named versions', () => {
  const values = createDefaultCharacterSkillValues()
  for (const skill of [
    'Athletics',
    'Brawling',
    'Concentration',
    'Conversation',
    'Education',
    'Evasion',
    'First Aid',
    'Human Perception',
    'Perception',
    'Persuasion',
    'Stealth',
  ] as const) {
    values[skill] = 2
  }
  values.Language = [{ name: 'Streetslang', value: 2 }]
  values['Local Expert'] = [{ name: 'Your Home', value: 2 }]
  values.Athletics = 62

  const costs = Object.fromEntries(CHARACTER_SKILL_NAMES.map((skill) => [skill, 1]))
  assert.equal(
    validateSkillAllocation(values, 'complete-package', costs),
    null,
  )
  values.Language = [{ name: 'Streetslang', value: 1 }]
  values.Athletics = 63
  assert.match(
    validateSkillAllocation(values, 'complete-package', costs) ?? '',
    /Language \(Streetslang\)/,
  )
})

test('item prices use the configured category boundaries', () => {
  assert.equal(getPriceCategory(19), 'Cheap')
  assert.equal(getPriceCategory(20), 'Everyday')
  assert.equal(getPriceCategory(50), 'Costly')
  assert.equal(getPriceCategory(100), 'Premium')
  assert.equal(getPriceCategory(500), 'Expensive')
  assert.equal(getPriceCategory(1000), 'Very Expensive')
  assert.equal(getPriceCategory(5000), 'Luxury')
  assert.equal(getPriceCategory(10000), 'Super Luxury')
})

test('item parsing applies defaults, computes price category, and keeps type-specific fields', () => {
  const armor = parseItemInput({
    name: 'Urban shell',
    type: 'armor',
    price: '100',
    sp: '11',
    penalty: '-2',
  })
  assert.equal(armor.type, 'Armor')
  assert.equal(armor.quality, 'standard')
  assert.equal(armor.baseqty, 1)
  assert.equal(armor.priceCat, 'Premium')
  assert.equal(armor.sp, 11)
  assert.equal(armor.penalty, -2)

  const meleeWeapon = parseItemInput({
    name: 'Street blade',
    type: 'Weapon',
    price: 50,
    weapontype: 'Melee',
    damage: '2d6',
    rangeA: 10,
  })
  assert.equal(meleeWeapon.damage, '2d6')
  assert.equal(meleeWeapon.rangeA, undefined)

  const blackIce = parseItemInput({
    name: 'Killer',
    type: 'Program',
    price: 500,
    class: 'Anti-Personel Black Ice',
    ATK: '4',
    PER: '6',
    SPD: '7',
  })
  assert.equal(blackIce.ATK, 4)
  assert.equal(blackIce.PER, 6)
  assert.equal(blackIce.SPD, 7)
  assert.equal(parseItemInput({
    name: 'Booster',
    type: 'Program',
    price: 100,
    class: 'Booster',
    PER: 5,
    SPD: 4,
  }).PER, undefined)

  const alias = parseItemInput({
    name: 'Custom alias',
    type: 'Gear',
    component: '507f1f77bcf86cd799439011',
  })
  assert.equal(alias.price, undefined)
  assert.equal(alias.component?.toHexString(), '507f1f77bcf86cd799439011')
})

test('item parsing accepts safe custom text, number, and boolean attributes', () => {
  const item = parseItemInput({
    name: 'Custom deck',
    type: 'Cyberdeck',
    price: 500,
    customAttributes: {
      'Interface slots': 4,
      'Wireless link': true,
      Notes: 'Fits a compact case.',
    },
  })
  assert.deepEqual(item.customAttributes, {
    'Interface slots': 4,
    'Wireless link': true,
    Notes: 'Fits a compact case.',
  })

  assert.throws(
    () => parseItemInput({
      name: 'Invalid deck',
      type: 'Cyberdeck',
      price: 500,
      customAttributes: { 'field.path': 'invalid' },
    }),
    InvalidItemInputError,
  )
  assert.throws(
    () => parseItemInput({
      name: 'Invalid deck',
      type: 'Cyberdeck',
      price: 500,
      customAttributes: { Slots: 2, slots: 3 },
    }),
    /duplicated/,
  )
})

test('skill variant names are read from named records and named arrays', () => {
  assert.deepEqual(getSkillVariantNames([
    { name: 'French' },
    { language: [{ name: 'Street Slang', value: 2 }, { name: 'English', value: 1 }] },
    { martialArts: [{ name: 'Boxing' }] },
  ]), ['Boxing', 'English', 'French', 'Street Slang'])
  assert.equal(SKILL_VARIANT_COLLECTIONS['Martial Arts'], 'martialArts')
})

test('character stat defaults cover all stats at zero', () => {
  const values = createDefaultCharacterStatValues()
  assert.deepEqual(Object.keys(values), [...CHARACTER_STAT_NAMES])
  assert.ok(CHARACTER_STAT_NAMES.every((stat) => values[stat] === 0))
})

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
})

test('anonymous sessions are empty and protected deck access is denied', async () => {
  const statusResponse = await fetch(`${baseUrl}/api/auth-status`)
  assert.deepEqual(await statusResponse.json(), { configured: true, missing: [] })

  const sessionResponse = await fetch(`${baseUrl}/api/session`)
  assert.equal(sessionResponse.status, 200)
  assert.equal(await sessionResponse.json(), null)

  const deckResponse = await fetch(`${baseUrl}/api/deck`)
  assert.equal(deckResponse.status, 401)
  assert.deepEqual(await deckResponse.json(), { error: 'Sign in required.' })
})

test('character routes require an authenticated session', async () => {
  const rolesResponse = await fetch(`${baseUrl}/api/roles`)
  assert.equal(rolesResponse.status, 401)
  assert.deepEqual(await rolesResponse.json(), { error: 'Sign in required.' })

  const skillsResponse = await fetch(`${baseUrl}/api/skills`)
  assert.equal(skillsResponse.status, 401)
  assert.deepEqual(await skillsResponse.json(), { error: 'Sign in required.' })

  const itemsResponse = await fetch(`${baseUrl}/api/items`)
  assert.equal(itemsResponse.status, 401)
  assert.deepEqual(await itemsResponse.json(), { error: 'Sign in required.' })

  const adminSessionResponse = await fetch(`${baseUrl}/api/admin/session`)
  assert.equal(adminSessionResponse.status, 401)
  assert.deepEqual(await adminSessionResponse.json(), { error: 'Sign in required.' })

  const adminItemsResponse = await fetch(`${baseUrl}/api/admin/items`)
  assert.equal(adminItemsResponse.status, 401)
  assert.deepEqual(await adminItemsResponse.json(), { error: 'Sign in required.' })

  const skillTemplateResponse = await fetch(`${baseUrl}/api/skill-templates/Solo`)
  assert.equal(skillTemplateResponse.status, 401)
  assert.deepEqual(await skillTemplateResponse.json(), { error: 'Sign in required.' })

  const lifePathQuestionsResponse = await fetch(`${baseUrl}/api/lifepath-questions`)
  assert.equal(lifePathQuestionsResponse.status, 401)
  assert.deepEqual(await lifePathQuestionsResponse.json(), { error: 'Sign in required.' })

  const rerollStatsResponse = await fetch(`${baseUrl}/api/characters/507f1f77bcf86cd799439011/builder/reroll-stats`, {
    method: 'POST',
    headers: { origin: baseUrl },
  })
  assert.equal(rerollStatsResponse.status, 401)
  assert.deepEqual(await rerollStatsResponse.json(), { error: 'Sign in required.' })

  const listResponse = await fetch(`${baseUrl}/api/characters`)
  assert.equal(listResponse.status, 401)
  assert.deepEqual(await listResponse.json(), { error: 'Sign in required.' })

  const createResponse = await fetch(`${baseUrl}/api/characters`, {
    method: 'POST',
    headers: {
      origin: baseUrl,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ name: 'Test character', creationMethod: 'streetrat' }),
  })
  assert.equal(createResponse.status, 401)
  assert.deepEqual(await createResponse.json(), { error: 'Sign in required.' })

  const copyResponse = await fetch(`${baseUrl}/api/characters/507f1f77bcf86cd799439011/copy`, {
    method: 'POST',
    headers: { origin: baseUrl },
  })
  assert.equal(copyResponse.status, 401)
  assert.deepEqual(await copyResponse.json(), { error: 'Sign in required.' })

  const deleteResponse = await fetch(`${baseUrl}/api/characters/507f1f77bcf86cd799439011`, {
    method: 'DELETE',
    headers: { origin: baseUrl },
  })
  assert.equal(deleteResponse.status, 401)
  assert.deepEqual(await deleteResponse.json(), { error: 'Sign in required.' })

  const progressResponse = await fetch(`${baseUrl}/api/characters/507f1f77bcf86cd799439011/builder`, {
    method: 'PATCH',
    headers: {
      origin: baseUrl,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ step: 1, data: { role: 'Solo' } }),
  })
  assert.equal(progressResponse.status, 401)
  assert.deepEqual(await progressResponse.json(), { error: 'Sign in required.' })
})

test('Lifepath options are grouped by field and duplicate answers are removed', () => {
  assert.deepEqual(groupLifePathQuestionOptions([
    { question: 'goal', answer: 'Get rich' },
    { question: 'socialAttitude', answer: 'Friendly' },
    { question: 'culture', answer: 'Nomad', description: 'From the nomad clans.' },
    { question: 'familyBackground', answer: 'Corporate', description: 'Raised in a corporate household.' },
    { question: 'culture', answer: 'Streetkid' },
    { question: 'culture', answer: 'Nomad' },
  ]), [
    {
      question: 'culture',
      answers: [
        { answer: 'Nomad', description: 'From the nomad clans.' },
        { answer: 'Streetkid' },
      ],
    },
    { question: 'socialAttitude', answers: [{ answer: 'Friendly' }] },
    {
      question: 'familyBackground',
      answers: [{ answer: 'Corporate', description: 'Raised in a corporate household.' }],
    },
    { question: 'goal', answers: [{ answer: 'Get rich' }] },
  ])
})

function statTemplate(roll: number): StatTemplateDocument {
  return {
    role: 'Solo',
    roll,
    INT: roll,
    REF: roll,
    DEX: roll,
    TECH: roll,
    COOL: roll,
    WILL: roll,
    LUCK: roll,
    MOVE: roll,
    BODY: roll,
    EMP: roll,
  } as StatTemplateDocument
}

test('Streetrat assigns every stat from one randomly selected role template', () => {
  const stats = assignCharacterStats(
    [statTemplate(1), statTemplate(2)],
    'streetrat',
    () => 0.99,
  )

  assert.deepEqual(Object.values(stats), Array(10).fill(2))
})

test('Edgerunner assigns stats in order without reusing a template roll', () => {
  const stats = assignCharacterStats(
    Array.from({ length: 10 }, (_, index) => statTemplate(index + 1)),
    'edgerunner',
    () => 0,
  )

  assert.deepEqual(Object.keys(stats), [...CHARACTER_STAT_NAMES])
  assert.deepEqual(Object.values(stats), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.throws(
    () => assignCharacterStats(Array.from({ length: 9 }, (_, index) => statTemplate(index + 1)), 'edgerunner'),
    /at least 10 valid templates with distinct roll values/,
  )
})

test('Complete Package allocations require all stats in range and exactly 62 points', () => {
  const validAllocation = {
    INT: 8,
    REF: 8,
    DEX: 8,
    TECH: 8,
    COOL: 8,
    WILL: 8,
    LUCK: 4,
    MOVE: 4,
    BODY: 3,
    EMP: 3,
  }

  assert.deepEqual(
    parseCompletePackageStatValues(
      Object.fromEntries(Object.entries(validAllocation).map(([stat, value]) => [stat, String(value)])),
    ),
    validAllocation,
  )
  assert.equal(parseCompletePackageStatValues({ ...validAllocation, EMP: 2 }), null)
  assert.equal(parseCompletePackageStatValues({ ...validAllocation, INT: 1 }), null)
  assert.equal(parseCompletePackageStatValues({ ...validAllocation, INT: 9 }), null)
  assert.equal(parseCompletePackageStatValues({ ...validAllocation, EMP: undefined }), null)
  assert.equal(areCharacterStatValuesEqual(validAllocation, validAllocation), true)
  assert.equal(areCharacterStatValuesEqual(
    validAllocation,
    { ...validAllocation, EMP: 4 },
  ), false)
})

test('character creation rejects unknown build paths', async () => {
  const response = await fetch(`${baseUrl}/api/characters`, {
    method: 'POST',
    headers: {
      origin: baseUrl,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Test character',
      creationMethod: 'unknown',
    }),
  })

  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), {
    error: 'Choose a valid character build path.',
  })
})

test('the API does not serve frontend page routes', async () => {
  const response = await fetch(`${baseUrl}/login`, { redirect: 'manual' })
  assert.equal(response.status, 404)
})

test('missing MongoDB configuration and short auth secrets are reported', async () => {
  const previousSecret = process.env.AUTH_SECRET
  const previousMongoUri = process.env.MONGODB_URI
  process.env.AUTH_SECRET = 'too-short'
  process.env.MONGODB_URI = ''
  try {
    const response = await fetch(`${baseUrl}/api/auth-status`)
    assert.deepEqual(await response.json(), {
      configured: false,
      missing: ['AUTH_SECRET', 'MONGODB_URI'],
    })
  } finally {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET
    else process.env.AUTH_SECRET = previousSecret
    if (previousMongoUri === undefined) delete process.env.MONGODB_URI
    else process.env.MONGODB_URI = previousMongoUri
  }
})

test('registration rejects cross-origin and invalid requests before database access', async () => {
  const rejectedOrigin = await fetch(`${baseUrl}/api/register`, {
    method: 'POST',
    headers: {
      origin: 'https://untrusted.example',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ name: 'Deck User', email: 'deck@example.com', password: 'a-long-password' }),
  })
  assert.equal(rejectedOrigin.status, 403)

  const viteOrigin = await fetch(`${baseUrl}/api/register`, {
    method: 'POST',
    headers: {
      origin: 'http://localhost:5173',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ name: '', email: 'not-an-email', password: 'short' }),
  })
  assert.equal(viteOrigin.status, 400)

  const invalidRegistration = await fetch(`${baseUrl}/api/register`, {
    method: 'POST',
    headers: {
      origin: baseUrl,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ name: '', email: 'not-an-email', password: 'short' }),
  })
  assert.equal(invalidRegistration.status, 400)
})

test('Auth.js provides a CSRF token for the credentials sign-in form', async () => {
  const providersResponse = await fetch(`${baseUrl}/auth/providers`)
  assert.equal(providersResponse.status, 200)
  const providers = await providersResponse.json() as Record<string, { id: string; signinUrl: string }>
  assert.deepEqual(Object.keys(providers), ['credentials'])
  assert.equal(providers.credentials.id, 'credentials')
  assert.equal(new URL(providers.credentials.signinUrl).pathname, '/auth/signin/credentials')

  const response = await fetch(`${baseUrl}/auth/csrf`)
  assert.equal(response.status, 200)
  const body = await response.json() as { csrfToken?: string }
  assert.equal(typeof body.csrfToken, 'string')
  if (!body.csrfToken || body.csrfToken.length <= 10) {
    throw new Error('Auth.js did not return a valid CSRF token.')
  }

  const csrfCookie = response.headers.get('set-cookie')?.split(';', 1)[0]
  if (!csrfCookie?.startsWith('authjs.csrf-token=')) {
    throw new Error('Auth.js did not set its CSRF cookie.')
  }

})
