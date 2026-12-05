# CineScope web deployment

CineScope's web UI and API are served from one Express process. Vite creates the browser assets in `dist/`; `bun run start` serves those assets and the `/api/*` routes. No hosting provider is configured in this repository, so these instructions deliberately do not name a deployment URL or assume a vendor account.

## Build and run locally in production mode

```bash
bun install --frozen-lockfile
bun run lint
bun test src
bun run build
NODE_ENV=production PORT=3000 bun run start
```

Verify `GET /api/health` from the same origin. Confirm a direct route such as `/movie/<id>` loads after a hard refresh; the production Express server must return the SPA entry document for browser routes.

## Hosting requirements

Choose a Node.js host that supports a long-running Express process and persistent writable storage, or configure external managed storage before deployment. Configure the deployment to install from `bun.lock`, run `bun run build`, then start with `NODE_ENV=production bun run start`. The service listens on `PORT` (default `3000`). Configure the host's health check to `/api/health` and route browser/API requests to the same origin.

Before enabling public use:

1. Configure a durable shared database for auth and Squad state; the current JSON stores are local disk files and are not suitable for multi-instance/serverless deployment.
2. Set owner-provided provider credentials in the host's secret manager. Never place server credentials in `VITE_*` variables or the web bundle.
3. Configure the public app/API HTTPS origin and review CORS, cookies, trusted proxy settings, rate limits, backups, and retention.
4. Obtain commercial authorization before enabling any hold, reservation, or booking endpoint.
5. Run `bun run lint`, `bun test src`, `bun run build`, `bun run test:e2e`, and verify health and browser routes against the deployed environment.

`VITE_API_BASE_URL` is only needed when a separately packaged native client calls the deployed API. For same-origin web requests it can remain unset. The Android build script rejects localhost and non-HTTPS API origins when this variable is configured.

Current state: no hosting provider, deploy token, public API origin, production database, or commercial booking authorization is configured. The production web build succeeds locally; no deployment has been performed.
