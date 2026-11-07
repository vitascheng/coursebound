import { useEffect, useState } from 'react';
import { supplementaryNotes } from '@workspace/course-content';

export type MaterialLocation = 'home' | 'handout';
export type MaterialPlacement = { id: string; location: MaterialLocation };
export const STUDENT_MATERIALS = [
  { id: 'textbook', title: 'Textbook', description: 'Newstead · An Infinite Descent into Pure Mathematics', href: '/materials?collection=textbook', kind: 'Textbook' },
  { id: 'slides', title: 'Lecture slides', description: 'Classes 1–28 · original course sequence', href: '/materials?collection=slides', kind: 'Lecture collection' },
  ...supplementaryNotes.map(note => ({
    id: note.id, title: note.section.replace(/^\d+\.\s*/, ''), description: note.title,
    href: `/materials?s=${note.id}`, kind: 'Supplementary note',
  })),
];
export const DEFAULT_MATERIAL_LAYOUT: MaterialPlacement[] = STUDENT_MATERIALS.map(m => ({
  id: m.id, location: m.id === 'textbook' || m.id === 'slides' ? 'handout' : 'home',
}));
const KEY = 'coursebound-material-layout-preview-v1';
const EVENT = 'coursebound-material-layout-preview';

/** Only known resource IDs and placements are accepted; URLs stay code-owned. */
export function parseMaterialLayout(value: unknown): MaterialPlacement[] | null {
  if (!Array.isArray(value) || value.length !== STUDENT_MATERIALS.length) return null;
  const ids = new Set(STUDENT_MATERIALS.map(m => m.id));
  const seen = new Set<string>();
  const parsed: MaterialPlacement[] = [];
  for (const row of value) {
    if (!row || typeof row.id !== 'string' || !ids.has(row.id) || seen.has(row.id)
      || (row.location !== 'home' && row.location !== 'handout')) return null;
    seen.add(row.id);
    parsed.push({ id: row.id, location: row.location });
  }
  return parsed;
}

export function readMaterialLayoutPreview() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { layout: DEFAULT_MATERIAL_LAYOUT, preview: false, error: null };
    const layout = parseMaterialLayout(JSON.parse(raw));
    if (!layout) throw new Error('Invalid layout');
    return { layout, preview: true, error: null };
  } catch {
    return { layout: DEFAULT_MATERIAL_LAYOUT, preview: false, error: 'The browser layout preview could not be loaded. The original layout is shown.' };
  }
}

export function applyMaterialLayoutPreview(layout: MaterialPlacement[]) {
  const parsed = parseMaterialLayout(layout);
  if (!parsed) throw new Error('Choose a valid location for each course resource.');
  localStorage.setItem(KEY, JSON.stringify(parsed));
  window.dispatchEvent(new Event(EVENT));
}

export function resetMaterialLayoutPreview() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

export function useStudentMaterialLayout() {
  const [state, setState] = useState(readMaterialLayoutPreview);
  useEffect(() => {
    const refresh = () => setState(readMaterialLayoutPreview());
    window.addEventListener(EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return state;
}
