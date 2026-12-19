# /// script
# requires-python = ">=3.10"
# dependencies = ["openai", "pillow", "pydantic", "python-dotenv", "vtracer"]
# ///
"""デモ用の写真を、顔・声・口の動きまで作って demo/ にまとめる。

使い方: uv run build_demo.py [--only sign]
demo/index.html はサーバーなしで開ける。
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from time import monotonic
from typing import Any

from dotenv import load_dotenv
from openai import OpenAI
from PIL import Image

import face as f
from lottie_face import convert_demo

sys.path.insert(0, str(f.HERE.parent / "voice"))

from talk import ACTING, STEP, Line, speak  # noqa: E402

DEMO = f.HERE / "demo"
ASSETS = f.HERE.parents[1] / "app" / "public" / "assets"
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


@dataclass
class Case:
    """デモの1体。"""

    name: str
    photo: Path
    category: str
    rank: str
    emotion: f.Emotion
    note: str


CASES = [
    Case("sign", ASSETS / "stop-sign.jpg", "sign", "B", "怒りんぼ",
         "\npersonality は「頑固で怒りっぽい見張り役」にする。"),
    Case("road", ASSETS / "road-depression.jpg", "road", "S", "泣き虫",
         "\npersonality は「気が弱くて、すぐ泣きそうになる」にする。"),
]


def save_face(sheet: Image.Image, photo: Image.Image, plan: f.Plan,
              folder: Path, head: str) -> f.Face:
    """明るさを合わせて、目と口を別々の画像で保存する。"""
    face = f.match_light(f.split_parts(sheet), photo, plan.box)
    face.eyes.save(folder / f"{head}eyes.png")
    for index, mouth in enumerate(face.mouths):
        mouth.save(folder / f"{head}mouth_{index}.png")
    return face


def build(client: OpenAI, case: Case) -> dict[str, Any]:
    """1体分の素材をすべて作る。"""
    folder = DEMO / case.name
    folder.mkdir(parents=True, exist_ok=True)
    photo = folder / "photo.jpg"
    photo.write_bytes(case.photo.read_bytes())
    start = monotonic()
    plan = f.make_plan(client, photo, case.rank, [case.emotion], case.note)
    with ThreadPoolExecutor(3) as pool:
        sheet_job = pool.submit(
            f.make_sheet, client, photo, plan, case.category)
        voice_job = pool.submit(
            speak, client, Line(show=plan.line, speech=plan.line),
            ACTING[plan.emotion], "found", folder / "voice.wav")
        thanks_job = pool.submit(
            speak, client,
            Line(show=plan.happy_line, speech=plan.happy_line),
            ACTING[plan.emotion], "fixed", folder / "thanks.wav")
        sheet = sheet_job.result()
        voice = voice_job.result()["shapes"]
        thanks = thanks_job.result()["shapes"]
    ready = round(monotonic() - start, 1)
    sheet.save(folder / "parts.png")
    happy = f.make_happy_sheet(client, folder / "parts.png")
    happy.save(folder / "happy_parts.png")
    with Image.open(photo) as opened:
        size = opened.size
        face = save_face(sheet, opened, plan, folder, "")
        smile = save_face(happy, opened, plan, folder, "happy_")
    layout = f.place(size, plan, face)
    print(case.name, "しゃべるまで", ready, "秒 / うれしい顔まで",
          round(monotonic() - start, 1), "秒", flush=True)
    return {
        "name": case.name, "target": plan.target, "rank": case.rank,
        "personality": plan.personality, "size": size, "step": STEP,
        "plan": plan.model_dump(),
        "normal": {"line": plan.line, "audio": "voice.wav", "head": "",
                   "shapes": voice, "layout": layout.as_dict()},
        "happy": {"line": plan.happy_line, "audio": "thanks.wav",
                  "head": "happy_", "shapes": thanks,
                  "layout": f.keep_place(layout, smile).as_dict()},
    }


def main() -> None:
    """デモの素材を作り、画面が読むデータを書く。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="")
    args = parser.parse_args()
    load_dotenv(ENV_FILE)
    client = OpenAI(timeout=75, max_retries=1)
    data = DEMO / "demo.json"
    old = json.loads(data.read_text("utf-8")) if data.exists() else []
    rows = {row["name"]: row for row in old}
    cases = [c for c in CASES if args.only in c.name]
    with ThreadPoolExecutor(2) as pool:
        for row in pool.map(lambda case: build(client, case), cases):
            rows[row["name"]] = row
    text = json.dumps([rows[c.name] for c in CASES if c.name in rows],
                      ensure_ascii=False, indent=1)
    data.write_text(text, encoding="utf-8")
    # file:// で開いても読めるように、同じ内容をJavaScriptでも置く
    (DEMO / "data.js").write_text(
        f"window.MichimonDemo = {text};\n", encoding="utf-8")
    convert_demo()


if __name__ == "__main__":
    main()
