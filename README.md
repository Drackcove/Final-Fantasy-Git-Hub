<<<<<<< HEAD
# Final-Fantasy-Git-Hub
My last fantasy before becoming homeless
=======
# Drackcove's Cyberdeck

A React + Vite home and account experience backed by Express, Auth.js credentials, and MongoDB.

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to your MongoDB connection string. Its database path is used by default; optionally override it with `MONGODB_DATABASE` (if the URI has no database path, the default is `drackcove_cyberdeck`).
4. Set `AUTH_SECRET` to a random value of at least 32 characters.
5. Run `npm run dev` and open <http://localhost:5173>.

Users can create accounts from the login page. The typed MongoDB user model reflects the existing `username`, `email`, `password`, `characters`, and `__v` fields, alongside the Cyberdeck account fields. The legacy `users.characters` field remains untouched because its shape varies across existing records. New passwords are salted and hashed with Node.js scrypt and are never stored in plaintext. Passwords must be at least 12 characters. The server ensures unique email and username indexes at startup.

After sign-in, users land on the Choose Character page. Starting a new character opens a build-path picker for Streetrat, Edgerunner, Complete Package, or Custom, followed by character naming. Pressing Create Character saves a draft and begins an eight-step builder: role, Lifepath, statistics, derived statistics, skills, weapons, outfit, and cyberware. Progress is saved as each step is submitted; finishing opens the character sheet. Rule-specific calculations and entry guidance are placeholders until configured. Drafts can be resumed from the chooser. All character records are owner-scoped in the `characters` collection. The chooser supports copying a character and deleting one after confirmation.

Auth.js Credentials uses signed JWT sessions in secure, HTTP-only cookies; it does not persist session records in MongoDB. Configure all values through environment variables and keep `.env` out of source control. The official `@auth/express` integration is currently experimental.

For deployment, build with `npm run build` and serve with `npm start`. Provide `MONGODB_URI`, `MONGODB_DATABASE`, and a strong `AUTH_SECRET` in the deployment environment. If the public host is not forwarded by your reverse proxy, set `AUTH_URL` to the app's public origin.

## Checks

- `npm test` checks password hashing, registration validation, character access control, CSRF, session handling, and auth setup.
- `npm run lint` checks the app and server.
- `npm run build` type-checks and builds the frontend and server.
>>>>>>> 240d30a (Initial commit)
