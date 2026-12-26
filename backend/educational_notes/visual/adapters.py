from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from typing import Protocol

from PIL import Image


class VLMAdapter(Protocol):
    """Replaceable interface for one-frame visual understanding backends."""

    @property
    def model_id(self) -> str: ...

    def analyze(self, image: Image.Image, prompt: str) -> str: ...


@dataclass(frozen=True)
class TransformersVLMConfig:
    model_id: str = "LiquidAI/LFM2.5-VL-3B"
    device_map: str = "auto"
    dtype: str = "float16"
    max_new_tokens: int = 700
    trust_remote_code: bool = True
    gpu_max_memory: str | None = "5GiB"
    cpu_max_memory: str | None = None


class TransformersVLMAdapter:
    """Lazy Hugging Face Transformers adapter; model weights load on first use."""

    def __init__(self, config: TransformersVLMConfig | None = None) -> None:
        self.config = config or TransformersVLMConfig()
        self._processor = None
        self._model = None

    @property
    def model_id(self) -> str:
        return self.config.model_id

    def _load(self) -> None:
        if self._model is not None:
            return
        try:
            import torch
            from transformers import AutoModelForImageTextToText, AutoProcessor
        except ImportError as exc:
            raise RuntimeError("Vision inference requires pip install -e .[vision].") from exc
        dtype = {"float16": torch.float16, "bfloat16": torch.bfloat16, "float32": torch.float32, "auto": "auto"}.get(self.config.dtype)
        if dtype is None:
            raise ValueError("dtype must be float16, bfloat16, float32, or auto")
        self._processor = AutoProcessor.from_pretrained(
            self.config.model_id, trust_remote_code=self.config.trust_remote_code
        )
        options = {}
        if self.config.device_map == "auto" and self.config.gpu_max_memory:
            memory = {"cpu": self.config.cpu_max_memory or "24GiB"}
            if torch.cuda.is_available():
                memory[0] = self.config.gpu_max_memory
            options["max_memory"] = memory
        self._model = AutoModelForImageTextToText.from_pretrained(
            self.config.model_id,
            trust_remote_code=self.config.trust_remote_code,
            device_map=self.config.device_map,
            dtype=dtype,
            **options,
        )

    def analyze(self, image: Image.Image, prompt: str) -> str:
        import torch

        self._load()
        messages = [{"role": "user", "content": [{"type": "image", "url": image}, {"type": "text", "text": prompt}]}]
        inputs = self._processor.apply_chat_template(
            messages,
            add_generation_prompt=True,
            tokenize=True,
            return_dict=True,
            return_tensors="pt",
        ).to(self._model.device)
        with torch.inference_mode():
            output_ids = self._model.generate(**inputs, max_new_tokens=self.config.max_new_tokens)
        generated_ids = output_ids[:, inputs["input_ids"].shape[1]:]
        return self._processor.batch_decode(generated_ids, skip_special_tokens=True)[0].strip()
