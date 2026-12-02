import { Chess } from 'chess.js';

export interface SheetCell { text: string; status: 'clear' | 'uncertain' | 'blank' }
export interface SheetReading {
  event: string; white: string; black: string; round: string; board: string;
  result: '*' | '1-0' | '0-1' | '1/2-1/2'; cells: SheetCell[];
}
export interface SavedScoresheet { reading: SheetReading; photoId: string }
export const MAX_PHOTO_BODY = 3_800_000;

function cell(value: unknown): SheetCell {
  const c = value as SheetCell;
  if (!c || typeof c.text !== 'string' || c.text.length > 30 || !['clear', 'uncertain', 'blank'].includes(c.status)) throw new Error('The photo reading contained an invalid move. Try a clearer photo.');
  return { text: c.text.trim(), status: c.status };
}
export function validateReading(value: unknown): SheetReading {
  const r = value as SheetReading;
  if (!r || !Array.isArray(r.cells) || r.cells.length > 400 || !['*', '1-0', '0-1', '1/2-1/2'].includes(r.result)) throw new Error('Invalid scoresheet reading.');
  const fields = ['event', 'white', 'black', 'round', 'board'] as const;
  for (const k of fields) if (typeof r[k] !== 'string' || r[k].length > 200) throw new Error('Invalid scoresheet details.');
  return { event: r.event, white: r.white, black: r.black, round: r.round, board: r.board, result: r.result, cells: r.cells.map(cell) };
}
/** Rows stay in their printed slots. A missing row is a gap, never permission to skip a move. */
export function parsePhotoReading(value: unknown): SheetReading {
  const r = value as SheetReading & { rows: { number: number; white: SheetCell; black: SheetCell }[] };
  if (!r || !Array.isArray(r.rows) || r.rows.length > 200) throw new Error('The photo could not be read as a scoresheet.');
  const cells: SheetCell[] = [], seen = new Set<number>();
  for (const row of r.rows) {
    if (!Number.isInteger(row.number) || row.number < 1 || row.number > 200 || seen.has(row.number)) throw new Error('Move numbers were unclear. Try a straighter photo.');
    seen.add(row.number);
    cells[(row.number - 1) * 2] = cell(row.white); cells[(row.number - 1) * 2 + 1] = cell(row.black);
  }
  for (let i = 0; i < cells.length; i++) cells[i] ??= { text: '', status: 'blank' };
  while (cells.length && cells.at(-1)!.status === 'blank' && !cells.at(-1)!.text) cells.pop();
  return validateReading({ ...r, cells });
}
export function readLegalPrefix(reading: SheetReading) {
  const chess = new Chess(), moves: string[] = [], positions = [chess.fen()];
  let issue = '';
  for (const c of reading.cells) {
    if (c.status !== 'clear' || !c.text) { issue = c.status === 'uncertain' ? 'The handwriting is unclear.' : 'This move is missing from the reading.'; break; }
    try {
      const san = c.text.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
      if (san === '--' || san === 'Z0') throw new Error();
      moves.push(chess.move(san, { strict: true }).san); positions.push(chess.fen());
    } catch { issue = `“${c.text}” is not a legal move in this position.`; break; }
  }
  return { moves, positions, issue, pending: moves.length < reading.cells.length ? moves.length : null };
}
export function correctReading(reading: SheetReading, ply: number, text: string): SheetReading {
  const prefix = readLegalPrefix(reading);
  if (ply !== prefix.pending) throw new Error('Correct the first unresolved move before continuing.');
  const chess = new Chess(prefix.positions.at(-1)!);
  let san: string;
  try {
    const input = text.trim().replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
    if (input === '--' || input === 'Z0') throw new Error();
    san = chess.move(input, { strict: true }).san;
  } catch { throw new Error('That move is not legal here. Check the photo and try again.'); }
  return { ...reading, cells: reading.cells.map((c, i) => i === ply ? { text: san, status: 'clear' } : c) };
}
