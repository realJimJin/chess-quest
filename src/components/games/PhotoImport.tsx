'use client';
import { useEffect, useRef, useState } from 'react';
import Board from '../Board';
import ScoresheetPhoto from './ScoresheetPhoto';
import { IS_IOS } from '@/lib/target';
import { moveLabel, type MyGame } from '@/lib/my-games';
import { correctReading, readLegalPrefix, validateReading, type SheetReading } from '@/lib/scoresheet';
import { photoGame } from '@/lib/scoresheet-game';
import { prepareScoresheetPhoto, saveScoresheetPhoto } from '@/lib/scoresheet-photo';
import styles from './my-games.module.css';

export default function PhotoImport({ onSave, onClose }: { onSave: (game: MyGame) => Promise<void>; onClose: () => void }) {
  const [image, setImage] = useState(''), [reading, setReading] = useState<SheetReading | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [consent, setConsent] = useState(false);
  const [correction, setCorrection] = useState(''), [ply, setPly] = useState(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function choose(file?: File) {
    if (!file) return;
    setError(''); setBusy(true);
    try { setImage(await prepareScoresheetPhoto(file)); setReading(null); setConsent(false); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function scan() {
    setBusy(true); setError('');
    const controller = new AbortController(); request.current = controller;
    const timer = setTimeout(() => controller.abort(), 95_000);
    try {
      const response = await fetch(`${IS_IOS ? 'https://chess-school-trainer.vercel.app' : ''}/api/scoresheet`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image, consent: true }), signal: controller.signal,
      });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || 'The photo could not be read. Try again.');
      const result = validateReading(body.reading); setReading(result); setPly(readLegalPrefix(result).moves.length); setCorrection('');
    } catch (e) { if (request.current === controller) setError(controller.signal.aborted ? 'Reading took too long. Your photo is still here; retry or use a clearer photo.' : (e as Error).message); }
    finally { clearTimeout(timer); if (request.current === controller) { request.current = null; setBusy(false); } }
  }
  async function save() {
    if (!reading) return;
    setBusy(true); setError('');
    try {
      const photoId = crypto.randomUUID(); await saveScoresheetPhoto(photoId, image);
      await onSave(photoGame(reading, photoId));
    } catch { setError('The draft could not be saved. Keep this page open and try again.'); }
    finally { setBusy(false); }
  }
  const prefix = reading ? readLegalPrefix(reading) : null;
  return <section className={styles.photoImport} aria-label="Scoresheet photo import">
    <div className={styles.lineHeading}><h2>Photo → game review</h2><button className="btn" onClick={() => { request.current?.abort(); request.current = null; onClose(); }}>Close</button></div>
    <p>Photograph the entire move table straight on, in good light. You can correct unclear handwriting before or after saving a draft.</p>
    <div className={styles.controls}>
      <label className="btn">Take photo<input className="sr-only" aria-label="Take scoresheet photo" type="file" accept="image/*" capture="environment" disabled={busy} onChange={e => { void choose(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="btn">Choose photo<input className="sr-only" aria-label="Choose scoresheet photo" type="file" accept="image/*" disabled={busy} onChange={e => { void choose(e.target.files?.[0]); e.target.value = ''; }} /></label>
    </div>
    {error && <p role="alert" className="notice-error">{error}</p>}
    {image && <div className={styles.photoLayout}>
      <div><ScoresheetPhoto image={image} alt="Your scoresheet, available to compare with the transcription" /><p className={styles.caption}>Enlarge to inspect the handwriting. The saved photo stays on this device.</p></div>
      <div>
        {!reading ? <>
          <label className={styles.checkbox}><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />Send this photo to OpenAI through Vercel to read the handwriting. It may contain player names or signatures. Chess Quest does not store the photo on its server. <a href="/privacy">Privacy details</a></label>
          <button className="btn btn-primary" disabled={!consent || busy} onClick={() => void scan()}>{busy ? 'Reading scoresheet…' : 'Read scoresheet'}</button>
          <p className={styles.caption}>Recognition needs internet. It can make mistakes; legal moves still need your review.</p>
        </> : prefix && <>
          <div className={styles.photoDetails}>{(['white', 'black', 'event', 'round', 'board'] as const).map(key => <label key={key}>{key === 'white' ? 'White' : key === 'black' ? 'Black' : key[0].toUpperCase() + key.slice(1)}<input className="field" value={reading[key]} maxLength={200} onChange={e => setReading({ ...reading, [key]: e.target.value })} /></label>)}
            <label>Actual result<select className="field" value={reading.result} onChange={e => setReading({ ...reading, result: e.target.value as SheetReading['result'] })}><option value="*">Unknown</option><option value="1-0">1–0 · White won</option><option value="0-1">0–1 · Black won</option><option value="1/2-1/2">½–½ · Draw</option></select></label>
          </div>
          <Board fen={prefix.positions[Math.min(ply, prefix.moves.length)]} orientation="black" interactive={false} />
          <div className={styles.controls}><button className="btn" disabled={!ply} onClick={() => setPly(p => Math.max(0, p - 1))}>← Previous</button><button className="btn" disabled={ply >= prefix.moves.length} onClick={() => setPly(p => p + 1)}>Next →</button><span>{ply} / {prefix.moves.length} half-moves</span></div>
          <div className={styles.trialMoves}>{prefix.moves.map((move, i) => <button className="btn" key={i} aria-current={ply === i + 1 ? 'step' : undefined} onClick={() => setPly(i + 1)}>{moveLabel(i)} {move}</button>)}</div>
          {prefix.pending !== null ? <div className={styles.draft}><p><strong>Needs your input: {moveLabel(prefix.pending)}</strong></p><p>{prefix.issue} Photo reading: {reading.cells[prefix.pending].text || '(unreadable)'}</p>
            <button className="btn" onClick={() => setPly(prefix.moves.length)}>Show position before this move</button>
            <label>Move from the photo<input className="field" value={correction} onChange={e => setCorrection(e.target.value)} placeholder="e.g. Rfe1" /></label>
            <button className="btn" disabled={!correction.trim()} onClick={() => { try { const next = correctReading(reading, prefix.pending!, correction); setReading(next); setPly(readLegalPrefix(next).moves.length); setCorrection(''); setError(''); } catch (e) { setError((e as Error).message); } }}>Confirm reading &amp; continue</button>
          </div> : <p>All {prefix.moves.length} half-moves are legal. Check them against the photo; this remains a draft.</p>}
          <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save draft & open game review'}</button>
        </>}
      </div>
    </div>}
  </section>;
}
