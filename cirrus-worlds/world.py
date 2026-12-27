"""Small local HY-World 2.1 client. Only --submit can start a paid job."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import sys
import time
from urllib.error import URLError, HTTPError
from urllib.parse import quote, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler

BASE = "https://tokenhub.tencentmaas.com/v1/wand/hunyuan-video"
MODEL = "hy-world2-scene"
FILES = {"scene_url": "scene.spz", "mesh_simplified_url": "collision.ply",
         "mesh_url": "mesh.ply", "point_url": "points.ply",
         "image_url": "preview.png", "super_resolution_image_url": "render.png"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(path, body=None):
    key = os.environ.get("TOKENHUB_API_KEY", "").strip()
    if not key:
        raise ValueError("Set TOKENHUB_API_KEY in the local shell")
    req = Request(BASE + path, headers={"Authorization": "Bearer " + key,
                  "Content-Type": "application/json"},
                  data=None if body is None else json.dumps(body).encode())
    with build_opener(NoRedirect).open(req, timeout=60) as response:
        return json.load(response)


def poll(task, timeout=1800, sleep=time.sleep):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        result = api("/tasks/" + quote(task, safe=""))
        status = result.get("status")
        if status == "succeeded":
            rows = result.get("data")
            if not rows or not rows[0].get("scene_url"):
                raise ValueError("Missing scene_url in successful response")
            return rows[0]
        if status not in ("queued", "running"):
            raise ValueError("Task failed, cancelled or in unknown state")
        sleep(5)
    raise TimeoutError("Polling timed out. Use --resume, do not submit again.")


def download(url, dest):
    if dest.exists() and dest.stat().st_size:
        return
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not (parsed.hostname or "").endswith(".myqcloud.com"):
        raise ValueError("Unexpected asset host. Check the provider before downloading.")
    part = dest.with_suffix(".part")
    try:
        # Signed asset URLs never receive the API bearer token.
        with build_opener(NoRedirect).open(url, timeout=180) as res, part.open("wb") as f:
            shutil.copyfileobj(res, f)
            size = f.tell()
            if not size or size != int(res.headers.get("Content-Length", size)):
                raise ValueError("Incomplete download")
        part.replace(dest)
    finally:
        part.unlink(missing_ok=True)


def save(folder, row, full=False):
    info = row.get("position_info") or {}
    if isinstance(info, str):
        info = json.loads(info)
    if not isinstance(info, dict):
        raise ValueError("Invalid position_info")
    (folder / "position.json").write_text(json.dumps(info, indent=2), encoding="utf8")
    for key, name in FILES.items():
        if row.get(key) and (full or name in ("scene.spz", "collision.ply")):
            download(row[key], folder / name)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", help="Local folder name under worlds/")
    inputs = parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument("--prompt")
    inputs.add_argument("--image-url")
    inputs.add_argument("--resume", action="store_true", help="Poll an existing local job")
    parser.add_argument("--submit", action="store_true", help="Authorize one billable POST")
    parser.add_argument("--full", action="store_true", help="Also fetch the hi-res mesh, points and images")
    args = parser.parse_args(argv)
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", args.name):
        parser.error("Use a short alphanumeric slug")
    folder = Path("worlds") / args.name
    job = folder / "task.txt"
    if args.resume:
        if args.submit:
            parser.error("--resume cannot submit a new task")
        task = job.read_text().strip()
    else:
        body = {"model": MODEL}
        if args.prompt is not None:
            if not args.prompt.strip() or len(args.prompt) > 600:
                parser.error("Expected 1–600 characters")
            body["prompt"] = args.prompt
        else:
            url = urlsplit(args.image_url)
            if url.scheme != "https" or not url.hostname or url.username:
                parser.error("Expected a public HTTPS image URL")
            body["image_url"] = args.image_url
        if not args.submit:
            print("DRY RUN •", MODEL, "• 1 scene • no network or charges")
            return
        if not os.environ.get("TOKENHUB_API_KEY", "").strip():
            parser.error("Missing TOKENHUB_API_KEY")
        # Claim the name before POST. Never retry a submission on ambiguous failure.
        folder.mkdir(parents=True, exist_ok=False)
        task = api("/world2-scene", body)["id"]
        job.write_text(task)
    if not task:
        raise ValueError("Empty task ID")
    print("Polling saved task. To continue later: python world.py", args.name, "--resume", flush=True)
    save(folder, poll(task), args.full)
    print("Ready:", folder.absolute())


if __name__ == "__main__":
    try:
        main()
    except HTTPError as err:
        sys.exit(f"HTTP {err.code}. Check task status before retrying.")
    except (URLError, OSError, ValueError, KeyError, TypeError) as err:
        sys.exit(f"{type(err).__name__}. Check credentials, job folder and network. "
                 "Use --resume if task.txt exists. Never blindly resubmit.")
