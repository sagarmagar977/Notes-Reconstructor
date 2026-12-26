from __future__ import annotations

import re
from typing import Protocol

from ..schemas import KnowledgeUnit, NotePlanItem, NoteSection, ReconstructionOutput, TranscriptAnalysis, VerificationIssue


class NoteGenerator(Protocol):
    def generate(self, title: str, style: str, units: list[KnowledgeUnit], plan: list[NotePlanItem], transcript: TranscriptAnalysis) -> ReconstructionOutput: ...


class GroundedMarkdownGenerator:
    """No-model baseline that composes notes only from supplied evidence."""
    def generate(self, title: str, style: str, units: list[KnowledgeUnit], plan: list[NotePlanItem], transcript: TranscriptAnalysis) -> ReconstructionOutput:
        by_topic = {unit.topic_id: unit for unit in units}
        all_frames = list(dict.fromkeys(ref for unit in units for ref in unit.frame_refs))
        all_segments = list(dict.fromkeys(ref for unit in units for ref in unit.segment_refs))
        topic_names = list(dict.fromkeys(unit.title for unit in units))
        sections = []
        if units:
            intro = "This lecture covers " + "; ".join(topic_names) + "."
            if units[0].audio_evidence:
                intro += " " + units[0].audio_evidence[0]
            sections.append(NoteSection(
                section_id="section_intro", heading="Introduction", body=intro,
                source_frame_ids=all_frames, source_segment_ids=all_segments,
            ))
        for item in plan:
            unit = by_topic[item.topic_id]
            paragraphs = list(dict.fromkeys(unit.audio_evidence))
            if style == "concise" and paragraphs:
                paragraphs = [" ".join(paragraphs)]
            blocks = []
            if unit.equations:
                blocks.append("**Equations**\n\n" + "\n".join(f"`{eq}`" for eq in unit.equations))
            if unit.code:
                blocks.append("**Code**\n\n" + "\n\n".join(f"```\n{code}\n```" for code in unit.code))
            if unit.visual_evidence:
                blocks.append("**Visual evidence**\n\n" + "\n".join(f"- {text}" for text in unit.visual_evidence))
            if unit.concepts:
                blocks.append("**Concepts**\n\n" + ", ".join(unit.concepts))
            if not paragraphs and blocks:
                paragraphs.append("The supplied frames provide the following evidence.")
            body = "\n\n".join([*paragraphs, *blocks]) or "No readable supporting evidence was extracted for this topic."
            sections.append(NoteSection(
                section_id=item.section_id, heading=item.heading, body=body,
                source_frame_ids=item.source_frame_ids, source_segment_ids=item.source_segment_ids,
            ))
        if units:
            summary_terms = list(dict.fromkeys(concept for unit in units for concept in unit.concepts))
            summary = "Topics and concepts represented in the supplied evidence: " + ", ".join(summary_terms or topic_names) + "."
            sections.append(NoteSection(
                section_id="section_summary", heading="Summary", body=summary,
                source_frame_ids=all_frames, source_segment_ids=all_segments,
            ))
        if not sections:
            sections = [NoteSection(section_id="section_0001", heading="Source material", body="No source evidence was available.")]
        markdown = f"# {title}\n\n" + "\n\n".join(
            f"## {section.heading}\n\n{section.body}\n\nSources: " + ", ".join(f"`{ref}`" for ref in section.source_frame_ids + section.source_segment_ids)
            for section in sections
        )
        return ReconstructionOutput(title=title, note_style=style, sections=sections, markdown=markdown)


