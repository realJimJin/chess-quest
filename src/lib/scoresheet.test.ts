import { describe, expect, it } from 'vitest';
import { correctReading, parsePhotoReading, readLegalPrefix, type SheetReading } from './scoresheet';
import { canContinuePhoto, continuePhotoGame, photoGame } from './scoresheet-game';
import { editMove, exportPgn, undoEdit, validateGame } from './my-games';
const cell = (text: string, status = 'clear') => ({ text, status });
const raw = () => ({ event: 'Club game', white: 'White', black: 'Black', round: '1', board: '2', result: '1-0', rows: [
  { number: 1, white: cell('e4'), black: cell('e5') }, { number: 2, white: cell('Nf3', 'uncertain'), black: cell('Nc6') },
  { number: 3, white: cell('Bb5'), black: cell('a6') },
] });
describe('photo transcription', () => {
  it('stops at an ambiguous but legal move and retains the full later reading', () => {
    const reading = parsePhotoReading(raw()), p = readLegalPrefix(reading);
    expect(p.moves).toEqual(['e4', 'e5']); expect(p.pending).toBe(2); expect(reading.cells).toHaveLength(6);
    expect(readLegalPrefix(correctReading(reading, 2, 'Nf3')).moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    expect(() => correctReading(reading, 2, 'Bh6')).toThrow('not legal');
  });
  it('preserves missing printed move numbers instead of shifting later moves', () => {
    const data = raw(); data.rows.splice(1, 1); const p = readLegalPrefix(parsePhotoReading(data));
    expect(p.moves).toEqual(['e4', 'e5']); expect(p.pending).toBe(2);
    data.rows.push(data.rows[0]); expect(() => parsePhotoReading(data)).toThrow('Move numbers');
  });
  it('rejects illegal clear readings and null moves rather than repairing them', () => {
    for (const text of ['Qh5', '--', 'Z0']) {
      const data = raw(); data.rows[0].white = cell(text);
      expect(readLegalPrefix(parsePhotoReading(data)).moves).toEqual([]);
    }
  });
  it('saves an incomplete draft with separate result and resumes without losing notes', () => {
    const original = photoGame(parsePhotoReading(raw()), 'photo-1'); original.notes['2'] = 'My own note';
    expect(original.confirmedPlies).toBe(0); expect(original.actualResult).toBe('1-0'); expect(original.complete).toBe(false);
    expect(exportPgn(original)).toContain('[Result "*"]'); expect(canContinuePhoto(original)).toBe(true);
    const next = validateGame(continuePhotoGame(original, 'Nf3'));
    expect(next.moves).toHaveLength(6); expect(next.notes['2']).toBe('My own note'); expect(next.confirmedPlies).toBe(0);
    const undo = undoEdit(next); expect(undo.moves).toEqual(original.moves); expect(undo.scoresheet).toEqual(original.scoresheet);
    expect(canContinuePhoto(editMove(original, 0, 'd4'))).toBe(false);
  });
  it('trims only unused trailing cells and does not silently accept malformed data', () => {
    const data = raw(); data.rows[2].black = cell('', 'blank'); expect(parsePhotoReading(data).cells).toHaveLength(5);
    data.rows[2].black = cell('', 'uncertain'); expect(parsePhotoReading(data).cells).toHaveLength(6);
    expect(() => parsePhotoReading({ ...data, result: 'White probably won' })).toThrow();
    expect(() => validateGame({ ...photoGame(parsePhotoReading(data), 'photo'), scoresheet: { reading: {} as SheetReading, photoId: 'photo' } })).toThrow();
  });
});
