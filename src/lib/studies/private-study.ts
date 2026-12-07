import { Chess } from 'chess.js';

export interface StudySource { title: string; url: string }
export interface PrivateChapter {
  id: string; group: string; title: string; kind: string; summary: string;
  moves: string[]; notes: Record<string, string>; sources: StudySource[];
  game?: { white: string; black: string; result: string; event: string; date: string };
  side: 'white' | 'black'; practiceStart: number; practiceEnd: number;
}
export interface PrivateStudy {
  version: 1; id: string; title: string; subtitle: string; checked: string;
  introduction: string[];
  groups: { id: string; title: string; description: string }[];
  chapters: PrivateChapter[];
  briefings: { title: string; paragraphs: string[]; sources: StudySource[] }[];
  schedule: { title: string; description: string; chapters: string[] }[];
}
export function compilePrivateChapter(chapter: PrivateChapter) {
  const chess = new Chess();
  const positions = [chess.fen()];
  const moves = chapter.moves.map(san => { const move = chess.move(san, { strict: true }); positions.push(chess.fen()); return move; });
  return { positions, moves };
}
export function questionsFor(chapter: PrivateChapter) {
  return chapter.moves.map((_, i) => i).filter(i => i >= chapter.practiceStart && i < chapter.practiceEnd && i % 2 === (chapter.side === 'white' ? 0 : 1));
}
function text(v: unknown, max = 16000): v is string { return typeof v === 'string' && v.length > 0 && v.length <= max; }
function sources(v: unknown): v is StudySource[] {
  return Array.isArray(v) && v.length <= 30 && v.every(s => s && text(s.title, 500) && text(s.url, 2000) && /^https:\/\//.test(s.url));
}
export function validatePrivateStudy(value: unknown): PrivateStudy {
  const s = value as PrivateStudy;
  const fail = () => { throw new Error('This study file is invalid. Your saved studies are unchanged.'); };
  if (!s || s.version !== 1 || !text(s.id, 100) || !text(s.title, 300) || !text(s.subtitle, 1000) || !text(s.checked, 100)) return fail();
  if (!Array.isArray(s.introduction) || s.introduction.length > 30 || !s.introduction.every(p => text(p))) return fail();
  if (!Array.isArray(s.groups) || !s.groups.length || s.groups.length > 50 || !s.groups.every(g => text(g.id, 100) && text(g.title, 300) && text(g.description))) return fail();
  if (new Set(s.groups.map(g => g.id)).size !== s.groups.length) return fail();
  if (!Array.isArray(s.chapters) || !s.chapters.length || s.chapters.length > 200) return fail();
  const ids = new Set<string>();
  for (const c of s.chapters) {
    if (!c || !text(c.id, 100) || ids.has(c.id) || !s.groups.some(g => g.id === c.group) || !text(c.title, 300) || !text(c.kind, 300) || !text(c.summary)) return fail();
    ids.add(c.id);
    if (c.game && (!['1-0', '0-1', '1/2-1/2', '*'].includes(c.game.result) || ![c.game.white, c.game.black, c.game.event, c.game.date].every(v => text(v, 1000)))) return fail();
    if (!Array.isArray(c.moves) || !c.moves.length || c.moves.length > 600 || !c.moves.every(m => text(m, 15)) || !['white', 'black'].includes(c.side) || !sources(c.sources)) return fail();
    if (!Number.isInteger(c.practiceStart) || !Number.isInteger(c.practiceEnd) || c.practiceStart < 0 || c.practiceEnd < c.practiceStart || c.practiceEnd > c.moves.length) return fail();
    if (!c.notes || typeof c.notes !== 'object' || Array.isArray(c.notes) || !Object.entries(c.notes).every(([k, v]) => /^\d+$/.test(k) && Number(k) <= c.moves.length && text(v))) return fail();
    try { compilePrivateChapter(c); } catch { return fail(); }
  }
  if (!Array.isArray(s.briefings) || s.briefings.length > 50 || !s.briefings.every(b => text(b.title, 300) && Array.isArray(b.paragraphs) && b.paragraphs.length <= 30 && b.paragraphs.every(p => text(p)) && sources(b.sources))) return fail();
  if (!Array.isArray(s.schedule) || s.schedule.length > 30 || !s.schedule.every(d => text(d.title, 300) && text(d.description) && Array.isArray(d.chapters) && d.chapters.every(id => ids.has(id)))) return fail();
  return s;
}
export function parsePrivateStudyLink(hash: string) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const id = p.get('import'), key = p.get('key');
  if (!id && !key) return null;
  if (!id || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id) || !key || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error('Open the complete private study link, including its unlock key.');
  return { id, key };
}
export async function decryptPrivateStudy(id: string, keyText: string, bytes: Uint8Array): Promise<PrivateStudy> {
  if (bytes.length < 29 || bytes.length > 4_000_000) throw new Error('Invalid study delivery.');
  const keyBytes = Uint8Array.from(atob(keyText.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  let plain: ArrayBuffer;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(`chessquest/private-study@1:${id}`) }, key, bytes.slice(12)); }
  catch { throw new Error('The study could not be unlocked. Open your original private link again.'); }
  return validatePrivateStudy(JSON.parse(new TextDecoder().decode(plain)));
}
export function studyPgn(study: PrivateStudy): string {
  return study.chapters.map(chapter => {
    const c = new Chess();
    c.header('Event', chapter.game?.event ?? study.title, 'White', chapter.game?.white ?? (chapter.side === 'white' ? 'Training side' : 'Opponent / model'), 'Black', chapter.game?.black ?? (chapter.side === 'black' ? 'Training side' : 'Opponent / model'), 'Result', chapter.game?.result ?? '*', 'Date', chapter.game?.date ?? '????.??.??', 'StudyChapter', chapter.title);
    c.setComment(chapter.kind + '. ' + chapter.summary);
    chapter.moves.forEach((san, i) => { c.move(san); if (chapter.notes[String(i + 1)]) c.setComment(chapter.notes[String(i + 1)]); });
    return c.pgn();
  }).join('\n\n');
}
