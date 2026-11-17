import type { CourseFileResource } from '@workspace/api-client-react';

export const KIND_LABEL: Record<string, string> = {
  textbook: 'Textbook', slides: 'Lecture slides', note: 'Supplementary note', pdf: 'PDF handout', video: 'Video',
  image: 'Image', text: 'Text', document: 'Document', supplementary: 'Supplementary file',
};
export const kindLabel = (kind: string) => KIND_LABEL[kind] ?? kind.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export const resourceCategory = (resource: Pick<CourseFileResource, 'kind' | 'category'>) =>
  resource.category?.replace(/\s+/g, ' ').trim() || kindLabel(resource.kind);
