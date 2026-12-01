import { Chess } from 'chess.js';
import { afterEach, expect, it, vi } from 'vitest';
import { readAnalysisInfo, startPositionAnalysis } from './game-analysis-engine';
class FakeWorker extends EventTarget {
  static instances: FakeWorker[] = [];
  messages: string[] = [];
  terminated = false;
  constructor() { super(); FakeWorker.instances.push(this); }
  postMessage(text: string) { this.messages.push(text); }
  terminate() { this.terminated = true; }
  emit(data: string) { this.dispatchEvent(new MessageEvent('message', { data })); }
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); FakeWorker.instances = []; });
it('converts side-to-move scores to White perspective and validates suggested moves', () => {
  const c = new Chess(); c.move('e4');
  const result = readAnalysisInfo(c.fen(), 'info depth 12 score cp 75 nodes 42 pv e7e5 g1f3 b8c6');
  expect(result?.whiteScore).toEqual({ cp: -75 });
  expect(result?.variation).toEqual(['1…e5', '2.Nf3', '2…Nc6']);
  expect(readAnalysisInfo(c.fen(), 'info depth 14 score mate -3 pv e7e5')?.whiteScore).toEqual({ mate: 3 });
  expect(readAnalysisInfo(c.fen(), 'info depth 12 score cp 10 pv e2e4')).toBeNull();
  expect(readAnalysisInfo(c.fen(), 'info depth 12 score cp 10 lowerbound pv e7e5')).toBeNull();
  expect(readAnalysisInfo(c.fen(), 'info depth 12 multipv 2 score cp 10 pv e7e5')).toBeNull();
});
it('waits for UCI readiness, then stops physically and ignores late messages when disabled', () => {
  vi.stubGlobal('Worker', FakeWorker); const update = vi.fn(), error = vi.fn();
  const stop = startPositionAnalysis(new Chess().fen(), update, error), w = FakeWorker.instances[0];
  expect(w.messages).toEqual(['uci']); w.emit('uciok'); expect(w.messages).toContain('isready');
  expect(w.messages.some(m => m.startsWith('go '))).toBe(false); w.emit('readyok');
  expect(w.messages).toContain('go depth 18 movetime 2000');
  w.emit('info depth 9 score cp 20 pv e2e4 e7e5'); expect(update).toHaveBeenCalledTimes(1);
  stop(); expect(w.terminated).toBe(true);
  w.emit('info depth 18 score cp 100 pv d2d4'); w.emit('bestmove d2d4');
  expect(update).toHaveBeenCalledTimes(1); expect(error).not.toHaveBeenCalled();
});
it('releases a completed worker and never invents a score when no evaluation arrived', () => {
  vi.stubGlobal('Worker', FakeWorker); const update = vi.fn(), error = vi.fn();
  startPositionAnalysis(new Chess().fen(), update, error); const w = FakeWorker.instances[0];
  w.emit('uciok'); w.emit('readyok'); w.emit('info depth 14 score cp 33 pv e2e4 e7e5'); w.emit('bestmove e2e4');
  expect(update.mock.calls.at(-1)?.[0]).toMatchObject({ complete: true, bestSan: 'e4', whiteScore: { cp: 33 } });
  expect(w.terminated).toBe(true);
  startPositionAnalysis(new Chess().fen(), update, error); const empty = FakeWorker.instances[1]; empty.emit('readyok'); empty.emit('bestmove e2e4');
  expect(error).toHaveBeenCalledOnce(); expect(empty.terminated).toBe(true);
});
it('terminates a worker that fails or never initializes', async () => {
  vi.useFakeTimers(); vi.stubGlobal('Worker', FakeWorker); const error = vi.fn();
  startPositionAnalysis(new Chess().fen(), vi.fn(), error);
  await vi.advanceTimersByTimeAsync(25_001);
  expect(error).toHaveBeenCalledOnce(); expect(FakeWorker.instances[0].terminated).toBe(true);
  startPositionAnalysis(new Chess().fen(), vi.fn(), error); FakeWorker.instances[1].dispatchEvent(new Event('error'));
  expect(error).toHaveBeenCalledTimes(2); expect(FakeWorker.instances[1].terminated).toBe(true);
});