class TransformersNoteGenerator:
    """Optional local Transformers generator; evidence stays the only prompt source."""
    def __init__(self, model_id: str, max_new_tokens: int = 2400) -> None:
        self.model_id, self.max_new_tokens = model_id, max_new_tokens
        self._model = self._tokenizer = None

    def _load(self) -> None:
        if self._model is not None:
            return
        try:
            from transformers import AutoModelForCausalLM, AutoTokenizer
        except ImportError as exc:
            raise RuntimeError("Note generation requires pip install -e .[inference].") from exc
        self._tokenizer = AutoTokenizer.from_pretrained(self.model_id, trust_remote_code=True)
        self._model = AutoModelForCausalLM.from_pretrained(self.model_id, trust_remote_code=True, device_map="auto")

    def generate(self, title: str, style: str, units: list[KnowledgeUnit], plan: list[NotePlanItem], transcript: TranscriptAnalysis) -> ReconstructionOutput:
        import json
        import torch
        self._load()
        baseline = GroundedMarkdownGenerator().generate(title, style, units, plan, transcript)
        evidence = [unit.model_dump(mode="json") for unit in units]
        prompt = (
            "Write educational notes in Markdown using only the JSON evidence below. Preserve equations and code. "
            "Do not add outside facts. Keep the exact section headings and order shown here, and include a Sources line per section using supplied IDs. "
            f"Headings: {json.dumps([section.heading for section in baseline.sections])}. Style: {style}. Title: {title}. Evidence JSON:\n{json.dumps(evidence, ensure_ascii=False)}"
        )
        encoded = self._tokenizer(prompt, return_tensors="pt").to(self._model.device)
        with torch.inference_mode():
            output = self._model.generate(**encoded, max_new_tokens=self.max_new_tokens, do_sample=False)
        markdown = self._tokenizer.decode(output[0][encoded["input_ids"].shape[-1]:], skip_special_tokens=True).strip()
        if not markdown.startswith("#"):
            markdown = f"# {title}\n\n{markdown}"
        matches = list(re.finditer(r"(?m)^##\s+(.+?)\s*$", markdown))
        generated_sections = []
        for index, match in enumerate(matches):
            end = matches[index + 1].start() if index + 1 < len(matches) else len(markdown)
            body = markdown[match.end():end].strip()
            source = baseline.sections[index] if index < len(baseline.sections) else None
            generated_sections.append(NoteSection(
                section_id=source.section_id if source else f"section_{index+1:04d}",
                heading=match.group(1).strip(), body=body,
                source_frame_ids=source.source_frame_ids if source else [],
                source_segment_ids=source.source_segment_ids if source else [],
            ))
        sections = generated_sections or baseline.sections
        if not generated_sections and len(sections) == 1:
            sections[0].body = markdown.split("\n", 1)[-1].strip()
        return ReconstructionOutput(title=title, note_style=style, sections=sections, markdown=markdown)

    def review(self, output: ReconstructionOutput, units: list[KnowledgeUnit]) -> list[VerificationIssue]:
        import json
        import torch
        self._load()
        evidence = [unit.model_dump(mode="json") for unit in units]
        draft = [section.model_dump(mode="json") for section in output.sections]
        prompt = (
            "Review this draft only against supplied evidence. Return a JSON array of issues, or [] if none. "
            "Do not rewrite notes. Flag only clear unsupported statements, omissions of explicit equations/code, "
            "or evidence conflicts. Each item must have section_id, issue_type (unsupported_claim, evidence_mismatch, "
            "missing_source), severity (warning or error), message, evidence_refs. Evidence JSON:\n" +
            json.dumps(evidence, ensure_ascii=False) + "\nDraft JSON:\n" + json.dumps(draft, ensure_ascii=False)
        )
        encoded = self._tokenizer(prompt, return_tensors="pt").to(self._model.device)
        with torch.inference_mode():
            generated = self._model.generate(**encoded, max_new_tokens=1200, do_sample=False)
        text = self._tokenizer.decode(generated[0][encoded["input_ids"].shape[-1]:], skip_special_tokens=True).strip()
        match = re.search(r"\[.*\]", text, re.DOTALL)
        rows = json.loads(match.group(0) if match else text)
        section_ids = {section.section_id for section in output.sections}
        valid_refs = {ref for unit in units for ref in [*unit.frame_refs, *unit.segment_refs]}
        issues = []
        for row in rows:
            if not isinstance(row, dict) or row.get("section_id") not in section_ids:
                continue
            refs = [ref for ref in row.get("evidence_refs", []) if ref in valid_refs]
            try:
                issues.append(VerificationIssue(
                    issue_id=f"model_flag_{len(issues)+1:04d}",
                    section_id=row["section_id"], issue_type=row["issue_type"],
                    severity=row.get("severity", "warning"),
                    message=str(row.get("message", "Model review flagged this section.")),
                    evidence_refs=refs,
                ))
            except (KeyError, ValueError):
                continue
        return issues
