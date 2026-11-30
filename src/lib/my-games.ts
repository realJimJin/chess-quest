import { Chess } from 'chess.js';
import { splitPgn } from './openings/pgn';

export type GameResult = '*' | '1-0' | '0-1' | '1/2-1/2';
export interface GameRevision {
  moves: string[];
  notes: Record<string, string>;
  confirmedPlies: number;
  complete: boolean;
  heldContinuation: string[];
}
export interface MyGame extends GameRevision {
  schema: 'chessquest/my-game@1';
  id: string;
  headers: Record<string, string>;
  actualResult: GameResult;
  sourcePgn: string;
  sourceNote: string;
  orientation: 'black' | 'white';
  history: GameRevision[];
  updatedAt: number;
}

export const moveLabel = (index: number) => `${Math.floor(index / 2) + 1}${index % 2 ? '…' : '.'} ${index % 2 ? 'Black' : 'White'}`;

/** Legality and source verification are deliberately independent. */
export function replay(moves: string[]) {
  const chess = new Chess();
  const positions = [chess.fen()];
  const history = moves.map((san, i) => {
    if (san === '--' || san === 'Z0') throw new Error(`${moveLabel(i)}: null moves are not game moves.`);
    try {
      const move = chess.move(san, { strict: true });
      positions.push(chess.fen());
      return move;
    } catch { throw new Error(`${moveLabel(i)}: “${san}” is not a legal SAN move in this position.`); }
  });
  return { positions, history };
}

export function importGame(pgn: string, actualResult?: GameResult): MyGame {
  if (!pgn.trim() || pgn.length > 100_000) throw new Error('Paste one PGN game, up to 100 KB.');
  if (splitPgn(pgn).length !== 1) throw new Error('Import one game at a time.');
  const chess = new Chess();
  let problem = '';
  try { chess.loadPgn(pgn, { strict: true }); }
  catch (error) {
    // chess.js retains the legal prefix on an illegal move, but not on a syntax error.
    // Do not attempt to reconstruct an unreadable tail or skip the offending token.
    problem = error instanceof Error ? error.message : 'Unreadable PGN';
    if (!problem.startsWith('Invalid move in PGN:')) throw new Error(`PGN could not be read: ${problem}`);
  }
  const headers = chess.getHeaders();
  if (Object.keys(headers).some(k => k.toLowerCase() === 'fen') || headers.SetUp === '1' || (headers.Variant && headers.Variant !== 'Standard')) {
    throw new Error('My Games currently imports standard chess games from the starting position.');
  }
  const moves = chess.history();
  const compiled = replay(moves);
  const known = actualResult ?? headers.ActualResult ?? headers.Result ?? '*';
  if (!['*', '1-0', '0-1', '1/2-1/2'].includes(known)) throw new Error('Choose a valid game result.');
  return {
    schema: 'chessquest/my-game@1', id: crypto.randomUUID(), headers: { ...headers, Result: '*' },
    moves, notes: Object.fromEntries(chess.getComments().flatMap(({ fen, comment }) => {
      const ply = compiled.positions.indexOf(fen);
      return ply >= 0 ? [[String(ply), comment]] : [];
    })), confirmedPlies: 0, complete: false, heldContinuation: [], history: [],
    actualResult: known as GameResult, sourcePgn: pgn,
    sourceNote: problem ? `Import stopped at ${moveLabel(moves.length)}. ${problem}. Original PGN kept in the backup.` : 'Imported notation is provisional until checked against the scoresheet.',
    orientation: 'black', updatedAt: Date.now(),
  };
}

function revision(game: GameRevision): GameRevision {
  return { moves: [...game.moves], notes: { ...game.notes }, confirmedPlies: game.confirmedPlies, complete: game.complete, heldContinuation: [...game.heldContinuation] };
}

/** Replace just one move. Keep the earlier prefix; hold the old tail for manual review. */
export function editMove(game: MyGame, index: number, text: string): MyGame {
  if (!Number.isInteger(index) || index < 0 || index > game.moves.length) throw new Error('Choose an existing move or the next move.');
  const chess = new Chess(replay(game.moves.slice(0, index)).positions.at(-1)!);
  let san: string;
  try {
    const value = text.trim().replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
    if (!value || value === '--' || value === 'Z0') throw new Error();
    san = chess.move(value, { strict: true }).san;
  } catch { throw new Error(`${moveLabel(index)}: “${text}” is not legal here. Nothing was changed.`); }
  if (game.moves[index] === san) return game;
  return {
    ...game, moves: [...game.moves.slice(0, index), san],
    notes: Object.fromEntries(Object.entries(game.notes).filter(([ply]) => Number(ply) <= index)),
    confirmedPlies: Math.min(game.confirmedPlies, index), complete: false,
    heldContinuation: index < game.moves.length ? [...game.moves.slice(index + 1), ...game.heldContinuation] : game.heldContinuation[0] === san ? game.heldContinuation.slice(1) : game.heldContinuation,
    history: [...game.history.slice(-9), revision(game)], updatedAt: Date.now(),
  };
}

