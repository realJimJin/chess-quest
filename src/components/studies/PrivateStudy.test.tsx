// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PrivateStudy from './PrivateStudy';
import type { PrivateStudy as Study } from '@/lib/studies/private-study';

const storage = vi.hoisted(() => ({ loadStudyLink: vi.fn(), listPrivateStudies: vi.fn(), savePrivateStudy: vi.fn(), loadStudyProgress: vi.fn(), saveStudyProgress: vi.fn() }));
vi.mock('@/lib/studies/private-study-store', () => storage);
const sample: Study = {
  version: 1, id: 'ui-test', title: 'Private test', subtitle: 'Practice', checked: '2026-12-07', introduction: ['Learn, then practice.'],
  groups: [{ id: 'one', title: 'Opening', description: 'Choose a chapter.' }],
  chapters: [
    { id: 'a', group: 'one', title: 'First line', kind: 'Training', summary: 'Start with g6.', moves: ['e4', 'g6', 'd4', 'd6'], notes: { '2': 'Prepare Bg7.' }, sources: [], side: 'black', practiceStart: 0, practiceEnd: 4 },
    { id: 'b', group: 'one', title: 'Second line', kind: 'Training', summary: 'Play c5.', moves: ['e4', 'c5'], notes: {}, sources: [], side: 'black', practiceStart: 0, practiceEnd: 2 },
  ], briefings: [], schedule: [{ title: 'Day one', description: 'Learn the second line.', chapters: ['b'] }],
};
const fen = () => screen.getByTestId('board').getAttribute('data-fen');
beforeEach(() => {
  vi.clearAllMocks(); storage.loadStudyLink.mockResolvedValue(sample); storage.listPrivateStudies.mockResolvedValue([sample]);
  storage.savePrivateStudy.mockResolvedValue(undefined); storage.loadStudyProgress.mockResolvedValue({ recalled: [], notes: {} }); storage.saveStudyProgress.mockResolvedValue(undefined);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addListener: vi.fn(), removeListener: vi.fn() });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
async function open() { const view = render(<PrivateStudy />); await screen.findByRole('heading', { name: 'First line' }); await waitFor(() => expect(screen.getByRole('textbox', { name: 'Your note at the study position' }).hasAttribute('disabled')).toBe(false)); return view; }

it('keeps the real board mounted through navigation and supports temporary variations', async () => {
  const { container } = await open(); const board = container.querySelector('cg-board'), initial = fen();
  await userEvent.click(screen.getByRole('button', { name: 'Next →' })); const afterE4 = fen();
  expect(afterE4).not.toBe(initial); expect(container.querySelector('cg-board')).toBe(board);
  fireEvent.keyDown(window, { key: 'ArrowLeft' }); expect(fen()).toBe(initial);
  fireEvent.keyDown(window, { key: 'ArrowRight' }); expect(fen()).toBe(afterE4);
  await userEvent.type(screen.getByTestId('move-notation'), 'e5{Enter}'); expect(fen()).not.toBe(afterE4);
  expect(screen.getByText(/Your temporary line/)).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Return to study position' })); expect(fen()).toBe(afterE4);
  expect(container.querySelector('cg-board')).toBe(board);
});

it('resets wrong moves, hides answers, and credits only unaided recall', async () => {
  await open(); await userEvent.click(screen.getByRole('button', { name: 'Practice as Black' }));
  const position = fen(); expect(screen.queryByText('Start with g6.')).toBeNull();
  await userEvent.type(screen.getByTestId('move-notation'), 'e5{Enter}'); expect(fen()).toBe(position);
  expect(screen.getByRole('status').textContent).toContain('reset');
  await userEvent.type(screen.getByTestId('move-notation'), 'g6{Enter}');
  expect(screen.getByRole('status').textContent).toContain('after help');
  await userEvent.click(screen.getByRole('button', { name: 'Play opponent reply →' }));
  await userEvent.type(screen.getByTestId('move-notation'), 'd6{Enter}');
  await waitFor(() => expect(storage.saveStudyProgress).toHaveBeenLastCalledWith('ui-test', { recalled: ['a:3'], notes: {} }));
  await userEvent.click(screen.getByRole('button', { name: 'Finish practice' }));
  expect(screen.getByRole('heading', { name: 'Practice complete' })).toBeTruthy();
});

it('opens scheduled chapters, excludes hints from recall, and ignores arrow keys in notes', async () => {
  await open(); await userEvent.click(screen.getByRole('button', { name: 'Training plan' }));
  await userEvent.click(screen.getByRole('button', { name: 'Second line →' }));
  expect(screen.getByRole('heading', { name: 'Second line' })).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Practice as Black' }));
  await userEvent.click(screen.getByRole('button', { name: 'Hint arrow' }));
  await userEvent.type(screen.getByTestId('move-notation'), 'c5{Enter}');
  const current = fen(), note = screen.getByRole('textbox', { name: 'Your note at the study position' });
  await userEvent.type(note, 'My plan'); fireEvent.keyDown(note, { key: 'ArrowLeft' }); expect(fen()).toBe(current);
  await waitFor(() => expect(storage.saveStudyProgress).toHaveBeenLastCalledWith('ui-test', { recalled: [], notes: { 'b:2': 'My plan' } }));
});

it('never overwrites progress when loading existing progress fails', async () => {
  storage.loadStudyProgress.mockRejectedValue(new Error('unreadable'));
  render(<PrivateStudy />); await screen.findByText(/will not be overwritten/);
  await userEvent.click(screen.getByRole('button', { name: 'Practice as Black' }));
  await userEvent.type(screen.getByTestId('move-notation'), 'g6{Enter}');
  expect(storage.saveStudyProgress).not.toHaveBeenCalled();
});
