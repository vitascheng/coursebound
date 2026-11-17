import { resourceCategory } from './course-file-labels';

/** Metadata only. No PDF body text, file bytes, requests or persistence. */
export type FileLibraryResource = {
  id: string;
  title: string;
  description: string;
  kind: string;
  category?: string | null;
  versions: readonly { name: string; title?: string; description?: string; number?: number }[];
};

const names = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const foldSearch = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const sortResources = <T extends FileLibraryResource>(resources: readonly T[]) =>
  [...resources].sort((a, b) => names.compare(a.title, b.title) || a.id.localeCompare(b.id));

export const fileCategoryKey = (resource: Pick<FileLibraryResource, 'kind' | 'category'>) =>
  resourceCategory(resource).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Every word must match somewhere in the same resource's metadata, in any order. */
export function filterCourseFiles<T extends FileLibraryResource>(resources: readonly T[], query: string, categoryKey?: string): T[] {
  const words = foldSearch(query).split(' ').filter(Boolean);
  return sortResources(resources.filter((resource) => {
    if (categoryKey && fileCategoryKey(resource) !== categoryKey) return false;
    if (!words.length) return true;
    const text = foldSearch([
      resource.title, resource.description, resourceCategory(resource),
      ...resource.versions.flatMap((version) => [
        version.name, version.title ?? '', version.description ?? '',
        version.number === undefined ? '' : `v${version.number}`,
      ]),
    ].join(' '));
    return words.every((word) => text.includes(word));
  }));
}

/** Groups affect this library view only, never the stored resource or published Handout order. */
export function groupCourseFiles<T extends FileLibraryResource>(resources: readonly T[]): { key: string; label: string; resources: T[] }[] {
  const groups = new Map<string, { key: string; label: string; resources: T[] }>();
  for (const resource of sortResources(resources)) {
    const key = fileCategoryKey(resource);
    let group = groups.get(key);
    if (!group) {
      group = { key, label: resourceCategory(resource), resources: [] };
      groups.set(key, group);
    }
    group.resources.push(resource);
  }
  return [...groups.values()].sort((a, b) => names.compare(a.label, b.label) || a.key.localeCompare(b.key));
}
