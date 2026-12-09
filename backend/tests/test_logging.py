"""NFR-13: logs are JSON and include the request ID."""

import json
import logging

from app.logging_config import JsonFormatter
from app.middleware import request_id_var


def test_json_formatter_emits_json_with_request_id() -> None:
    record = logging.LogRecord("cdis.test", logging.INFO, __file__, 1, "hello %s", ("world",), None)
    record.status_code = 201
    token = request_id_var.set("req-42")
    try:
        line = JsonFormatter().format(record)
    finally:
        request_id_var.reset(token)

    payload = json.loads(line)
    assert payload["message"] == "hello world"
    assert payload["level"] == "INFO"
    assert payload["logger"] == "cdis.test"
    assert payload["request_id"] == "req-42"
    assert payload["status_code"] == 201
    assert "timestamp" in payload
