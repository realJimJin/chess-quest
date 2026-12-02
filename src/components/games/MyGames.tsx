'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Board from '../Board';
import MoveEntry from '../training/MoveEntry';
import PositionEngine from './PositionEngine';
import PhotoImport from './PhotoImport';
import PhotoSource from './PhotoSource';
import { createAnalysisLine, exportAnalysis, playAnalysis, replayAnalysis, type AnalysisLine } from '@/lib/analysis-line';
import type { MoveInput } from '@/lib/puzzle';
import { completeGame, confirmMove, discardHeldContinuation, editMove, exportPgn, importGame, moveLabel, replay, undoEdit, validateGame, type GameResult, type MyGame } from '@/lib/my-games';
import { importOnce, listGames, openGameLink, saveGame } from '@/lib/my-games-store';
import styles from './my-games.module.css';

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function MyGamesPage() {
  const [games, setGames] = useState<MyGame[]>([]);
  const [selected, setSelected] = useState('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [pgn, setPgn] = useState('');
  const [actual, setActual] = useState<GameResult>('*');
  const [busy, setBusy] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const queue = useRef(Promise.resolve());
  const request = useRef(0);

  useEffect(() => {
    let live = true;
    async function load() {
      try {
        await queue.current;
        const requestedPly = Number(new URLSearchParams(window.location.hash.slice(1)).get('ply') ?? 0);
        const imported = await openGameLink(window.location.hash);
        const stored = await listGames();
        if (!live) return;
        const id = imported?.id ?? new URLSearchParams(window.location.hash.slice(1)).get('game') ?? stored[0]?.id ?? '';
        setGames(stored); setSelected(id); setReady(true); setError('');
        if (imported) {
          const at = Number.isInteger(requestedPly) && requestedPly > 0 ? `&ply=${Math.min(requestedPly, imported.moves.length)}` : '';
          window.history.replaceState(null, '', `#game=${imported.id}${at}`); setStatus('Private draft saved on this device.');
        }
      } catch (e) { if (live) setError(`${(e as Error).message} Existing data was not overwritten. Reload to retry.`); }
    }
    void load();
    window.addEventListener('hashchange', load);
    return () => { live = false; window.removeEventListener('hashchange', load); };
  }, []);

  function select(game: MyGame) {
    setSelected(game.id); window.history.replaceState(null, '', `#game=${game.id}`);
  }
  function persist(game: MyGame) {
    const version = ++request.current;
    setGames(current => current.map(g => g.id === game.id ? game : g));
    setStatus('Saving…'); setError('');
    // Queue snapshots so a slow older save cannot overwrite a newer note.
    queue.current = queue.current.catch(() => {}).then(() => saveGame(game)).then(() => {
      if (version === request.current) setStatus('Saved on this device.');
    }).catch(() => {
      if (version === request.current) { setStatus('Not saved'); setError('Could not save on this device. Your edits remain on screen. Retry saving or download a backup before leaving.'); }
    });
  }
  async function add(game: MyGame) {
    const saved = await importOnce(game);
    setGames(current => [saved, ...current.filter(g => g.id !== saved.id)]);
    select(saved); setShowPhoto(false); setShowImport(false); setPgn(''); setStatus('Private draft saved on this device.');
  }
  async function importPgn() {
    setBusy(true); setError('');
    try { await add(importGame(pgn, actual === '*' ? undefined : actual)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function file(file?: File) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      if (file.size > 2_000_000) throw new Error('Choose a game file smaller than 2 MB.');
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) await add(validateGame(JSON.parse(text)));
      else { setPgn(text); setShowImport(true); }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const game = games.find(g => g.id === selected);
  return <section className={styles.page}>
    <header className={styles.heading}><div><p className="eyebrow">YOUR CHESS JOURNAL</p><h1>My Games</h1><p>Replay first. Think for yourself. Keep your own notes.</p></div><div className={styles.controls}><button className="btn btn-primary" disabled={!ready} onClick={() => setShowPhoto(true)}>Scan scoresheet</button><button className="btn" disabled={!ready} onClick={() => setShowImport(!showImport)}>Import PGN</button></div></header>
    <p className={styles.privacy}>Private to this browser · Saved on this device, without account sync. Download a backup to move your games and notes to another device.</p>
    {error && <div role="alert" className="notice-error">{error}{game && <button className="btn" onClick={() => persist(game)}>Retry saving</button>}</div>}
    <p role="status" className={styles.status}>{status}</p>
    {!ready && !error && <p>Opening your private games…</p>}
    {showPhoto && <PhotoImport onSave={add} onClose={() => setShowPhoto(false)} />}
    {(!showPhoto && (showImport || (ready && !games.length))) && <section className={`card ${styles.importer}`} aria-label="Import a private game">
      <h2>Import one game</h2><p>PGN stays on this device. Imported moves begin as a draft, even when they are legal.</p>
      <label>PGN or private JSON backup<input className="field" type="file" accept=".pgn,.json,text/plain" disabled={busy} onChange={e => { void file(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label>PGN<textarea className="field" value={pgn} rows={7} onChange={e => setPgn(e.target.value)} placeholder={'[White "White player"]\n[Black "Black player"]\n\n1. e4 e5 *'} /></label>
      <label>Known actual result<select className="field" value={actual} onChange={e => setActual(e.target.value as GameResult)}><option value="*">Use PGN result / unknown</option><option value="1-0">1–0 · White won</option><option value="0-1">0–1 · Black won</option><option value="1/2-1/2">½–½ · Draw</option></select></label>
      <button className="btn btn-primary" disabled={!pgn.trim() || busy || !ready} onClick={() => void importPgn()}>Save draft &amp; open replay</button>
    </section>}
    {games.length > 0 && <label className={styles.selector}>Your games<select className="field" value={game?.id ?? ''} onChange={e => { const g = games.find(g => g.id === e.target.value); if (g) select(g); }}><option value="" disabled>Choose a game</option>{games.map(g => <option key={g.id} value={g.id}>{g.headers.White || 'White'} — {g.headers.Black || 'Black'} · {g.headers.Event || 'Game'}{g.headers.Round ? ` · R${g.headers.Round}` : ''} · {g.complete ? 'Verified' : 'Draft'}</option>)}</select></label>}
    {!showPhoto && game && <GameReplay key={`${game.id}:${game.sourceRevision ?? 0}`} game={game} onChange={persist} />}
  </section>;
}

function GameReplay({ game, onChange }: { game: MyGame; onChange: (game: MyGame) => void }) {
  const boardFocus = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const board = boardFocus.current;
    if (!board) return;
    // Chessground acquires its size after mount. Wait for that layout before
    // focusing, otherwise the browser scrolls to a zero-height placeholder.
    const observer = new ResizeObserver(() => {
      if (board.getBoundingClientRect().height < 100) return;
      board.focus({ preventScroll: true });
      board.scrollIntoView({ block: 'center', behavior: 'instant' });
      observer.disconnect();
    });
    observer.observe(board);
    return () => observer.disconnect();
  }, []);
  const compiled = useMemo(() => replay(game.moves), [game.moves]);
  const [cursor, setCursor] = useState(() => {
    const requested = typeof window === 'undefined' ? 0 : Number(new URLSearchParams(window.location.hash.slice(1)).get('ply') ?? 0);
    return Number.isInteger(requested) && requested >= 0 ? Math.min(requested, game.moves.length) : 0;
  });
  const ply = Math.min(cursor, game.moves.length);
  const [orientation, setOrientation] = useState(game.orientation);
  const [editAt, setEditAt] = useState(-1);
  const index = editAt < 0 ? game.moves.length : Math.min(editAt, game.moves.length);
  const [moveText, setMoveText] = useState('');
  const [error, setError] = useState('');
  const [wholeGame, setWholeGame] = useState(false);
  const [line, setLine] = useState<AnalysisLine | null>(null);
  const [lineError, setLineError] = useState('');
  const [boardReset, setBoardReset] = useState(0);
  const trial = useMemo(() => line ? replayAnalysis(line) : null, [line]);
  const displayFen = line && trial ? trial.positions[line.cursor] : compiled.positions[ply];
  const last = line && trial && line.cursor > 0 ? trial.history[line.cursor - 1] : compiled.history[ply - 1];
  const displayPly = line ? line.cursor : ply;
  const displayLimit = line ? line.moves.length : game.moves.length;
  const exploring = line !== null;
  function navigate(value: number) {
    setLine(null); setLineError(''); setBoardReset(r => r + 1);
    setCursor(Math.max(0, Math.min(game.moves.length, value)));
  }
  function navigateBoard(value: number) {
    if (line) { setLine({ ...line, cursor: Math.max(0, Math.min(line.moves.length, value)) }); setLineError(''); setBoardReset(r => r + 1); }
    else navigate(value);
  }
  function tryLineMove(input: MoveInput) {
    try {
      setLine(playAnalysis(line ?? createAnalysisLine(compiled.positions[ply], ply), input));
      setLineError('');
    } catch { setLineError('That move is not legal in this position. Try another move.'); setBoardReset(r => r + 1); }
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable],dialog'))) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); const direction = e.key === 'ArrowLeft' ? -1 : 1;
        if (exploring) setLine(current => current ? { ...current, cursor: Math.max(0, Math.min(current.moves.length, current.cursor + direction)) } : null);
        else setCursor(p => Math.max(0, Math.min(game.moves.length, Math.min(p, game.moves.length) + direction)));
        setBoardReset(r => r + 1);
      }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [game.moves.length, exploring]);
  function edit() {
    try {
      const next = editMove(game, index, moveText); onChange(next); navigate(index + 1); setCursor(index + 1);
      setEditAt(-1); setMoveText(''); setError(''); setWholeGame(false);
    } catch (e) { setError((e as Error).message); }
  }
  return <article className={styles.game}>
    <header className={styles.gameHeading}><p className="eyebrow">{game.complete ? 'VERIFIED COMPLETE GAME' : 'DRAFT · INCOMPLETE OR UNVERIFIED'}</p><h2>{game.headers.White || 'White'} <span>—</span> {game.headers.Black || 'Black'}</h2><p>{game.headers.Event || 'Game'}{game.headers.Round && ` · Round ${game.headers.Round}`}{game.headers.Board && ` · Board ${game.headers.Board}`}</p><p><strong>Actual result: {game.actualResult === '*' ? 'Unknown' : game.actualResult.replace(/-/g, '–')}</strong><span> · Notation result: {game.complete ? game.actualResult : '* (draft)'}</span></p></header>
    {!game.complete && <div className={styles.draft}>
      <p>{game.sourceNote}</p>
      <p><strong>{game.confirmedPlies < game.moves.length ? `Needs source verification: ${moveLabel(game.confirmedPlies)} (${game.moves[game.confirmedPlies]}).` : 'All entered moves have been checked against your source.'}</strong></p>
      <p>Next missing move: <strong>{moveLabel(game.moves.length)}</strong>. {game.confirmedPlies} of {game.moves.length} half-moves source-confirmed. Legal moves alone do not verify the transcription.</p>
    </div>}
    <div className={styles.layout}>
      <div className={styles.boardColumn}>
        <div className={styles.lineHeading}>
          {line ? <><strong>Trying a line · {displayFen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move</strong><button className="btn" onClick={() => navigate(ply)}>Return to recorded game</button></>
            : <><span>Drag a piece or tap two squares to try a line.</span><button className="btn" onClick={() => { setLine(createAnalysisLine(compiled.positions[ply], ply)); setLineError(''); setBoardReset(r => r + 1); }}>Try a line</button></>}
        </div>
        <PositionEngine fen={displayFen} orientation={orientation} onTryMove={tryLineMove} controls={
        <div className={styles.controls} aria-label="Replay controls">
          <button className="btn" aria-label="First position" disabled={displayPly === 0} onClick={() => navigateBoard(0)}>Start</button>
          <button className="btn" aria-label="Previous move" disabled={displayPly === 0} onClick={() => navigateBoard(displayPly - 1)}>← Previous</button>
          <button className="btn" aria-label="Next move" disabled={displayPly === displayLimit} onClick={() => navigateBoard(displayPly + 1)}>Next →</button>
          <button className="btn" aria-label="Last entered position" disabled={displayPly === displayLimit} onClick={() => navigateBoard(displayLimit)}>End</button>
          <button className="btn" onClick={() => { const side = orientation === 'black' ? 'white' : 'black'; setOrientation(side); onChange({ ...game, orientation: side, updatedAt: Date.now() }); }}>Flip board</button>
        </div>
        }>
        <div ref={boardFocus} tabIndex={-1} aria-label="Replay board" data-testid="game-board" data-orientation={orientation} data-ply={ply} data-analysis-ply={line?.cursor} data-mode={line ? 'analysis' : 'recorded'}>
          <Board resetKey={boardReset} fen={displayFen} orientation={orientation} interactive={true} onMove={tryLineMove} lastMove={last ? [last.from, last.to] : null} />
        </div>
        </PositionEngine>
        <p className={styles.caption}>{line ? `Temporary line from before ${moveLabel(line.basePly)} · ${line.cursor} / ${line.moves.length} half-moves` : ply ? `After ${moveLabel(ply - 1)}: ${game.moves[ply - 1]}` : 'Starting position'} · {orientation === 'black' ? 'Black' : 'White'}’s perspective<br />← / → keys navigate {line ? 'your line' : 'the recorded game'}.</p>
        {line && <section className={styles.trial} aria-label="Temporary analysis line">
          <p>Play both sides. These moves do not change your recorded game or its verification.</p>
          <MoveEntry key={`${displayFen}:${boardReset}`} fen={displayFen} disabled={false} onMove={tryLineMove} />
          {lineError && <p role="alert">{lineError}</p>}
          <div className={styles.trialMoves} aria-label="Analysis moves"><button className="btn" aria-current={line.cursor === 0 ? 'step' : undefined} onClick={() => navigateBoard(0)}>Line start</button>{line.moves.map((san, i) => <button className="btn" key={i} aria-current={line.cursor === i + 1 ? 'step' : undefined} onClick={() => navigateBoard(i + 1)}>{moveLabel(line.basePly + i)} {san}</button>)}</div>
          <div className={styles.controls}><button className="btn" onClick={() => { setLine(createAnalysisLine(line.startFen, line.basePly)); setLineError(''); setBoardReset(r => r + 1); }}>Reset line</button><button className="btn" disabled={!line.moves.length} onClick={() => download('analysis-line.pgn', exportAnalysis(line), 'application/x-chess-pgn')}>Download this line</button></div>
          <p className={styles.caption}>This line is temporary. Download it to keep a copy. Playing a different move after stepping back replaces only the rest of this trial line.</p>
        </section>}
        {lineError && !line && <p role="alert">{lineError}</p>}
        {!line && <label className={styles.note}>My notes · {ply ? `after ${moveLabel(ply - 1)}` : 'before the game'}<textarea className="field" rows={5} maxLength={20000} value={game.notes[String(ply)] ?? ''} placeholder="What was I thinking? What would I reconsider?" onChange={e => onChange({ ...game, notes: { ...game.notes, [String(ply)]: e.target.value }, updatedAt: Date.now() })} /></label>}
      </div>
      <div className={styles.notation}>
        <div className={styles.panel}><h3>Moves</h3><p className={styles.caption}>Click any move to replay it. ✓ = checked against your source.</p>
          <ol className={styles.moves} aria-label="Game notation">{Array.from({ length: Math.ceil(game.moves.length / 2) }, (_, row) => <li key={row}><span>{row + 1}.</span>{game.moves.slice(row * 2, row * 2 + 2).map((san, side) => { const i = row * 2 + side; return <button key={i} aria-label={`${moveLabel(i)} ${san}`} aria-current={ply === i + 1 ? 'step' : undefined} onClick={() => navigate(i + 1)}>{san}<small>{i < game.confirmedPlies ? '✓' : 'draft'}</small></button>; })}</li>)}</ol>
        </div>
        {line && <p className={styles.caption}>Return to the recorded game to edit or verify its notation. Clicking a recorded move also leaves your temporary line.</p>}
        <fieldset disabled={!!line} className={styles.transcription}>
        <PhotoSource game={game} onChange={onChange} onShowPosition={() => navigate(game.moves.length)} />
        <section className={styles.panel} aria-label="Correct or extend notation"><h3>Correct or extend notation</h3><p>Enter one move from your scoresheet. Stop if it is unclear.</p>
          <label>Move to edit<select className="field" value={index} onChange={e => { const next = Number(e.target.value); setEditAt(next); setMoveText(game.moves[next] ?? ''); navigate(next); setError(''); }}>{Array.from({ length: game.moves.length + 1 }, (_, i) => <option key={i} value={i}>{moveLabel(i)}{i < game.moves.length ? ` · ${game.moves[i]}` : ' · add next move'}</option>)}</select></label>
          <label>Move (SAN)<input className="field" value={moveText} autoComplete="off" spellCheck={false} placeholder="e.g. Nc3" onChange={e => setMoveText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') edit(); }} /></label>
          {index < game.moves.length - 1 && <p className={styles.caption}>Changing this move holds the later moves for review. The earlier prefix stays intact. Undo restores the original moves and notes.</p>}
          {error && <p role="alert">{error}</p>}
          <div className={styles.controls}><button className="btn" disabled={!moveText.trim()} onClick={edit}>Save move as provisional</button>{game.history.length > 0 && <button className="btn" onClick={() => { onChange(undoEdit(game)); navigate(ply); setError(''); setEditAt(-1); setWholeGame(false); }}>Undo notation edit</button>}</div>
          {game.heldContinuation.length > 0 && <details><summary>Earlier continuation held for review ({game.heldContinuation.length} moves)</summary><p>{game.heldContinuation.join(' ')}</p><p>These moves are preserved but not replayed. Re-enter them one at a time only after checking your source.</p><button className="btn" onClick={() => { if (window.confirm('Clear this old continuation from the review list? Only do this after checking your source. Undo can restore it.')) onChange(discardHeldContinuation(game)); }}>Clear reviewed old continuation</button></details>}
        </section>
        {!game.complete && <section className={styles.panel} aria-label="Source verification"><h3>Check against the scoresheet</h3>
          {game.confirmedPlies < game.moves.length ? <><p>Check <strong>{moveLabel(game.confirmedPlies)}: {game.moves[game.confirmedPlies]}</strong>. Confirm only if the scoresheet or your correction establishes it.</p>
            <button className="btn" onClick={() => navigate(game.confirmedPlies + 1)}>Show move needing verification</button>
            <button className="btn" disabled={ply !== game.confirmedPlies + 1} onClick={() => { const next = confirmMove(game); onChange(next); navigate(Math.min(next.confirmedPlies + 1, game.moves.length)); }}>I confirm {moveLabel(game.confirmedPlies)} matches my source</button>
          </> : <><p>The moves entered are source-confirmed. Keep this a draft if any moves are still missing.</p><label className={styles.checkbox}><input type="checkbox" checked={wholeGame} onChange={e => setWholeGame(e.target.checked)} />This is the entire game, and the actual result is correct.</label><button className="btn" disabled={!wholeGame || !game.moves.length || !!game.heldContinuation.length} onClick={() => { try { onChange(completeGame(game)); } catch (e) { setError((e as Error).message); } }}>Mark full game verified</button></>}
        </section>}
        </fieldset>
      </div>
    </div>
    <div className={styles.controls}><button className="btn" onClick={() => download(`game-${game.id}.json`, JSON.stringify(game, null, 2), 'application/json')}>Download private backup</button><button className="btn" onClick={() => download(`game-${game.id}.pgn`, exportPgn(game), 'application/x-chess-pgn')}>Download {game.complete ? 'verified' : 'draft'} PGN</button></div>
  </article>;
}
