from __future__ import annotations

import json
import re
from pathlib import Path

from ..schemas import TranscriptSegment
from .errors import InputValidationError

TIME = r"(?:(?P<h>\d{1,2}):)?(?P<m>\d{2}):(?P<s>\d{2})(?:[.,](?P<ms>\d{1,3}))?"
TIME_VALUE = r"(?:\d{1,2}:)?\d{2}:\d{2}(?:[.,]\d{1,3})?"
RANGE = re.compile(rf"^\s*({TIME_VALUE})\s*-->\s*({TIME_VALUE})(?:\s+.*)?$")
TEXT_LINE = re.compile(rf"^\s*\[?{TIME}\]?\s*(?:\||-\s*)?\s*(?P<text>.+?)\s*$")
TXT_RANGE = re.compile(rf"^\s*({TIME_VALUE})\s*-->\s*({TIME_VALUE})\s*(?:\||-)?\s*(?P<text>.+?)\s*$")


def _seconds(groups: dict[str, str | None], offset: int = 0) -> float:
    h, m, s, ms = (groups.get(key) for key in ("h", "m", "s", "ms"))
    hours, minutes, seconds = int(h or 0), int(m or 0), int(s or 0)
    if minutes > 59 or seconds > 59:
        raise InputValidationError("Timestamp minutes and seconds must be below 60.")
    frac = (ms or "0")
    return hours * 3600 + minutes * 60 + seconds + int(frac) / (10 ** len(frac))


def _parse_range(line: str) -> tuple[float, float] | None:
    match = RANGE.match(line)
    if not match:
        return None
    return _timestamp_string(match[1]), _timestamp_string(match[2])


def _timestamp_string(value: str) -> float:
    parts = value.split(":")
    if len(parts) == 2:
        hours, minutes, rest = "0", parts[0], parts[1]
    elif len(parts) == 3:
        hours, minutes, rest = parts
    else:
        raise InputValidationError(f"Invalid timestamp '{value}'.")
    seconds, _, milliseconds = rest.replace(",", ".").partition(".")
    return _seconds({"h": hours, "m": minutes, "s": seconds, "ms": milliseconds or None})


def _time_match_to_seconds(match: re.Match[str]) -> float:
    return _seconds(match.groupdict())


def _ordered(segments: list[TranscriptSegment]) -> list[TranscriptSegment]:
    for previous, current in zip(segments, segments[1:]):
        if current.start < previous.start:
            raise InputValidationError("Transcript segments must be in chronological order.")
    return [segment.model_copy(update={"segment_id": segment.segment_id or f"segment_{i + 1:04d}"}) for i, segment in enumerate(segments)]


def load_transcript(content: str | bytes, filename: str = "transcript.json") -> list[TranscriptSegment]:
    text = content.decode("utf-8-sig") if isinstance(content, bytes) else content.lstrip("\ufeff")
    suffix = Path(filename).suffix.lower()
    try:
        if suffix == ".json":
            payload = json.loads(text)
            rows = payload.get("segments") if isinstance(payload, dict) else payload
            if not isinstance(rows, list):
                raise InputValidationError("JSON transcript must be a list or an object with a 'segments' list.")
            return _ordered([TranscriptSegment.model_validate(row) for row in rows])

        if suffix in {".srt", ".vtt", ".txt"}:
            lines = text.replace("\r", "").split("\n")
            segments: list[TranscriptSegment] = []
            if suffix == ".txt":
                for line_number, line in enumerate(lines, 1):
                    if not line.strip():
                        continue
                    interval = TXT_RANGE.match(line)
                    if interval:
                        start, end = _timestamp_string(interval[1]), _timestamp_string(interval[2])
                        segments.append(TranscriptSegment(start=start, end=end, text=interval["text"]))
                        continue
                    match = TEXT_LINE.match(line)
                    if not match:
                        raise InputValidationError(f"TXT line {line_number} must use '[HH:MM:SS.mmm] text' or a timestamp range.")
                    start = _time_match_to_seconds(match)
                    segments.append(TranscriptSegment(start=start, end=start + 1, text=match["text"]))
                return _ordered(segments)

            index = 0
            while index < len(lines):
                line = lines[index].strip()
                index += 1
                timing = _parse_range(line)
                if timing is None:
                    continue  # SRT sequence numbers, WEBVTT header, and blank lines.
                start, end = timing
                body = []
                while index < len(lines) and lines[index].strip():
                    body.append(lines[index].strip())
                    index += 1
                if not body:
                    raise InputValidationError(f"Transcript cue at {start}s has no text.")
                segments.append(TranscriptSegment(start=start, end=end, text=" ".join(body)))
            if not segments:
                raise InputValidationError("No timestamped transcript cues were found.")
            return _ordered(segments)
        raise InputValidationError("Unsupported transcript format. Use JSON, SRT, VTT, or timestamped TXT.")
    except (json.JSONDecodeError, ValueError, TypeError) as exc:
        if isinstance(exc, InputValidationError):
            raise
        raise InputValidationError(f"Invalid transcript: {exc}") from exc
