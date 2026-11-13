import { builtInMaterialCatalogue } from '@workspace/course-content';
import type { SharedMaterial } from './course-files';

export type HandoutDirectoryEntry =
  | { type: 'resource'; resource: SharedMaterial }
  | { type: 'supplementary'; resources: SharedMaterial[] };

const primaryKinds = new Set(['Textbook', 'Lecture slides', 'Lecture collection']);
const originalSupplementaryIds = new Set(
  builtInMaterialCatalogue().filter(item => item.id !== 'textbook' && item.id !== 'slides').map(item => item.id),
);

/** Group only published manifest entries; never restore hidden or archived files. */
export function groupHandoutDirectory(materials: SharedMaterial[], activeTextbookResourceId?: string) {
  const supplementary = materials.filter(material =>
    material.id !== 'textbook' && material.id !== 'slides' &&
    material.id !== activeTextbookResourceId && !primaryKinds.has(material.kind),
  );
  const supplementaryIds = new Set(supplementary.map(material => material.id));
  const entries: HandoutDirectoryEntry[] = [];
  let grouped = false;
  for (const material of materials) {
    if (!supplementaryIds.has(material.id)) {
      entries.push({ type: 'resource', resource: material });
    } else if (!grouped) {
      entries.push({ type: 'supplementary', resources: supplementary });
      grouped = true;
    }
  }
  return { entries, supplementary };
}

/** Original readings keep their topic pages; uploads and replacements keep their live version links. */
export function additionalSupplementaryFiles(materials: SharedMaterial[], hiddenBuiltins: ReadonlySet<string>) {
  return materials.filter(material => !originalSupplementaryIds.has(material.id) || hiddenBuiltins.has(material.id));
}

/** A signed-in collection is a whitelist, even if an original file still exists in the bundle. */
export function visibleSupplementaryOriginals<T extends { id: string }>(
  originals: readonly T[], materials: SharedMaterial[] | undefined, hiddenBuiltins?: ReadonlySet<string>,
) {
  const publishedIds = materials && new Set(materials.map(material => material.id));
  return originals.filter(original => !hiddenBuiltins?.has(original.id) && (!publishedIds || publishedIds.has(original.id)));
}
