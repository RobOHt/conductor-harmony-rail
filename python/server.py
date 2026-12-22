"""Conductor Harmony Rail — Zero-Dependency Python WSGI Server.

Serves REST/JSON endpoints backed by python/harmony_engine.py with full CORS headers:
  GET  /api/health
  GET  /api/drift?persona=director
  POST /api/recipe   (or GET /api/recipe?persona=director&query=...&chart=bar)
  POST /api/playbook (or GET /api/playbook?question=...)
  POST /api/mcp
  GET  /api/eval60
"""

from __future__ import annotations

import json
import os
import sys
from typing import Any, Callable, Dict, Iterable, List, Tuple
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

from harmony_engine import (
    ask_playbook,
    canonical_json,
    compile_and_run_recipe,
    compute_drift_alerts,
    get_initial_portfolio_state,
    handle_mcp_tool_call,
    run_eval_suite_60,
)

CORS_HEADERS: List[Tuple[str, str]] = [
    ("Access-Control-Allow-Origin", "*"),
    ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"),
    ("Access-Control-Allow-Headers", "Content-Type, Authorization"),
]


class HarmonyWsgiApp:
    def __init__(self) -> None:
        self.state = get_initial_portfolio_state()

    def _json_response(
        self, start_response: Callable[..., Any], status: str, payload: Any
    ) -> List[bytes]:
        body = canonical_json(payload).encode("utf-8")
        headers = [
            ("Content-Type", "application/json; charset=utf-8"),
            ("Content-Length", str(len(body))),
            *CORS_HEADERS,
        ]
        start_response(status, headers)
        return [body]

    def _read_json_body(self, environ: Dict[str, Any]) -> Dict[str, Any]:
        length_str = environ.get("CONTENT_LENGTH") or "0"
        length = int(length_str) if length_str.isdigit() else 0
        if length <= 0:
            return {}
        raw = environ["wsgi.input"].read(length)
        return json.loads(raw.decode("utf-8"))

    def __call__(
        self, environ: Dict[str, Any], start_response: Callable[..., Any]
    ) -> Iterable[bytes]:
        method = environ.get("REQUEST_METHOD", "GET").upper()
        path = environ.get("PATH_INFO", "/")
        qs = parse_qs(environ.get("QUERY_STRING", ""))

        if method == "OPTIONS":
            start_response("204 No Content", list(CORS_HEADERS))
            return [b""]

        if path == "/api/health" and method == "GET":
            return self._json_response(
                start_response,
                "200 OK",
                {
                    "ok": True,
                    "service": "conductor-harmony-rail",
                    "asOfDate": self.state["asOfDate"],
                    "portfolioName": self.state["portfolioName"],
                    "initiativeCount": len(self.state["initiatives"]),
                    "kpiCount": len(self.state["kpis"]),
                    "mcpToolCount": 7,
                },
            )

        if path == "/api/drift" and method == "GET":
            persona = qs.get("persona", ["director"])[0]
            alerts = compute_drift_alerts(self.state, persona)
            return self._json_response(
                start_response,
                "200 OK",
                {"personaId": persona, "count": len(alerts), "alerts": alerts},
            )

        if path == "/api/recipe" and method in ("GET", "POST"):
            try:
                body = self._read_json_body(environ) if method == "POST" else {}
            except Exception as exc:
                return self._json_response(
                    start_response, "400 Bad Request", {"ok": False, "error": f"Invalid JSON: {exc}"}
                )
            persona = body.get("personaId") or qs.get("persona", ["director"])[0]
            query = body.get("query") or qs.get("query", [""])[0]
            chart = body.get("requestedChartType") or (qs.get("chart", [None])[0])
            res = compile_and_run_recipe(self.state, persona, str(query), chart)
            status = "200 OK" if res.get("ok") else "400 Bad Request"
            return self._json_response(start_response, status, res)

        if path == "/api/playbook" and method in ("GET", "POST"):
            try:
                body = self._read_json_body(environ) if method == "POST" else {}
            except Exception as exc:
                return self._json_response(
                    start_response, "400 Bad Request", {"ok": False, "error": f"Invalid JSON: {exc}"}
                )
            question = body.get("question") or qs.get("question", [""])[0]
            ans = ask_playbook(self.state, str(question))
            return self._json_response(start_response, "200 OK", ans)

        if path == "/api/mcp" and method == "POST":
            try:
                body = self._read_json_body(environ)
            except Exception as exc:
                return self._json_response(
                    start_response, "400 Bad Request", {"ok": False, "error": f"Invalid JSON: {exc}"}
                )
            if "params" not in body or "name" not in body["params"]:
                return self._json_response(
                    start_response,
                    "400 Bad Request",
                    {"ok": False, "error": "Expected JSON-RPC 2.0 MCP tools/call payload"},
                )
            req = {
                "jsonrpc": "2.0",
                "id": str(body.get("id", "http-1")),
                "method": "tools/call",
                "params": body["params"],
            }
            dispatched = handle_mcp_tool_call(self.state, req)
            if not body.get("stateless", False):
                self.state = dispatched["state"]
            return self._json_response(start_response, "200 OK", dispatched["response"])

        if path == "/api/eval60" and method == "GET":
            summary = run_eval_suite_60()
            return self._json_response(start_response, "200 OK", summary)

        return self._json_response(
            start_response,
            "404 Not Found",
            {"ok": False, "error": f"Unknown endpoint: {method} {path}"},
        )


def create_app() -> HarmonyWsgiApp:
    return HarmonyWsgiApp()


def main() -> None:
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8765"))
    app = create_app()
    with make_server(host, port, app) as httpd:
        print(f"Conductor Harmony Rail WSGI server listening on http://{host}:{port}")
        httpd.serve_forever()


if __name__ == "__main__":
    main()
