import type { ExpressAuthConfig } from '@auth/express'
import Credentials from '@auth/express/providers/credentials'
import { getUsersCollection } from './db.js'
import { hashPassword, verifyLegacyPassword, verifyPassword } from './password.js'

export const authConfig: ExpressAuthConfig = {
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = typeof credentials.email === 'string'
          ? credentials.email.trim().toLowerCase()
          : ''
        const password = typeof credentials.password === 'string'
          ? credentials.password
          : ''

        if (!email || email.length > 254 || !password || password.length > 128) return null

        const users = getUsersCollection()
        const user = await users.findOne({ email })
        if (!user) return null

        if (user.passwordSalt && user.passwordHash) {
          if (!(await verifyPassword(password, user.passwordSalt, user.passwordHash))) return null
        } else {
          if (!user.password || !verifyLegacyPassword(password, user.password)) return null

          const { passwordHash, passwordSalt } = await hashPassword(password)
          const migration = await users.updateOne(
            { _id: user._id, password: user.password },
            { $set: { passwordHash, passwordSalt }, $unset: { password: '' } },
          )
          if (migration.matchedCount !== 1) return null
        }

        return {
          id: user._id.toHexString(),
          name: user.name ?? user.username,
          email: user.email,
        }
      },
    }),
  ],
  session: { strategy: 'jwt' },
}
