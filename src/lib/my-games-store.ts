import { createStore, get, values, set, update } from 'idb-keyval';
import { mergeSourceUpdate, validateGame, type MyGame } from './my-games';

// A separate database: never read or mutate the book library or its progress.
const database = () => createStore('chessquest-my-games', 'games');
export const listGames = async () => (await values<MyGame>(database())).map(validateGame).sort((a, b) => b.updatedAt - a.updatedAt);
export const saveGame = (game: MyGame) => set(game.id, validateGame(game), database());
export async function importOnce(game: MyGame): Promise<MyGame> {
  validateGame(game);
  await update<MyGame>(game.id, existing => existing ? validateGame(mergeSourceUpdate(validateGame(existing), game)) : game, database());
  return validateGame(await get(game.id, database()));
}

/** Ciphertext is public; its random AES key stays in the URL fragment and browser. */
export async function openGameLink(hash: string): Promise<MyGame | null> {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const id = params.get('import'), keyText = params.get('key');
  if (!id && !keyText) return null;
  if (!id || !/^[a-f0-9-]{36}$/.test(id) || !keyText || !/^[A-Za-z0-9_-]{43}$/.test(keyText)) throw new Error('The private game link is incomplete. Open the full link again.');
  const response = await fetch(`/private-import/${id}/game.bin`, { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error('Could not open the private game delivery. Your saved games are unchanged.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 29 || bytes.length > 2_000_000) throw new Error('Invalid private game delivery.');
  const keyBytes = Uint8Array.from(atob(keyText.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
  let decrypted: ArrayBuffer;
  try { decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(`chessquest/my-game@1:${id}`) }, key, bytes.slice(12)); }
  catch { throw new Error('This key could not decrypt the game. Open the original private link again.'); }
  return importOnce(validateGame(JSON.parse(new TextDecoder().decode(decrypted))));
}
