'use client';
import { useEffect, useState } from 'react';
import { moveLabel, type MyGame } from '@/lib/my-games';
import { canContinuePhoto, continuePhotoGame } from '@/lib/scoresheet-game';
import { getScoresheetPhoto } from '@/lib/scoresheet-photo';
import styles from './my-games.module.css';
import ScoresheetPhoto from './ScoresheetPhoto';

export default function PhotoSource({ game, onChange, onShowPosition }: { game: MyGame; onChange: (game: MyGame) => void; onShowPosition: () => void }) {
  const [photo, setPhoto] = useState<{ id: string; image: string } | null>(null), [text, setText] = useState(''), [error, setError] = useState('');
  const id = game.scoresheet?.photoId;
  useEffect(() => { let active = true; if (id) void getScoresheetPhoto(id).then(image => { if (active) setPhoto({ id, image: image || '' }); }).catch(() => { if (active) setPhoto({ id, image: '' }); }); return () => { active = false; }; }, [id]);
  if (!game.scoresheet) return null;
  return <section className={styles.panel} aria-label="Scoresheet source">
    <h3>Your scoresheet</h3>
    <details><summary>View source photo</summary>{photo && photo.id === id && photo.image ? <><ScoresheetPhoto image={photo.image} alt="Original scoresheet for this game" /><a className="btn" href={photo.image} download="scoresheet.jpg">Download photo</a></> : <p>The source photo is only on the device where you imported it. Your move readings are retained in the game backup.</p>}</details>
    {canContinuePhoto(game) && <><p><strong>Correct {moveLabel(game.moves.length)}</strong> to continue reading the retained moves.</p><p>Photo reading: {game.scoresheet.reading.cells[game.moves.length]?.text || '(unreadable)'}</p>
      <button className="btn" onClick={onShowPosition}>Show position before this move</button>
      <label>Move from scoresheet<input className="field" value={text} onChange={e => setText(e.target.value)} placeholder="e.g. Rfe1" /></label>
      <button className="btn" disabled={!text.trim()} onClick={() => { try { onChange(continuePhotoGame(game, text)); setText(''); setError(''); } catch (e) { setError((e as Error).message); } }}>Confirm reading &amp; continue</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
