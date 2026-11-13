// Only genuine originals restored into this tracked directory may be bundled.
// Missing originals must not stop any materials route from loading.
const originals = import.meta.glob<string>('../assets/supplementary/*.pdf', {
  eager: true,
  query: '?url',
  import: 'default',
});

// Vite generates hashed, base-aware URLs; missing files remain explicitly unavailable.
// This is not a runtime upload or a class-wide file publishing API.
export const supplementaryPdfAssets: Partial<Record<string, string>> = {
  'supp-yeet-session': originals['../assets/supplementary/Yeet_Session_9_5_1794084931914.pdf'],
  'supp-sprague-grundy': originals['../assets/supplementary/Combinatorial_Game_Theory___Sprague_Grundy_Theorem_1794084931914.pdf'],
};
