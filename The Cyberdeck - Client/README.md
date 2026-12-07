# Drackcove's Cyberdeck Client

The React and Vite frontend. API requests use the Vite development proxy to reach the separate API app at `http://localhost:3001`.

## Run

From this directory, install dependencies with `npm install` and run the frontend with `npm run dev`. The repository-level `run-cyberdeck.ps1` starts the client and API in separate terminal windows.

## Checks

- `npm run build` type-checks and builds the client.
- `npm run lint` checks client source.

Authentication and MongoDB configuration belong in `The Cyberdeck - API/.env`, not in the client environment.
