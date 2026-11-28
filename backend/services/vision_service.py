
import torch
from PIL import Image
from transformers import AutoProcessor, Qwen3VLForConditionalGeneration

MODEL_PATH = r"C:\VisionAI_Advanced\models\qwen3_vl_2b"

processor = None
model = None


def load_model():
    global processor, model

    if model is not None:
        return

    if not torch.cuda.is_available():
        raise RuntimeError("NVIDIA CUDA GPU is unavailable.")

    print("Loading VisionAI Qwen3-VL model...")

    processor = AutoProcessor.from_pretrained(MODEL_PATH)

    model = Qwen3VLForConditionalGeneration.from_pretrained(
        MODEL_PATH,
        dtype=torch.float16,
        device_map="auto",
        max_memory={0: "6GiB", "cpu": "12GiB"},
        low_cpu_mem_usage=True,
        attn_implementation="sdpa"
    )

    print("VisionAI Qwen3-VL loaded successfully!")


def analyze_image(image: Image.Image, question: str):
    load_model()

    image = image.convert("RGB")

    messages = [
        {
            "role": "user",
            "content": [
                {"type": "image", "image": image},
                {"type": "text", "text": question}
            ]
        }
    ]

    inputs = processor.apply_chat_template(
        messages,
        tokenize=True,
        add_generation_prompt=True,
        return_dict=True,
        return_tensors="pt"
    )

    inputs.pop("token_type_ids", None)
    inputs = inputs.to(model.device)

    with torch.inference_mode():
        output = model.generate(
            **inputs,
            max_new_tokens=300,
            do_sample=False
        )

    output = [
        generated[len(prompt):]
        for prompt, generated in zip(inputs.input_ids, output)
    ]

    answer = processor.batch_decode(
        output,
        skip_special_tokens=True,
        clean_up_tokenization_spaces=False
    )[0]

    return {
        "answer": answer,
        "model": "Qwen3-VL-2B-Instruct",
        "gpu": torch.cuda.get_device_name(0),
        "gpu_memory_gb": round(
            torch.cuda.memory_allocated() / 1024**3, 2
        )
    }
