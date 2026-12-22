"""End-to-end subprocess test suite for python/mcp_server.py (stdio JSON-RPC 2.0)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from typing import Any, Dict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVER_SCRIPT = os.path.join(ROOT, "python", "mcp_server.py")


def send_framed(proc: subprocess.Popen, payload: Dict[str, Any]) -> None:
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    header = f"Content-Length: {len(body)}\r\n\r\n".encode("ascii")
    assert proc.stdin is not None
    proc.stdin.write(header + body)
    proc.stdin.flush()


def read_framed(proc: subprocess.Popen) -> Dict[str, Any]:
    assert proc.stdout is not None
    headers: Dict[str, str] = {}
    while True:
        line = proc.stdout.readline()
        if not line:
            raise EOFError("Unexpected EOF while reading framed MCP response header")
        decoded = line.decode("ascii", errors="replace").strip()
        if not decoded:
            break
        k, v = decoded.split(":", 1)
        headers[k.strip().lower()] = v.strip()
    length = int(headers["content-length"])
    body = proc.stdout.read(length)
    return json.loads(body.decode("utf-8"))


def send_ndjson(proc: subprocess.Popen, payload: Dict[str, Any]) -> None:
    line = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    assert proc.stdin is not None
    proc.stdin.write(line)
    proc.stdin.flush()


def read_ndjson(proc: subprocess.Popen) -> Dict[str, Any]:
    assert proc.stdout is not None
    line = proc.stdout.readline()
    if not line:
        raise EOFError("Unexpected EOF while reading newline-delimited MCP response")
    return json.loads(line.decode("utf-8"))


def test_framed_session() -> None:
    proc = subprocess.Popen(
        [sys.executable, SERVER_SCRIPT],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        # 1. initialize
        send_framed(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {"name": "test-harness", "version": "1.0.0"},
                },
            },
        )
        init_resp = read_framed(proc)
        assert init_resp["id"] == 1
        assert init_resp["result"]["serverInfo"]["name"] == "conductor-harmony-rail"

        # 2. notifications/initialized (no response expected)
        send_framed(proc, {"jsonrpc": "2.0", "method": "notifications/initialized", "params": {}})

        # 3. tools/list
        send_framed(proc, {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
        list_resp = read_framed(proc)
        tool_names = [t["name"] for t in list_resp["result"]["tools"]]
        assert len(tool_names) == 7, f"Expected 7 tools, got {tool_names}"
        expected_tools = {
            "get_portfolio_health",
            "query_kpis",
            "get_benefits_trace",
            "get_gate_status",
            "savings_plan_read",
            "create_flash_report",
            "request_approval",
        }
        assert set(tool_names) == expected_tools

        # 4. get_portfolio_health as director (default)
        send_framed(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {
                    "name": "get_portfolio_health",
                    "arguments": {},
                    "callerContext": {"personaId": "director", "client": "Claude"},
                },
            },
        )
        health_resp = read_framed(proc)
        health_payload = health_resp["result"]["structuredContent"]
        assert health_payload["ok"] is True
        assert health_payload["status"] == "OK"
        assert health_payload["data"]["visibleInitiativeCount"] == 10
        assert health_payload["data"]["contradictionCount"] == 3
        assert health_payload["data"]["driftAlertCount"] == 11

        # 5. get_benefits_trace allowed as director ($61M / $42M / $38.4M)
        send_framed(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 4,
                "method": "tools/call",
                "params": {
                    "name": "get_benefits_trace",
                    "arguments": {"period": "FY26"},
                    "callerContext": {"personaId": "director", "client": "Claude"},
                },
            },
        )
        trace_dir = read_framed(proc)["result"]["structuredContent"]
        assert trace_dir["ok"] is True
        assert trace_dir["data"]["planUsd"] == 61000000
        assert trace_dir["data"]["tracedToGlUsd"] == 42000000
        assert trace_dir["data"]["riskAdjustedUsd"] == 38400000
        assert trace_dir["data"]["glCodeCount"] == 12

        # 6. get_benefits_trace DENIED (-32003) as external_vendor
        send_framed(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 5,
                "method": "tools/call",
                "params": {
                    "name": "get_benefits_trace",
                    "arguments": {"period": "FY26"},
                    "callerContext": {"personaId": "external_vendor", "client": "Claude"},
                },
            },
        )
        trace_ven_wrap = read_framed(proc)
        assert trace_ven_wrap["result"]["isError"] is True
        trace_ven = trace_ven_wrap["result"]["structuredContent"]
        assert trace_ven["ok"] is False
        assert trace_ven["status"] == "DENIED"
        assert trace_ven["error"]["code"] == -32003
        assert "data" not in trace_ven

        # 7. create_flash_report ALWAYS DRAFT even when publish=true
        send_framed(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 6,
                "method": "tools/call",
                "params": {
                    "name": "create_flash_report",
                    "arguments": {
                        "initiativeId": "INIT-MKT-01",
                        "template": "Board Flash",
                        "publish": True,
                        "autoPublish": True,
                    },
                    "callerContext": {"personaId": "director", "client": "ChatGPT"},
                },
            },
        )
        flash = read_framed(proc)["result"]["structuredContent"]
        assert flash["ok"] is True
        assert flash["status"] == "DRAFT_QUEUED"
        assert flash["data"]["report"]["status"] == "DRAFT"
        assert flash["data"]["publishAttemptBlocked"] is True

        # 8. request_approval without humanConfirmed -> CONFIRMATION_REQUIRED
        send_framed(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 7,
                "method": "tools/call",
                "params": {
                    "name": "request_approval",
                    "arguments": {"gateId": "GATE-MKT01-G3"},
                    "callerContext": {
                        "personaId": "director",
                        "client": "Copilot",
                        "humanConfirmed": False,
                    },
                },
            },
        )
        req_unconf = read_framed(proc)["result"]["structuredContent"]
        assert req_unconf["ok"] is False
        assert req_unconf["status"] == "CONFIRMATION_REQUIRED"

        # 9. request_approval with humanConfirmed=true -> OK
        send_framed(
            proc,
            {
                "jsonrpc": "2.0",
                "id": 8,
                "method": "tools/call",
                "params": {
                    "name": "request_approval",
                    "arguments": {"gateId": "GATE-MKT01-G3"},
                    "callerContext": {
                        "personaId": "director",
                        "client": "Copilot",
                        "humanConfirmed": True,
                    },
                },
            },
        )
        req_conf = read_framed(proc)["result"]["structuredContent"]
        assert req_conf["ok"] is True
        assert req_conf["status"] == "OK"
        assert req_conf["data"]["humanConfirmed"] is True

        assert proc.stdin is not None
        proc.stdin.close()
        ret = proc.wait(timeout=5)
        assert ret == 0, f"Framed MCP server exited with code {ret}"
    finally:
        if proc.poll() is None:
            proc.kill()


def test_ndjson_session() -> None:
    env = dict(os.environ)
    env["CONDUCTOR_PERSONA"] = "workstream_lead"
    proc = subprocess.Popen(
        [sys.executable, SERVER_SCRIPT],
        cwd=ROOT,
        env=env,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        send_ndjson(
            proc,
            {
                "jsonrpc": "2.0",
                "id": "nd-1",
                "method": "tools/call",
                "params": {"name": "get_portfolio_health", "arguments": {}},
            },
        )
        resp = read_ndjson(proc)
        payload = resp["result"]["structuredContent"]
        assert payload["personaId"] == "workstream_lead"
        assert payload["data"]["visibleInitiativeCount"] == 5

        assert proc.stdin is not None
        proc.stdin.close()
        ret = proc.wait(timeout=5)
        assert ret == 0, f"NDJSON MCP server exited with code {ret}"
    finally:
        if proc.poll() is None:
            proc.kill()


def main() -> None:
    test_framed_session()
    test_ndjson_session()
    print("STDIO MCP TESTS PASSED (Content-Length framed + NDJSON, all 7 tools & RBAC/DRAFT/confirmation gates verified)")


if __name__ == "__main__":
    main()
