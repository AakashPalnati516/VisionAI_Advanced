
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from PIL import Image, UnidentifiedImageError
from io import BytesIO

from backend.services.vision_service import analyze_image

router = APIRouter(prefix="/api/v2", tags=["Vision AI"])


@router.post("/analyze")
def analyze(
    file: UploadFile = File(...),
    question: str = Form(
        "Describe this image in detail. Identify the objects, people, activities and surroundings."
    )
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a valid image."
        )

    try:
        image = Image.open(BytesIO(file.file.read())).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid image."
        )

    try:
        result = analyze_image(image, question)
        return {
            "success": True,
            "filename": file.filename,
            **result
        }
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Image analysis failed: {str(error)}"
        )
