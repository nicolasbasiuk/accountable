from fastapi import APIRouter

# Needs no sign-in: npm run dev, npm start and Render's health check ask before anyone signs in.
router = APIRouter(prefix="/api")


@router.get("/health")
def get_health():
    return {"app": "accountable", "ready": True}
