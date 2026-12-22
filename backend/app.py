import hashlib
import json
import secrets
import sqlite3
import time
from contextlib import closing, asynccontextmanager
from collections import defaultdict, deque
from threading import Lock
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import FastAPI, Request, HTTPException, Response, Depends, Body
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field
from .farm import Farm, Language, demo
from .language import ROOT, MODELS, SPEECH, LOCK, transcribe
from .adviser import advise
from .schemes import directory, suggestions

DB = ROOT / "farms.sqlite"
hasher = PasswordHasher()
attempts = defaultdict(deque)
guard = Lock()

def connect():
    conn = sqlite3.connect(DB, timeout=10, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn

@asynccontextmanager
async def startup(app):
    with closing(connect()) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users(
          id INTEGER PRIMARY KEY, email TEXT UNIQUE, password TEXT, name TEXT, farm TEXT,
          revision INTEGER DEFAULT 0, guest_until INTEGER);
        CREATE TABLE IF NOT EXISTS sessions(
          token TEXT PRIMARY KEY, owner INTEGER REFERENCES users ON DELETE CASCADE, expires INTEGER);
        CREATE TABLE IF NOT EXISTS turns(
          id INTEGER PRIMARY KEY, owner INTEGER REFERENCES users ON DELETE CASCADE, content TEXT);
        CREATE INDEX IF NOT EXISTS chat_owner ON turns(owner,id);
        """)
    yield

app = FastAPI(lifespan=startup, docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost","127.0.0.1","testserver"])

@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.method != "GET" and request.headers.get("sec-fetch-site") == "cross-site":
        return JSONResponse({"detail":"Cross-site request blocked."},403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def current(request: Request):
    with closing(connect()) as db:
        row = db.execute("SELECT users.* FROM sessions JOIN users ON users.id=sessions.owner WHERE token=? AND expires>?",
                         (digest(request.cookies.get("agri","")),time.time())).fetchone()
    if row is None:
        raise HTTPException(401, "Please sign in again.")
    return row

def throttle(request, bucket, limit):
    with guard:
        times = attempts[(request.client.host,bucket)]
        now = time.monotonic()
        while times and times[0] < now-60:
            times.popleft()
        if len(times)>=limit:
            raise HTTPException(429,"Please wait one minute before trying again.")
        times.append(now)

class Account(BaseModel):
    name: str = Field(default="",max_length=100)
    email: str = Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$", max_length=254)
    password: str = Field(min_length=8,max_length=128)
    remember: bool = False

def session(db, uid, response, remember=False):
    now = int(time.time())
    seconds = 30*86400 if remember else 86400
    token = secrets.token_urlsafe(32)
    db.execute("DELETE FROM sessions WHERE expires<=?",(now,))
    db.execute("DELETE FROM users WHERE guest_until<=?",(now,))
    db.execute("INSERT INTO sessions VALUES (?,?,?)",(digest(token),uid,now+seconds))
    response.set_cookie("agri",token,httponly=True,samesite="strict",max_age=seconds if remember else None)
    return {"ok":True}

@app.post("/api/signup")
def signup(data:Account, request:Request, response:Response):
    throttle(request, "auth", 20)
    if not data.name.strip():
        raise HTTPException(400,"Enter your name.")
    with closing(connect()) as db:
        try:
            uid = db.execute("INSERT INTO users (email,password,name) VALUES (?,?,?)",
                             (data.email.lower(),hasher.hash(data.password),data.name.strip())).lastrowid
        except sqlite3.IntegrityError:
            raise HTTPException(409,"This email is already registered. Please sign in.")
        return session(db,uid,response,data.remember)

@app.post("/api/login")
def login(data:Account, request:Request, response:Response):
    throttle(request,"auth",20)
    with closing(connect()) as db:
        user = db.execute("SELECT * FROM users WHERE email=?",(data.email.lower(),)).fetchone()
        try:
            if not user or not hasher.verify(user["password"],data.password):
                raise HTTPException(401,"Incorrect email or password.")
        except VerificationError:
            raise HTTPException(401,"Incorrect email or password.")
        return session(db,user["id"],response,data.remember)

@app.post("/api/demo")
def preview(request:Request,response:Response):
    throttle(request,"auth",20)
    with closing(connect()) as db:
        farm = demo()
        uid = db.execute("INSERT INTO users(name,farm,guest_until) VALUES (?,?,?)",
                         (farm.name,farm.model_dump_json(),time.time()+86400)).lastrowid
        return session(db,uid,response)

@app.post("/api/logout")
def logout(request: Request,response:Response):
    with closing(connect()) as db:
        key = digest(request.cookies.get("agri",""))
        db.execute("DELETE FROM users WHERE guest_until IS NOT NULL AND id IN (SELECT owner FROM sessions WHERE token=?)",(key,))
        db.execute("DELETE FROM sessions WHERE token=?",(key,))
    response.delete_cookie("agri")
    return {"ok":True}

def history(db,owner):
    rows = db.execute("SELECT content FROM turns WHERE owner=? ORDER BY id DESC LIMIT 50",(owner,)).fetchall()
    return [json.loads(r[0]) for r in reversed(rows)]

@app.get("/api/me")
def me(user=Depends(current)):
    with closing(connect()) as db:
        return dict(name=user["name"],email=user["email"],revision=user["revision"],
                    farm=json.loads(user["farm"] or "null"), history=history(db,user["id"]),
                    speech={k:v for k,v in SPEECH.items() if (MODELS/k/"model.safetensors").exists()})

@app.put("/api/farm")
def save(farm:Farm,revision:int,user=Depends(current)):
    with closing(connect()) as db:
        result = db.execute("UPDATE users SET farm=?,name=?,revision=revision+1 WHERE id=? AND revision=?",
                            (farm.model_dump_json(),farm.name,user["id"],revision))
        if not result.rowcount:
            raise HTTPException(409,"This farm changed in another tab. Reload before editing.")
    return {"farm":farm,"revision":revision+1}

def saved_farm(user=Depends(current)):
    if not user["farm"]:
        raise HTTPException(400, "Complete your farm profile first.")
    return Farm.model_validate_json(user["farm"])

@app.get("/api/schemes")
def schemes(farm=Depends(saved_farm)):
    return {"schemes": directory(farm.state)}

@app.post("/api/schemes")
def scheme_guidance(request:Request, farm=Depends(saved_farm)):
    throttle(request, "schemes", 6)
    return {"guidance": suggestions(farm)}

class Question(BaseModel):
    question:str = Field(min_length=1,max_length=2000)
    language:Language
    compare:bool=False

@app.post("/api/ask")
def ask(data:Question,request:Request,user=Depends(current)):
    throttle(request,"chat",12)
    if not user["farm"] or not data.question.strip():
        raise HTTPException(400,"Complete your profile and ask a question.")
    with closing(connect()) as db:
        prior = history(db,user["id"])
        result = advise(Farm.model_validate_json(user["farm"]),prior,data.question,data.language,data.compare)
        if result.get("answer"):
            db.execute("INSERT INTO turns(owner,content) VALUES (?,?)",(user["id"],json.dumps(result,ensure_ascii=False)))
    return result

@app.delete("/api/history")
def clear(user=Depends(current)):
    with closing(connect()) as db:
        db.execute("DELETE FROM turns WHERE owner=?",(user["id"],))
    return {"ok":True}

@app.post("/api/speech")
def speech(lang:Language,request:Request,pcm:bytes=Body(media_type="application/octet-stream"),user=Depends(current)):
    throttle(request,"voice",10)
    if not 6400 <= len(pcm) <= 960000 or len(pcm)%2:
        raise HTTPException(400,"Record between 0.2 and 30 seconds.")
    if not (MODELS/lang/"model.safetensors").exists():
        raise HTTPException(503,"Voice model missing. Run python install_models.py "+lang)
    try:
        with LOCK:
            text = transcribe(lang,pcm)
    except ValueError:
        raise HTTPException(400,"No clear speech detected. Please try again.")
    except Exception:
        raise HTTPException(503,"Could not run the local speech model. Check its installation.")
    if not text:
        raise HTTPException(400,"No speech detected.")
    return {"text":text,"model":SPEECH[lang]}

if (ROOT/"dist").exists():
    app.mount("/",StaticFiles(directory=ROOT/"dist",html=True),name="client")
