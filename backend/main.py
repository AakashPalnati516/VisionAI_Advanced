
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.vision import router as vision_router

app = FastAPI(
    title="VisionAI 2.0",
    description="Multimodal Vision-Language Understanding System",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "project": "VisionAI 2.0",
        "message": "Backend server is running successfully"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "project": "VisionAI 2.0",
        "backend": "FastAPI",
        "ai_model": "Qwen3-VL-2B-Instruct"
    }


app.include_router(vision_router)
