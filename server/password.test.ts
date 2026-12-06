import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyLegacyPassword, verifyPassword } from './password.js'

test('passwords are stored as unique salted hashes and verified without plaintext storage', async () => {
  const password = 'correct-horse-battery-staple'
  const firstHash = await hashPassword(password)
  const secondHash = await hashPassword(password)

  assert.notEqual(firstHash.passwordSalt, secondHash.passwordSalt)
  assert.notEqual(firstHash.passwordHash, password)
  assert.notEqual(firstHash.passwordHash, secondHash.passwordHash)
  assert.equal(await verifyPassword(password, firstHash.passwordSalt, firstHash.passwordHash), true)
  assert.equal(await verifyPassword('wrong-password', firstHash.passwordSalt, firstHash.passwordHash), false)
  assert.equal(await verifyPassword(password, 'invalid', firstHash.passwordHash), false)
})

test('legacy password verification only accepts an exact match', () => {
  assert.equal(verifyLegacyPassword('legacy-password', 'legacy-password'), true)
  assert.equal(verifyLegacyPassword('wrong-password', 'legacy-password'), false)
  assert.equal(verifyLegacyPassword('short', 'legacy-password'), false)
})
