#!/usr/bin/env python3
"""Check and bootstrap the verified model dependencies in the manifest.

Check mode is deliberately local-only: it never downloads weights or calls a
paid cloud API. Download mode uses the framework/library named by each
manifest entry rather than inferring a downloader from a provider name.
"""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import warnings
from pathlib import Path

# Silence progress bars that overwrite console table outputs
os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"

AI_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = AI_DIR.parent
MANIFEST_PATH = AI_DIR / "models" / "model_manifest.json"

STATUS_OK = "OK"
STATUS_MISSING = "MISSING"
STATUS_UNVERIFIED = "UNVERIFIED"
STATUS_CLOUD = "CLOUD"
STATUS_NOT_CONFIGURED = "NOT_CONFIGURED"
STATUS_MISCONFIGURED = "MISCONFIGURED"


def load_environment():
    """Load the same project env files used by the backend, without logging them."""
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    for path in (PROJECT_DIR / "server" / ".env", PROJECT_DIR / ".env"):
        if path.is_file():
            load_dotenv(path, override=False)


def load_manifest():
    with MANIFEST_PATH.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def env_value(name):
    return os.environ.get(name, "").strip()


def resolve_path(model):
    value = model.get("local_path")
    if not value:
        return None
    root = model.get("local_path_root", "ai_dir")
    roots = {"ai_dir": AI_DIR, "project_dir": PROJECT_DIR, "home": Path.home()}
    return roots.get(root, AI_DIR) / value


def file_is_valid(path, expected_sha256=None):
    if not path or not path.is_file() or path.stat().st_size == 0:
        return False
    if expected_sha256:
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            for block in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(block)
        return digest.hexdigest().lower() == expected_sha256.lower()
    return True


def check_local_file(model):
    path = resolve_path(model)
    if file_is_valid(path, model.get("sha256")):
        return STATUS_OK, str(path)
    if path and path.exists():
        return STATUS_MISCONFIGURED, f"empty or invalid file: {path}"
    return STATUS_MISSING, f"missing: {path}"


def check_huggingface(model):
    local_path = resolve_path(model)
    if local_path and local_path.is_dir() and (local_path / "config.json").is_file():
        return STATUS_OK, f"local: {local_path}"
    try:
        from huggingface_hub import snapshot_download
    except ImportError:
        return STATUS_MISSING, "huggingface_hub is not installed"
    try:
        snapshot_download(model["model_identifier"], local_files_only=True)
        return STATUS_OK, "Hugging Face framework cache"
    except Exception:
        return STATUS_MISSING, "not found in local path or Hugging Face cache"


def check_openclip(model):
    """Verify OpenCLIP model pair in cache and confirm instantiation without downloading."""
    try:
        import open_clip
    except ImportError:
        return STATUS_MISSING, "open_clip is not installed"

    model_name = model["model_identifier"]
    tag = model["checkpoint"]

    try:
        cfg = open_clip.get_pretrained_cfg(model_name, tag)
        if not cfg:
            return STATUS_MISCONFIGURED, f"model/checkpoint is not known to installed OpenCLIP ({model_name}, {tag})"

        hub_source = (cfg.get("hf_hub") or "").rstrip("/")
        cached_path = None
        if hub_source:
            from huggingface_hub import try_to_load_from_cache, hf_hub_download

            candidates = [
                "open_clip_model.safetensors",
                "open_clip_pytorch_model.bin",
                "model.safetensors",
                "pytorch_model.bin",
            ]
            for candidate in candidates:
                res = try_to_load_from_cache(hub_source, candidate)
                if isinstance(res, str) and Path(res).is_file():
                    cached_path = res
                    break
                try:
                    cached_path = hf_hub_download(repo_id=hub_source, filename=candidate, local_files_only=True)
                    if cached_path and Path(cached_path).is_file():
                        break
                except Exception:
                    pass

        if not cached_path and cfg.get("url"):
            from open_clip.pretrained import download_pretrained_from_url

            try:
                cached_path = download_pretrained_from_url(cfg["url"], cache_dir=None, local_files_only=True)
            except Exception:
                pass

        if not cached_path:
            return STATUS_MISSING, f"checkpoint not available in framework cache; source={hub_source or cfg.get('url')}"

        # Controlled instantiation with warnings suppressed to avoid treating QuickGELU warning as failure
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            open_clip.create_model_and_transforms(model_name, pretrained=tag)

        return STATUS_OK, f"verified cache: {cached_path}"
    except Exception as error:
        return STATUS_MISSING, f"checkpoint not available in framework cache ({type(error).__name__}: {error})"


