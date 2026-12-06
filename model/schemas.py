"""Single Source of Truth (SSOT) Pydantic v2 schemas for edu-doc-agent (v2.1 contract)."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


# ==========================================
# 1. Document Schema
# ==========================================
class Section(BaseModel):
    id: str = Field(..., description="Stable section anchor ID, e.g., 'sec-1'")
    level: int = Field(..., ge=1, le=6, description="Heading level 1..6")
    heading: str = Field(..., description="Section heading text")
    content_md: str = Field(..., description="Markdown body preserving formulas, code blocks, tables, and asset links")


class DocumentMeta(BaseModel):
    filename: str
    uploaded_at: str = Field(..., description="ISO-8601 UTC timestamp")
    ocr_used: bool = False
    page_count: Optional[int] = None


class Document(BaseModel):
    id: str
    title: str
    source_lang: str = Field(..., min_length=2, max_length=10, description="ISO 639-1 language code")
    mime_type: str
    sections: list[Section]
    meta: DocumentMeta


# ==========================================
# 2. Translation Schema
# ==========================================
class TranslatedSection(BaseModel):
    id: str = Field(..., description="Must match corresponding Document.sections[].id")
    heading: str
    content_md: str


class GlossaryItem(BaseModel):
    src: str
    tgt: str
    lang: str


class TranslationItem(BaseModel):
    lang: str
    sections: list[TranslatedSection]
    glossary: list[GlossaryItem] = Field(default_factory=list)


class Translation(BaseModel):
    target_langs: list[str]
    items: list[TranslationItem]


# ==========================================
# 3. Summary Schema
# ==========================================
class SectionSummary(BaseModel):
    id: str = Field(..., description="Matches Document.sections[].id")
    heading: str
    summary: str


class Summary(BaseModel):
    executive_summary: str = Field(..., max_length=600, description="Concise executive summary (<=300 CJK chars / words)")
    key_points: list[str] = Field(..., min_length=1, max_length=12)
    section_summaries: list[SectionSummary]


# ==========================================
# 4. Analysis Schema
# ==========================================
class StructureItem(BaseModel):
    id: str
    heading: str
    level: int = Field(..., ge=1, le=6)
    purpose: str


class KeyTerm(BaseModel):
    term: str
    translation: str
    definition: str
    context: str


class DifficultPoint(BaseModel):
    point: str
    reason: str
    prerequisite: str


class OutlineSection(BaseModel):
    id: str
    title: str
    points: list[str]


class Outline(BaseModel):
    objectives: list[str]
    sections: list[OutlineSection]


class QuizItem(BaseModel):
    question: str
    options: list[str] = Field(..., min_length=2, max_length=6)
    answer_index: int = Field(..., ge=0)
    explanation: str
    source_ref: str = Field(..., description="Must reference a valid Document.sections[].id")


class Analysis(BaseModel):
    helper_lang: str = "zh"
    structure: list[StructureItem]
    key_terms: list[KeyTerm]
    difficult_points: list[DifficultPoint]
    suggested_study_order: list[str]
    outline: Outline
    quiz: list[QuizItem]


# ==========================================
# 5. REST API Envelopes & Requests
# ==========================================
TaskStatusLiteral = Literal["pending", "running", "done", "failed"]


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail


class TranslateRequest(BaseModel):
    target_langs: list[str] = Field(default_factory=lambda: ["zh"], min_length=1)
    force: bool = False


class SummarizeRequest(BaseModel):
    helper_lang: str = "zh"
    force: bool = False


class AnalyzeRequest(BaseModel):
    helper_lang: str = "zh"
    force: bool = False


class UploadDocumentResponse(BaseModel):
    id: str
    document: Document


class TriggerTaskResponse(BaseModel):
    id: str
    task: Literal["translation", "summary", "analysis"]
    status: TaskStatusLiteral


class TaskStateTranslation(BaseModel):
    status: TaskStatusLiteral = "pending"
    progress: Optional[str] = None
    data: Optional[Translation] = None
    error: Optional[ErrorDetail] = None


class TaskStateSummary(BaseModel):
    status: TaskStatusLiteral = "pending"
    progress: Optional[str] = None
    data: Optional[Summary] = None
    error: Optional[ErrorDetail] = None


class TaskStateAnalysis(BaseModel):
    status: TaskStatusLiteral = "pending"
    progress: Optional[str] = None
    data: Optional[Analysis] = None
    error: Optional[ErrorDetail] = None


class DocumentTasksBundle(BaseModel):
    translation: TaskStateTranslation = Field(default_factory=TaskStateTranslation)
    summary: TaskStateSummary = Field(default_factory=TaskStateSummary)
    analysis: TaskStateAnalysis = Field(default_factory=TaskStateAnalysis)


class DocumentDetailResponse(BaseModel):
    document: Document
    tasks: DocumentTasksBundle
