"""NFR-13: request IDs and structured request logging."""

import logging

import pytest
from fastapi.testclient import TestClient


def test_response_carries_generated_request_id(client: TestClient) -> None:
    first = client.get("/api/health")
    second = client.get("/api/health")

    assert len(first.headers["X-Request-ID"]) >= 16
    assert first.headers["X-Request-ID"] != second.headers["X-Request-ID"]


def test_incoming_request_id_is_echoed(client: TestClient) -> None:
    response = client.get("/api/health", headers={"X-Request-ID": "abc-123"})

    assert response.headers["X-Request-ID"] == "abc-123"


def test_unsafe_incoming_request_id_is_replaced(client: TestClient) -> None:
    response = client.get("/api/health", headers={"X-Request-ID": "bad id\twith junk" + "x" * 200})

    assert response.headers["X-Request-ID"].isalnum()
    assert len(response.headers["X-Request-ID"]) <= 128


def test_each_request_is_logged_with_request_id(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.INFO, logger="cdis.request"):
        client.get("/api/health", headers={"X-Request-ID": "log-me-1"})

    records = [r for r in caplog.records if r.name == "cdis.request"]
    assert len(records) == 1
    record = records[0]
    assert record.request_id == "log-me-1"  # type: ignore[attr-defined]
    assert record.method == "GET"  # type: ignore[attr-defined]
    assert record.path == "/api/health"  # type: ignore[attr-defined]
    assert record.status_code == 200  # type: ignore[attr-defined]
    assert record.duration_ms >= 0  # type: ignore[attr-defined]
