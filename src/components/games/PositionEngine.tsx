'use client';

import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import { formatScore } from '@/lib/engine';
import { startPositionAnalysis, type PositionEvaluation } from '@/lib/game-analysis-engine';
import type { MoveInput } from '@/lib/puzzle';
import styles from './my-games.module.css';

export default function PositionEngine({ fen, onTryMove }: { fen: string; onTryMove: (move: MoveInput) => void }) {
  const [enabled, setEnabled] = useState(false);
  return <section className={styles.engine} aria-label="Position engine">
    <div className={styles.engineHeading}><span>Stockfish analysis</span><button className="btn" role="switch" aria-label="Engine analysis" aria-checked={enabled} onClick={() => setEnabled(!enabled)}>Engine {enabled ? 'on' : 'off'}</button></div>
    {enabled ? <Evaluation key={fen} fen={fen} onTryMove={onTryMove} /> : <p>Turn on to see an evaluation and suggested line for this position.</p>}
  </section>;
}

function Evaluation({ fen, onTryMove }: { fen: string; onTryMove: (move: MoveInput) => void }) {
  const [result, setResult] = useState<PositionEvaluation | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const chess = new Chess(fen);
  const terminal = chess.isCheckmate() ? `Checkmate · ${chess.turn() === 'w' ? 'Black' : 'White'} wins`
    : chess.isStalemate() ? 'Stalemate · draw' : chess.isInsufficientMaterial() ? 'Draw · insufficient material' : '';
  useEffect(() => {
    if (terminal) return;
    let active = true, stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      try { stop = startPositionAnalysis(fen, value => { if (active) setResult(value); }, message => { if (active) setError(message); }); }
      catch { if (active) setError('The engine could not start. You can keep moving pieces or retry.'); }
    }, 180);
    return () => { active = false; clearTimeout(timer); stop?.(); };
  }, [fen, retry, terminal]);
  return <div data-testid="engine-evaluation" data-fen={fen}>
    {terminal ? <p>{terminal}</p> : error ? <><p role="alert">{error}</p><button className="btn" onClick={() => { setError(''); setResult(null); setRetry(r => r + 1); }}>Retry engine</button></>
      : result ? <>
        <p><strong>{formatScore(result.whiteScore)}</strong> · White’s evaluation · depth {result.depth}{result.complete ? '' : ' · analyzing…'}</p>
        <p>Suggested move: <strong>{result.bestSan}</strong></p><p className={styles.engineLine}>{result.variation.join(' ')}</p>
        <button className="btn" onClick={() => onTryMove(result.best)}>Try suggested move</button>
        <p className={styles.caption}>Positive favors White; negative favors Black. Suggestions are analysis, not recorded moves.</p>
      </> : <p role="status">Analyzing this position…</p>}
  </div>;
}