def check_sentence_transformers(model):
    """Verify sentence-transformers model from local cache and validate embedding dimension."""
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError:
        return STATUS_MISSING, "sentence-transformers is not installed"

    model_name = model["model_identifier"]
    expected_dim = model.get("expected_dimension", 384)

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            st = SentenceTransformer(model_name, local_files_only=True)
            dim_fn = getattr(st, "get_embedding_dimension", getattr(st, "get_sentence_embedding_dimension", None))
            dim = dim_fn() if callable(dim_fn) else None

            if expected_dim and dim and dim != expected_dim:
                return STATUS_MISCONFIGURED, f"embedding dimension mismatch: expected {expected_dim}, got {dim}"

            return STATUS_OK, f"verified cache (embedding dimension={dim})"
    except Exception as error:
        return STATUS_MISSING, f"model not found in framework cache: {error}"


def check_deepface(model):
    """Verify DeepFace emotion weights using DeepFace's exact path resolution."""
    try:
        from deepface.commons import folder_utils
    except ImportError:
        return STATUS_MISSING, "deepface is not installed"

    try:
        home = folder_utils.get_deepface_home()
        filename = model.get("checkpoint") or "facial_expression_model_weights.h5"
        weight_path = Path(home) / ".deepface" / "weights" / filename

        if weight_path.is_file() and weight_path.stat().st_size > 0:
            return STATUS_OK, str(weight_path)
        if weight_path.exists():
            return STATUS_MISCONFIGURED, f"weight file is empty or corrupted: {weight_path}"
        return STATUS_MISSING, f"missing emotion weights: {weight_path}"
    except Exception as error:
        return STATUS_UNVERIFIED, f"DeepFace weight path inspection failed ({error})"


def check_insightface(model):
    path = Path.home() / ".insightface" / "models" / model["model_identifier"]
    if path.is_dir() and any(item.is_file() and item.stat().st_size > 0 for item in path.rglob("*")):
        return STATUS_OK, str(path)
    if path.exists():
        return STATUS_MISCONFIGURED, f"model pack is empty or incomplete: {path}"
    return STATUS_MISSING, f"missing: {path}"


def check_library_probe(model):
    module_name = model["library_module"]
    try:
        __import__(module_name)
    except ImportError:
        return STATUS_MISSING, f"{module_name} is not installed"
    return STATUS_UNVERIFIED, model.get("verification_note", "library is installed; managed weights were not initialized")


def check_paddleocr(model):
    """Verify PaddleOCR official model cache and ensure exact runtime model configuration."""
    try:
        __import__(model.get("library_module", "paddleocr"))
        from paddlex.utils.cache import CACHE_DIR
    except ImportError as error:
        return STATUS_MISSING, f"PaddleOCR/PaddleX is not installed ({error.name})"

    model_root = Path(CACHE_DIR) / "official_models"
    model_ids = model.get("model_identifiers", {})
    missing = []
    for model_name in model_ids.values():
        model_dir = model_root / model_name
        if not model_dir.is_dir() or not any(
            item.is_file() and item.stat().st_size > 0 for item in model_dir.iterdir()
        ):
            missing.append(model_name)

    if missing:
        return STATUS_MISSING, f"missing from PaddleX cache: {', '.join(missing)}"

    return STATUS_OK, f"PaddleX cache: {model_root} ({', '.join(model_ids.values())})"


def check_cloud(model):
    credential = model.get("credential_env")
    if credential and env_value(credential):
        return STATUS_CLOUD, f"cloud model; {credential} is configured, no local files required"
    return STATUS_CLOUD, f"cloud model; no local files required; credential ({credential or 'API key'}) is not configured"


def check_model(model):
    handlers = {
        "cloud": check_cloud,
        "huggingface": check_huggingface,
        "openclip": check_openclip,
        "sentence_transformers": check_sentence_transformers,
        "deepface": check_deepface,
        "local_file": check_local_file,
        "insightface": check_insightface,
        "library_probe": check_library_probe,
        "paddleocr": check_paddleocr,
    }
    handler = handlers.get(model.get("check_handler"))
    if not handler:
        return STATUS_MISCONFIGURED, f"unknown check handler: {model.get('check_handler')}"
    return handler(model)


def download_huggingface(model):
    from huggingface_hub import snapshot_download

    destination = resolve_path(model)
    kwargs = {"repo_id": model["model_identifier"]}
    if destination:
        destination.mkdir(parents=True, exist_ok=True)
        kwargs["local_dir"] = str(destination)
    snapshot_download(**kwargs)
    return "downloaded through Hugging Face Hub"


def download_openclip(model):
    import open_clip

    open_clip.create_model_and_transforms(model["model_identifier"], pretrained=model["checkpoint"])
    return "downloaded through OpenCLIP"


def download_sentence_transformers(model):
    from sentence_transformers import SentenceTransformer

    SentenceTransformer(model["model_identifier"])
    return "downloaded through sentence-transformers"


def download_deepface(model):
    from deepface.models.demography.Emotion import load_model

    load_model()
    return "resolved through DeepFace emotion weights downloader"


def download_url(model):
    from urllib.request import urlretrieve

    destination = resolve_path(model)
    destination.parent.mkdir(parents=True, exist_ok=True)
    urlretrieve(model["download_url"], destination)
    return f"downloaded from {model['download_url']}"


