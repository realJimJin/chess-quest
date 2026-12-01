import { Chess } from 'chess.js';
import type { Score } from './engine';
import type { MoveInput } from './puzzle';

export interface PositionEvaluation {
  fen: string; depth: number; whiteScore: Score;
  best: MoveInput; bestSan: string; variation: string[]; complete: boolean;
}
const uciMove = (text: string): MoveInput | null => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(text)
  ? { from: text.slice(0, 2), to: text.slice(2, 4), ...(text[4] ? { promotion: text[4] } : {}) } : null;

export function readAnalysisInfo(fen: string, text: string): PositionEvaluation | null {
  if (!text.startsWith('info ') || / (upper|lower)bound/.test(text) || / multipv (?!1\b)\d+/.test(text)) return null;
  const score = text.match(/\bscore (cp|mate) (-?\d+)/), depth = text.match(/\bdepth (\d+)/), pv = text.match(/\bpv (.+)/);
  if (!score || !depth || !pv) return null;
  const chess = new Chess(fen), sign = chess.turn() === 'w' ? 1 : -1;
  const moves = pv[1].trim().split(/\s+/), best = uciMove(moves[0]);
  if (!best) return null;
  const variation: string[] = [];
  let bestSan = '';
  for (const uci of moves.slice(0, 12)) {
    const input = uciMove(uci); if (!input) break;
    try {
      const label = `${chess.moveNumber()}${chess.turn() === 'w' ? '.' : '…'}`;
      const move = chess.move(input);
      if (!bestSan) bestSan = move.san;
      variation.push(`${label}${move.san}`);
    } catch { break; }
  }
  if (!bestSan) return null;
  return { fen, depth: Number(depth[1]), whiteScore: score[1] === 'cp' ? { cp: Number(score[2]) * sign } : { mate: Number(score[2]) * sign }, best, bestSan, variation, complete: false };
}

/** Own worker per search: switching off or changing position terminates all work.
 * Reuses the existing Stockfish asset without interrupting the book engine. */
export function startPositionAnalysis(fen: string, onUpdate: (result: PositionEvaluation) => void, onError: (message: string) => void): () => void {
  const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
  let closed = false, started = false, last: PositionEvaluation | null = null;
  const stop = () => {
    if (closed) return;
    closed = true; clearTimeout(timer);
    worker.removeEventListener('message', message); worker.removeEventListener('error', error);
    worker.terminate();
  };
  const fail = () => { if (!closed) { stop(); onError('The engine could not finish. You can keep moving pieces or retry.'); } };
  const timer = setTimeout(fail, 25_000);
  const error = () => fail();
  const message = (event: MessageEvent) => {
    if (closed) return;
    const text = String(event.data).trim();
    if (text === 'uciok') {
      worker.postMessage('setoption name Threads value 1');
      worker.postMessage('setoption name Hash value 16');
      worker.postMessage('isready');
    } else if (text === 'readyok' && !started) {
      started = true; worker.postMessage(`position fen ${fen}`); worker.postMessage('go depth 18 movetime 2000');
    } else if (text.startsWith('info ') && started) {
      const parsed = readAnalysisInfo(fen, text);
      if (parsed) { last = parsed; onUpdate(parsed); }
    } else if (text.startsWith('bestmove ') && started) {
      const best = uciMove(text.split(/\s+/)[1]);
      if (!last || !best) { fail(); return; }
      try {
        const san = new Chess(fen).move(best).san;
        const result = { ...last, best, bestSan: san, complete: true };
        if (san !== last.bestSan) result.variation = [san];
        stop(); onUpdate(result);
      } catch { fail(); }
    }
  };
  worker.addEventListener('message', message); worker.addEventListener('error', error);
  worker.postMessage('uci');
  return stop;
}
