#!/usr/bin/env python3
"""Muse bridge for the talking portrait.

Runs on the same Linux box as Meta's Muse gadget service (the official Linux SDK). The portrait's server sends a
question here over HTTPS; this hands it to the gadget service, waits for Muse's answer and sends it back.

Standard library only. Locked with a long random secret that lives only on this box and in Cloudflare.

    POST /ask   Authorization: Bearer <secret>   {"question": "...", "asker": "Boris"}
             -> {"ok": true, "reply": "..."}  or  {"ok": false, "error": "..."}
    GET  /health                                 -> {"ok": true}   (no secret needed, says nothing else)
"""
import hmac, json, os, secrets, socket, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("MUSE_BRIDGE_PORT", "8790"))
SOCKET = os.environ.get("MUSEGADGET_SOCKET", "/run/musegadget/musegadget.sock")
SECRET_FILE = os.environ.get("MUSE_BRIDGE_SECRET_FILE", "/etc/muse-bridge/secret")
SESSION_ID = os.environ.get("MUSE_BRIDGE_SESSION", "lady-ruby")   # a side chat, so her questions stay out of the main chat
WAIT_S = int(os.environ.get("MUSE_BRIDGE_WAIT", "90"))
MAX_QUESTION = 1000
PER_MINUTE = 6                                                    # plenty for a portrait, little for anyone abusing it

def load_secret(create=False):
    try:
        s = open(SECRET_FILE).read().strip()
        if len(s) >= 32: return s
    except FileNotFoundError:
        pass
    if not create: sys.exit(f"No secret in {SECRET_FILE}. Run: sudo python3 muse_bridge.py --new-secret")
    os.makedirs(os.path.dirname(SECRET_FILE), exist_ok=True)
    s = secrets.token_urlsafe(36)
    fd = os.open(SECRET_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f: f.write(s + "\n")
    return s

def ask_muse(question, asker):
    framing = (f"(From the talking portrait on the wall at home. {asker} is asking out loud and the answer will be "
               f"spoken aloud in the room, so keep it short, plain and speakable: two or three sentences, no lists or links.)\n\n")
    req = {"message": framing + question, "session_id": SESSION_ID, "wait": WAIT_S}
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as s:
        s.settimeout(WAIT_S + 30)
        s.connect(SOCKET)
        s.sendall(json.dumps(req).encode() + b"\n")
        reply = json.loads(s.makefile("rb").readline() or b"{}")
    if not reply.get("ok"):
        return None, str(reply.get("error") or "Muse did not take the message")
    text = reply.get("reply")
    if not isinstance(text, str) or not text.strip():
        return None, "Muse did not answer in time"
    return text.strip(), None

class Handler(BaseHTTPRequestHandler):
    secret = ""
    hits = []
    lock = threading.Lock()
    server_version = "muse-bridge"

    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)

    def log_message(self, fmt, *args):   # one short line per request, never the question or the answer
        sys.stderr.write("%s %s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), fmt % args))

    def do_GET(self):
        self._send(200, {"ok": True}) if self.path == "/health" else self._send(404, {"ok": False})

    def do_POST(self):
        if self.path != "/ask": return self._send(404, {"ok": False})
        auth = self.headers.get("authorization", "")
        if not hmac.compare_digest(auth.encode(), f"Bearer {self.secret}".encode()):
            time.sleep(1); return self._send(401, {"ok": False, "error": "bad secret"})
        with self.lock:
            now = time.time(); Handler.hits = [t for t in Handler.hits if now - t < 60]
            if len(Handler.hits) >= PER_MINUTE: return self._send(429, {"ok": False, "error": "too many questions, wait a minute"})
            Handler.hits.append(now)
        try:
            n = int(self.headers.get("content-length", "0"))
            body = json.loads(self.rfile.read(min(n, 8192)) or b"{}")
        except ValueError:
            return self._send(400, {"ok": False, "error": "not JSON"})
        question = str(body.get("question", "")).strip()[:MAX_QUESTION]
        asker = str(body.get("asker", "someone")).strip()[:40] or "someone"
        if not question: return self._send(400, {"ok": False, "error": "no question"})
        try:
            reply, err = ask_muse(question, asker)
        except OSError as e:
            return self._send(503, {"ok": False, "error": f"the Muse gadget service is not reachable ({e.__class__.__name__})"})
        self._send(200, {"ok": True, "reply": reply} if reply else {"ok": False, "error": err})

def main():
    if "--new-secret" in sys.argv:
        if os.path.exists(SECRET_FILE): os.remove(SECRET_FILE)
        s = load_secret(create=True)
        print("New bridge secret saved to", SECRET_FILE)
        print("Copy this one line into Cloudflare (see README), then keep it nowhere else:\n")
        print(s)
        return
    if "--print-secret" in sys.argv:
        print(load_secret()); return
    Handler.secret = load_secret()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)   # only Tailscale Funnel reaches it from outside
    print(f"muse-bridge listening on 127.0.0.1:{PORT}, side chat '{SESSION_ID}'", file=sys.stderr)
    srv.serve_forever()

if __name__ == "__main__":
    main()
