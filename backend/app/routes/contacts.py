import json
import pathlib
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from ..models.contact import Contact, ContactCompletion
from ..core.ws_manager import manager

router = APIRouter(prefix="/api", tags=["contacts"])

DATA_FILE = pathlib.Path(__file__).parent.parent / "data" / "contacts.json"


class DeleteRequest(BaseModel):
    name: str


def load_contacts():
    if not DATA_FILE.exists():
        return []
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def save_contacts(data):
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=4, ensure_ascii=False)


@router.get("/contacts")
async def get_all_contacts():
    """Returns all contacts with their call status."""
    return load_contacts()


@router.post("/contacts")
async def add_contact(contact: Contact):
    """Adds a new contact to the list."""
    contacts = load_contacts()
    if any(c["Name"] == contact.Name for c in contacts):
        raise HTTPException(status_code=409, detail=f"Contact '{contact.Name}' already exists")
    contacts.append(contact.model_dump())
    save_contacts(contacts)
    await manager.broadcast({"type": "contacts_updated"})
    return {"status": "added", "contact": contact.model_dump()}


@router.post("/contacts/delete")
async def delete_contact(req: DeleteRequest):
    """Removes a contact by name."""
    contacts = load_contacts()
    updated = [c for c in contacts if c["Name"] != req.name]
    if len(updated) == len(contacts):
        raise HTTPException(status_code=404, detail=f"Contact '{req.name}' not found")
    save_contacts(updated)
    await manager.broadcast({"type": "contacts_updated"})
    return {"status": "deleted", "name": req.name}


@router.post("/contacts/reset")
async def reset_all_contacts():
    """Resets all contacts to Called=no so they can be called again."""
    contacts = load_contacts()
    for c in contacts:
        c["Called"] = "no"
    save_contacts(contacts)
    await manager.broadcast({"type": "contacts_updated"})
    return {"status": "reset", "count": len(contacts)}


@router.get("/queue")
async def get_queue():
    """Returns contacts not yet called. Used by the agent orchestrator."""
    contacts = load_contacts()
    return [c for c in contacts if str(c.get("Called", "no")).lower() == "no"]


@router.post("/complete")
async def mark_complete(completion_data: ContactCompletion):
    """Marks a contact as called. Called by the agent after finishing a call."""
    contacts = load_contacts()
    for contact in contacts:
        if contact.get("Name") == completion_data.name:
            contact["Called"] = "yes"
            save_contacts(contacts)
            await manager.broadcast({"type": "contacts_updated"})
            return {"status": "success", "message": f"'{completion_data.name}' marked as called"}
    raise HTTPException(status_code=404, detail=f"Contact '{completion_data.name}' not found")
