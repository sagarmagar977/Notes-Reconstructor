from __future__ import annotations

import re
from collections import Counter

from ..schemas import SegmentInsight, TranscriptSegment
from .adapters import TranscriptModelAdapter

WORD = re.compile(r"[A-Za-z][A-Za-z0-9'-]{2,}")
DEFINITION = re.compile(r"\b(is defined as|are defined as|means|refers to|is called|are called)\b", re.I)
CONCEPT = re.compile(r"\b(?:concept|idea|term|notion) of\s+([^,.!?;:]+)", re.I)
EXAMPLE = re.compile(r"\b(for example|for instance|consider|suppose|let us take|let's take)\b", re.I)
QUESTION = re.compile(r"\?|\b(?:why|what|how|when|where|which)\b", re.I)
ANSWER = re.compile(r"\b(?:the answer|because|therefore|so we get|this gives)\b", re.I)
EMPHASIS = re.compile(r"\b(?:remember|note that|important(?:ly)?|key point|pay attention|crucial)\b", re.I)
PROCEDURE = re.compile(r"\b(?:first|next|then|finally|step \d+|we calculate|we substitute|we solve)\b", re.I)
STOP = set("about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves today going".split())


def _candidate_concepts(text: str, corpus_terms: Counter[str]) -> list[str]:
    candidates: list[str] = [match.group(1).strip()[:100] for match in CONCEPT.finditer(text)]
    for word in WORD.findall(text):
        lower = word.lower()
        if lower not in STOP and (corpus_terms[lower] > 1 or word[0].isupper()):
            candidates.append(lower)
    result, seen = [], set()
    for item in candidates:
        key = item.casefold()
        if item and key not in seen:
            seen.add(key)
            result.append(item)
    return result[:8]


class RuleBasedTranscriptAdapter:
    """Transparent heuristic baseline; its phrases are candidates, not verified facts."""
    model_id = "rules-v1"

    def analyze_chunk(self, segments: list[TranscriptSegment]) -> list[SegmentInsight]:
        counts = Counter(word.lower() for segment in segments for word in WORD.findall(segment.text) if word.lower() not in STOP)
        result = []
        for segment in segments:
            tags = ["concept"]
            for pattern, tag in ((DEFINITION, "definition"), (EXAMPLE, "example"), (QUESTION, "question"),
                                 (ANSWER, "answer"), (EMPHASIS, "emphasis"), (PROCEDURE, "procedure")):
                if pattern.search(segment.text):
                    tags.append(tag)
            if not any(tag in tags for tag in ("definition", "example", "question", "answer", "procedure")):
                tags.append("explanation")
            result.append(SegmentInsight(
                segment_id=segment.segment_id or "unassigned", start=segment.start, end=segment.end,
                original_text=segment.text, content_types=tags,
                concepts=_candidate_concepts(segment.text, counts), analysis_method=self.model_id,
                uncertainty_note="Rule-based labels and concepts are candidates; review before using as facts.",
            ))
        return result
