from __future__ import annotations

import re

from ..schemas import AlignmentEdge, AlignmentResult, SegmentInsight, TopicGroup, TranscriptSegment, VisualEvidence

TOKEN = re.compile(r"[a-z0-9]{2,}", re.I)
STOP = set("about after again all also and any are because been before being but by can could did do does down each for from had has have here how into its just more most not of off on once only other our out over same she should some than that the their them then there these they this those through too under until very was were what when where which while who will with would you your".split())


def _terms(values: list[str]) -> set[str]:
    return {token.casefold() for value in values for token in TOKEN.findall(value) if token.casefold() not in STOP}


def align_evidence(frames: list[VisualEvidence], segments: list[TranscriptSegment], insights: list[SegmentInsight] | None = None, window_seconds: float = 12.0, minimum_concept_score: float = 0.1, topics: list[TopicGroup] | None = None) -> AlignmentResult:
    if window_seconds <= 0 or not 0 <= minimum_concept_score <= 1:
        raise ValueError("window_seconds must be positive and minimum_concept_score must be between 0 and 1")
    insight_by_id = {item.segment_id: item for item in (insights or [])}
    topic_by_segment = {sid: topic for topic in (topics or []) for sid in topic.segment_ids}
    topic_terms = {topic.topic_id: _terms([*topic.concepts, *(insight_by_id[sid].original_text for sid in topic.segment_ids if sid in insight_by_id)]) for topic in (topics or [])}
    topic_range = {topic.topic_id: (topic.start, topic.end) for topic in (topics or [])}
    edges, matched_frames, matched_segments = [], set(), set()
    for frame in frames:
        frame_terms = _terms(frame.concepts + frame.visible_text + frame.headings + frame.equations + frame.code + frame.relationships + [frame.description])
        for segment in segments:
            insight = insight_by_id.get(segment.segment_id or "")
            segment_terms = _terms((insight.concepts if insight else []) + [segment.text])
            union = frame_terms | segment_terms
            concept = len(frame_terms & segment_terms) / len(union) if union else 0.0
            midpoint = (segment.start + segment.end) / 2
            distance = max(0.0, abs(frame.timestamp - midpoint) - (segment.end - segment.start) / 2)
            temporal = max(0.0, 1.0 - distance / window_seconds)
            topic = topic_by_segment.get(segment.segment_id or "")
            continuity = 0.0
            if topic:
                tstart, tend = topic_range[topic.topic_id]
                topic_distance = max(0.0, tstart - frame.timestamp, frame.timestamp - tend)
                topic_temporal = max(0.0, 1.0 - topic_distance / window_seconds)
                topic_words = topic_terms[topic.topic_id]
                topic_union = frame_terms | topic_words
                continuity = (len(frame_terms & topic_words) / len(topic_union) if topic_union else 0.0) * topic_temporal
            if temporal <= 0 and max(concept, continuity) < minimum_concept_score:
                continue
            edges.append(AlignmentEdge(
                frame_id=frame.frame_id, segment_id=segment.segment_id or "",
                temporal_score=round(temporal, 4), concept_score=round(concept, 4),
                topic_continuity_score=round(continuity, 4),
                confidence=round(min(1.0, 0.6 * temporal + 0.25 * concept + 0.15 * continuity), 4),
                method="temporal-window+jaccard+topic-v1",
            ))
            matched_frames.add(frame.frame_id)
            matched_segments.add(segment.segment_id or "")
    return AlignmentResult(
        window_seconds=window_seconds,
        edges=sorted(edges, key=lambda edge: (edge.frame_id, edge.segment_id)),
        unmatched_frame_ids=[frame.frame_id for frame in frames if frame.frame_id not in matched_frames],
        unmatched_segment_ids=[segment.segment_id or "" for segment in segments if (segment.segment_id or "") not in matched_segments],
    )
