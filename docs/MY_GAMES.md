# Private game journal

`/my-games` reuses the Chessground `Board` component, the existing PGN splitter and chess.js parser. It stores games in the separate `chessquest-my-games` IndexedDB database. It has no book-storage dependency, cloud sync or engine worker.

Game data is never bundled into the public source. A private delivery is an AES-256-GCM encrypted JSON file in ignored `public/private-import/<uuid>/game.bin`: 12-byte IV, ciphertext, 16-byte tag; AAD is `chessquest/my-game@1:<uuid>`. The 32-byte base64url key travels only in the link fragment. Opening the link validates and inserts a game once, then replaces the fragment with its ID. Reopening does not overwrite local amendments. Anyone holding the full import link can decrypt its initial game. Downloaded JSON backups include notes, original PGN and notation edit history; they should be kept private.

## Transcription invariants

- `moves` is a legal, sequential mainline, not necessarily a source-verified mainline. No null moves, inferred continuations, engine repairs or skipped invalid tokens.
- `confirmedPlies` is the source-confirmed prefix. Imported moves start at zero. The UI asks for one explicit source confirmation at a time.
- `actualResult` records a known outcome independently. Incomplete or unverified PGN exports retain `Result "*"` and include `ActualResult` and `NotationStatus` tags.
- Completion requires all entered moves to be source-confirmed and an explicit declaration that the whole game has been entered. This accommodates resignation and time forfeits; the final position need not be checkmate.
- A correction changes one move, keeps the preceding prefix, and holds the later moves for manual review. Source confirmation is invalidated from the correction onward. The last ten notation revisions preserve the old moves and notes for undo/backup.
- Every edited or imported line is validated from the starting position. Unsupported FEN starts and variants fail explicitly.
- Notes are keyed by replay position. Queued saves prevent an older note write from overtaking a newer write. Storage errors stay visible with retry and backup controls.
- Newer `sourceRevision` deliveries for the same game may confirm or extend an agreeing mainline. Local notes, orientation and further user-entered moves survive. A conflicting move, result or unresolved held continuation blocks the update without changing the saved game. Older links never downgrade a newer source review.

## Checks

Unit tests cover legality vs. verification, illegal import prefixes, invalid edits, correction/undo, result separation, null moves, backup validation, PGN notes, repeat imports and untouched book storage. Isolated browser checks should cover every replay FEN, both orientations, keyboard focus in text fields, note persistence, correction/undo, encrypted import, and absence of engine requests on desktop and phone layouts.

Keep all existing ignored private delivery folders when deploying this branch. Do not put private games, keys, receipts, PDFs or test screenshots in Git. The iOS export already excludes `public/private-import`.
