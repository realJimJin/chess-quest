import 'fake-indexeddb/auto';
import { createStore, get, set } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import { importGame } from './my-games';
import { importOnce, listGames, saveGame } from './my-games-store';

describe('My Games persistence', () => {
  it('reopening an import preserves edited notes and never touches book storage', async () => {
    const bookStore = createStore('chessquest-private-books', 'books');
    const progress = { page: 27, completed: ['chapter-1'], practice: { test: { bookSolved: true } } };
    await set('progress:test', progress, bookStore);
    const game = importGame('1. d4 d5 2. c4 e6 *', '1-0');
    await importOnce(game);
    await saveGame({ ...game, notes: { '2': 'My thoughts' }, confirmedPlies: 2 });
    const reopened = await importOnce(game);
    expect(reopened.notes).toEqual({ '2': 'My thoughts' });
    expect(reopened.confirmedPlies).toBe(2);
    expect((await listGames()).find(g => g.id === game.id)).toEqual(reopened);
    expect(await get('progress:test', bookStore)).toEqual(progress);
  });
  it('applies a newer agreeing source review without replacing notes or orientation', async () => {
    const seed = importGame('1. d4 d5 *', '1-0');
    await importOnce(seed);
    await saveGame({ ...seed, notes: { '2': 'Keep this thought' }, orientation: 'white' });
    const update = { ...importGame('1. d4 d5 2. c4 e6 *', '1-0'), id: seed.id, sourceRevision: 1, confirmedPlies: 4, sourceNote: 'Checked against the source through move 2.' };
    const saved = await importOnce(update);
    expect(saved.moves).toEqual(['d4', 'd5', 'c4', 'e6']);
    expect(saved.notes).toEqual({ '2': 'Keep this thought' });
    expect(saved.orientation).toBe('white');
    expect(saved.confirmedPlies).toBe(4);
    expect(saved.complete).toBe(false);
    expect(await importOnce(seed)).toEqual(saved);
    expect(await importOnce(update)).toEqual(saved);
  });
  it('preserves a user continuation beyond the checked source prefix', async () => {
    const seed = importGame('1. d4 d5 2. c4 e6 3. Nc3 *');
    await saveGame({ ...seed, notes: { '5': 'My continuation' } });
    const incoming = { ...importGame('1. d4 d5 2. c4 e6 *'), id: seed.id, sourceRevision: 1, confirmedPlies: 4 };
    const saved = await importOnce(incoming);
    expect(saved.moves).toEqual(seed.moves);
    expect(saved.notes['5']).toBe('My continuation');
    expect(saved.confirmedPlies).toBe(4);
  });
  it('stops on a conflicting move and leaves the saved game byte-for-byte intact', async () => {
    const seed = importGame('1. d4 Nf6 *');
    await saveGame(seed);
    const incoming = { ...importGame('1. d4 d5 2. c4 e6 *'), id: seed.id, sourceRevision: 1, confirmedPlies: 4 };
    await expect(importOnce(incoming)).rejects.toThrow('1… Black');
    expect((await listGames()).find(g => g.id === seed.id)).toEqual(seed);
  });
});
