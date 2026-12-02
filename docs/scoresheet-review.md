# Scoresheet photo review

My Games → Scan scoresheet opens the camera or photo picker on iOS and the web. The selected image is prepared locally, with camera metadata stripped. No recognition request happens until the user selects the consent checkbox and presses Read scoresheet.

Recognition returns numbered move cells, including uncertain or blank cells. Strict chess.js validation accepts only the legal prefix and stops at the first unresolved cell. Legal moves are still unverified transcription. The user can correct the unresolved move, retain later readings, and save a draft. The actual game result remains separate from the incomplete PGN result. Drafts, notes and source photos are stored locally. Game backups include the reading; source photos have a separate download button.

The engine defaults off. Its switch and score sit above the board, with an evaluation bar beside the board. Black/White board orientation also flips the bar. Suggested moves create a temporary analysis line without rewriting the recorded game.

## Hosted service

- `SCORESHEET_SCAN_ENABLED=1` enables the POST route `/api/scoresheet`.
- Vercel project OIDC authentication is preferred. `AI_GATEWAY_API_KEY` is a server-only fallback.
- The fixed model is `openai/gpt-5.4-mini`, restricted to OpenAI with per-request zero-data-retention routing and `store: false`.
- Vercel requires purchased credits or another qualifying paid entitlement for zero-data-retention routing. Free credits do not qualify. Never silently fall back to a different retention policy.
- Configure a project-level AI Gateway budget before enabling. In-memory request throttles only limit each server instance; the gateway budget is the durable overall spending control.
- Do not log request bodies, images or model responses. Request validation bounds image size and rejects remote URLs and non-JPEG payloads.
- The native app uses the production HTTPS endpoint. Its camera and photo-library purpose strings are in Info.plist. Camera capture still needs physical-device testing.

## Verification

Unit tests cover numbered gaps, uncertain legal moves, illegal moves, retained continuations, notes/undo, result separation, consent, native CORS, request limits and fail-closed provider settings. Browser checks should cover phone and desktop layouts, reload/resume of a draft, source-photo persistence, engine switching, bar orientation and stable Previous/Next navigation.

Fixture-based UI tests do not verify handwriting recognition. Before calling recognition operational, run a real consented photo request against the hosted service and inspect the resulting transcription against the image.
