/**
 * Single Source of Truth TypeScript Contract (v2.1)
 * Mirrors `model/schemas.py` field-for-field.
 */

export interface Section {
  id: string;
  level: number;
  heading: string;
  content_md: string;
}

export interface DocumentMeta {
  filename: string;
  uploaded_at: string;
  ocr_used: boolean;
  page_count: number | null;
}

export interface Document {
  id: string;
  title: string;
  source_lang: string;
  mime_type: string;
  sections: Section[];
  meta: DocumentMeta;
}

export interface TranslatedSection {
  id: string;
  heading: string;
  content_md: string;
}

export interface GlossaryItem {
  src: string;
  tgt: string;
  lang: string;
}

export interface TranslationItem {
  lang: string;
  sections: TranslatedSection[];
  glossary: GlossaryItem[];
}

export interface Translation {
  target_langs: string[];
  items: TranslationItem[];
}

export interface SectionSummary {
  id: string;
  heading: string;
  summary: string;
}

export interface Summary {
  executive_summary: string;
  key_points: string[];
  section_summaries: SectionSummary[];
}

export interface StructureItem {
  id: string;
  heading: string;
  level: number;
  purpose: string;
}

export interface KeyTerm {
  term: string;
  translation: string;
  definition: string;
  context: string;
}

export interface DifficultPoint {
  point: string;
  reason: string;
  prerequisite: string;
}

export interface OutlineSection {
  id: string;
  title: string;
  points: string[];
}

export interface Outline {
  objectives: string[];
  sections: OutlineSection[];
}

export interface QuizItem {
  question: string;
  options: string[];
  answer_index: number;
  explanation: string;
  source_ref: string;
}

export interface Analysis {
  helper_lang: string;
  structure: StructureItem[];
  key_terms: KeyTerm[];
  difficult_points: DifficultPoint[];
  suggested_study_order: string[];
  outline: Outline;
  quiz: QuizItem[];
}

export type TaskStatus = "pending" | "running" | "done" | "failed";

export interface ErrorDetail {
  code: string;
  message: string;
}

export interface TaskState<T> {
  status: TaskStatus;
  progress: string | null;
  data: T | null;
  error: ErrorDetail | null;
}

export interface DocumentTasksBundle {
  translation: TaskState<Translation>;
  summary: TaskState<Summary>;
  analysis: TaskState<Analysis>;
}

export interface DocumentDetailResponse {
  document: Document;
  tasks: DocumentTasksBundle;
}

export interface UploadDocumentResponse {
  id: string;
  document: Document;
}

export interface TriggerTaskResponse {
  id: string;
  task: "translation" | "summary" | "analysis";
  status: TaskStatus;
}
