import { createStore, get, set, values } from 'idb-keyval';
import { decryptPrivateStudy, parsePrivateStudyLink, validatePrivateStudy, type PrivateStudy } from './private-study';
// Private studies never share a database with books, games or their progress.
const studies = () => createStore('chessquest-private-studies', 'studies');
const practice = () => createStore('chessquest-private-study-progress', 'progress');
export const listPrivateStudies = async () => (await values<PrivateStudy>(studies())).map(validatePrivateStudy);
export async function loadStudyLink(hash: string) {
  const link = parsePrivateStudyLink(hash);
  if (!link) return null;
  const response = await fetch(`/private-import/${link.id}/study.bin`, { cache: 'no-store', credentials: 'same-origin' });
  if (!response.ok) throw new Error('The study delivery is unavailable. Your saved studies are unchanged.');
  return decryptPrivateStudy(link.id, link.key, new Uint8Array(await response.arrayBuffer()));
}
export const savePrivateStudy = (study: PrivateStudy) => set(study.id, validatePrivateStudy(study), studies());
export interface StudyProgress { recalled: string[]; notes: Record<string, string> }
export async function loadStudyProgress(id: string): Promise<StudyProgress> {
  const result = await get<StudyProgress>(id, practice());
  if (!result) return { recalled: [], notes: {} };
  if (!Array.isArray(result.recalled) || !result.recalled.every(x => typeof x === 'string') || !result.notes || typeof result.notes !== 'object' || !Object.values(result.notes).every(x => typeof x === 'string')) throw new Error('Saved progress could not be read.');
  return result;
}
export const saveStudyProgress = (id: string, progress: StudyProgress) => set(id, progress, practice());
