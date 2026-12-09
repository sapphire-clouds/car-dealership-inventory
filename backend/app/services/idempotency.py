"""Idempotency-Key support for POST /api/purchases and POST /api/restocks (FR-25).

The stored response is written in the same transaction as the record it describes, so a
retry either finds both or neither. Only successful responses are stored: a refused
request changed nothing and may be retried with the same key.
"""

import hashlib
import json
from dataclasses import dataclass

from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import AppError, IdempotentReplay
from app.models import IdempotencyKey


@dataclass(frozen=True)
class IdempotentRequest:
    scope: str
    key: str
    fingerprint: str


def _fingerprint(payload: BaseModel) -> str:
    canonical = json.dumps(payload.model_dump(mode="json"), sort_keys=True)
    return hashlib.sha256(canonical.encode()).hexdigest()


def _check_existing(db: Session, request: IdempotentRequest) -> None:
    stored = db.get(IdempotencyKey, (request.scope, request.key))
    if stored is None:
        return
    if stored.fingerprint != request.fingerprint:
        raise AppError(
            409,
            "IDEMPOTENCY_KEY_REUSED",
            "This Idempotency-Key was already used with a different request body",
            {"key": request.key},
        )
    raise IdempotentReplay(stored.status_code, json.loads(stored.response_body))


def begin(db: Session, scope: str, key: str | None, payload: BaseModel) -> IdempotentRequest | None:
    """Replay a stored response if ``key`` was seen; otherwise describe the new request."""
    if key is None:
        return None
    request = IdempotentRequest(scope=scope, key=key, fingerprint=_fingerprint(payload))
    _check_existing(db, request)
    return request


def remember(
    db: Session, request: IdempotentRequest | None, status_code: int, response: BaseModel
) -> None:
    """Stage the response in the current transaction. The caller commits."""
    if request is None:
        return
    db.add(
        IdempotencyKey(
            scope=request.scope,
            key=request.key,
            fingerprint=request.fingerprint,
            status_code=status_code,
            response_body=json.dumps(response.model_dump(mode="json")),
        )
    )


def commit(db: Session, request: IdempotentRequest | None) -> None:
    """Commit; if a concurrent request with the same key won, replay its response."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if request is None:
            raise
        _check_existing(db, request)
        raise
