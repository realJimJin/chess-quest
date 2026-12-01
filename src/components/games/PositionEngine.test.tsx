// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Chess } from 'chess.js';
import { afterEach, expect, it, vi } from 'vitest';
import { startPositionAnalysis, type PositionEvaluation } from '@/lib/game-analysis-engine';
import PositionEngine from './PositionEngine';
vi.mock('@/lib/game-analysis-engine', () => ({ startPositionAnalysis: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('starts off, analyzes the current position only after opt-in and cancels on change/off', async () => {
  const stop = vi.fn(); vi.mocked(startPositionAnalysis).mockReturnValue(stop);
  const fen = new Chess().fen(), play = vi.fn(); const view = render(<PositionEngine fen={fen} onTryMove={play} />);
  expect(startPositionAnalysis).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('switch', { name: 'Engine analysis' }));
  await waitFor(() => expect(startPositionAnalysis).toHaveBeenCalledOnce());
  const oldReply = vi.mocked(startPositionAnalysis).mock.calls[0][1];
  const c = new Chess(); c.move('d4'); view.rerender(<PositionEngine fen={c.fen()} onTryMove={play} />);
  expect(stop).toHaveBeenCalledOnce();
  await waitFor(() => expect(startPositionAnalysis).toHaveBeenCalledTimes(2));
  oldReply({ fen, depth: 12, whiteScore: { cp: 999 }, best: { from: 'e2', to: 'e4' }, bestSan: 'e4', variation: ['1.e4'], complete: true });
  expect(screen.queryByText('+10.0')).toBeNull();
  fireEvent.click(screen.getByRole('switch', { name: 'Engine analysis' }));
  expect(stop).toHaveBeenCalledTimes(2); expect(screen.queryByTestId('engine-evaluation')).toBeNull(); expect(play).not.toHaveBeenCalled();
});
it('only plays a suggestion when explicitly clicked and handles terminal positions without a worker', async () => {
  vi.mocked(startPositionAnalysis).mockReturnValue(vi.fn()); const play = vi.fn(), fen = new Chess().fen();
  const view = render(<PositionEngine fen={fen} onTryMove={play} />);
  fireEvent.click(screen.getByRole('switch', { name: 'Engine analysis' }));
  await waitFor(() => expect(startPositionAnalysis).toHaveBeenCalledOnce());
  const result: PositionEvaluation = { fen, depth: 12, whiteScore: { cp: 20 }, best: { from: 'e2', to: 'e4' }, bestSan: 'e4', variation: ['1.e4'], complete: true };
  const callback = vi.mocked(startPositionAnalysis).mock.calls[0][1];
  // A callback from the worker should update the display, not move a piece.
  await import('@testing-library/react').then(({ act }) => act(() => callback(result)));
  expect(play).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: 'Try suggested move' })); expect(play).toHaveBeenCalledWith(result.best);
  view.rerender(<PositionEngine fen="7k/6Q1/6K1/8/8/8/8/8 b - - 0 1" onTryMove={play} />);
  expect(screen.getByText('Checkmate · White wins')).toBeTruthy();
  expect(startPositionAnalysis).toHaveBeenCalledOnce();
});
