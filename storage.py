"""One private desktop workspace with optimistic locking and transactional recovery."""
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse

LIMIT = 12_000_000

def connect():
    path = Path(os.getenv("BRIEFGUARD_DB") or Path(os.getenv("LOCALAPPDATA", Path.home())) / "BriefGuard" / "projects.db")
    path.parent.mkdir(exist_ok=True, parents=True)
    db = sqlite3.connect(path, timeout=5)
    with db:
        db.execute("BEGIN IMMEDIATE")
        version = db.execute("pragma user_version").fetchone()[0]
        if version > 1:
            raise HTTPException(409, "Newer database format")
        if not version:
            db.execute("CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY, rev INTEGER, body TEXT, previous TEXT)")
            db.execute("INSERT OR IGNORE INTO workspace VALUES(1,0,'null',NULL)")
            db.execute("pragma user_version=1")
    return db

def load(previous=False):
    with closing(connect()) as db:
        rev, body, older = db.execute("SELECT rev, body, previous FROM workspace WHERE id=1").fetchone()
        return dict(rev=rev, data=json.loads((older or "null") if previous else body))

def save(rev, data):
    if not isinstance(data,dict) or data.get("schema") != 1 or not isinstance(data.get("projects"),list):
        raise HTTPException(422,"Invalid workspace")
    body=json.dumps(data,ensure_ascii=False,allow_nan=False)
    with closing(connect()) as db, db:
        if not db.execute("UPDATE workspace SET previous=body, body=?, rev=rev+1 WHERE id=1 AND rev=?", (body,rev)).rowcount:
            raise HTTPException(409,"Workspace changed in another tab")
    return {"rev":rev+1}

def install(app):
    @app.middleware("http")
    async def protect(request:Request,call_next):
        origin=request.headers.get("origin")
        if request.url.hostname not in ("127.0.0.1","localhost","testserver") or (origin and origin!=str(request.base_url).rstrip("/")):
            return JSONResponse({},403)
        response=await call_next(request)
        response.headers.update({"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer"})
        return response

    @app.get("/api/workspace")
    def read(previous:bool=False):
        return load(previous)

    @app.put("/api/workspace")
    async def write(request: Request):
        if request.headers.get("content-type","").split(";")[0]!="application/json":
            raise HTTPException(415)
        buf=bytearray()
        async for chunk in request.stream():
            if len(buf)+len(chunk)>LIMIT:
                raise HTTPException(413)
            buf.extend(chunk)
        try:
            obj=json.loads(buf)
            return save(int(obj["rev"]),obj["data"])
        except (KeyError,ValueError,TypeError,RecursionError,OverflowError):
            raise HTTPException(422,"Invalid workspace")

