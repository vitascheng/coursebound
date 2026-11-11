import data from './supplementary-readings.json';

export type SupplementaryReading = {
  id: string;
  number: number;
  title: string;
  sourcePages: number[];
  markdown: string;
  checks: string[];
};
export type SupplementaryReadingSet = {
  model: string;
  sourceSha256: string;
  readings: SupplementaryReading[];
};

export const supplementaryReadingSets = data as Record<string, SupplementaryReadingSet>;
export const supplementaryReadingsFor = (documentId: string): SupplementaryReading[] =>
  supplementaryReadingSets[documentId]?.readings ?? [];

export function supplementaryReadingFor(documentId: string, number = 1) {
  return supplementaryReadingsFor(documentId).find(reading => reading.number === number);
}
