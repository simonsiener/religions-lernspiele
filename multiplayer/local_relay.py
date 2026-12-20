#!/usr/bin/env python3
"""Local-only replacement for the Worker, for a teacher's two-device LAN test.
Install websockets>=14. Start with python multiplayer/local_relay.py.
Serve repository via python -m http.server 8000 separately. Never expose this
unencrypted development relay to the public internet.
"""
import asyncio, json, re
from urllib.parse import urlsplit, parse_qs
from websockets.asyncio.server import serve
ROOMS = {}
async def handler(ws):
    url = urlsplit(ws.request.path)
    match = re.fullmatch(r"/room/([A-Z0-9]{10})", url.path)
    role = parse_qs(url.query).get("role", [""])[0]
    if not match or role not in ("host", "guest"):
        await ws.close(1008, "Invalid room")
        return
    code = match[1]
    room = ROOMS.get(code)
    if role == "host":
        if room:
            await ws.send(json.dumps({"type":"error","message":"Raum bereits belegt."}))
            await ws.close(1008)
            return
        room = ROOMS[code] = {"host":ws}
    else:
        if not room or "guest" in room:
            await ws.send(json.dumps({"type":"error","message":"Raum nicht gefunden oder voll."}))
            await ws.close(1008)
            return
        room["guest"] = ws
    try:
        await ws.send(json.dumps({"type":"welcome"}))
        if role == "guest":
            for peer in list(room.values()):
                await peer.send(json.dumps({"type":"ready"}))
        async for message in ws:
            if not isinstance(message, str) or len(message)>65536: continue
            try: m=json.loads(message)
            except ValueError: continue
            if not isinstance(m,dict): continue
            allowed = ("state",) if role=="host" else ("input","answer")
            if m.get("type") not in allowed: continue
            peer=room.get("guest" if role=="host" else "host")
            if peer:
                await peer.send(message)
    finally:
        if ROOMS.get(code) is room: ROOMS.pop(code, None)
        peer=room.get("guest" if role=="host" else "host")
        if peer:
            try: await peer.send(json.dumps({"type":"peer-left"})); await peer.close()
            except Exception: pass
async def main():
    async with serve(handler, "0.0.0.0", 8765, max_size=65536, ping_interval=20):
        print("LAN test relay listening on port 8765 (local network only).", flush=True)
        await asyncio.Future()
if __name__ == "__main__": asyncio.run(main())
