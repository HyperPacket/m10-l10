"""FastAPI application — recipe service.

This module wires the path operations, lifespan, and CORS middleware.

Discipline gates the autograder enforces:
- Neo4j driver, Weaviate client, spaCy pipeline, and the flan-t5-base
  generator are constructed exactly once per process inside `lifespan`.
- `CORSMiddleware` is registered with `allow_origins=[WEB_ORIGIN]`.
- `/extract`, `/kg/query`, `/rag/answer` use Pydantic shapes from
  `models.py` (no anonymous dicts; use Pydantic v2 idioms (model_dump, not the deprecated v1 serialization shortcut)).
- `/kg/query` converts `UnsupportedQueryError` to 422 with structured
  detail (`{"reason": "unsupported_question", "supported_patterns": [...]}`).
- `/readyz` probes Neo4j (`RETURN 1`) AND Weaviate (`client.is_ready()`)
  within 2 seconds; failure → 503.
- `/healthz` does NOT touch Neo4j or Weaviate.
"""
import os
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Security
from fastapi.middleware.cors import CORSMiddleware
from jose import JWTError, jwt as _jwt
from neo4j import GraphDatabase
from pydantic import BaseModel
import weaviate
import spacy
from sentence_transformers import SentenceTransformer

from .auth import (
    api_key_header,
    oauth2_scheme,
    authenticate_user,
    create_access_token,
)
from .deps import get_embedder, get_generator, get_nlp, get_session, get_weaviate
from .m8_rag.generator import load_generator
from .models import (
    ExtractRequest,
    ExtractResponse,
    HealthResponse,
    KGRequest,
    KGResponse,
    RAGRequest,
    RAGResponse,
    UnsupportedQueryDetail,
    ReadyDetail,
)
from .nlp import extract_entities
from .kg import wrap_kg_query, UnsupportedQueryError
from .rag import compose_rag
from .settings import Settings


# ---------------------------------------------------------------------------
# Compound auth dependencies
# ---------------------------------------------------------------------------

def _require_api_key_or_jwt(
    api_key: Optional[str] = Security(api_key_header),
    token: Optional[str] = Depends(oauth2_scheme),
) -> dict:
    """API key OR JWT — guards /extract, /kg/query, /rag/answer.

    Returns a dict on success so downstream handlers can inspect the
    caller identity if needed. Raises 401 for any missing/invalid
    credential.
    """
    if api_key is not None:
        valid = os.getenv("API_KEY_VALID")
        if api_key == valid:
            return {"sub": "api-key"}
    if token is not None:
        try:
            return _jwt.decode(
                token,
                os.getenv("JWT_SECRET"),
                algorithms=[os.getenv("JWT_ALGORITHM", "HS256")],
            )
        except JWTError:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
    raise HTTPException(status_code=401, detail="Missing credentials")


def _require_jwt_only(
    api_key: Optional[str] = Security(api_key_header),
    token: Optional[str] = Depends(oauth2_scheme),
) -> dict:
    """JWT only — guards /admin/echo.

    A valid API key yields 403 (credential is valid for /extract scope
    but not for admin scope). No valid credential at all yields 401.
    """
    if token is not None:
        try:
            return _jwt.decode(
                token,
                os.getenv("JWT_SECRET"),
                algorithms=[os.getenv("JWT_ALGORITHM", "HS256")],
            )
        except JWTError:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
    if api_key is not None and api_key == os.getenv("API_KEY_VALID"):
        raise HTTPException(status_code=403, detail="API key not accepted for admin scope")
    raise HTTPException(status_code=401, detail="Missing credentials")


