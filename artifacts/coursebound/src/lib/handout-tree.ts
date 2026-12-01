import type { CourseFileResource, HandoutDocument, HandoutNode, HandoutNodeType, HandoutNodeCollection } from '@workspace/api-client-react';
import { activeVersion } from './course-files';

export type NodeType = HandoutNodeType;
export const LEAF_TYPES: NodeType[] = ['text', 'chatbot', 'file', 'collection'];
export const isContainer = (t: NodeType) => t === 'section' || t === 'chapter';

export const TYPE_LABEL: Record<NodeType, string> = {
  section: 'Section', chapter: 'Chapter', text: 'Text', chatbot: 'AI chatbot', file: 'File', collection: 'Collection link',
};

export const COLLECTION_LINKS: Record<HandoutNodeCollection, { label: string; href: string }> = {
  notes: { label: 'Supplementary materials', href: '/materials?collection=notes' },
  problems: { label: 'Additional Problem Set', href: '/materials?collection=problems' },
  'original-textbook': { label: 'Original Newstead textbook (archive)', href: '/materials?collection=textbook&edition=original' },
};

export const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export const childrenOf = (nodes: HandoutNode[], parentId: string | null) => nodes.filter((n) => n.parentId === parentId);

export function subtreeIds(nodes: HandoutNode[], id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of nodes) if (n.parentId && out.has(n.parentId) && !out.has(n.id)) { out.add(n.id); grew = true; }
  }
  return out;
}

/** Can a node of `type` live under a parent of `parentType` (null = top level)? */
export function canParent(type: NodeType, parentType: NodeType | null): boolean {
  if (type === 'section') return parentType === null;
  if (type === 'chapter') return parentType === 'section';
  return parentType === 'section' || parentType === 'chapter';
}

/**
 * Move a node (with its whole subtree) under `parentId`, placed before sibling `beforeId` (or at the end).
 * Returns null when the move is invalid.
 */
export function moveNode(nodes: HandoutNode[], id: string, parentId: string | null, beforeId: string | null): HandoutNode[] | null {
  const node = nodes.find((n) => n.id === id);
  if (!node) return null;
  const parent = parentId ? nodes.find((n) => n.id === parentId) : null;
  if (parentId && !parent) return null;
  if (!canParent(node.type, parent ? parent.type : null)) return null;
  const sub = subtreeIds(nodes, id);
  if (parentId && sub.has(parentId)) return null;
  if (beforeId && sub.has(beforeId)) return null;
  const block = nodes.filter((n) => sub.has(n.id)).map((n) => (n.id === id ? { ...n, parentId } : n));
  const rest = nodes.filter((n) => !sub.has(n.id));
  const at = beforeId ? rest.findIndex((n) => n.id === beforeId) : -1;
  if (at < 0) return [...rest, ...block];
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

/** Shift among siblings by one. */
export function shiftNode(nodes: HandoutNode[], id: string, dir: -1 | 1): HandoutNode[] | null {
  const node = nodes.find((n) => n.id === id);
  if (!node) return null;
  const sibs = childrenOf(nodes, node.parentId);
  const i = sibs.findIndex((s) => s.id === id);
  const j = i + dir;
  if (j < 0 || j >= sibs.length) return null;
  const before = dir === -1 ? sibs[j].id : sibs[j + 1]?.id ?? null;
  return moveNode(nodes, id, node.parentId, before);
}

export function removeNode(nodes: HandoutNode[], id: string) {
  const sub = subtreeIds(nodes, id);
  return nodes.filter((n) => !sub.has(n.id));
}

export function validateDoc(doc: HandoutDocument): string | null {
  if (!doc.title.trim()) return 'The Handout needs a title.';
  if (doc.nodes.length > 300) return 'A Handout can hold at most 300 elements.';
  for (const n of doc.nodes) {
    if (!n.title.trim()) return `Every ${TYPE_LABEL[n.type].toLowerCase()} needs a title.`;
    if (n.type === 'file' && !n.resourceId) return `File "${n.title}" has no file selected.`;
  }
  return null;
}

export const sameDoc = (a: HandoutDocument, b: HandoutDocument) => JSON.stringify(a) === JSON.stringify(b);

/** Local draft placement only. Publication is a separate, explicit server operation. */
export function placeHandoutFile(doc: HandoutDocument, resource: CourseFileResource, parentId: string | null): HandoutDocument | null {
  if (resource.deleted || !activeVersion(resource)) return null;
  const parent = parentId ? doc.nodes.find((n) => n.id === parentId) : undefined;
  if (parentId && (!parent || !canParent('file', parent.type))) return null;
  if (doc.nodes.length + (parentId ? 1 : 2) > 300) return null;
  const sectionId = parentId ?? newId();
  const additions: HandoutNode[] = [];
  if (!parentId) additions.push({ id: sectionId, parentId: null, type: 'section', title: 'New section', body: '' });
  additions.push({ id: newId(), parentId: sectionId, type: 'file', title: resource.title.slice(0, 200), body: '', resourceId: resource.id });
  return { ...doc, nodes: [...doc.nodes, ...additions] };
}
