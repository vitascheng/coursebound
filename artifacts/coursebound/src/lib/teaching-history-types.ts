import type { InstructorReply, Plan, QuizDraft } from '@workspace/api-client-react';

export const TEACHING_HISTORY_LIMIT = 30;
export const TEACHING_HISTORY_PAGE_SIZE = 5;
export type TeachingHistoryKind = 'report' | 'recitation' | 'quiz';
export type TeachingFileFormat = 'pdf' | 'docx';

type DraftDetails = { title: string; summary: string };
export type TeachingHistoryDraft =
  | (DraftDetails & { kind: 'report'; payload: InstructorReply })
  | (DraftDetails & { kind: 'recitation'; payload: Plan })
  | (DraftDetails & { kind: 'quiz'; payload: QuizDraft });

export type TeachingFileInfo = { filename: string; size: number; savedAt: string };
export type TeachingHistoryRecord = TeachingHistoryDraft & {
  version: 1;
  id: string;
  createdAt: string;
  files: Partial<Record<TeachingFileFormat, TeachingFileInfo>>;
};

export type TeachingHistoryFile = TeachingFileInfo & {
  historyId: string;
  format: TeachingFileFormat;
  blob: Blob;
};

export type TeachingExportContext = { draft: TeachingHistoryDraft; historyId?: string | null };
export type TeachingExportReceipt = {
  historyId: string | null;
  saved: boolean;
  warning?: string;
};
