// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { importGame, replay } from '@/lib/my-games';
import { listGames, openGameLink, saveGame } from '@/lib/my-games-store';
import MyGamesPage from './MyGames';

vi.mock('@/lib/my-games-store', () => ({ listGames: vi.fn(), openGameLink: vi.fn(), saveGame: vi.fn(), importOnce: vi.fn() }));
beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  window.history.replaceState(null, '', '#ply=6');
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

it('advances exactly one move without recreating the chessboard, including trial-line navigation', async () => {
  const game = importGame('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 *');
  const positions = replay(game.moves).positions;
  vi.mocked(listGames).mockResolvedValue([game]); vi.mocked(openGameLink).mockResolvedValue(null);
  render(<MyGamesPage />);
  const board = await screen.findByTestId('board');
  const expectPosition = (fen: string) => {
    expect(screen.getByTestId('board')).toBe(board);
    expect(board.getAttribute('data-fen')).toBe(fen);
  };
  expectPosition(positions[6]);
  fireEvent.click(screen.getByRole('button', { name: 'Next move' }));
  expectPosition(positions[7]);
  fireEvent.click(screen.getByRole('button', { name: 'Previous move' }));
  expectPosition(positions[6]);
  fireEvent.keyDown(window, { key: 'ArrowRight' }); expectPosition(positions[7]);
  fireEvent.click(screen.getByRole('button', { name: 'Try a line' }));
  fireEvent.change(screen.getByTestId('move-notation'), { target: { value: 'Nf6' } });
  fireEvent.click(screen.getByRole('button', { name: 'Play move' }));
  expectPosition(positions[8]);
  fireEvent.click(screen.getByRole('button', { name: 'Previous move' })); expectPosition(positions[7]);
  fireEvent.click(screen.getByRole('button', { name: 'Next move' })); expectPosition(positions[8]);
  fireEvent.click(screen.getByRole('button', { name: 'Return to recorded game' })); expectPosition(positions[7]);
  expect(saveGame).not.toHaveBeenCalled();
});
