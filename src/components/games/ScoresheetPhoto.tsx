'use client';
import { useState } from 'react';
import styles from './my-games.module.css';
export default function ScoresheetPhoto({ image, alt }: { image: string; alt: string }) {
  const [large, setLarge] = useState(false);
  return <div className={styles.photoViewer}>
    <button className="btn" aria-expanded={large} onClick={() => setLarge(!large)}>{large ? 'Fit photo' : 'Enlarge photo'}</button>
    <div className={styles.photoScroll} data-large={large}>
      {/* A local data URL must never be sent to an image optimization service. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.sheetPhoto} src={image} alt={alt} />
    </div>
  </div>;
}
