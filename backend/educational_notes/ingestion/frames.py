from __future__ import annotations

import io
import json
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import BinaryIO, Iterable

from PIL import Image, UnidentifiedImageError

from ..schemas import FrameReference
from .errors import InputValidationError

SUPPORTED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
TIMESTAMP_NAME = re.compile(
    r"(?:^|_)(?P<h>\d{2})-(?P<m>\d{2})-(?P<s>\d{2})-(?P<ms>\d{1,3})(?=\.[^.]+$)"
)


@dataclass(frozen=True)
class FrameAsset:
    reference: FrameReference
    content: bytes


def _timestamp_from_filename(filename: str) -> float:
    match = TIMESTAMP_NAME.search(filename)
    if not match:
        raise InputValidationError(
            f"Frame '{filename}' has no timestamp. Add it to a manifest or use "
            "the frame_000001_00-00-12-500.png naming format."
        )
    hours, minutes, seconds, milliseconds = (int(v) for v in match.groups())
    if minutes > 59 or seconds > 59:
        raise InputValidationError(f"Frame '{filename}' contains an invalid timestamp.")
    return hours * 3600 + minutes * 60 + seconds + milliseconds / (10 ** len(match["ms"]))


def _check_image(filename: str, content: bytes) -> None:
    try:
        with Image.open(io.BytesIO(content)) as image:
            image.verify()
            if image.format and f".{image.format.lower()}" not in SUPPORTED_IMAGE_EXTENSIONS:
                raise InputValidationError(f"Frame '{filename}' has unsupported image data.")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise InputValidationError(f"Frame '{filename}' is not a readable image: {exc}") from exc


def _normalize_assets(entries: Iterable[tuple[str, bytes]], manifest: str | bytes | dict | None) -> list[FrameAsset]:
    file_map: dict[str, bytes] = {}
    for filename, content in entries:
        path = PurePosixPath(filename.replace("\\", "/"))
        if path.is_absolute() or ".." in path.parts:
            raise InputValidationError(f"Unsafe frame path in archive: '{filename}'.")
        clean_name = path.name
        if Path(clean_name).suffix.lower() not in SUPPORTED_IMAGE_EXTENSIONS:
            continue
        if clean_name in file_map:
            raise InputValidationError(f"Duplicate frame filename '{clean_name}'.")
        _check_image(clean_name, content)
        file_map[clean_name] = content

    if not file_map:
        raise InputValidationError("No supported PNG, JPG, JPEG, or WEBP frames were found.")

    if manifest is None:
        refs = [FrameReference(filename=name, timestamp=_timestamp_from_filename(name)) for name in file_map]
    else:
        try:
            data = json.loads(manifest) if isinstance(manifest, (str, bytes)) else manifest
            rows = data["frames"] if isinstance(data, dict) else data
            if not isinstance(rows, list):
                raise ValueError("'frames' must be a list")
            refs = [FrameReference.model_validate(row) for row in rows]
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as exc:
            raise InputValidationError(f"Invalid frame manifest: {exc}") from exc

    names: set[str] = set()
    for ref in refs:
        if Path(ref.filename).name != ref.filename:
            raise InputValidationError(f"Manifest filename must be a basename: '{ref.filename}'.")
        if ref.filename in names:
            raise InputValidationError(f"Manifest contains duplicate frame '{ref.filename}'.")
        names.add(ref.filename)
        if ref.filename not in file_map:
            raise InputValidationError(f"Manifest references missing frame '{ref.filename}'.")

    unreferenced = sorted(set(file_map) - names)
    if unreferenced:
        raise InputValidationError("Frames missing from manifest: " + ", ".join(unreferenced))
    refs.sort(key=lambda item: item.timestamp)
    return [FrameAsset(reference=ref, content=file_map[ref.filename]) for ref in refs]


def load_frame_directory(directory: str | Path, manifest: str | bytes | dict | None = None) -> list[FrameAsset]:
    root = Path(directory)
    if not root.is_dir():
        raise InputValidationError(f"Frame directory does not exist: '{root}'.")
    entries = []
    for path in root.iterdir():
        if path.is_file() and path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS:
            try:
                entries.append((path.name, path.read_bytes()))
            except OSError as exc:
                raise InputValidationError(f"Cannot read frame '{path.name}': {exc}") from exc
    return _normalize_assets(entries, manifest)


def load_frame_zip(source: bytes | BinaryIO, manifest: str | bytes | dict | None = None) -> list[FrameAsset]:
    try:
        with zipfile.ZipFile(io.BytesIO(source) if isinstance(source, bytes) else source) as archive:
            entries = []
            for info in archive.infolist():
                if info.is_dir():
                    continue
                path = PurePosixPath(info.filename.replace("\\", "/"))
                if path.is_absolute() or ".." in path.parts:
                    raise InputValidationError(f"Unsafe path in frame archive: '{info.filename}'.")
                if path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS:
                    entries.append((info.filename, archive.read(info)))
            return _normalize_assets(entries, manifest)
    except zipfile.BadZipFile as exc:
        raise InputValidationError("The uploaded frame archive is not a valid ZIP file.") from exc