export function undoEdit(game: MyGame): MyGame {
  const last = game.history.at(-1);
  return last ? { ...game, ...revision(last), history: game.history.slice(0, -1), updatedAt: Date.now() } : game;
}

export function discardHeldContinuation(game: MyGame): MyGame {
  return { ...game, heldContinuation: [], complete: false, history: [...game.history.slice(-9), revision(game)], updatedAt: Date.now() };
}

export function confirmMove(game: MyGame): MyGame {
  if (game.confirmedPlies >= game.moves.length) return game;
  return { ...game, confirmedPlies: game.confirmedPlies + 1, updatedAt: Date.now() };
}

export function completeGame(game: MyGame): MyGame {
  if (!game.moves.length || game.confirmedPlies !== game.moves.length || game.heldContinuation.length) {
    throw new Error('Check every move against your scoresheet and resolve the held continuation first.');
  }
  return { ...game, complete: true, updatedAt: Date.now() };
}

export function exportPgn(game: MyGame): string {
  const chess = new Chess();
  for (const [key, value] of Object.entries(game.headers)) if (!['Result', 'FEN', 'SetUp'].includes(key)) chess.setHeader(key, value.replace(/["\\\r\n]/g, ' '));
  chess.setHeader('Result', game.complete ? game.actualResult : '*');
  chess.setHeader('ActualResult', game.actualResult);
  chess.setHeader('NotationStatus', game.complete ? 'Verified complete' : 'Draft - incomplete or unverified');
  if (game.notes['0']) chess.setComment(game.notes['0'].replace(/[{}]/g, ''));
  for (let i = 0; i < game.moves.length; i++) {
    chess.move(game.moves[i], { strict: true });
    if (game.notes[String(i + 1)]) chess.setComment(game.notes[String(i + 1)].replace(/[{}]/g, ''));
  }
  return chess.pgn();
}

export function validateGame(raw: unknown): MyGame {
  const g = raw as MyGame;
  if (!g || g.schema !== 'chessquest/my-game@1' || typeof g.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(g.id) ||
      !g.headers || typeof g.headers !== 'object' || Array.isArray(g.headers) || Object.keys(g.headers).length > 50 ||
      Object.entries(g.headers).some(([key, value]) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(key) || typeof value !== 'string' || value.length > 1000) ||
      !['*', '1-0', '0-1', '1/2-1/2'].includes(g.actualResult) || !['black', 'white'].includes(g.orientation) ||
      typeof g.sourcePgn !== 'string' || g.sourcePgn.length > 100_000 || typeof g.sourceNote !== 'string' || g.sourceNote.length > 2000 ||
      !Number.isFinite(g.updatedAt) || !Array.isArray(g.history) || g.history.length > 10) throw new Error('Invalid private game file.');
  for (const r of [g, ...g.history]) {
    if (!r || !Array.isArray(r.moves) || r.moves.length > 1000 || r.moves.some(m => typeof m !== 'string' || m.length > 20) ||
        !Number.isInteger(r.confirmedPlies) || r.confirmedPlies < 0 || r.confirmedPlies > r.moves.length || typeof r.complete !== 'boolean' ||
        !Array.isArray(r.heldContinuation) || r.heldContinuation.length > 1000 || r.heldContinuation.some(m => typeof m !== 'string' || m.length > 20) ||
        !r.notes || typeof r.notes !== 'object' || Array.isArray(r.notes) || Object.keys(r.notes).length > 1001 ||
        Object.entries(r.notes).some(([ply, note]) => !/^\d+$/.test(ply) || Number(ply) > r.moves.length || typeof note !== 'string' || note.length > 20000) ||
        (r.complete && (!r.moves.length || r.confirmedPlies !== r.moves.length || r.heldContinuation.length))) throw new Error('Invalid game moves, notes or verification status.');
    replay(r.moves);
  }
  return g;
}
