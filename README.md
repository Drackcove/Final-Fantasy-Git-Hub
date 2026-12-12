# Drackcove's Cyberdeck

The application is split into three independently installable projects:

- `The Cyberdeck - Client`: React/Vite frontend, served at <http://localhost:5173>.
- `The Cyberdeck - API`: Express/Auth.js/MongoDB API, served at <http://localhost:3001>.
- `The Cyberdeck - Administratum`: restricted item-catalog editor, served at <http://localhost:5174>.

## Run both apps on Windows

1. Copy `The Cyberdeck - API/.env.example` to `The Cyberdeck - API/.env` and set a private `AUTH_SECRET` and your MongoDB connection. If you previously configured these in the Client's `.env`, move those values into the API's `.env`; the API does not read the Client environment file.
2. Install dependencies once in each project:

   ```powershell
   Push-Location 'The Cyberdeck - API'; npm install; Pop-Location
   Push-Location 'The Cyberdeck - Client'; npm install; Pop-Location
   Push-Location 'The Cyberdeck - Administratum'; npm install; Pop-Location
   ```

3. From the repository root, run:

   ```powershell
   .\run-cyberdeck.ps1
   ```

The script opens one terminal for each app. Both Vite apps proxy `/api` and `/auth` to the API. Administratum access is limited to the comma-separated email addresses in `ADMIN_EMAILS`; register those accounts through the Client before signing in. The default example address is a placeholder and must be replaced with the administrator account email. Close each terminal window to stop its app.

## Validate

Run `npm test`, `npm run lint`, and `npm run build` in the API folder; run `npm run lint` and `npm run build` in both the Client and Administratum folders.
