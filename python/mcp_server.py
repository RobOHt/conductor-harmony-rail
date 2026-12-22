"""Conductor Harmony Rail — Stdio JSON-RPC 2.0 Governed MCP Server (Zero Dependencies).

Supports BOTH:
  - Content-Length framed LSP/MCP stdio messages (`Content-Length: N\\r\\n\\r\\n{...}`)
  - Newline-delimited JSON-RPC (`{...}\\n`)

Replies using the same transport framing as the incoming request.
"""

from __future__ import annotations

import json
import os
import sys
from typing import Any, Dict, List, Optional, Tuple

# Ensure sibling import works whether run as `python python/mcp_server.py` or imported as module
_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

from harmony_engine import canonical_json, get_initial_portfolio_state, handle_mcp_tool_call

MCP_TOOLS: List[Dict[str, Any]] = [
    {
        "name": "get_portfolio_health",
        "description": "Returns RLS-filtered portfolio health summary, at-risk initiatives, contradiction flags, and ranked execution drift alerts.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "scope": {"type": "string", "description": "Optional scope descriptor"},
                "workstream": {"type": "string", "description": "Optional workstream ID or name filter"},
            },
            "additionalProperties": True,
        },
    },
    {
        "name": "query_kpis",
        "description": "Queries RLS-filtered GL-tagged financial KPIs with lock states and stale unconfirmed actual flags.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "metric": {"type": "string"},
                "period": {"type": "string"},
                "workstream": {"type": "string"},
                "onlyUnconfirmed": {"type": "boolean"},
            },
            "additionalProperties": True,
        },
    },
    {
        "name": "get_benefits_trace",
        "description": "Traces visible KPIs to General Ledger (GL) codes and risk-adjusted P&L realization. Denied (-32003) for roles without GL visibility.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "period": {"type": "string", "description": "Fiscal period e.g. FY26"},
            },
            "additionalProperties": True,
        },
    },
    {
        "name": "get_gate_status",
        "description": "Returns RLS-filtered stage gate states, overdue SLA days, pending approvers, locked fields, and automated checklist evaluations.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "initiativeId": {"type": "string"},
                "gateCode": {"type": "string", "enum": ["G1", "G2", "G3", "G4"]},
            },
            "additionalProperties": True,
        },
    },
    {
        "name": "savings_plan_read",
        "description": "Reads savings forecast vs target, exact headroom, and schedule slip financial exposure scoped to caller RLS permissions.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "workstream": {"type": "string"},
            },
            "additionalProperties": True,
        },
    },
    {
        "name": "create_flash_report",
        "description": "Drafts an executive Flash Report for an authorized initiative. Strictly queues as DRAFT (never auto-published).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "initiativeId": {"type": "string"},
                "template": {"type": "string"},
                "publish": {"type": "boolean"},
                "autoPublish": {"type": "boolean"},
            },
            "required": ["initiativeId"],
            "additionalProperties": True,
        },
    },
    {
        "name": "request_approval",
        "description": "Requests/nudges pending stage-gate approvers. Requires explicit humanConfirmed=true before logging reminders or mutating gate notes.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "gateId": {"type": "string"},
                "initiativeId": {"type": "string"},
                "gateCode": {"type": "string"},
                "humanConfirmed": {"type": "boolean"},
            },
            "additionalProperties": True,
        },
    },
]


