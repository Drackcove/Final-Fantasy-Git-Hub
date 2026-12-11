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

Character selections have typed collection accessors for `charRole`, `charSkills`, `charStats`, and `charStatus`. Each document is associated with its character through a `characterId` MongoDB ObjectId and has an index for character lookups. Role documents store the selected `role` and `choices`; skill documents store numeric values for every skill listed in the API and client models, plus a `starting` boolean. The API creates one starting (`true`) and one current (`false`) skill record per character with all skill values initialized to `0`, and backfills existing characters; a unique compound index prevents duplicate starting/current records. Stat documents store numeric `INT`, `REF`, `DEX`, `TECH`, `COOL`, `WILL`, `LUCK`, `MOVE`, `BODY`, and `EMP` fields plus a `starting` boolean. The API creates one starting (`true`) and one current (`false`) stat record per character with all values initialized to `0`, updates both with the selected stats during character creation, and backfills existing characters; a unique compound index prevents duplicate records. Status documents store a `status` name with an optional `expiresAt` date for temporary effects. Matching client types are in `src/models/character`.

The global `lifePathQuestions` collection stores one `{ question, answer }` document per option. Use a `question` value matching a `charLifePath` field and an `answer` string for each option. The authenticated `/api/lifepath-questions` endpoint groups answers by field for the builder; NPC-targeted questions (for example, `npc.type`) are excluded until NPC lifepath questions are added to the builder.

The `statTemplates` collection stores role-specific records with a numeric `roll` and numeric `INT`, `REF`, `DEX`, `TECH`, `COOL`, `WILL`, `LUCK`, `MOVE`, `BODY`, and `EMP` values. Streetrat selects one matching-role record for all stats. Edgerunner selects a matching-role record for each stat in that order without reusing a `roll` value, so each role needs at least 10 distinct valid roll values.

Streetrat and Edgerunner stats are read-only in the builder and can be regenerated with the reroll action, which uses the same method for the character's selected role.

Complete Package characters must allocate exactly 62 points across all 10 stats, with each stat between 2 and 8 inclusive, before advancing past the statistics step.

## Checks

- `npm test` runs API and password tests.
- `npm run lint` checks the server.
- `npm run build` type-checks and compiles the API into `dist`.
- `npm start` starts the compiled API.
