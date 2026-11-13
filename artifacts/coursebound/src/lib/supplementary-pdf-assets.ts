// Missing unrelated originals must not stop every materials route (including stored video) from loading.
const originals = import.meta.glob<string>([
  '@assets/Yeet_Session_9_5_1794084931914.pdf',
  '@assets/Combinatorial_Game_Theory___Sprague_Grundy_Theorem_1794084931914.pdf',
], { eager: true, query: '?url', import: 'default' });
const original = (filename: string) => Object.entries(originals).find(([path]) => path.endsWith(`/${filename}`))?.[1];

// Vite bundles these small, owner-supplied course assets with hashed, base-aware URLs.
// This is not a runtime upload or a class-wide file publishing API.
export const supplementaryPdfAssets: Record<string, string | undefined> = {
  'supp-yeet-session': original('Yeet_Session_9_5_1794084931914.pdf'),
  'supp-sprague-grundy': original('Combinatorial_Game_Theory___Sprague_Grundy_Theorem_1794084931914.pdf'),
};
