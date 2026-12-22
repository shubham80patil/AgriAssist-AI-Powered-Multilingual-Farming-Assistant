"""Explicit, cache-free model installation. No downloads at app startup."""
import argparse
import hashlib
from pathlib import Path
import time
import requests

ROOT = Path(__file__).resolve().parent / "models"
REPOS = {
    "indicbert": ("ai4bharat/IndicBERTv2-MLM-only", "8598f13fe52443bc3fc054fcd665944560145b5c"),
    "kn": ("ARTPARK-IISc/whisper-small-vaani-kannada", "65a803da247c0727bbd254b3c421046a60dd140b"),
    "hi": ("ARTPARK-IISc/whisper-small-vaani-hindi", "180a5e6775eab19b9c195d44f5486e0c1c73d0ac"),
    "en": ("openai/whisper-small.en", "e8727524f962ee844a7319d92be39ac1bd25655a"),
}

def valid(path, meta):
    if not path.exists() or path.stat().st_size != meta["size"]:
        return False
    if "lfs" not in meta:
        return True
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024*1024), b""):
            digest.update(block)
    return digest.hexdigest() == meta["lfs"]["sha256"]

def install(name):
    repo, sha = REPOS[name]
    folder = ROOT / name
    folder.mkdir(exist_ok=True, parents=True)
    print("Installing", repo, flush=True)
    with requests.Session() as session:
        response = session.get(f"https://huggingface.co/api/models/{repo}/revision/{sha}?blobs=true", timeout=40)
        response.raise_for_status()
        for meta in response.json()["siblings"]:
            file = meta["rfilename"]
            if not (file.endswith(".json") and file != "trainer_state.json" or
                    file in ("merges.txt", "model.safetensors", "README.md") or
                    (name == "indicbert" and file == "pytorch_model.bin")):
                continue
            target = folder / file
            if valid(target, meta):
                continue
            part = target.with_suffix(target.suffix + ".part")
            for attempt in range(4):
                try:
                    offset = part.stat().st_size if part.exists() and part.stat().st_size < meta["size"] else 0
                    headers = {"Range": f"bytes={offset}-"} if offset else {}
                    with session.get(f"https://huggingface.co/{repo}/resolve/{sha}/{file}", headers=headers, stream=True, timeout=75) as res:
                        res.raise_for_status()
                        with part.open("ab" if res.status_code == 206 else "wb") as out:
                            for block in res.iter_content(1024*512):
                                out.write(block)
                    if not valid(part, meta):
                        raise ValueError("Invalid file size or checksum")
                    part.replace(target)
                    break
                except (requests.RequestException, ValueError) as err:
                    print(file, type(err).__name__, flush=True)
                    if attempt == 3:
                        raise RuntimeError(f"Cannot download {file}, rerun to resume") from None
                    time.sleep(2**attempt)
    print("Ready", name, flush=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("models", nargs="*", help="indicbert kn hi en (defaults to all)")
    for model in parser.parse_args().models or REPOS:
        install(model)
