"""ImageNet ResNet18 embeddings for same-vehicle similarity (torchvision)."""

from __future__ import annotations

import os
from typing import Any, Tuple

import cv2
import numpy as np

_embedder: dict[str, Any] | None = None


def _get_device() -> str:
    env = os.getenv("DEVICE")
    if env:
        return env
    try:
        import torch

        return "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:
        return "cpu"


def get_vehicle_embedder() -> Tuple[Any, Any, str]:
    """Returns (model, transform, device_str)."""
    global _embedder
    if _embedder is not None:
        return _embedder["net"], _embedder["tfm"], _embedder["device"]

    import torch
    import torchvision.models as models
    from torchvision import transforms

    device = _get_device()
    w = models.ResNet18_Weights.IMAGENET1K_V1
    net = models.resnet18(weights=w)
    net.fc = torch.nn.Identity()
    net.eval()
    net = net.to(device)

    tfm = transforms.Compose(
        [
            transforms.ToTensor(),
            transforms.Resize((224, 224), antialias=True),
            transforms.Normalize(
                mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]
            ),
        ]
    )

    _embedder = {
        "net": net,
        "tfm": tfm,
        "device": device,
        "weights": "IMAGENET1K_V1",
    }
    return net, tfm, device


def embed_crop_bgr(crop_bgr: np.ndarray) -> np.ndarray:
    """L2-normalized 1D float32 embedding."""
    if crop_bgr is None or crop_bgr.size == 0:
        raise ValueError("empty crop")

    import torch
    from PIL import Image

    net, tfm, device = get_vehicle_embedder()
    rgb = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB)
    pil = Image.fromarray(rgb)
    x = tfm(pil).unsqueeze(0).to(device)
    with torch.no_grad():
        e = net(x)
    e = torch.nn.functional.normalize(e, dim=1)
    return e.squeeze(0).cpu().numpy().astype(np.float32)
