# Clash Island Control Center

The `admin-integration` branch contains the control-center frontend and the first authenticated admin API integration for the game server.

## Render services
- Game server: `https://clash-island-3.onrender.com`
- Control center: `https://clash-island-4.onrender.com`

## Important deployment safety
This branch is separate from `main`. Do not change the existing game service's branch until the integration has been reviewed and tested. The current live game server is not changed by these commits.

## Game server environment variables
Configure these on the **game Web Service** in Render (not the Static Site):
- `ADMIN_TOKEN`: a randomly generated secret with at least 32 characters. Keep it private; never commit it or send it in chat.
- `ADMIN_ORIGIN`: `https://clash-island-4.onrender.com`

After setting these values, deploy the `admin-integration` branch to a separate test Web Service first. Do not replace the live game service before testing.

## Current integration
- Protected `GET /admin/api/status` endpoint reports active rooms, players, and matches.
- Protected `POST /admin/api/announcement` broadcasts a server notice to connected game clients.
- Bearer-token authentication is checked on the server using a timing-safe comparison.
- API CORS is restricted to the configured `ADMIN_ORIGIN`.
- The dashboard keeps the token only in the current browser tab session.

## Not implemented yet
- The dashboard's image-to-3D AI provider.
- Uploading and publishing GLB/GLTF skins into the game.
- Admin account identity binding. The current game login is client-side and is not sufficient proof of account ownership; do not treat a browser account name as secure admin identity.
- Advanced player moderation or gameplay powers.
