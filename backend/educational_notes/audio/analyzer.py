from __future__ import annotations

import re

from ..schemas import SegmentInsight, TopicGroup, TranscriptAnalysis, TranscriptSegment
from .adapters import TranscriptModelAdapter
from .rule_based import RuleBasedTranscriptAdapter

TOPIC_SHIFT = re.compile(r"\b(now let's (?:move|turn)|next topic|moving on|let's discuss|another topic)\b", re.I)


class TranscriptChunker:
    def __init__(self, max_chars: int = 8000, overlap_segments: int = 1) -> None:
        if max_chars < 100 or overlap_segments < 0:
            raise ValueError("max_chars must be >= 100 and overlap_segments must be >= 0")
        self.max_chars, self.overlap_segments = max_chars, overlap_segments

    def chunk(self, segments: list[TranscriptSegment]) -> list[list[TranscriptSegment]]:
        chunks, current, chars = [], [], 0
        for segment in segments:
            size = len(segment.text)
            if current and chars + size > self.max_chars:
                chunks.append(current)
                current = current[-self.overlap_segments:] if self.overlap_segments else []
                chars = sum(len(item.text) for item in current)
            current.append(segment)
            chars += size
        if current:
            chunks.append(current)
        return chunks


def group_topics(insights: list[SegmentInsight], gap_seconds: float = 45.0) -> list[TopicGroup]:
    if not insights:
        return []
    groups: list[list[SegmentInsight]] = [[insights[0]]]
    for item in insights[1:]:
        previous = groups[-1][-1]
        old_terms = {term.casefold() for entry in groups[-1] for term in entry.concepts}
        new_terms = {term.casefold() for term in item.concepts}
        gap = item.start - previous.end
        if TOPIC_SHIFT.search(item.original_text) or gap > gap_seconds or (old_terms and new_terms and not old_terms & new_terms and gap > 12):
            groups.append([item])
        else:
            groups[-1].append(item)
    topics = []
    for index, group in enumerate(groups, 1):
        concepts, seen = [], set()
        for insight in group:
            for concept in insight.concepts:
                if concept.casefold() not in seen:
                    seen.add(concept.casefold())
                    concepts.append(concept)
        topics.append(TopicGroup(
            topic_id=f"topic_{index:04d}", title=", ".join(concepts[:3]).title() if concepts else f"Topic {index}",
            start=group[0].start, end=group[-1].end,
            segment_ids=[item.segment_id for item in group], concepts=concepts[:12],
        ))
    return topics


class TranscriptAnalyzer:
    def __init__(self, adapter: TranscriptModelAdapter | None = None, chunker: TranscriptChunker | None = None) -> None:
        self.adapter = adapter or RuleBasedTranscriptAdapter()
        self.chunker = chunker or TranscriptChunker()

    def analyze(self, segments: list[TranscriptSegment]) -> TranscriptAnalysis:
        chunks, by_id = self.chunker.chunk(segments), {}
        for chunk in chunks:
            for insight in self.adapter.analyze_chunk(chunk):
                by_id[insight.segment_id] = insight
        ordered = [by_id[item.segment_id or ""] for item in segments if (item.segment_id or "") in by_id]
        warnings = []
        if len(ordered) != len(segments):
            warnings.append(f"Analysis returned {len(ordered)} of {len(segments)} transcript segments.")
        if self.adapter.model_id == "rules-v1":
            warnings.append("Transcript labels and concepts use a heuristic baseline, not a language model.")
        return TranscriptAnalysis(
            analysis_method=self.adapter.model_id, segments=ordered, topics=group_topics(ordered),
            chunk_count=len(chunks), warnings=warnings,
        )
