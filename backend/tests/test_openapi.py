"""FR-22 and NFR-14: OpenAPI docs with examples for every endpoint."""

from typing import Any

from fastapi.testclient import TestClient


def test_docs_page_is_served(client: TestClient) -> None:
    response = client.get("/docs")

    assert response.status_code == 200
    assert "swagger" in response.text.lower()


def _resolve(spec: dict[str, Any], schema: dict[str, Any]) -> dict[str, Any]:
    while "$ref" in schema:
        name = schema["$ref"].rsplit("/", 1)[-1]
        schema = spec["components"]["schemas"][name]
    return schema


def _has_examples(spec: dict[str, Any], media: dict[str, Any]) -> bool:
    if "example" in media or "examples" in media:
        return True
    schema = _resolve(spec, media.get("schema", {}))
    if "examples" in schema:
        return True
    items = schema.get("properties", {}).get("items")  # Page[T] envelopes
    if items and "items" in items:
        return "examples" in _resolve(spec, items["items"])
    return False


def test_every_operation_documents_examples_and_errors(client: TestClient) -> None:
    spec = client.get("/openapi.json").json()
    problems: list[str] = []

    for path, operations in spec["paths"].items():
        for method, operation in operations.items():
            name = f"{method.upper()} {path}"
            body = operation.get("requestBody", {}).get("content", {}).get("application/json")
            if body and not _has_examples(spec, body):
                problems.append(f"{name}: request body has no example")

            responses = operation["responses"]
            for code, response in responses.items():
                media = response.get("content", {}).get("application/json")
                if code.startswith("2") and media and not _has_examples(spec, media):
                    problems.append(f"{name}: {code} response has no example")

            error_schemas = [
                _resolve(spec, r["content"]["application/json"]["schema"]).get("title")
                for code, r in responses.items()
                if code[0] in "45" and code != "422" and "content" in r
            ]
            if "ErrorResponse" not in error_schemas:
                problems.append(f"{name}: no documented error using ErrorResponse")

    assert problems == []
