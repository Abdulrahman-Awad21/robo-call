from pydantic import BaseModel


class Contact(BaseModel):
    Name: str
    Phone: str
    Called: str = "no"


class ContactCompletion(BaseModel):
    name: str
