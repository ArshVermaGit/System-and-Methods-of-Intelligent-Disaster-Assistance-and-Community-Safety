"""File storage service for streaming uploads, hash calculation, and path isolation."""

import hashlib
import uuid
from pathlib import Path
from typing import Tuple

from fastapi import UploadFile

from backend.app.core.config import get_settings
from backend.app.core.errors import FileTooLargeError, UnsupportedFormatError

ALLOWED_EXTENSIONS = {
    ".tif": ".tif",
    ".tiff": ".tif",
    ".h5": ".h5",
    ".hdf5": ".h5",
}


def get_safe_extension(filename: str) -> str:
    """Extract and validate safe normalized extension from original filename."""
    lower_name = filename.lower()
    for ext, normalized in ALLOWED_EXTENSIONS.items():
        if lower_name.endswith(ext):
            return normalized
    raise UnsupportedFormatError(
        f"Unsupported file format for '{filename}'. Allowed extensions: .tif, .tiff, .h5, .hdf5",
        details={"filename": filename, "allowed": list(ALLOWED_EXTENSIONS.keys())},
    )


def save_uploaded_file_sync(
    upload_file: UploadFile,
    prefix: str = "dataset_",
) -> Tuple[Path, str, int]:
    """Synchronously stream an uploaded file to storage while validating size and hash."""
    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024

    ext = get_safe_extension(upload_file.filename or "")

    uploads_dir = settings.storage_path / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)

    safe_name = f"{prefix}{uuid.uuid4().hex}{ext}"
    dest_path = uploads_dir / safe_name

    hasher = hashlib.sha256()
    total_bytes = 0
    chunk_size = 64 * 1024  # 64KB chunks

    try:
        with open(dest_path, "wb") as buffer:
            while True:
                chunk = upload_file.file.read(chunk_size)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise FileTooLargeError(
                        f"Uploaded file exceeds limit of {settings.MAX_UPLOAD_MB}MB.",
                        details={"max_mb": settings.MAX_UPLOAD_MB, "received_bytes": total_bytes},
                    )
                hasher.update(chunk)
                buffer.write(chunk)
    except Exception:
        if dest_path.exists():
            dest_path.unlink(missing_ok=True)
        raise

    return dest_path, hasher.hexdigest(), total_bytes


async def save_uploaded_file(
    upload_file: UploadFile,
    prefix: str = "dataset_",
) -> Tuple[Path, str, int]:
    """Stream an uploaded file to storage while validating size and computing SHA-256.

    Returns:
        (saved_path, sha256_hexdigest, size_bytes)

    Raises:
        FileTooLargeError: If file exceeds MAX_UPLOAD_MB.
        UnsupportedFormatError: If file extension is not supported.
    """
    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024

    ext = get_safe_extension(upload_file.filename or "")

    uploads_dir = settings.storage_path / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)

    # Generate isolated safe filename: never use user-controlled string in destination path
    safe_name = f"{prefix}{uuid.uuid4().hex}{ext}"
    dest_path = uploads_dir / safe_name

    hasher = hashlib.sha256()
    total_bytes = 0
    chunk_size = 64 * 1024  # 64KB chunks

    try:
        with open(dest_path, "wb") as buffer:
            while True:
                chunk = await upload_file.read(chunk_size)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise FileTooLargeError(
                        f"Uploaded file exceeds limit of {settings.MAX_UPLOAD_MB}MB.",
                        details={"max_mb": settings.MAX_UPLOAD_MB, "received_bytes": total_bytes},
                    )
                hasher.update(chunk)
                buffer.write(chunk)
    except Exception:
        # Clean up partial upload on failure
        if dest_path.exists():
            dest_path.unlink(missing_ok=True)
        raise

    return dest_path, hasher.hexdigest(), total_bytes
