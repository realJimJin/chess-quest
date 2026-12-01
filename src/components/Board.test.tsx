// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Api } from 'chessground/api';
import Board from './Board';

const boards = vi.hoisted(() => [] as Api[]);
vi.mock('chessground', async original => {
  const real = await original<typeof import('chessground')>();
  return { ...real, Chessground: (...args: Parameters<typeof real.Chessground>) => {
    const board = real.Chessground(...args); boards.push(board); return board;
  } };
});
beforeEach(() => {
  boards.length = 0;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('cancels an unfinished promotion on navigation/reset while preserving the board and allowing a fresh promotion', () => {
  const fen = '7k/P7/8/8/8/8/8/7K w - - 0 1', onMove = vi.fn();
  const view = render(<Board fen={fen} orientation="black" interactive onMove={onMove} resetKey={0} />);
  const board = screen.getByTestId('board'), api = boards[0];
  expect(api.state.pieces.size).toBe(3);
  const promote = () => act(() => {
    api.move('a7', 'a8'); api.state.movable.events.after?.('a7', 'a8', { premove: false });
  });
  promote(); expect(screen.queryByRole('dialog')).not.toBeNull();
  view.rerender(<Board fen={fen} orientation="black" interactive onMove={onMove} resetKey={1} />);
  expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.getByTestId('board')).toBe(board);
  expect(api.getFen()).toBe(fen.split(' ')[0]); expect(onMove).not.toHaveBeenCalled();
  promote();
  const earlier = '7k/8/P7/8/8/8/8/7K w - - 0 1';
  view.rerender(<Board fen={earlier} orientation="black" interactive onMove={onMove} resetKey={1} />);
  view.rerender(<Board fen={fen} orientation="black" interactive onMove={onMove} resetKey={1} />);
  expect(screen.queryByRole('dialog')).toBeNull(); expect(boards).toHaveLength(1);
  promote(); vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 500);
  fireEvent.click(screen.getByTestId('promo-n'));
  expect(onMove).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: 'n' });
});
