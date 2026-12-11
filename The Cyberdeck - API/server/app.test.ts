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

process.env.AUTH_SECRET = 'test-secret-with-more-than-thirty-two-characters'
process.env.AUTH_TRUST_HOST = 'true'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/cyberdeck_test'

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
