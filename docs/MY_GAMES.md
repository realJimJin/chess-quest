# Private game journal

`/my-games` reuses the Chessground `Board` component, the existing PGN splitter and chess.js parser. It stores games in the separate `chessquest-my-games` IndexedDB database. It has no book-storage dependency or cloud sync.

## Trying lines and optional engine analysis

Dragging a piece, tapping two squares or selecting **Try a line** starts a temporary line from the displayed position. Both sides are controlled by the user. Previous/next buttons, arrow keys and clickable line notation navigate the trial; playing another move after stepping back replaces only its trial continuation. Reset returns to the branch position; Return to recorded game restores the original replay cursor. Recorded moves and verification controls cannot be edited from analysis mode. A trial can be downloaded as a separate PGN with its starting FEN, but is not automatically saved or added to the scoresheet.

Engine analysis defaults off on opening a game. Enabling it loads the existing Stockfish WASM asset in a dedicated worker for the current replay or trial FEN. Evaluations always use White's perspective, independent of board orientation. The search is bounded to two seconds/depth 18 after readiness; navigation cancels obsolete work, and disabling the toggle or leaving the page terminates the worker. The book engine is unaffected. Suggested moves never play automatically; **Try suggested move** adds one only to temporary analysis. Terminal positions are labeled directly rather than receiving a fabricated zero score.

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
