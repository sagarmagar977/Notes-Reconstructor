from __future__ import annotations

import re

from ..schemas import KnowledgeUnit, ReconstructionOutput, VerificationIssue

TOKEN = re.compile(r"[a-z0-9]{3,}", re.I)
SENTENCE = re.compile(r"[^.!?\n]+(?:[.!?]|$)")
STOP = set("about above after again all also and any are because been before being but by can could did do does down each for from had has have here how into its just more most not of off on once only other our out over same she should some than that the their them then there these they this those through too under until very was were what when where which while who will with would you your".split())


def verify_output(output: ReconstructionOutput, units: list[KnowledgeUnit]) -> list[VerificationIssue]:
    valid_refs = {ref for unit in units for ref in [*unit.frame_refs, *unit.segment_refs]}
    issues = []
    for section in output.sections:
        refs = [*section.source_frame_ids, *section.source_segment_ids]
        if not refs:
            issues.append(VerificationIssue(
                issue_id=f"flag_{len(issues)+1:04d}", section_id=section.section_id,
                issue_type="missing_source", severity="error", message="This note section has no source evidence reference.",
            ))
        invalid = [ref for ref in refs if ref not in valid_refs]
        if invalid:
            issues.append(VerificationIssue(
                issue_id=f"flag_{len(issues)+1:04d}", section_id=section.section_id,
                issue_type="evidence_mismatch", severity="error", message="Section references IDs not present in supplied evidence.", evidence_refs=invalid,
            ))
        if not section.body.strip():
            issues.append(VerificationIssue(
                issue_id=f"flag_{len(issues)+1:04d}", section_id=section.section_id,
                issue_type="empty_section", severity="warning", message="Section has no note content.", evidence_refs=refs,
            ))
        matching = [unit for unit in units if set(unit.frame_refs + unit.segment_refs) & set(refs)]
        for unit in matching:
            for note in unit.uncertain_notes:
                frame_id = note.split(":", 1)[0]
                issues.append(VerificationIssue(
                    issue_id=f"flag_{len(issues)+1:04d}", section_id=section.section_id,
                    issue_type="uncertain_evidence", severity="warning",
                    message=f"Source frame interpretation is uncertain ({note}). Review the original frame.",
                    evidence_refs=[frame_id],
                ))
        evidence_text = " ".join(value for unit in matching for value in [*unit.audio_evidence, *unit.visual_evidence, *unit.equations, *unit.code, *unit.concepts])
        for unit in matching:
            for equation in (unit.equations if section.heading.casefold() not in {"introduction", "summary"} else []):
                if equation and equation not in section.body:
                    issues.append(VerificationIssue(
                        issue_id=f"flag_{len(issues)+1:04d}", section_id=section.section_id,
                        issue_type="evidence_mismatch", severity="warning",
                        message="A source equation was omitted or changed in this note section.",
                        evidence_refs=unit.frame_refs,
                    ))
            for code in (unit.code if section.heading.casefold() not in {"introduction", "summary"} else []):
                if code and code not in section.body:
                    issues.append(VerificationIssue(
                        issue_id=f"flag_{len(issues)+1:04d}", section_id=section.section_id,
                        issue_type="evidence_mismatch", severity="warning",
                        message="Source code was omitted or changed in this note section.",
                        evidence_refs=unit.frame_refs,
                    ))
        evidence_terms = {word.casefold() for word in TOKEN.findall(evidence_text) if word.casefold() not in STOP}
        for sentence in SENTENCE.findall(section.body):
            terms = {word.casefold() for word in TOKEN.findall(sentence) if word.casefold() not in STOP}
            if section.heading.casefold() not in {"introduction", "summary"} and len(terms) >= 6 and evidence_terms and len(terms & evidence_terms) / len(terms) < 0.12:
                issues.append(VerificationIssue(
                    issue_id=f"flag_{len(issues)+1:04d}", section_id=section.section_id,
                    issue_type="unsupported_claim", severity="warning",
                    message="This sentence has little lexical overlap with its cited evidence; review it manually.", evidence_refs=refs,
                ))
    return issues
