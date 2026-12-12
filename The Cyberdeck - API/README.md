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

The global `skills` collection contains skill catalog entries with `name`, `type`, `description`, `stat`, and numeric `cost`. The authenticated `/api/skills` endpoint returns the catalog and version names from the `Language`, `expertise`, `sciences`, `instruments`, and `martialArts` collections. Variant records may contain a `name` or arrays of `{ name }` entries. The builder groups skills by type, sorts them alphabetically, and lets users select a listed version or enter a custom one.

The `skillTemplates` collection stores one role-based skill template per role. Each document has a `role` field and direct skill-name fields; the presence of a skill field determines whether that skill is included. A named case-insensitive unique index enforces one template per role without conflicting with older `role` indexes. Numeric values are default ranks, while multi-version skills use arrays of `{ name, value }`. The authenticated `/api/skill-templates/:role` endpoint returns a role template (matched without regard to letter case). Streetrat displays only template skills, uses the template ranks, and locks them. Edgerunner displays only template skills, starts their ranks at zero, and allows rank allocation. Complete Package and Custom display the full catalog. Edgerunner and Complete Package must allocate exactly 86 points, calculated as rank multiplied by skill cost; required minimums are enforced before advancing. For example, the Rockerboy template can contain direct fields such as `Athletics: 2` and `Language: [{ name: "Streetslang", value: 2 }]`.

Items may include a `customAttributes` object containing up to 50 named text, number, or boolean values. When an item references a component, custom attributes merge by name, with the item's value taking precedence for matching names.

Typed collection accessors are also available for `charLifePath` and `charLifePathNPCS`. Both record types require a `characterId` MongoDB ObjectId that references the owning document in `characters`; indexes support looking up each character's lifepath and NPCs. Lifepath records also contain `culture`, `personaility`, `style`, `hairstyle`, `values`, `socialAttitude`, `valuedPerson`, `valuedPossesion`, `familyBackground`, `environment`, `crisis`, and `goal`. Lifepath NPC records also contain `name`, `type`, and `description`.

Character selections have typed collection accessors for `charRole`, `charSkills`, `charStats`, and `charStatus`. Each document is associated with its character through a `characterId` MongoDB ObjectId and has an index for character lookups. Role documents store the selected `role` and `choices`; skill documents store numeric values for every skill listed in the API and client models, plus a `starting` boolean. Language, Local Expert, Science, Play Instrument, and Martial Arts are arrays of `{ name, value }` entries; other skills are numeric fields. The API creates one starting (`true`) and one current (`false`) skill record per character with skill values initialized to `0` or `[]`; saving the builder's Skills step writes its selected values to both records. Existing characters are backfilled, and a unique compound index prevents duplicate starting/current records. Stat documents store numeric `INT`, `REF`, `DEX`, `TECH`, `COOL`, `WILL`, `LUCK`, `MOVE`, `BODY`, and `EMP` fields plus a `starting` boolean. The API creates one starting (`true`) and one current (`false`) stat record per character with all values initialized to `0`, updates both with the selected stats during character creation, and backfills existing characters; a unique compound index prevents duplicate records. Status documents store a `status` name with an optional `expiresAt` date for temporary effects. Matching client types are in `src/models/character`.

The global `lifePathQuestions` collection stores one `{ question, answer }` document per option. Use a `question` value matching a `charLifePath` field and an `answer` string for each option. The authenticated `/api/lifepath-questions` endpoint groups answers by field for the builder; NPC-targeted questions (for example, `npc.type`) are excluded until NPC lifepath questions are added to the builder.

The `statTemplates` collection stores role-specific records with a numeric `roll` and numeric `INT`, `REF`, `DEX`, `TECH`, `COOL`, `WILL`, `LUCK`, `MOVE`, `BODY`, and `EMP` values. Streetrat selects one matching-role record for all stats. Edgerunner selects a matching-role record for each stat in that order without reusing a `roll` value, so each role needs at least 10 distinct valid roll values.

Streetrat and Edgerunner stats are read-only in the builder and can be regenerated with the reroll action, which uses the same method for the character's selected role.

Complete Package characters must allocate exactly 62 points across all 10 stats, with each stat between 2 and 8 inclusive, before advancing past the statistics step.

## Checks

- `npm test` runs API and password tests.
- `npm run lint` checks the server.
- `npm run build` type-checks and compiles the API into `dist`.
- `npm start` starts the compiled API.
