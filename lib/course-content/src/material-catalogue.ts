import { supplementaryNotes, supplementaryDocuments, supplementaryVideos } from './index';

/** Code-owned original links remain stable even when a newer file is active. */
export function builtInMaterialCatalogue() {
  return [
    { id: 'textbook', title: 'Textbook', description: 'Newstead · An Infinite Descent into Pure Mathematics', href: '/materials?collection=textbook', kind: 'Textbook' },
    { id: 'slides', title: 'Lecture slides', description: 'Classes 1–28 · original course sequence', href: '/materials?collection=slides', kind: 'Lecture collection' },
    ...supplementaryNotes.map(n => ({ id: n.id, title: n.section.replace(/^\d+\.\s*/, ''), description: n.title, href: `/materials?s=${n.id}`, kind: 'Supplementary note' })),
    ...supplementaryDocuments.map(d => ({ id: d.id, title: d.title, description: `${d.authors} · ${d.pageCount} pages`, href: `/materials?collection=notes&topic=${d.topicId}&document=${d.id}`, kind: 'Supplementary PDF' })),
    ...supplementaryVideos.map(v => ({ id: v.id, title: v.title, description: 'Video session · Preview only', href: `/materials?collection=notes&topic=${v.topicId}&video=${v.id}`, kind: 'Supplementary video' })),
  ];
}
