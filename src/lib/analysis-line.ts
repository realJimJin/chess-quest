import { Chess } from 'chess.js';
import type { MoveInput } from './puzzle';

/** Temporary analysis is deliberately separate from MyGame and its saved notes. */
export interface AnalysisLine { startFen: string; basePly: number; moves: string[]; cursor: number }
export function createAnalysisLine(startFen: string, basePly: number): AnalysisLine {
  new Chess(startFen);
  return { startFen, basePly, moves: [], cursor: 0 };
}
export function replayAnalysis(line: AnalysisLine) {
  const chess = new Chess(line.startFen), positions = [chess.fen()];
  const history = line.moves.map(san => {
    const move = chess.move(san, { strict: true }); positions.push(chess.fen()); return move;
  });
  return { positions, history };
}
export function playAnalysis(line: AnalysisLine, input: MoveInput): AnalysisLine {
  const { positions } = replayAnalysis(line);
  const chess = new Chess(positions[line.cursor]);
  const move = chess.move({ from: input.from, to: input.to, promotion: input.promotion });
  return { ...line, moves: [...line.moves.slice(0, line.cursor), move.san], cursor: line.cursor + 1 };
}
export function exportAnalysis(line: AnalysisLine) {
  const chess = new Chess(line.startFen);
  chess.setHeader('Event', 'Temporary analysis line');
  chess.setHeader('Result', '*');
  for (const san of line.moves) chess.move(san, { strict: true });
  return chess.pgn();
}