def download_ultralytics(model):
    from ultralytics import YOLO

    destination = resolve_path(model)
    destination.parent.mkdir(parents=True, exist_ok=True)
    cwd = Path.cwd()
    try:
        os.chdir(destination.parent)
        YOLO(destination.name)
    finally:
        os.chdir(cwd)
    return "resolved through Ultralytics"


def download_insightface(model):
    from insightface.app import FaceAnalysis

    FaceAnalysis(name=model["model_identifier"])
    return "resolved through InsightFace model-pack manager"


def download_paddleocr(model):
    from paddlex.inference.utils.official_models import official_models

    for model_name in model["model_identifiers"].values():
        official_models.get_model_path(model_name)
    return "resolved through PaddleX official model manager"


def download_model(model):
    handlers = {
        "huggingface": download_huggingface,
        "openclip": download_openclip,
        "sentence_transformers": download_sentence_transformers,
        "deepface": download_deepface,
        "url": download_url,
        "ultralytics": download_ultralytics,
        "insightface": download_insightface,
        "paddleocr": download_paddleocr,
        "none": lambda _model: "no local download available for this dependency",
        "cloud": lambda _model: "cloud-only service; no local download",
    }
    handler = handlers.get(model.get("download_handler"))
    if not handler:
        raise RuntimeError(f"unknown download handler: {model.get('download_handler')}")
    return handler(model)


def check_ollama():
    model_name = env_value("LOCAL_LLM_MODEL") or "gpt-oss:20b"
    executable = shutil.which("ollama")
    if not executable:
        return STATUS_MISSING, "Ollama CLI is not installed"
    try:
        result = subprocess.run([executable, "list"], capture_output=True, text=True, timeout=10, check=False)
        if result.returncode != 0:
            return STATUS_MISCONFIGURED, "Ollama CLI returned an error (service may not be running)"
        installed = []
        for line in result.stdout.splitlines()[1:]:
            parts = line.split()
            if parts:
                installed.append(parts[0])

        model_match = any(
            m == model_name or m.startswith(f"{model_name}:") or f"{m}:latest" == model_name
            for m in installed
        )
        if model_match:
            return STATUS_OK, f"configured model installed: {model_name}"
        return STATUS_MISSING, f"configured model is not installed: {model_name} (installed: {', '.join(installed) or 'none'})"
    except (OSError, subprocess.TimeoutExpired):
        return STATUS_MISCONFIGURED, "Ollama service is unreachable"


def check_llm_provider():
    provider = env_value("LLM_PROVIDER").lower() or "local"
    if provider == "local":
        status, detail = check_ollama()
        is_failure = status in {STATUS_MISSING, STATUS_MISCONFIGURED}
        return "Ollama (local)", status, detail, is_failure
    elif provider == "openai":
        missing = [name for name in ("OPENAI_API_KEY", "OPENAI_CHAT_MODEL") if not env_value(name)]
        if missing:
            return "OpenAI (cloud)", STATUS_MISCONFIGURED, f"missing server configuration: {', '.join(missing)}", True
        return "OpenAI (cloud)", STATUS_OK, "configured; cloud model, no local files required", False
    else:
        return provider, STATUS_MISCONFIGURED, f"unsupported LLM_PROVIDER={provider}", True


def print_status(manifest, download=False):
    failures = 0
    print("MemoryWeaver Model Check")
    print("========================")
    for model in manifest["models"]:
        status, detail = check_model(model)
        if status in {STATUS_MISSING, STATUS_MISCONFIGURED} and download:
            print(f"  [DOWNLOAD] {model['name']}")
            try:
                detail = download_model(model)
                status, verify_detail = check_model(model)
                detail = f"{detail}; {verify_detail}"
            except Exception as error:
                status = STATUS_MISCONFIGURED
                detail = f"download failed ({type(error).__name__})"
        print(f"  {status:<12} {model['name']} - {detail}")
        if model.get("required") and status in {STATUS_MISSING, STATUS_MISCONFIGURED}:
            failures += 1

    provider_name, provider_status, provider_detail, provider_failed = check_llm_provider()
    print("\nLLM Provider")
    print(f"  {provider_status:<12} {provider_name} - {provider_detail}")
    if provider_failed:
        failures += 1

    provider = env_value("LLM_PROVIDER").lower() or "local"
    if download and provider == "local":
        status, _ = check_ollama()
        model_name = env_value("LOCAL_LLM_MODEL") or "gpt-oss:20b"
        executable = shutil.which("ollama")
        if status in {STATUS_MISSING, STATUS_UNVERIFIED} and model_name and executable:
            print(f"  [DOWNLOAD] Pulling configured Ollama model: {model_name}")
            result = subprocess.run([executable, "pull", model_name], check=False)
            if result.returncode != 0:
                failures += 1

    return failures


def main():
    parser = argparse.ArgumentParser(description="Check or download verified MemoryWeaver model dependencies")
    parser.add_argument("--check", action="store_true", help="check only; never download")
    args = parser.parse_args()
    load_environment()
    failures = print_status(load_manifest(), download=not args.check)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