# ---------------------------------------------------------------------------
# Login models
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---------------------------------------------------------------------------
# Application lifecycle
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Process-scoped resource setup and teardown."""
    settings = Settings()

    driver = GraphDatabase.driver(
        settings.neo4j_uri,
        auth=(settings.neo4j_user, settings.neo4j_password)
    )
    app.state.neo4j_driver = driver

    weaviate_client = weaviate.Client(settings.weaviate_url)
    app.state.weaviate_client = weaviate_client

    nlp = spacy.load("en_core_web_sm")
    app.state.nlp = nlp

    generator = load_generator()
    app.state.generator = generator

    embedder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
    app.state.embedder = embedder

    yield

    driver.close()


app = FastAPI(title="M10 Recipe Service", lifespan=lifespan)

settings = Settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.web_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Auth endpoints
# ---------------------------------------------------------------------------

@app.post("/auth/login", response_model=TokenResponse)
def login(req: LoginRequest):
    """Issue a signed JWT for valid dev-fixture credentials."""
    subject = authenticate_user(req.username, req.password)
    if subject is None:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token(subject=subject)
    return TokenResponse(access_token=token)


# ---------------------------------------------------------------------------
# Protected data endpoints
# ---------------------------------------------------------------------------

@app.post("/extract", response_model=ExtractResponse)
def extract(
    req: ExtractRequest,
    nlp=Depends(get_nlp),
    _auth: dict = Depends(_require_api_key_or_jwt),
):
    """Run spaCy NER on the input text; return entities ordered by `start`."""
    entities = extract_entities(req.text, nlp)
    return ExtractResponse(entities=entities)


@app.post("/kg/query", response_model=KGResponse)
def kg_query(
    req: KGRequest,
    session=Depends(get_session),
    _auth: dict = Depends(_require_api_key_or_jwt),
):
    """Run the W9B mapper and execute the resulting Cypher."""
    try:
        cypher, params = wrap_kg_query(req.question)
    except UnsupportedQueryError:
        from .w9b_mapper.shapes import SUPPORTED_PATTERNS
        raise HTTPException(
            status_code=422,
            detail=UnsupportedQueryDetail(
                reason="unsupported_question",
                supported_patterns=SUPPORTED_PATTERNS
            ).model_dump()
        )

    result = session.run(cypher, **params)
    rows = [record.data() for record in result]
    return KGResponse(cypher=cypher, rows=rows, count=len(rows))


@app.post("/rag/answer", response_model=RAGResponse)
def rag_answer(
    req: RAGRequest,
    weaviate_client=Depends(get_weaviate),
    generator=Depends(get_generator),
    embedder=Depends(get_embedder),
    _auth: dict = Depends(_require_api_key_or_jwt),
):
    """Retrieve → assemble → generate → cite → grounding check."""
    res = compose_rag(
        question=req.question,
        embedder=embedder,
        weaviate_client=weaviate_client,
        generator=generator,
        k=req.k
    )
    return RAGResponse(**res)


@app.get("/admin/echo")
def admin_echo(payload: dict = Depends(_require_jwt_only)):
    """Echo the decoded JWT payload. Requires JWT; API key yields 403."""
    return payload


# ---------------------------------------------------------------------------
# Health probes (unauthenticated)
# ---------------------------------------------------------------------------

@app.get("/healthz", response_model=HealthResponse)
def healthz():
    """Liveness probe. Does NOT touch Neo4j or Weaviate."""
    return HealthResponse(status="ok")


@app.get("/readyz", response_model=ReadyDetail)
def readyz(session=Depends(get_session), weaviate_client=Depends(get_weaviate)):
    """Readiness probe — 200 only if both backends are reachable."""
    neo4j_ok = False
    weaviate_ok = False

    try:
        res = session.run("RETURN 1")
        res.single()
        neo4j_ok = True
    except Exception:
        pass

    try:
        if weaviate_client.is_ready():
            weaviate_ok = True
    except Exception:
        pass

    if neo4j_ok and weaviate_ok:
        return ReadyDetail(neo4j="ok", weaviate="ok")
    raise HTTPException(
        status_code=503,
        detail=ReadyDetail(
            neo4j="ok" if neo4j_ok else "down",
            weaviate="ok" if weaviate_ok else "down"
        ).model_dump()
    )
