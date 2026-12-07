import 'dotenv/config'
import { createApp } from './app.js'
import { connectToMongo, databaseName } from './db.js'

const port = Number(process.env.PORT ?? 3001)
const app = createApp()

async function startServer() {
  if (process.env.MONGODB_URI) {
    await connectToMongo()
    console.log(`Connected to MongoDB database "${databaseName}".`)
  } else {
    console.warn('MONGODB_URI is not set; registration and sign-in are disabled until MongoDB is configured.')
  }

  app.listen(port, () => {
    console.log(`Drackcove's Cyberdeck server listening on http://localhost:${port}`)
  })
}

void startServer().catch((error: unknown) => {
  console.error('Could not start the Cyberdeck server:', error)
  process.exitCode = 1
})
