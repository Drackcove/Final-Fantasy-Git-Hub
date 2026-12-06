import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'

const keyLength = 64
const saltLength = 16

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      keyLength,
      { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error)
        else resolve(key)
      },
    )
  })
}

export async function hashPassword(password: string) {
  const salt = randomBytes(saltLength)
  const hash = await deriveKey(password, salt)

  return {
    passwordSalt: salt.toString('hex'),
    passwordHash: hash.toString('hex'),
  }
}

export async function verifyPassword(password: string, saltHex: string, hashHex: string) {
  if (!/^[\da-f]{32}$/i.test(saltHex) || !/^[\da-f]{128}$/i.test(hashHex)) return false

  const expectedHash = Buffer.from(hashHex, 'hex')
  const actualHash = await deriveKey(password, Buffer.from(saltHex, 'hex'))
  return timingSafeEqual(actualHash, expectedHash)
}

export function verifyLegacyPassword(password: string, storedPassword: string) {
  const provided = Buffer.from(password)
  const stored = Buffer.from(storedPassword)
  return provided.length === stored.length && timingSafeEqual(provided, stored)
}
