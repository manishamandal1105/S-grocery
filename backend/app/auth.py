from dataclasses import dataclass
from fastapi import Header, HTTPException
from .supabase_client import supabase_get_user


@dataclass
class AuthenticatedUser:
    id: str
    email: str | None
    token: str


async def get_current_user(authorization: str | None = Header(default=None)) -> AuthenticatedUser:
    """Verify Bearer JWT against Supabase Auth and return the authenticated shop owner."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer authorization token")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty authorization token")

    user_data = await supabase_get_user(token)
    user_id = user_data.get("id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid user payload")

    return AuthenticatedUser(
        id=user_id,
        email=user_data.get("email"),
        token=token,
    )
