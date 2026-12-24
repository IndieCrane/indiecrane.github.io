"""Loopback-only functional preview. No external requests."""
import argparse
from hashlib import sha256
from contextlib import closing
from http import cookies
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, unquote, urlsplit

SITE = Path(__file__).resolve().parent.parent
PAGES = {"patient-s-remedy", "no-thank-you", "catalyst-wake", "club-suicide"}
SCHEMA = """
CREATE TABLE IF NOT EXISTS comments(
 id INTEGER PRIMARY KEY, page TEXT NOT NULL, nickname TEXT NOT NULL,
 body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
 reply TEXT NOT NULL DEFAULT '',
 created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS limits(bucket TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS limits_time ON limits(created);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
"""


class Rejected(Exception):
    def __init__(self, status, code):
        self.status = status
        self.code = code


def string(data, name, maximum, required=False):
    value = data.get(name, "")
    if not isinstance(value, str) or len(value.strip()) > maximum or (required and not value.strip()):
        raise Rejected(400, "invalid")
    return value.strip()


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, *_args):
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def respond(self, data, status=200, cookie=None):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get("Host") != self.server.origin.removeprefix("http://"):
            return self.send_error(403)
        path = unquote(urlsplit(self.path).path)
        demo = SITE / "feedback" / "demo-tracks.js"
        if path == "/assets/site-data.js" and demo.exists():
            data = (SITE / "assets" / "site-data.js").read_bytes() + b"\n" + demo.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if path.startswith("/api/"):
            return self.route(False)
        if re.fullmatch(r"/assets/(?:preview-media/(?:preview-[12]\.wav|my-blue-sky-home\.mp3)|music/my-blue-sky-home\.mp3)", path):
            audio = SITE / path.lstrip("/")
            if audio.is_file():
                return self.serve_demo_audio(audio)
        allowed = path in {"/", "/index.html", "/friends.html", "/reviews.html", "/game.html", "/top-games.html", "/otome.html", "/waiting.html", "/feedback/admin.html"}
        allowed |= path in {f"/projects/{page}.html" for page in PAGES}
        if path.startswith("/assets/"):
            asset = (SITE / path.lstrip("/")).resolve()
            allowed |= asset.is_relative_to(SITE / "assets") and asset.is_file()
        if not allowed:
            return self.send_error(404)
        super().do_GET()

    def serve_demo_audio(self, path):
        data = path.read_bytes()
        size = len(data)
        start, end, status = 0, size - 1, 200
        range_value = self.headers.get("Range")
        if range_value:
            match = re.fullmatch(r"bytes=(\d{0,12})-(\d{0,12})", range_value)
            if match and match[1]:
                start = int(match[1])
                end = min(int(match[2]), end) if match[2] else end
            elif match and match[2]:
                start = max(0, size - int(match[2]))
            if not match or not any(match.groups()) or start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
            status = 206
        self.send_response(status)
        self.send_header("Content-Type", "audio/mpeg" if path.suffix == ".mp3" else "audio/wav")
        self.send_header("Accept-Ranges", "bytes")
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        self.wfile.write(data[start:end + 1])

    def do_HEAD(self):
        self.send_error(405)

    def do_POST(self):
        if self.headers.get("Host") != self.server.origin.removeprefix("http://"):
            return self.send_error(403)
        self.route(True)

    def session(self, db):
        jar = cookies.SimpleCookie(self.headers.get("Cookie", ""))
        token = jar.get("crane_session")
        if not token:
            raise Rejected(401, "login")
        found = db.execute("SELECT 1 FROM sessions WHERE token=? AND expires>?", (token.value, int(time.time()))).fetchone()
        if not found:
            raise Rejected(401, "login")
        return token.value

    def limit(self, db, action, window, count):
        now = int(time.time())
        bucket = action + ":" + self.client_address[0]
        db.execute("BEGIN IMMEDIATE")
        db.execute("DELETE FROM limits WHERE created < ?", (now - 3600,))
        used = db.execute("SELECT count(*) FROM limits WHERE bucket=? AND created>?", (bucket, now-window)).fetchone()[0]
        if used >= count:
            raise Rejected(429, "rate")
        db.execute("INSERT INTO limits VALUES(?,?)", (bucket, now))
        db.commit()

    def read_data(self):
        if self.headers.get("Origin") != self.server.origin:
            raise Rejected(403, "origin")
        if self.headers.get_content_type() != "application/json":
            raise Rejected(415, "invalid")
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > 16_384:
                raise Rejected(413, "invalid")
            data = json.loads(self.rfile.read(max(0, length)))
        except (ValueError, UnicodeError):
            raise Rejected(400, "invalid") from None
        if not isinstance(data, dict):
            raise Rejected(400, "invalid")
        return data

    def route(self, post):
        try:
            path = urlsplit(self.path)
            with closing(sqlite3.connect(self.server.database)) as db, db:
                db.row_factory = sqlite3.Row
                db.execute("PRAGMA foreign_keys=ON")
                data = self.read_data() if post else {}
                if path.path == "/api/comments":
                    return self.comments(db, path, post, data)
                if path.path == "/api/reactions":
                    return self.reactions(db, path, post, data)
                if path.path == "/api/releases" and not post:
                    return self.respond({}, 503)
                if path.path == "/api/login" and post:
                    self.limit(db, "login", 600, 8)
                    if not secrets.compare_digest(string(data, "password", 200).encode(), self.server.password.encode()):
                        raise Rejected(401, "login")
                    token = secrets.token_urlsafe(32)
                    now = int(time.time())
                    db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
                    db.execute("INSERT INTO sessions VALUES(?,?)", (token, now + 3600))
                    db.commit()
                    return self.respond({}, cookie=f"crane_session={token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=3600")
                if path.path.startswith("/api/admin/"):
                    return self.admin(db, path.path, post, data)
                raise Rejected(404, "missing")
        except Rejected as error:
            self.respond({"error": error.code}, error.status)
        except sqlite3.Error:
            self.respond({"error": "server"}, 500)

    def comments(self, db, path, post, data):
        page = string(data, "page", 60) if post else parse_qs(path.query).get("page", [""])[0]
        if page not in PAGES:
            raise Rejected(404, "missing")
        if not post:
            rows = db.execute("""SELECT id,nickname,body,reply,created FROM comments
                             WHERE page=? AND status='approved' ORDER BY id DESC LIMIT 100""", (page,))
            return self.respond([dict(row) for row in rows])
        if data.keys() - {"page", "nickname", "body", "website"}:
            raise Rejected(400, "invalid")
        self.limit(db, "comment", 600, 5)
        if string(data, "website", 100):
            raise Rejected(400, "invalid")
        name = string(data, "nickname", 50, True)
        body = string(data, "body", 2000, True)
        if re.search(r"[\w.+-]+@[\w.-]+\.[\w-]+", name + " " + body):
            raise Rejected(400, "private_info")
        db.execute("INSERT INTO comments(page,nickname,body,created) VALUES(?,?,?,?)",
                   (page, name, body, int(time.time())))
        db.commit()
        return self.respond({"status": "pending"}, 201)

    def reactions(self, db, path, post, data):
        if not post:
            data = {key: vals[0] for key, vals in parse_qs(path.query).items()}
        target = string(data, "target", 80, True)
        visitor = string(data, "visitor", 36, True)
        if target not in {"patch:" + page for page in PAGES} or not re.fullmatch(r"[a-f0-9-]{36}", visitor):
            raise Rejected(400, "invalid")
        voter = sha256(visitor.encode()).hexdigest()
        if post:
            if data.get("liked") is not True:
                raise Rejected(400, "invalid")
            self.limit(db, "reaction", 600, 15)
            statement = "INSERT OR IGNORE INTO reactions VALUES(?,?)"
            db.execute(statement, (target, voter))
            db.commit()
        row = db.execute("""SELECT COALESCE((SELECT total FROM reaction_totals WHERE target=?),0) AS total,
                          EXISTS(SELECT 1 FROM reactions WHERE target=? AND visitor=?) AS liked""",
                         (target, target, voter)).fetchone()
        return self.respond(dict(row))

    def admin(self, db, route, post, data):
        token = self.session(db)
        if route == "/api/admin/logout" and post:
            db.execute("DELETE FROM sessions WHERE token=?", (token,))
            db.commit()
            return self.respond({}, cookie="crane_session=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0")
        if route == "/api/admin/comments" and not post:
            pending = db.execute("SELECT count(*) FROM comments WHERE status='pending'").fetchone()[0]
            unprocessed = db.execute("SELECT count(*) FROM comments WHERE status='pending' OR reply=''").fetchone()[0]
            rows = db.execute("""SELECT id,page,nickname,body,status,reply,created FROM comments
                              ORDER BY (status='pending') DESC,id DESC LIMIT 200""")
            return self.respond({"pending": pending, "unprocessed": unprocessed, "entries": [dict(row) for row in rows]})
        match = re.fullmatch(r"/api/admin/moderate/(\d{1,12})", route)
        if not match or not post:
            raise Rejected(404, "missing")
        ident = int(match[1])
        row = db.execute("SELECT * FROM comments WHERE id=?", (ident,)).fetchone()
        if not row:
            raise Rejected(404, "missing")
        action = data.get("action")
        if action == "delete":
            db.execute("DELETE FROM comments WHERE id=?", (ident,))
        elif action in ("approve", "hide"):
            db.execute("UPDATE comments SET status=? WHERE id=?", ("approved" if action == "approve" else "pending", ident))
        elif action == "reply":
            reply = string(data, "reply", 2000, True)
            if row["status"] != "approved":
                raise Rejected(409, "pending")
            if re.search(r"[\w.+-]+@[\w.-]+\.[\w-]+", reply):
                raise Rejected(400, "private_info")
            db.execute("UPDATE comments SET reply=? WHERE id=?", (reply, ident))
        else:
            raise Rejected(400, "invalid")
        db.commit()
        return self.respond({})


def create_server(port, database, password):
    with closing(sqlite3.connect(database)) as db:
        db.executescript(SCHEMA)
        db.executescript((SITE / "feedback" / "migrations" / "0003_reactions.sql").read_text(encoding="utf-8"))
    server = ThreadingHTTPServer(("127.0.0.1", port), PreviewHandler)
    server.database = database
    server.password = password
    server.origin = f"http://127.0.0.1:{server.server_port}"
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", default=8765, type=int)
    parser.add_argument("--database", type=Path, default=SITE.parent / "feedback-text-preview.sqlite")
    parser.add_argument("--open", action="store_true", help="Open a project page in the default browser")
    args = parser.parse_args()
    password = secrets.token_urlsafe(18)
    with create_server(args.port, args.database, password) as server:
        print(f"{server.origin}/index.html", flush=True)
        print(f"{server.origin}/feedback/admin.html", flush=True)
        print(f"Temporary local admin password: {password}", flush=True)
        if args.open:
            import webbrowser

            webbrowser.open(f"{server.origin}/index.html")
        server.serve_forever()
