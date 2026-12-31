"""Offline receipt intake. Only raw file bytes come from the uploader."""
from hashlib import sha256

from . import receipt216
from .xlsx import MAX_BYTES


MAX_FILES = 8


def intake(db, channel, plan, files, registry, admissions, layouts=None):
    """Replace the scoped result even when the new submission is empty or invalid."""
    def conflict():
        return receipt216.record(db, channel, plan, [{}])

    if not isinstance(files, list) or len(files) > MAX_FILES:
        return conflict()
    if any(type(raw) is not bytes or not 0 < len(raw) <= MAX_BYTES for raw in files):
        return conflict()

    documents = []
    for raw in files:
        digest = sha256(raw).hexdigest()
        meta = admissions.get(digest) if isinstance(admissions, dict) else None
        if not isinstance(meta, dict) or meta.get("sha256") != digest:
            return conflict()
        documents.append((raw, meta))
    return receipt216.accept(db, channel, plan, documents, registry, layouts)
