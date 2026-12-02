import { Chess } from 'chess.js';
import { importGame, moveLabel, type MyGame } from './my-games';
import { correctReading, readLegalPrefix, type SheetReading } from './scoresheet';

function note(reading: SheetReading) {
  const p = readLegalPrefix(reading);
  return `Photo transcription is provisional. ${p.pending !== null ? `Stopped before ${moveLabel(p.pending)}: ${p.issue} Later readings are retained for correction.` : 'All readable moves are legal, but must still be checked against the photo.'} The actual result is separate from the draft notation.`;
}
export function photoGame(reading: SheetReading, photoId: string): MyGame {
  const p = readLegalPrefix(reading), chess = new Chess();
  for (const [key, value] of Object.entries({ Event: reading.event, White: reading.white, Black: reading.black, Round: reading.round, Board: reading.board })) {
    if (value) chess.setHeader(key, value.replace(/["\\\r\n]/g, ' '));
  }
  chess.setHeader('Result', '*'); for (const san of p.moves) chess.move(san);
  return { ...importGame(chess.pgn(), reading.result), scoresheet: { reading, photoId }, sourceNote: note(reading) };
}
export function canContinuePhoto(game: MyGame) {
  if (!game.scoresheet || game.complete) return false;
  const p = readLegalPrefix(game.scoresheet.reading);
  return p.pending !== null && game.moves.length === p.moves.length && game.moves.every((m, i) => m === p.moves[i]);
}
export function continuePhotoGame(game: MyGame, text: string): MyGame {
  if (!game.scoresheet || !canContinuePhoto(game)) throw new Error('The notation has changed. Use the game’s move editor to continue.');
  const reading = correctReading(game.scoresheet.reading, game.moves.length, text);
  const next = readLegalPrefix(reading);
  const { moves, notes, confirmedPlies, complete, heldContinuation, scoresheet } = game;
  return { ...game, moves: next.moves, scoresheet: { ...scoresheet!, reading }, sourceNote: note(reading), complete: false,
    history: [...game.history.slice(-9), { moves, notes, confirmedPlies, complete, heldContinuation, scoresheet }], updatedAt: Date.now() };
}
