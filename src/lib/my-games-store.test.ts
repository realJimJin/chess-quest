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
});
