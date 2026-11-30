"""Clean-machine boot smoke check for SvaraBridge.

Starts the FastAPI application with built frontend assets, verifies health,
all SPA routes, room pairing, WebSocket relay offers/commits, and monotonic
turn_id reconnect replay, then exits cleanly.
"""
import asyncio
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from uuid import uuid4

import websockets

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ("/", "/patient", "/phrases", "/decks", "/voice", "/sos", "/profile", "/desk", "/lab")


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def fetch(url: str, method: str = "GET", payload: dict | None = None) -> tuple[int, bytes]:
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=5) as resp:
        return resp.status, resp.read()


def wait_ready(origin: str, proc: subprocess.Popen) -> dict:
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Server exited early with code {proc.returncode}")
        try:
            code, body = fetch(f"{origin}/api/health")
            if code == 200:
                return json.loads(body)
        except Exception:
            time.sleep(0.25)
    raise TimeoutError("Server did not respond on /api/health within 20s")


async def verify_ws_replay(origin: str, room_id: str, patient_token: str, desk_token: str) -> None:
    ws_url = origin.replace("http://", "ws://") + "/api/relay"
    headers = {"Origin": origin}
    async with (
        websockets.connect(ws_url, additional_headers=headers) as p_ws,
        websockets.connect(ws_url, additional_headers=headers) as d_ws,
    ):
        await p_ws.send(json.dumps({"room_id": room_id, "token": patient_token}))
        await d_ws.send(json.dumps({"room_id": room_id, "token": desk_token}))
        p_snap = json.loads(await p_ws.recv())
        d_snap = json.loads(await d_ws.recv())
        assert p_snap["type"] == "room.snapshot" and d_snap["type"] == "room.snapshot"

        offer_id_evt = str(uuid4())
        await d_ws.send(json.dumps({
            "type": "desk.offer",
            "event_id": offer_id_evt,
            "slot": {"date": "2026-12-04", "time": "17:00", "timezone": "Asia/Kolkata"},
        }))
        d_offer = json.loads(await d_ws.recv())
        _ = json.loads(await d_ws.recv())  # command.ack
        p_offer = json.loads(await p_ws.recv())
        assert p_offer["type"] == "desk.offer"

        turn_id = str(uuid4())
        await p_ws.send(json.dumps({
            "type": "patient.commit",
            "event_id": str(uuid4()),
            "turn_id": turn_id,
            "revision": 1,
            "approved_text": "नहीं, शुक्रवार पाँच बजे ठीक नहीं है।",
            "intent": "decline",
            "offer_id": d_offer["appointment"]["offer_id"],
        }))
        _ = json.loads(await p_ws.recv())  # patient.message
        _ = json.loads(await p_ws.recv())  # command.ack
        _ = json.loads(await d_ws.recv())  # patient.message

        # Drop patient WS, emit a new desk offer while patient is offline, then replay by last_turn_id.
        await p_ws.close()
        await d_ws.send(json.dumps({
            "type": "desk.offer",
            "event_id": str(uuid4()),
            "slot": {"date": "2026-11-30", "time": "16:00", "timezone": "Asia/Kolkata"},
        }))
        _ = json.loads(await d_ws.recv())
        _ = json.loads(await d_ws.recv())

        async with websockets.connect(ws_url, additional_headers=headers) as p_reconnected:
            await p_reconnected.send(json.dumps({
                "room_id": room_id,
                "token": patient_token,
                "last_turn_id": turn_id,
            }))
            replayed_offer = json.loads(await p_reconnected.recv())
            resumed = json.loads(await p_reconnected.recv())
            assert replayed_offer["type"] == "desk.offer", replayed_offer
            assert resumed["type"] == "room.resumed" and resumed["replayed"] == 1, resumed


def main() -> None:
    dist = ROOT / "web" / "dist"
    if not (dist / "index.html").is_file():
        raise FileNotFoundError(f"Missing built web client at {dist}")

    port = free_port()
    origin = f"http://127.0.0.1:{port}"
    with tempfile.TemporaryDirectory() as tmp:
        env = {
            **os.environ,
            "SVARA_WEB_DIST": str(dist),
            "SVARA_VOICE_MODELS": str(Path(tmp) / "models"),
            "SVARA_VOICE_PROFILES": str(Path(tmp) / "profiles"),
        }
        proc = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "api.main:app", "--host", "127.0.0.1", "--port", str(port)],
            cwd=str(ROOT),
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
        try:
            health = wait_ready(origin, proc)
            assert health.get("app") == "ready", health

            for route in ROUTES:
                code, body = fetch(f"{origin}{route}")
                assert code == 200, (route, code)
                assert b'id="root"' in body, f"Missing SPA root on {route}"

            code, room_body = fetch(f"{origin}/api/rooms", method="POST")
            assert code == 201, code
            room = json.loads(room_body)
            code, join_body = fetch(
                f"{origin}/api/rooms/join",
                method="POST",
                payload={"room_id": room["room_id"], "invite": room["invite"]},
            )
            assert code == 200, code
            desk = json.loads(join_body)
            assert "token" in desk
            asyncio.run(verify_ws_replay(origin, room["room_id"], room["token"], desk["token"]))
            print(f"smoke_boot OK ({origin}): health={health}")
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)


if __name__ == "__main__":
    main()
