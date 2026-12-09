# Clash Island Control Center (prototype)

This folder is a separate admin-dashboard frontend. It is isolated on the `control-center` branch so the live game branch is not changed.

## Deploy on Render

Create a **Static Site**:
- Repository: `danielkeshet4-source/clash-island`
- Branch: `control-center`
- Root Directory: `admin-control`
- Build Command: leave empty
- Publish Directory: `.`

## Current prototype

- Hebrew dashboard navigation and responsive layout.
- Image upload with local preview and file type / size checks.
- Skin draft cards stored only in the current browser session.
- Placeholder screens for players, settings, and game operations.

## Not connected yet

- The image-to-3D button is intentionally disabled until a server-side AI provider is configured.
- The selected image is not sent to an AI provider.
- The GLB picker currently records selection only; a real 3D viewer/import pipeline is the next implementation step.
- Nothing is published to the game yet. Game publishing requires authenticated server endpoints and storage.

## Security requirements for the next phase

- Keep AI provider keys on the server; never put them in browser JavaScript.
- Authenticate the owner/admin on every privileged endpoint.
- Validate and scan uploaded files, enforce size limits, and store generated models outside the game source tree.
- Require a review/preview step before publishing a skin to the live game.
