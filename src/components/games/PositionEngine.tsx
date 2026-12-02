'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { formatScore, type Score } from '@/lib/engine';
import { startPositionAnalysis, type PositionEvaluation } from '@/lib/game-analysis-engine';
import type { MoveInput } from '@/lib/puzzle';
import styles from './my-games.module.css';

export function whiteShare(score: Score) {
  if ('mate' in score && score.mate !== undefined) return score.mate > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-Math.max(-1500, Math.min(1500, score.cp ?? 0)) / 180));
}

export default function PositionEngine({ fen, onTryMove, orientation = 'black', children, controls }: {
  fen: string; onTryMove: (move: MoveInput) => void; orientation?: 'white' | 'black'; children?: ReactNode; controls?: ReactNode;
}) {
  const [enabled, setEnabled] = useState(false);
  const [answer, setAnswer] = useState<{ fen: string; result?: PositionEvaluation; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const chess = new Chess(fen);
  const terminal = chess.isCheckmate() ? `Checkmate · ${chess.turn() === 'w' ? 'Black' : 'White'} wins`
    : chess.isStalemate() ? 'Stalemate · draw' : chess.isInsufficientMaterial() ? 'Draw · insufficient material' : '';
  const current = answer?.fen === fen ? answer : null;
  const result = enabled ? current?.result : undefined;
  const error = enabled ? current?.error : undefined;
  const score: Score | undefined = terminal ? (chess.isCheckmate() ? { mate: chess.turn() === 'w' ? -1 : 1 } : { cp: 0 }) : result?.whiteScore;
  const label = terminal ? (chess.isCheckmate() ? (chess.turn() === 'w' ? '0–1' : '1–0') : '½–½') : score ? formatScore(score) : error ? '!' : '…';
  useEffect(() => {
    if (!enabled || terminal) return;
    let active = true, stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      try { stop = startPositionAnalysis(fen, value => { if (active) setAnswer({ fen, result: value }); }, message => { if (active) setAnswer({ fen, error: message }); }); }
      catch { if (active) setAnswer({ fen, error: 'The engine could not start. You can keep moving pieces or retry.' }); }
    }, 180);
    return () => { active = false; clearTimeout(timer); stop?.(); };
  }, [fen, retry, terminal, enabled]);
  return <section aria-label="Position engine">
    <div className={styles.engineToolbar}>
      <span>{enabled ? <><strong>{label}</strong> <span className={styles.caption}>{terminal || (error ? 'Engine unavailable' : result ? `White’s evaluation · depth ${result.depth}` : 'Analyzing…')}</span></> : 'Stockfish analysis'}</span>
      <button className="btn" role="switch" aria-label="Engine analysis" aria-checked={enabled} onClick={() => { setEnabled(!enabled); setAnswer(null); }}>Engine {enabled ? 'on' : 'off'}</button>
    </div>
    <div className={styles.evaluatedBoard} data-engine={enabled}>
      {enabled && <div className={styles.evalBar} data-testid="evaluation-bar" data-orientation={orientation} role="img" aria-label={score ? `${terminal || `White’s evaluation ${label}`}. White area shows White’s advantage.` : error ? 'Evaluation unavailable' : 'Evaluation pending'}>
        <div className={styles.evalFill} style={{ height: `${score ? whiteShare(score) : 50}%`, [orientation === 'white' ? 'bottom' : 'top']: 0 }} />
        <span>{label}</span>
      </div>}
      <div className={styles.engineBoard}>{children}</div>
    </div>
    {controls}
    {enabled && <div className={styles.engineSummary} data-testid="engine-evaluation" data-fen={fen}>
      {error ? <><p role="alert">{error}</p><button className="btn" onClick={() => { setAnswer(null); setRetry(r => r + 1); }}>Retry engine</button></>
        : result ? <details><summary>Suggested move: <strong>{result.bestSan}</strong>{result.complete ? '' : ' · analyzing…'}</summary>
          <p className={styles.engineLine}>{result.variation.join(' ')}</p>
          <button className="btn" onClick={() => onTryMove(result.best)}>Try suggested move</button>
          <p className={styles.caption}>Positive favors White; negative favors Black. Suggestions only change your temporary line.</p>
        </details> : !terminal && <p role="status">Analyzing this position…</p>}
    </div>}
  </section>;
}
