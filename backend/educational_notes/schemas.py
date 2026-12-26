from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class FrameReference(BaseModel):
    model_config = ConfigDict(extra="forbid")

    filename: str = Field(min_length=1)
    timestamp: float = Field(ge=0)


class TranscriptSegment(BaseModel):
    model_config = ConfigDict(extra="forbid")

    segment_id: str | None = None
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    text: str = Field(min_length=1)

    @model_validator(mode="after")
    def end_follows_start(self) -> "TranscriptSegment":
        if self.end <= self.start:
            raise ValueError("segment end must be greater than start")
        return self

    @field_validator("text")
    @classmethod
    def text_has_non_whitespace(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("segment text cannot be blank")
        return value


class EducationalMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = None
    subject: str | None = None
    domain: str | None = None
    language: str | None = None
    duration: float | None = Field(default=None, gt=0)
    note_style: Literal["concise", "standard", "detailed"] = "detailed"


class NormalizedInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    frames: list[FrameReference] = Field(default_factory=list)
    segments: list[TranscriptSegment] = Field(default_factory=list)
    metadata: EducationalMetadata = Field(default_factory=EducationalMetadata)

    @model_validator(mode="after")
    def validate_order(self) -> "NormalizedInput":
        for label, values, attr in (
            ("frames", self.frames, "timestamp"),
            ("transcript segments", self.segments, "start"),
        ):
            times = [getattr(item, attr) for item in values]
            if times != sorted(times):
                raise ValueError(f"{label} must be in chronological order")
        return self


class ValidationSummary(BaseModel):
    valid: bool
    frame_count: int
    segment_count: int
    warnings: list[str] = Field(default_factory=list)


class VisualEvidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    frame_id: str
    filename: str
    timestamp: float = Field(ge=0)
    content_types: list[Literal[
        "text", "heading", "equation", "derivation", "code", "output",
        "diagram", "chart", "table", "bullets", "other"
    ]] = Field(default_factory=list)
    visible_text: list[str] = Field(default_factory=list)
    headings: list[str] = Field(default_factory=list)
    equations: list[str] = Field(default_factory=list)
    code: list[str] = Field(default_factory=list)
    description: str = ""
    relationships: list[str] = Field(default_factory=list)
    concepts: list[str] = Field(default_factory=list)
    uncertain_fields: list[str] = Field(default_factory=list)
    raw_model_output: str | None = None
    model_id: str


class SegmentInsight(BaseModel):
    model_config = ConfigDict(extra="forbid")

    segment_id: str
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    original_text: str
    content_types: list[Literal[
        "concept", "definition", "explanation", "example", "question",
        "answer", "emphasis", "procedure"
    ]] = Field(default_factory=list)
    concepts: list[str] = Field(default_factory=list)
    analysis_method: str
    uncertainty_note: str | None = None


class TopicGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")

    topic_id: str
    title: str
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    segment_ids: list[str]
    concepts: list[str] = Field(default_factory=list)


class TranscriptAnalysis(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis_method: str
    segments: list[SegmentInsight]
    topics: list[TopicGroup]
    chunk_count: int = Field(ge=0)
    warnings: list[str] = Field(default_factory=list)


class AlignmentEdge(BaseModel):
    model_config = ConfigDict(extra="forbid")
    frame_id: str
    segment_id: str
    temporal_score: float = Field(ge=0, le=1)
    concept_score: float = Field(ge=0, le=1)
    topic_continuity_score: float = Field(ge=0, le=1)
    confidence: float = Field(ge=0, le=1)
    method: str


class AlignmentResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    window_seconds: float = Field(gt=0)
    edges: list[AlignmentEdge]
    unmatched_frame_ids: list[str]
    unmatched_segment_ids: list[str]


class KnowledgeUnit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic_id: str
    title: str
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    frame_refs: list[str] = Field(default_factory=list)
    segment_refs: list[str] = Field(default_factory=list)
    concepts: list[str] = Field(default_factory=list)
    equations: list[str] = Field(default_factory=list)
    code: list[str] = Field(default_factory=list)
    visual_evidence: list[str] = Field(default_factory=list)
    audio_evidence: list[str] = Field(default_factory=list)
    missing_modality_note: str | None = None
    uncertain_notes: list[str] = Field(default_factory=list)
    confidence: float = Field(ge=0, le=1)


class NotePlanItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    section_id: str
    heading: str
    topic_id: str
    source_frame_ids: list[str] = Field(default_factory=list)
    source_segment_ids: list[str] = Field(default_factory=list)


class NoteSection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    section_id: str
    heading: str
    body: str
    source_frame_ids: list[str] = Field(default_factory=list)
    source_segment_ids: list[str] = Field(default_factory=list)


class VerificationIssue(BaseModel):
    model_config = ConfigDict(extra="forbid")
    issue_id: str
    section_id: str
    issue_type: Literal["missing_source", "unsupported_claim", "evidence_mismatch", "empty_section", "uncertain_evidence"]
    severity: Literal["warning", "error"]
    message: str
    evidence_refs: list[str] = Field(default_factory=list)
    resolved: bool = False


class ReconstructionOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str
    note_style: Literal["concise", "standard", "detailed"]
    sections: list[NoteSection]
    markdown: str
    verification_issues: list[VerificationIssue] = Field(default_factory=list)


class NotesEditRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sections: list[NoteSection]


class ReviewUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    resolved: bool

