
import torch
from PIL import Image
from transformers import AutoProcessor, Qwen3VLForConditionalGeneration

MODEL_PATH = r"C:\VisionAI_Advanced\models\qwen3_vl_2b"
IMAGE_PATH = r"C:\VisionAI_Advanced\datasets\test_images\sample.jpg"

def main():
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA GPU is not available.")

    print("GPU:", torch.cuda.get_device_name(0))
    print("Loading Qwen3-VL model...")

    processor = AutoProcessor.from_pretrained(MODEL_PATH)

    model = Qwen3VLForConditionalGeneration.from_pretrained(
        MODEL_PATH,
        dtype=torch.float16,
        device_map="auto",
        max_memory={0: "6GiB", "cpu": "12GiB"},
        low_cpu_mem_usage=True,
        attn_implementation="sdpa"
    )

    print("Model loaded successfully!")

    image = Image.open(IMAGE_PATH).convert("RGB")

    messages = [
        {
            "role": "user",
            "content": [
                {"type": "image", "image": image},
                {
                    "type": "text",
                    "text": (
                        "Describe this image in detail. "
                        "Identify the visible objects, people, "
                        "activities, surroundings and important details."
                    )
                }
            ]
        }
    ]

    print("Processing image...")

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
        generated_ids = model.generate(
            **inputs,
            max_new_tokens=150,
            do_sample=False
        )

    generated_ids = [
        output_ids[len(input_ids):]
        for input_ids, output_ids in zip(inputs.input_ids, generated_ids)
    ]

    answer = processor.batch_decode(
        generated_ids,
        skip_special_tokens=True,
        clean_up_tokenization_spaces=False
    )[0]

    print("\n========== VISIONAI IMAGE ANALYSIS ==========")
    print(answer)
    print("=============================================")

    print("\nGPU memory used:",
          round(torch.cuda.memory_allocated() / 1024**3, 2), "GB")

if __name__ == "__main__":
    main()
