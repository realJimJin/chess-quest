import { expect, it } from 'vitest';
import { randomBytes, createCipheriv } from 'node:crypto';
import { Chess } from 'chess.js';
import { compilePrivateChapter, decryptPrivateStudy, parsePrivateStudyLink, questionsFor, studyPgn, validatePrivateStudy, type PrivateStudy } from './private-study';

export const fixture = (): PrivateStudy => ({
  version: 1, id: 'test-study', title: 'Test study', subtitle: 'Opening practice', checked: '2026-12-07',
  introduction: ['Learn the moves, then recall them.'],
  groups: [{ id: 'opening', title: 'Opening', description: 'Learn and practice.' }],
  chapters: [{ id: 'line', group: 'opening', title: 'A short line', kind: 'Training line', summary: 'Make space for your bishop.', moves: ['e4', 'g6', 'd4', 'd6'], notes: { '2': 'The bishop can develop to g7.' }, sources: [{ title: 'Source', url: 'https://example.com/game' }], side: 'black', practiceStart: 0, practiceEnd: 4 }],
  briefings: [], schedule: [{ title: 'Day one', description: 'Learn, then practice.', chapters: ['line'] }],
});

it('validates every SAN move against its current position and rejects broken plans', () => {
  const s = fixture(); expect(validatePrivateStudy(s)).toEqual(s);
  expect(questionsFor(s.chapters[0])).toEqual([1, 3]);
  expect(compilePrivateChapter(s.chapters[0]).positions).toHaveLength(5);
  s.chapters[0].moves[3] = 'g6'; expect(() => validatePrivateStudy(s)).toThrow();
  s.chapters[0].moves[3] = 'd6'; s.schedule[0].chapters = ['missing']; expect(() => validatePrivateStudy(s)).toThrow();
  s.schedule[0].chapters = ['line']; s.chapters[0].practiceEnd = 9; expect(() => validatePrivateStudy(s)).toThrow();
  s.chapters[0].practiceEnd = 4; s.chapters[0].sources[0].url = 'javascript:alert(1)'; expect(() => validatePrivateStudy(s)).toThrow();
});

it('requires a complete fragment and authenticates both the encrypted payload and delivery ID', async () => {
  const id = '11111111-2222-3333-4444-555555555555', key = randomBytes(32), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`chessquest/private-study@1:${id}`));
  const body = Buffer.concat([cipher.update(JSON.stringify(fixture())), cipher.final()]);
  const bytes = new Uint8Array(Buffer.concat([iv, body, cipher.getAuthTag()]));
  const keyText = key.toString('base64url');
  expect(parsePrivateStudyLink(`#import=${id}&key=${keyText}`)).toEqual({ id, key: keyText });
  expect(parsePrivateStudyLink('')).toBeNull();
  expect(() => parsePrivateStudyLink(`#import=${id}`)).toThrow(/complete/);
  expect(await decryptPrivateStudy(id, keyText, bytes)).toEqual(fixture());
  await expect(decryptPrivateStudy('different-id', keyText, bytes)).rejects.toThrow(/unlocked/);
  await expect(decryptPrivateStudy(id, randomBytes(32).toString('base64url'), bytes)).rejects.toThrow(/unlocked/);
  bytes[20] ^= 1;
  await expect(decryptPrivateStudy(id, keyText, bytes)).rejects.toThrow(/unlocked/);
});

it('exports replayable PGN while keeping incomplete excerpts separate from actual results', () => {
  const s = fixture();
  s.chapters[0].game = { white: 'White player', black: 'Black player', event: 'Example event', date: '2026.12.??', result: '*' };
  const chess = new Chess(); chess.loadPgn(studyPgn(s));
  expect(chess.history()).toEqual(s.chapters[0].moves);
  expect(chess.getHeaders()).toMatchObject({ White: 'White player', Black: 'Black player', Result: '*', Event: 'Example event' });
  expect(chess.getComments().some(c => c.comment.includes('bishop'))).toBe(true);
});
