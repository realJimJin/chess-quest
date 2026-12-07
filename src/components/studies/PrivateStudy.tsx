'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Chess } from 'chess.js';
import Board from '../Board';
import MoveEntry from '../training/MoveEntry';
import PositionEngine from '../games/PositionEngine';
import type { MoveInput } from '@/lib/puzzle';
import { compilePrivateChapter, questionsFor, studyPgn, type PrivateChapter, type PrivateStudy as Study, type StudySource } from '@/lib/studies/private-study';
import { listPrivateStudies, loadStudyLink, savePrivateStudy, loadStudyProgress, saveStudyProgress, type StudyProgress } from '@/lib/studies/private-study-store';
import styles from './private-study.module.css';

function Sources({ sources }: { sources: StudySource[] }) {
  return <ul className={styles.sources}>{sources.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a></li>)}</ul>;
}
export default function PrivateStudy() {
  const [study, setStudy] = useState<Study | null>(null);
  const [saved, setSaved] = useState<Study[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    async function open() {
      try {
        const linked = await loadStudyLink(window.location.hash);
        if (linked && active) {
          setStudy(linked);
          try { await savePrivateStudy(linked); } catch { if (active) setError('Study opened, but this browser could not save it. Keep your private link to reopen it.'); }
        }
        const list = await listPrivateStudies();
        if (active) { setSaved(list); if (!linked && list.length === 1) setStudy(list[0]); }
      } catch (e) { if (active) setError(e instanceof Error ? e.message : 'The study could not be opened.'); }
      finally { if (active) setLoading(false); }
    }
    void open(); return () => { active = false; };
  }, []);
  return <section className={styles.study}>
    <Link className={styles.back} href="/">← Library</Link>
    {error && <p role="alert" className="notice-error">{error}</p>}
    {loading && <p role="status">Opening your private study…</p>}
    {study ? <StudyWorkspace key={study.id} study={study} /> : !loading && <section className={styles.panel}><h1>Private studies</h1><p>Open your complete private link to unlock a study. Saved studies stay on this device.</p>{saved.map(s => <button className="btn" key={s.id} onClick={() => setStudy(s)}>{s.title}</button>)}</section>}
  </section>;
}
function StudyWorkspace({ study }: { study: Study }) {
  const [id, setId] = useState(study.chapters[0].id);
  const [group, setGroup] = useState(study.groups[0].id);
  const [tab, setTab] = useState('board');
  const [progress, setProgress] = useState<StudyProgress | null>(null);
  const [storageError, setStorageError] = useState('');
  const [session, setSession] = useState(0);
  const [practiceOnOpen, setPracticeOnOpen] = useState(false);
  const chapter = study.chapters.find(c => c.id === id)!;
  const visible = study.chapters.filter(c => c.group === group);
  useEffect(() => {
    let active = true;
    loadStudyProgress(study.id).then(p => { if (active) setProgress(p); }).catch(() => { if (active) setStorageError('Saved progress could not be read. Practice still works; existing progress will not be overwritten.'); });
    return () => { active = false; };
  }, [study.id]);
  useEffect(() => {
    if (!progress) return;
    const timer = setTimeout(() => { saveStudyProgress(study.id, progress).then(() => setStorageError('')).catch(() => setStorageError('Your changes are in memory but could not be saved. Keep this page open and retry.')); }, 250);
    return () => clearTimeout(timer);
  }, [progress, study.id]);
  function select(c: PrivateChapter, practice = false) { setId(c.id); setGroup(c.group); setPracticeOnOpen(practice); setSession(s => s + 1); setTab('board'); }
  function recall(ply: number) { const key = `${id}:${ply}`; setProgress(p => p ? { ...p, recalled: [...new Set([...p.recalled, key])] } : null); }
  function note(ply: number, value: string) { setProgress(p => p ? { ...p, notes: { ...p.notes, [`${id}:${ply}`]: value } } : null); }
  function download() {
    const url = URL.createObjectURL(new Blob([studyPgn(study)], { type: 'application/x-chess-pgn' }));
    const a = document.createElement('a'); a.href = url; a.download = 'private-opening-study.pgn'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <>
    <header className={styles.heading}><p className="eyebrow">YOUR PRIVATE PREPARATION</p><h1>{study.title}</h1><p>{study.subtitle}</p><small>Research checked {study.checked} · {study.chapters.length} chapters</small></header>
    <nav className={styles.tabs} aria-label="Study sections">{[['board', 'Study board'], ['plan', 'Training plan'], ['research', 'Scouting & sources']].map(([k, label]) => <button key={k} className="btn" aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}<button className="btn" onClick={download}>Download PGN</button></nav>
    {storageError && <p className="notice-error" role="alert">{storageError} {progress && <button className="btn" onClick={() => setProgress({ ...progress })}>Retry saving</button>}</p>}
    {tab === 'plan' && <section className={styles.reading}><div className={styles.panel}>{study.introduction.map(p => <p key={p}>{p}</p>)}</div>{study.schedule.map(day => <article key={day.title} className={styles.panel}><h2>{day.title}</h2><p>{day.description}</p><div className={styles.actions}>{day.chapters.map(cid => { const c = study.chapters.find(ch => ch.id === cid)!; return <button className="btn" key={cid} onClick={() => select(c)}>{c.title} →</button>; })}</div></article>)}</section>}
    {tab === 'research' && <section className={styles.reading}>{study.briefings.map(b => <article className={styles.panel} key={b.title}><h2>{b.title}</h2>{b.paragraphs.map(p => <p key={p}>{p}</p>)}<Sources sources={b.sources} /></article>)}</section>}
    {tab === 'board' && <div className={styles.layout}><aside className={styles.sidebar}>
      <label>Study section<select className="field" value={group} onChange={e => { const c = study.chapters.find(c => c.group === e.target.value); if (c) select(c); }}>{study.groups.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
      <p>{study.groups.find(g => g.id === group)?.description}</p>
      <label className={styles.mobileChapter}>Chapter<select className="field" value={id} onChange={e => select(study.chapters.find(c => c.id === e.target.value)!)}>{visible.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <div className={styles.chapterList}>{visible.map(c => <button key={c.id} aria-current={id === c.id ? 'true' : undefined} onClick={() => select(c)}><small>{c.kind}</small><strong>{c.title}</strong><small>{questionsFor(c).length ? `${questionsFor(c).filter(i => progress?.recalled.includes(`${c.id}:${i}`)).length} / ${questionsFor(c).length} recalled without help` : 'Replay & explore'}</small></button>)}</div>
      <small>Progress and your notes save on this device. Keep the private link; it contains the unlock key.</small>
    </aside><ChapterBoard key={`${id}:${session}`} chapter={chapter} practiceOnOpen={practiceOnOpen} onRecall={recall} notes={progress?.notes ?? {}} onNote={note} canSave={!!progress} onNext={() => { const i = study.chapters.indexOf(chapter); if (study.chapters[i + 1]) select(study.chapters[i + 1]); }} hasNext={study.chapters.indexOf(chapter) < study.chapters.length - 1} /></div>}
  </>;
}
function ChapterBoard({ chapter, practiceOnOpen, onRecall, notes, onNote, canSave, onNext, hasNext }: { chapter: PrivateChapter; practiceOnOpen: boolean; onRecall: (ply: number) => void; notes: Record<string, string>; onNote: (ply: number, value: string) => void; canSave: boolean; onNext: () => void; hasNext: boolean }) {
  const compiled = useMemo(() => compilePrivateChapter(chapter), [chapter]);
  const questions = useMemo(() => questionsFor(chapter), [chapter]);
  const [mode, setMode] = useState<'learn' | 'practice'>(practiceOnOpen && questions.length ? 'practice' : 'learn');
  const [ply, setPly] = useState(practiceOnOpen && questions.length ? questions[0] : chapter.practiceStart);
  const [quiz, setQuiz] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [hint, setHint] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [reset, setReset] = useState(0);
  const [orientation, setOrientation] = useState(chapter.side);
  const [explore, setExplore] = useState<{ fen: string; san: string; from: string; to: string }[]>([]);
  const [explorePly, setExplorePly] = useState(0);
  const done = mode === 'practice' && quiz >= questions.length;
  const question = questions[quiz] ?? chapter.practiceEnd;
  const display = question + (answered ? 1 : 0);
  const limit = mode === 'learn' ? chapter.moves.length : done ? chapter.practiceEnd : display;
  const active = mode === 'practice' && !done && !answered && ply === question;
  const expected = compiled.moves[question];
  const exploring = explore.length > 0;
  const shown = explorePly ? explore[explorePly - 1] : null;
  const fen = shown?.fen ?? compiled.positions[ply];
  const last = shown ?? compiled.moves[ply - 1];
  function navigate(n: number) { if (exploring) setExplorePly(Math.max(0, Math.min(explore.length, n))); else setPly(Math.max(0, Math.min(limit, n))); }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable="true"]'))) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const delta = e.key === 'ArrowLeft' ? -1 : 1; if (exploring) setExplorePly(p => Math.max(0, Math.min(explore.length, p + delta))); else setPly(p => Math.max(0, Math.min(limit, p + delta))); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, [exploring, explore.length, limit]);
  function start(next: 'learn' | 'practice') { setMode(next); setPly(next === 'practice' ? questions[0] : chapter.practiceStart); setQuiz(0); setAnswered(false); setAssisted(false); setHint(false); setFeedback(''); setExplore([]); setExplorePly(0); setReset(r => r + 1); }
  function attempt(move: MoveInput) {
    if (mode === 'learn') {
      try { const c = new Chess(fen), m = c.move(move); const next = [...explore.slice(0, explorePly), { fen: c.fen(), san: m.san, from: m.from, to: m.to }]; setExplore(next); setExplorePly(next.length); } catch { setFeedback('That move is not legal in this position.'); }
    } else if (active && expected) {
      if (move.from === expected.from && move.to === expected.to && (move.promotion ?? '') === (expected.promotion ?? '')) {
        if (!assisted) onRecall(question); setAnswered(true); setPly(question + 1); setHint(false); setFeedback(`${expected.san} — ${assisted ? 'correct after help; repeat it unaided later.' : 'correct, recalled without help.'}`);
      } else { setAssisted(true); setFeedback('Legal, but not this study’s move. The board has been reset. Try again, or reveal the line. Other moves may also be playable.'); }
    }
    setReset(r => r + 1);
  }
  function nextQuestion() { const q = quiz + 1; setQuiz(q); setPly(questions[q] ?? chapter.practiceEnd); setAnswered(false); setAssisted(false); setHint(false); setFeedback(''); }
  const previousNotes = Object.keys(chapter.notes).map(Number).filter(n => n <= ply).sort((a, b) => b - a);
  const annotation = chapter.notes[String(previousNotes[0])];
  const current = exploring ? explorePly : ply, max = exploring ? explore.length : limit;
  const controls = <div className={styles.actions} aria-label="Move navigation"><button className="btn" disabled={!current} onClick={() => navigate(0)}>Start</button><button className="btn" disabled={!current} onClick={() => navigate(current - 1)}>← Back</button><button className="btn" disabled={current >= max} onClick={() => navigate(current + 1)}>Next →</button><button className="btn" onClick={() => setOrientation(o => o === 'black' ? 'white' : 'black')}>Flip board</button></div>;
  const board = <Board fen={fen} orientation={orientation} interactive={mode === 'learn' || active} onMove={attempt} resetKey={reset} lastMove={last ? [last.from, last.to] : null} arrows={active && hint ? [{ from: expected.from, to: expected.to }] : []} />;
  return <article className={styles.chapter}>
    <header><p className="eyebrow">{chapter.kind}</p><h2>{chapter.title}</h2></header>
    <div className={styles.actions}><button className="btn" aria-pressed={mode === 'learn'} onClick={() => start('learn')}>Learn & explore</button>{questions.length > 0 && <button className="btn" aria-pressed={mode === 'practice'} onClick={() => start('practice')}>Practice as {chapter.side === 'black' ? 'Black' : 'White'}</button>}</div>
    <div className={styles.boardLayout}><div className={styles.boardColumn}>
      {mode === 'learn' ? <PositionEngine fen={fen} orientation={orientation} onTryMove={attempt} controls={controls}>{board}</PositionEngine> : <>{board}{controls}</>}
      <p className={styles.caption}>{exploring ? `Your temporary line · ${explorePly}/${explore.length} half-moves` : `${ply}/${chapter.moves.length} half-moves · ← → keys navigate`}</p>
      {exploring && <div className={styles.panel}><p>{explore.map((m, i) => <button key={i} className={styles.inlineMove} aria-current={explorePly === i + 1 ? 'step' : undefined} onClick={() => setExplorePly(i + 1)}>{m.san}</button>)}</p><button className="btn" onClick={() => { setExplore([]); setExplorePly(0); setFeedback(''); }}>Return to study position</button><small>Your line does not alter the recorded game or repertoire.</small></div>}
      {mode === 'learn' && <MoveEntry key={fen} fen={fen} disabled={false} onMove={attempt} />}
      {mode === 'practice' && !done && <><p className={styles.prompt}>{answered ? 'Move accepted. Read the idea, then continue.' : `Your turn: ${Math.floor(question / 2) + 1}${chapter.side === 'black' ? '…' : '.'} ${chapter.side === 'black' ? 'Black' : 'White'} to play. Drag, tap, or type your move.`}</p>
        {ply !== display && <button className="btn" onClick={() => setPly(display)}>Return to practice position</button>}
        <MoveEntry key={`${quiz}:${ply}`} fen={fen} disabled={!active} onMove={attempt} />
        <div className={styles.actions}>{!answered ? <><button className="btn" disabled={!active} onClick={() => { setHint(true); setAssisted(true); }}>Hint arrow</button><button className="btn" disabled={!active} onClick={() => { setAssisted(true); setAnswered(true); setPly(question + 1); setHint(false); setFeedback(`Study move: ${expected.san}. Revealed moves do not count as unaided recall.`); }}>Reveal move</button></> : <button className="btn btn-primary" onClick={nextQuestion}>{quiz + 1 === questions.length ? 'Finish practice' : 'Play opponent reply →'}</button>}</div></>}
      <p role="status" className={styles.feedback}>{feedback}</p>
      {done && <div className={styles.panel}><h3>Practice complete</h3><p>Only correct moves made without hints or earlier mistakes count as unaided recall.</p><button className="btn" onClick={() => start('practice')}>Practice again</button>{hasNext && <button className="btn" onClick={onNext}>Next chapter →</button>}</div>}
    </div><div className={styles.notes}>
      <div className={styles.panel}>{active ? <p>Find the study move. The explanation appears after your answer; use Hint or Reveal if needed.</p> : <><p>{chapter.summary}</p>{annotation && <p className={styles.idea}><strong>{exploring ? 'Idea at the study position' : 'The idea'}</strong><br />{annotation}</p>}</>}</div>
      <div className={styles.movelist} aria-label="Study moves">{chapter.moves.slice(0, mode === 'practice' && !done ? display : chapter.moves.length).map((san, i) => <button key={i} disabled={i + 1 > limit} aria-current={!exploring && ply === i + 1 ? 'step' : undefined} onClick={() => { setExplore([]); setExplorePly(0); setPly(i + 1); }}>{i % 2 === 0 ? `${i / 2 + 1}. ` : ''}{san}</button>)}</div>
      <label className={styles.noteLabel}>Your note at the study position<textarea className="field" value={notes[`${chapter.id}:${ply}`] ?? ''} disabled={!canSave} placeholder="Your plan, candidate moves, or a question…" onChange={e => onNote(ply, e.target.value)} /></label>
      <details className={styles.sourceDetails}><summary>Evidence & original sources</summary><Sources sources={chapter.sources} /></details>
    </div></div>
  </article>;
}
