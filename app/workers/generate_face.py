# /// script
# requires-python = ">=3.10"
# dependencies = ["openai", "pillow", "pydantic", "vtracer>=1.0"]
# ///
"""標準入力のJPEGに合わせて、ai/face で作った目と口をLottieで返す。"""
import io
import json
import os
import secrets
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import monotonic
from typing import Callable

from openai import OpenAI
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ai" / "face"))
import face
from lottie_face import to_lottie


class Photo(io.BytesIO):
    """make_plan と画像編集APIの両方に、ファイルを作らず写真を渡す。"""

    name = "photo.jpg"
    suffix = ".jpg"

    def read_bytes(self) -> bytes:
        return self.getvalue()


def generate(client: OpenAI, jpeg: bytes, category: str, rank: str,
             region: dict[str, float] | None, sample: str | None = None,
             preview: Callable[[dict], None] | None = None) -> dict:
    start = monotonic()
    fast = os.getenv("MICHIMON_FACE_QUALITY") != "medium"
    with Image.open(io.BytesIO(jpeg), formats=["JPEG"]) as image:
        if max(image.size) > 4096:
            raise ValueError("画像が大きすぎます")
        image.load()
        photo = Photo(jpeg)
        if fast and max(image.size) > 896:
            small = image.copy()
            small.thumbnail((896, 896))
            photo = Photo()
            small.convert("RGB").save(photo, format="JPEG", quality=85)
            photo.seek(0)
        # ローカル判定では種別が不明なため、同じ位置決めの応答でお手本の種類も選ぶ。
        extra = ""
        if category == "other":
            extra = ("\ntarget は「種類|物の名前」とする。種類は sign（標識）、road（路面）、"
                     "rock（岩）、tree（木）、rail（ガードレール）、cover（ふた）から一つ。")
        choices = face.choices_for(rank, secrets.randbelow(len(face.EMOTIONS) - 1))
        try:
            if sample:
                # 本体のサンプルだけは、写真に対応する対象範囲と性格が既知。
                rows = json.loads((face.HERE / "demo/demo.json").read_text(encoding="utf-8"))
                plan = face.Plan(**next(row["plan"] for row in rows if row["name"] == sample))
            else:
                plan = face.make_plan(client, photo, rank, choices, extra)
            if extra:
                kind, sep, name = plan.target.replace("｜", "|").partition("|")
                if sep:
                    category, plan.target = kind.strip(), name.strip()
            placement = "planned"
        except Exception as error:
            print("plan", type(error).__name__, file=sys.stderr)
            plan = face.spare_plan()
            if region:
                x, y = region["x"], region["y"]
                plan.box = face.Box(left=x, top=y, right=x + region["w"], bottom=y + region["h"])
            placement = "default"

        planned = monotonic()

        def render(sheet, source):
            parts = face.match_light(face.split_parts(sheet), image, plan.box)
            layout = face.place(image.size, plan, parts)
            return {"source": source, "placement": placement,
                    "character": {"name": plan.target[:40], "emotion": plan.emotion,
                                  "persona": plan.personality[:100]},
                    "layout": layout.as_dict(), **to_lottie(parts)}

        # 本番の描画リクエストを先に送り、通信中にお手本で仮表示を作る。
        draft = None
        with ThreadPoolExecutor(max_workers=1) as pool:
            drawing = pool.submit(face.make_sheet, client, photo, plan, category, fast=fast)
            if preview and not sample:
                try:
                    draft = render(face.spare_sheet(category), "reference")
                except Exception as error:
                    print("preview", type(error).__name__, file=sys.stderr)
                if draft and not drawing.done():
                    preview({"preview": draft})
            try:
                sheet = drawing.result()
                drawn = monotonic()
                result = render(sheet, "generated")
            except Exception as error:
                print("sheet", type(error).__name__, file=sys.stderr)
                return draft or render(face.spare_sheet(category), "reference")
        result["timingMs"] = {"plan": round((planned - start) * 1000),
                              "draw": round((drawn - planned) * 1000),
                              "render": round((monotonic() - drawn) * 1000)}
        return result


def emit(data: dict) -> None:
    print(json.dumps(data, separators=(",", ":"), allow_nan=False), flush=True)


if __name__ == "__main__":
    with OpenAI(timeout=40, max_retries=0) as client:
        result = generate(client, sys.stdin.buffer.read(), *json.loads(sys.argv[1]),
                          preview=emit if "--preview" in sys.argv else None)
    emit(result)
