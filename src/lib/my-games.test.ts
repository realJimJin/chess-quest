import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { completeGame, confirmMove, discardHeldContinuation, editMove, exportPgn, importGame, replay, undoEdit, validateGame } from './my-games';

const pgn = '[Event "Test game"]\n[White "White"]\n[Black "Black"]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *';

describe('private game transcription', () => {
  it('never confuses legal notation, actual result and source confirmation', () => {
    const game = importGame(pgn, '1-0');
    expect(game.moves).toHaveLength(6);
    expect(game.confirmedPlies).toBe(0);
    expect(game.complete).toBe(false);
    expect(game.actualResult).toBe('1-0');
    expect(game.orientation).toBe('black');
    const exported = exportPgn(game);
    expect(exported).toContain('[Result "*"]');
    expect(exported).toContain('[ActualResult "1-0"]');
    expect(exported.trim()).toMatch(/\*$/);
    const chess = new Chess(); chess.loadPgn(exported, { strict: true });
    expect(chess.history()).toEqual(game.moves);
  });
  it('retains the legal prefix at an illegal move without skipping it', () => {
    const game = importGame('1. e4 e5 2. Bh6 Nc6 *');
    expect(game.moves).toEqual(['e4', 'e5']);
    expect(game.sourceNote).toContain('2. White');
    expect(game.sourcePgn).toContain('Bh6 Nc6');
    expect(game.confirmedPlies).toBe(0);
  });
  it('rejects unreadable PGN instead of guessing a line', () => {
    expect(() => importGame('1. e4 [unreadable] e5 *')).toThrow();
    expect(() => importGame('[Event "A"]\n1. e4 *\n[Event "B"]\n1. d4 *')).toThrow('one game');
  });
  it('rejects non-game null moves and unsupported starting positions', () => {
    expect(() => replay(['e4', '--'])).toThrow('null moves');
    expect(() => importGame('[SetUp "1"]\n[FEN "8/8/8/8/8/4k3/8/4K3 w - - 0 1"]\n1. Kd1 *')).toThrow('starting position');
  });
  it('changes one move, preserves the prefix and archives the continuation and notes', () => {
    const original = { ...importGame(pgn), confirmedPlies: 6, complete: true, notes: { '0': 'Plan', '2': 'Opening', '4': 'Old position' } };
    const changed = editMove(original, 2, 'Bc4');
    expect(changed.moves).toEqual(['e4', 'e5', 'Bc4']);
    expect(changed.heldContinuation).toEqual(['Nc6', 'Bb5', 'a6']);
    expect(changed.notes).toEqual({ '0': 'Plan', '2': 'Opening' });
    expect(changed.confirmedPlies).toBe(2);
    expect(changed.complete).toBe(false);
    expect(undoEdit(changed)).toMatchObject({ moves: original.moves, notes: original.notes, confirmedPlies: 6, complete: true });
  });
  it('refuses an illegal edit at the exact side and keeps the original intact', () => {
    const game = importGame(pgn);
    expect(() => editMove(game, 3, 'Nf3')).toThrow('2… Black');
    expect(game.moves).toHaveLength(6);
  });
  it('does not confirm an appended move merely because it is legal', () => {
    const game = { ...importGame(pgn), confirmedPlies: 6 };
    const next = editMove(game, 6, 'Ba4');
    expect(next.moves).toHaveLength(7);
    expect(next.confirmedPlies).toBe(6);
    expect(next.complete).toBe(false);
  });
  it('normalizes a handwritten zero in castling only after a legal move is entered', () => {
    const game = importGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 *');
    expect(editMove(game, 6, '0-0').moves.at(-1)).toBe('O-O');
    expect(editMove(game, 6, '0-0').confirmedPlies).toBe(0);
  });
  it('requires separate source checks and explicit completion before using the actual result', () => {
    let game = importGame(pgn, '0-1');
    expect(() => completeGame(game)).toThrow('every move');
    for (let i = 0; i < game.moves.length; i++) game = confirmMove(game);
    expect(game.complete).toBe(false);
    expect(exportPgn(game)).toContain('[Result "*"]');
    expect(exportPgn(completeGame(game))).toContain('[Result "0-1"]');
  });
  it('does not allow malformed backup data or false completed status', () => {
    const game = importGame(pgn);
    expect(() => validateGame({ ...game, complete: true })).toThrow();
    expect(() => validateGame({ ...game, confirmedPlies: 100 })).toThrow();
    expect(() => validateGame({ ...game, moves: ['e5'] })).toThrow('1. White');
    expect(() => validateGame({ ...game, notes: { '9999': 'Wrong position' } })).toThrow();
    expect(() => validateGame({ ...game, history: [{ ...game, moves: ['e5'] }] })).toThrow();
  });
  it('exports position notes with safe PGN comment delimiters', () => {
    const game = { ...importGame(pgn), notes: { '0': 'Before', '2': 'Think {carefully}' } };
    const chess = new Chess(); chess.loadPgn(exportPgn(game));
    expect(chess.getComments().map(c => c.comment)).toEqual(['Before', 'Think carefully']);
    const reimported = importGame(exportPgn({ ...game, actualResult: '1-0' }));
    expect(reimported.notes).toEqual({ '0': 'Before', '2': 'Think carefully' });
    expect(reimported.actualResult).toBe('1-0');
    expect(reimported.confirmedPlies).toBe(0);
  });
  it('lets a user clear an incorrect old continuation without losing undo', () => {
    const changed = editMove(importGame(pgn), 2, 'Bc4');
    const cleared = discardHeldContinuation(changed);
    expect(cleared.heldContinuation).toEqual([]);
    expect(cleared.moves).toEqual(changed.moves);
    expect(cleared.sourcePgn).toEqual(pgn);
    expect(cleared.confirmedPlies).toBe(0);
    expect(undoEdit(cleared).heldContinuation).toEqual(changed.heldContinuation);
  });
});
