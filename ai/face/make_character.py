# /// script
# requires-python = ">=3.10"
# dependencies = ["openai", "pillow", "pydantic", "python-dotenv", "vtracer"]
# ///
"""写真の傷んだ物に、その物だけの顔を付けて、しゃべるLottieにする。

使い方: uv run make_character.py 危険度の結果1.json ... [--only 名前の一部]
        uv run make_character.py --convert  (AIを使わず、今ある部品から変換だけする)
結果は characters/ に入り、その中の index.html で見られる。
"""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import monotonic
from typing import Any

from dotenv import load_dotenv
from openai import OpenAI
from PIL import Image

import face as f
from lottie_face import to_lottie, write_script

OUT = f.HERE / "characters"
PHOTOS = f.HERE.parent / "eval" / "photos"
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


def save_lottie(rows: list[dict[str, Any]]) -> None:
    """保存してある部品を全員分Lottieに変え、index.html が読むデータを書く。"""
    faces: dict[str, Any] = {}
    for row in rows:
        stem = Path(row["file"]).stem
        sheet = Image.open(OUT / f"{stem}_parts.png").convert("RGBA")
        with Image.open(PHOTOS / row["file"]) as photo:
            face = f.match_light(f.split_parts(sheet), photo,
                                 f.Box(**row["box"]))
        faces[stem] = {"normal": to_lottie(face)}
    write_script(OUT / "lottie.js", "MichimonLottie", faces)
    write_script(OUT / "data.js", "MichimonCharacters", rows)


def build(client: OpenAI, index: int, item: dict[str, Any]) -> dict[str, Any]:
    """写真1枚をキャラにする。失敗しても、代わりの設定と顔で必ず作る。"""
    photo = PHOTOS / item["file"]
    category = item["detail"]["look"]["category"]
    result: dict[str, Any] = {"file": item["file"], "rank": item["rank"]}
    start = monotonic()
    try:
        plan = f.make_plan(client, photo, item["rank"],
                           f.choices_for(item["rank"], index))
    except Exception as error:
        result["plan_error"] = f"{type(error).__name__}: {error}"[:200]
        plan = f.spare_plan()
    try:
        sheet = f.make_sheet(client, photo, plan, category)
    except Exception as error:
        result["sheet_error"] = f"{type(error).__name__}: {error}"[:200]
        sheet = f.spare_sheet(category)
    result.update(plan.model_dump())
    result["seconds"] = round(monotonic() - start, 1)
    with Image.open(photo) as opened:
        face = f.match_light(f.split_parts(sheet), opened, plan.box)
        layout = f.place(opened.size, plan, face)
    result["layout"] = layout.as_dict()
    sheet.thumbnail((640, 640))
    sheet.save(OUT / f"{photo.stem}_parts.png")
    print(photo.stem, plan.emotion, result["seconds"],
          result.get("plan_error", ""), result.get("sheet_error", ""))
    return result


def main() -> None:
    """危険度の結果を読み、傷みのある写真をまとめてキャラにする。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("results", nargs="*")
    parser.add_argument("--convert", action="store_true")
    parser.add_argument("--only", nargs="*", default=[])
    args = parser.parse_args()
    if args.convert:
        save_lottie(json.loads((OUT / "characters.json").read_text("utf-8")))
        return
    load_dotenv(ENV_FILE)
    OUT.mkdir(exist_ok=True)
    items: dict[str, dict[str, Any]] = {}
    for path in args.results:
        for item in json.loads(Path(path).read_text(encoding="utf-8")):
            if item.get("rank") in ("SS", "S", "A", "B", "C"):
                items.setdefault(item["file"], item)
    targets = [
        i for i in items.values()
        if not args.only or any(word in i["file"] for word in args.only)
    ]
    client = OpenAI(timeout=60, max_retries=1)
    with ThreadPoolExecutor(8) as pool:
        made = list(pool.map(lambda pair: build(client, *pair),
                             enumerate(targets)))
    (OUT / "characters.json").write_text(
        json.dumps(made, ensure_ascii=False, indent=1), encoding="utf-8")
    save_lottie(made)


if __name__ == "__main__":
    main()