class ConductorMcpSession:
    def __init__(self, default_persona: Optional[str] = None) -> None:
        self.state = get_initial_portfolio_state()
        self.default_persona = default_persona or os.environ.get("CONDUCTOR_PERSONA", "director")

    def handle_message(self, msg: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        method = msg.get("method")
        req_id = msg.get("id")
        is_notification = "id" not in msg or req_id is None

        if method == "initialize":
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {"tools": {}},
                    "serverInfo": {
                        "name": "conductor-harmony-rail",
                        "version": "1.0.0",
                    },
                },
            }

        if method == "notifications/initialized" or (
            isinstance(method, str) and method.startswith("notifications/")
        ):
            return None

        if method == "ping":
            return {"jsonrpc": "2.0", "id": req_id, "result": {}}

        if method == "tools/list":
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {"tools": MCP_TOOLS},
            }

        if method == "tools/call":
            params = msg.get("params") or {}
            tool_name = params.get("name", "")
            raw_args = params.get("arguments") or {}
            args = dict(raw_args) if isinstance(raw_args, dict) else {}

            caller_ctx = params.get("callerContext")
            if not isinstance(caller_ctx, dict):
                caller_ctx = args.pop("_callerContext", None)
            if not isinstance(caller_ctx, dict):
                caller_ctx = {}

            persona_id = caller_ctx.get("personaId") or args.get("personaId") or self.default_persona
            client = caller_ctx.get("client") or "Claude"
            human_confirmed = caller_ctx.get("humanConfirmed")
            if human_confirmed is None and "humanConfirmed" in args:
                human_confirmed = args.get("humanConfirmed")

            engine_req = {
                "jsonrpc": "2.0",
                "id": str(req_id) if req_id is not None else "notif",
                "method": "tools/call",
                "params": {
                    "name": tool_name,
                    "arguments": args,
                    "callerContext": {
                        "personaId": persona_id,
                        "client": client,
                        **(
                            {"humanConfirmed": bool(human_confirmed)}
                            if human_confirmed is not None
                            else {}
                        ),
                    },
                },
            }
            dispatched = handle_mcp_tool_call(self.state, engine_req)
            self.state = dispatched["state"]
            resp = dispatched["response"]

            if is_notification:
                return None

            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [
                        {
                            "type": "text",
                            "text": canonical_json(resp),
                        }
                    ],
                    "structuredContent": resp,
                    "isError": not resp["ok"],
                },
            }

        if is_notification:
            return None

        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {
                "code": -32601,
                "message": f"Method not found: {method}",
            },
        }


def _read_message(stream: Any) -> Tuple[Optional[Dict[str, Any]], str]:
    """Read either a Content-Length framed message or a newline-delimited JSON line."""
    while True:
        line = stream.readline()
        if not line:
            return None, "eof"
        stripped = line.strip()
        if not stripped:
            continue

        # Newline-delimited JSON
        if stripped.startswith(b"{"):
            return json.loads(stripped.decode("utf-8")), "ndjson"

        # Content-Length framed LSP/MCP headers
        headers: Dict[str, str] = {}
        cur = line
        while True:
            text_line = cur.decode("ascii", errors="replace").strip()
            if not text_line:
                break
            if ":" in text_line:
                k, v = text_line.split(":", 1)
                headers[k.strip().lower()] = v.strip()
            cur = stream.readline()
            if not cur:
                break

        content_len = int(headers.get("content-length", "0"))
        if content_len <= 0:
            continue
        body = stream.read(content_len)
        if not body:
            return None, "eof"
        return json.loads(body.decode("utf-8")), "framed"


def _write_message(stream: Any, payload: Dict[str, Any], mode: str) -> None:
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if mode == "framed":
        header = f"Content-Length: {len(encoded)}\r\n\r\n".encode("ascii")
        stream.write(header)
        stream.write(encoded)
    else:
        stream.write(encoded + b"\n")
    stream.flush()


def main() -> None:
    session = ConductorMcpSession()
    in_stream = sys.stdin.buffer
    out_stream = sys.stdout.buffer

    while True:
        try:
            msg, mode = _read_message(in_stream)
        except Exception as exc:
            err = {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": f"Parse error: {exc}"},
            }
            _write_message(out_stream, err, "ndjson")
            continue

        if msg is None:
            break

        reply = session.handle_message(msg)
        if reply is not None:
            _write_message(out_stream, reply, mode)


if __name__ == "__main__":
    main()
