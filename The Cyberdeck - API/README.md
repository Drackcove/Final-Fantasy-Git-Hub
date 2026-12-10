# Drackcove's Cyberdeck API

The Express, Auth.js credentials, and MongoDB API for the separate Cyberdeck client.

## Configure and run

1. Copy `.env.example` to `.env`.
2. Set `AUTH_SECRET` to a random secret with at least 32 characters.
3. Configure `MONGODB_URI` and, optionally, `MONGODB_DATABASE`.
4. Install dependencies with `npm install`.
5. Run `npm run dev`. The API listens on port 3001 by default.

Keep `.env` local and do not put server secrets in the client project.

The character builder reads global role options from the `role` collection. Each role document contains `name`, `image`, and `roleAbility`; role choices are validated against that collection before the character step is saved.

Typed collection accessors are also available for `charLifePath` and `charLifePathNPCS`. Both record types require a `characterId` MongoDB ObjectId that references the owning document in `characters`; indexes support looking up each character's lifepath and NPCs. Lifepath records also contain `culture`, `personaility`, `style`, `hairstyle`, `values`, `socialAttitude`, `valuedPerson`, `valuedPossesion`, `familyBackground`, `environment`, `crisis`, and `goal`. Lifepath NPC records also contain `name`, `type`, and `description`.

The global `lifePathQuestions` collection stores one `{ question, answer }` document per option. Use a `question` value matching a `charLifePath` field and an `answer` string for each option. The authenticated `/api/lifepath-questions` endpoint groups answers by field for the builder; NPC-targeted questions (for example, `npc.type`) are excluded until NPC lifepath questions are added to the builder.

## Checks

- `npm test` runs API and password tests.
- `npm run lint` checks the server.
- `npm run build` type-checks and compiles the API into `dist`.
- `npm start` starts the compiled API.
