const inductionNoteIds = ['m1', 'm2', 'm3', 'm4'];

export const supplementaryTopics = [
  {
    id: 'logic-verification',
    title: 'Logic & formal verification',
    description: 'Propositional logic, satisfiability, SAT algorithms, natural deduction, and computer-checked proofs.',
    noteIds: [] as string[],
  },
  {
    id: 'induction-proofs',
    title: 'Proof methods',
    description: 'Base cases, hypotheses, inductive steps, clear proof structure, and writing mathematics in LaTeX.',
    noteIds: inductionNoteIds,
  },
  {
    id: 'combinatorics-games',
    title: 'Combinatorics & game theory',
    description: 'Impartial games, recursive positions, winning strategies, and Sprague–Grundy theory.',
    noteIds: [] as string[],
  },
];

export const supplementaryNoteGroups = [
  {
    id: 'mathematical-induction',
    title: 'Mathematical Induction',
    topicId: 'induction-proofs',
    description: 'Four readings on the base case, inductive hypothesis, inductive step, and proof structure.',
    noteIds: inductionNoteIds,
  },
];
export const supplementaryNoteGroupById = (id: string) => supplementaryNoteGroups.find(group => group.id === id);
export const supplementaryGroupForNote = (id: string) => supplementaryNoteGroups.find(group => group.noteIds.includes(id));

export type SupplementaryDocument = {
  id: string;
  title: string;
  authors: string;
  date: string;
  filename: string;
  pageCount: number;
  topicId: string;
  relatedTopicIds: string[];
  description: string;
  keywords: string[];
  contents: { title: string; page: number }[];
};

/** Original PDFs are supplementary reading, not a replacement source edition or an answer bank. */
export const supplementaryDocuments: SupplementaryDocument[] = [
  {
    id: 'supp-yeet-session',
    title: 'Yeet Session: Logic, SAT & Lean',
    authors: 'Sophie Li & Michelle Bank',
    date: 'September 2026',
    filename: 'Yeet_Session_9_5_1794084931914.pdf',
    pageCount: 7,
    topicId: 'logic-verification',
    relatedTopicIds: [],
    description: 'From propositional formulas and satisfiability to DPLL, CDCL, natural deduction, and formal proofs in Lean.',
    keywords: ['propositional logic', 'SAT', 'DPLL', 'CDCL', 'Sudoku', 'Lean', 'Curry–Howard', 'natural deduction', 'formalization', 'verification'],
    contents: [
      { title: 'Propositional logic & satisfiability', page: 1 },
      { title: 'Propagation & DPLL', page: 2 },
      { title: 'CDCL, Sudoku & mathematical formalization', page: 3 },
      { title: 'Lean & natural deduction', page: 4 },
      { title: 'Proof construction & Lean proof modes', page: 5 },
      { title: 'Lean resources & formal verification', page: 6 },
      { title: 'Applications of SAT', page: 7 },
    ],
  },
  {
    id: 'supp-sprague-grundy',
    title: 'Combinatorial Game Theory & Sprague–Grundy Theorem',
    authors: 'Samarth Agarwal',
    date: 'October 2026',
    filename: 'Combinatorial_Game_Theory___Sprague_Grundy_Theorem_1794084931914.pdf',
    pageCount: 8,
    topicId: 'combinatorics-games',
    relatedTopicIds: ['induction-proofs'],
    description: 'Impartial games and Nim, nimbers and position equivalence, the Sprague–Grundy theorem, and the XOR nim-sum.',
    keywords: ['combinatorial game theory', 'Nim', 'nimbers', 'winning and losing positions', 'Sprague-Grundy', 'Grundy values', 'mex', 'minimum exclusion', 'XOR', 'nim-sum', 'structural induction', 'Kayles'],
    contents: [
      { title: 'Combinatorial game theory & Nim', page: 1 },
      { title: 'Positions, nimbers & single-heap games', page: 2 },
      { title: 'A two-heap game', page: 3 },
      { title: 'Combining games & winning/losing positions', page: 4 },
      { title: 'Equivalence lemmas & the theorem', page: 5 },
      { title: 'Structural induction & minimum exclusion', page: 6 },
      { title: 'Multiple positions & the XOR nim-sum', page: 7 },
      { title: 'Games to explore: Kayles & Grundy’s game', page: 8 },
    ],
  },
];

export const supplementaryDocumentById = (id: string) => supplementaryDocuments.find(document => document.id === id);
export const supplementaryTopicForNote = (id: string) => supplementaryTopics.find(topic => topic.noteIds.includes(id));

export type SupplementaryVideo = {
  id: string;
  title: string;
  filename: string;
  topicId: string;
  description: string;
  keywords: string[];
  durationSeconds: number;
};

export const supplementaryVideos: SupplementaryVideo[] = [
  {
    id: 'supp-latex-proofwriting',
    title: 'LaTeX Proofwriting Session',
    filename: 'Latex_Proofwriting_Session_1794084969676.mp4',
    topicId: 'induction-proofs',
    description: 'A recorded session on LaTeX and proof writing. Watch the original recording in the embedded player.',
    keywords: ['LaTeX', 'proofwriting', 'proof writing', 'mathematical writing', 'video', 'recording'],
    durationSeconds: 6628.736,
  },
];

export const supplementaryVideoById = (id: string) => supplementaryVideos.find(video => video.id === id);

/** A stored version of an existing video keeps its topic and stable catalogue route. */
export function supplementaryVideoForVersion(resourceId: string, contentType: string) {
  return contentType === 'video/mp4' || contentType === 'video/webm' ? supplementaryVideoById(resourceId) : undefined;
}
