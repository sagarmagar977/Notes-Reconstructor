from __future__ import annotations

from collections import defaultdict

from ..schemas import AlignmentResult, KnowledgeUnit, NotePlanItem, SegmentInsight, TranscriptAnalysis, TranscriptSegment, VisualEvidence


def build_knowledge(frames: list[VisualEvidence], source_segments: list[TranscriptSegment], transcript: TranscriptAnalysis, alignment: AlignmentResult) -> tuple[list[KnowledgeUnit], list[NotePlanItem]]:
    frame_by_id = {item.frame_id: item for item in frames}
    segment_by_id = {item.segment_id: item for item in source_segments}
    insight_by_id = {item.segment_id: item for item in transcript.segments}
    edges_by_segment: dict[str, set[str]] = defaultdict(set)
    for edge in alignment.edges:
        edges_by_segment[edge.segment_id].add(edge.frame_id)
    topic_frames: dict[str, set[str]] = defaultdict(set)
    topic_segments: dict[str, set[str]] = defaultdict(set)
    titles, ranges = {}, {}
    for topic in transcript.topics:
        titles[topic.topic_id], ranges[topic.topic_id] = topic.title, (topic.start, topic.end)
        topic_segments[topic.topic_id].update(topic.segment_ids)
        for sid in topic.segment_ids:
            topic_frames[topic.topic_id].update(edges_by_segment.get(sid, set()))
    for index, frame_id in enumerate(alignment.unmatched_frame_ids, 1):
        topic_id = f"visual_only_{index:04d}"
        frame = frame_by_id[frame_id]
        titles[topic_id] = frame.headings[0] if frame.headings else f"Visual evidence at {frame.timestamp:.1f}s"
        ranges[topic_id] = (frame.timestamp, frame.timestamp + 0.001)
        topic_frames[topic_id].add(frame_id)
    units, plan = [], []
    for topic_id, title in titles.items():
        frame_ids = sorted(topic_frames[topic_id], key=lambda fid: frame_by_id[fid].timestamp)
        segment_ids = sorted(topic_segments[topic_id], key=lambda sid: segment_by_id[sid].start if sid in segment_by_id else 0)
        fs = [frame_by_id[fid] for fid in frame_ids]
        ss = [segment_by_id[sid] for sid in segment_ids if sid in segment_by_id]
        ins = [insight_by_id[sid] for sid in segment_ids if sid in insight_by_id]
        concepts, seen = [], set()
        for value in [*(c for item in fs for c in item.concepts), *(c for item in ins for c in item.concepts)]:
            if value.casefold() not in seen:
                seen.add(value.casefold())
                concepts.append(value)
        starts = [item.timestamp for item in fs] + [item.start for item in ss]
        ends = [item.timestamp for item in fs] + [item.end for item in ss]
        topic_start, topic_end = ranges[topic_id]
        if starts:
            topic_start, topic_end = min([topic_start, *starts]), max([topic_end, *ends])
        coverage = (int(bool(fs)) + int(bool(ss))) / 2
        confidences = [edge.confidence for edge in alignment.edges if edge.frame_id in frame_ids and edge.segment_id in segment_ids]
        confidence = 0.75 * coverage + 0.25 * (sum(confidences) / len(confidences) if confidences else 0.0)
        units.append(KnowledgeUnit(
            topic_id=topic_id, title=title, start=topic_start, end=topic_end,
            frame_refs=frame_ids, segment_refs=segment_ids, concepts=concepts,
            equations=[value for item in fs for value in item.equations],
            code=[value for item in fs for value in item.code],
            visual_evidence=[item.description for item in fs if item.description],
            audio_evidence=[item.text for item in ss],
            missing_modality_note=("No related frame evidence was aligned to this topic." if ss and not fs else "No transcript segment was aligned to this visual evidence." if fs and not ss else None),
            uncertain_notes=[f"{item.frame_id}: {', '.join(item.uncertain_fields)}" for item in fs if item.uncertain_fields],
            confidence=round(min(1.0, confidence), 4),
        ))
        plan.append(NotePlanItem(
            section_id=f"section_{len(plan)+1:04d}", heading=title, topic_id=topic_id,
            source_frame_ids=frame_ids, source_segment_ids=segment_ids,
        ))
    units.sort(key=lambda unit: (unit.start, unit.topic_id))
    plan_by_topic = {item.topic_id: item for item in plan}
    plan = [plan_by_topic[unit.topic_id] for unit in units]
    for index, item in enumerate(plan, 1):
        item.section_id = f"section_{index:04d}"
    return units, plan
