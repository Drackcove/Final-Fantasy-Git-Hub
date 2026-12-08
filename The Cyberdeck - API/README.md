# Drackcove's Cyberdeck API

The Express, Auth.js credentials, and MongoDB API for the separate Cyberdeck client.

## Configure and run

1. Copy `.env.example` to `.env`.
2. Set `AUTH_SECRET` to a random secret with at least 32 characters.
3. Configure `MONGODB_URI` and, optionally, `MONGODB_DATABASE`.
4. Install dependencies with `npm install`.
5. Run `npm run dev`. The API listens on port 3001 by default.

Keep `.env` local and do not put server secrets in the client project.

The character builder reads global role options from the `roles` collection. Each role document contains `name`, `image`, and `roleAbility`; role choices are validated against that collection before the character step is saved.

## Checks

- `npm test` runs API and password tests.
- `npm run lint` checks the server.
- `npm run build` type-checks and compiles the API into `dist`.
- `npm start` starts the compiled API.
