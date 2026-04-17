import pathlib
import re
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api", tags=["personas"])

PERSONAS_DIR = (
    pathlib.Path(__file__).parent.parent.parent.parent / "agent" / "personas"
)

_SAFE_NAME = re.compile(r'^[a-zA-Z0-9_]+$')


def _validate_name(name: str):
    if not _SAFE_NAME.match(name):
        raise HTTPException(status_code=400, detail="Persona name must be alphanumeric/underscore only")


class PersonaCreate(BaseModel):
    name: str
    content: str


class PersonaUpdate(BaseModel):
    content: str


@router.get("/personas")
def list_personas():
    PERSONAS_DIR.mkdir(exist_ok=True)
    return [
        {"name": p.stem, "content": p.read_text(encoding="utf-8")}
        for p in sorted(PERSONAS_DIR.glob("*.txt"))
    ]


@router.post("/personas", status_code=201)
def create_persona(body: PersonaCreate):
    _validate_name(body.name)
    path = PERSONAS_DIR / f"{body.name}.txt"
    if path.exists():
        raise HTTPException(status_code=409, detail=f"Persona '{body.name}' already exists")
    PERSONAS_DIR.mkdir(exist_ok=True)
    path.write_text(body.content, encoding="utf-8")
    return {"name": body.name, "content": body.content}


@router.put("/personas/{name}")
def update_persona(name: str, body: PersonaUpdate):
    _validate_name(name)
    path = PERSONAS_DIR / f"{name}.txt"
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Persona '{name}' not found")
    path.write_text(body.content, encoding="utf-8")
    return {"name": name, "content": body.content}


@router.delete("/personas/{name}", status_code=204)
def delete_persona(name: str):
    _validate_name(name)
    path = PERSONAS_DIR / f"{name}.txt"
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Persona '{name}' not found")
    path.unlink()
