import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { groupLifePathQuestionOptions } from './models/life-path-question.js'

process.env.AUTH_SECRET = 'test-secret-with-more-than-thirty-two-characters'
process.env.AUTH_TRUST_HOST = 'true'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/cyberdeck_test'

const { createApp } = await import('./app.js')
const server = createApp().listen(0, '127.0.0.1')
await new Promise<void>((resolve) => server.once('listening', resolve))
const address = server.address()
if (!address || typeof address === 'string') throw new Error('Test server did not start.')
const baseUrl = `http://127.0.0.1:${address.port}`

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

  const lifePathQuestionsResponse = await fetch(`${baseUrl}/api/lifepath-questions`)
  assert.equal(lifePathQuestionsResponse.status, 401)
  assert.deepEqual(await lifePathQuestionsResponse.json(), { error: 'Sign in required.' })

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
