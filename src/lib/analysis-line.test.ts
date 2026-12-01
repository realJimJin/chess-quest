import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { createAnalysisLine, exportAnalysis, playAnalysis, replayAnalysis } from './analysis-line';

describe('temporary analysis', () => {
  it('branches from the selected position, plays both sides, and replaces only the trial tail', () => {
    const root = new Chess(); root.move('d4'); root.move('d5');
    const start = createAnalysisLine(root.fen(), 2);
    const white = playAnalysis(start, { from: 'g1', to: 'f3' });
    const both = playAnalysis(white, { from: 'g8', to: 'f6' });
    const branch = playAnalysis({ ...both, cursor: 1 }, { from: 'c7', to: 'c5' });
    expect(branch.moves).toEqual(['Nf3', 'c5']); expect(branch.cursor).toBe(2);
    expect(both.moves).toEqual(['Nf3', 'Nf6']); expect(start.moves).toEqual([]);
    expect(replayAnalysis(branch).positions[0]).toBe(root.fen());
    expect(() => playAnalysis(branch, { from: 'a7', to: 'a6' })).toThrow();
    expect(branch.moves).toEqual(['Nf3', 'c5']);
  });
  it('preserves en passant and castling rights from the replay position', () => {
    const ep = new Chess(); for (const m of ['e4', 'a6', 'e5', 'd5']) ep.move(m);
    const capture = playAnalysis(createAnalysisLine(ep.fen(), 4), { from: 'e5', to: 'd6' });
    const after = new Chess(replayAnalysis(capture).positions.at(-1)!);
    expect(after.get('d5')).toBeUndefined(); expect(after.get('d6')).toEqual({ type: 'p', color: 'w' });
    const castle = createAnalysisLine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 0);
    const white = playAnalysis(castle, { from: 'e1', to: 'g1' });
    const black = playAnalysis(white, { from: 'e8', to: 'c8' });
    expect(black.moves).toEqual(['O-O', 'O-O-O']);
    expect(new Chess(replayAnalysis(black).positions.at(-1)!).get('d8')).toEqual({ type: 'r', color: 'b' });
  });
  it('supports underpromotion and exports the line with its original starting FEN', () => {
    const line = playAnalysis(createAnalysisLine('7k/P7/8/8/8/8/8/4K3 w - - 0 42', 82), { from: 'a7', to: 'a8', promotion: 'n' });
    expect(line.moves).toEqual(['a8=N']);
    const pgn = exportAnalysis(line), imported = new Chess(); imported.loadPgn(pgn, { strict: true });
    expect(pgn).toContain('[SetUp "1"]'); expect(pgn).toContain('[Result "*"]');
    expect(imported.fen()).toBe(replayAnalysis(line).positions.at(-1));
  });
});
