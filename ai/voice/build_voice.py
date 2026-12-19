# /// script
# requires-python = ">=3.10"
# dependencies = ["openai", "pydantic", "python-dotenv"]
# ///
"""発表用2体の声を作り、demo/ に保存する。

声を変えるときは talk.py の ACTING、セリフを変えるときは下の CAST を直す。
使い方: uv run build_voice.py [--only sign]
"""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from openai import OpenAI

from talk import ACTING, SCENES, STEP, Line, Lines, Scene, speak

HERE = Path(__file__).resolve().parent
DEMO = HERE / "demo"
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"

CAST: dict[str, tuple[str, Lines]] = {
    "sign": ("怒りんぼ", Lines(
        found=Line(
            show="口ぐせは「止まれ」だ。左がへこんでる。道路の管理者に連絡しろ!",
            speech="くちぐせは、とまれ、だ。左がへこんでる。"
                   "どうろのかんりしゃに、連絡しろ!"),
        tapped=[Line(show="こら、また触るな!", speech="こら、またさわるな!"),
                Line(show="しつこいぞ、離れろ!", speech="しつこいぞ、はなれろ!")],
        fixed=Line(show="よし、見張りに戻るぞ。ありがとな。",
                   speech="よし、みはりにもどるぞ。ありがとな。"))),
    "road": ("泣き虫", Lines(
        found=Line(
            show="道だってシワができるの…ひびがあるよ。道路の管理者に連絡して。",
            speech="みちだって、シワができるの。ひびがあるよ。"
                   "どうろのかんりしゃに、れんらくして。"),
        tapped=[Line(show="ひゃっ、さわらないで…", speech="ひゃっ、さわらないで。"),
                Line(show="ひっく、そっとしといて…",
                     speech="ひっく、そっとしといて。")],
        fixed=Line(show="ありがと…ほっとして、また涙が出た。",
                   speech="ありがと。ほっとして、またなみだがでた。"))),
}


def lines_of(lines: Lines, scene: Scene) -> list[Line]:
    """場面のセリフを並べて返す。"""
    if scene == "tapped":
        return lines.tapped
    return [lines.found if scene == "found" else lines.fixed]


def main() -> None:
    """2体の声をまとめて作る。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="")
    args = parser.parse_args()
    load_dotenv(ENV_FILE)
    client = OpenAI(timeout=40, max_retries=2)
    data = DEMO / "voice.json"
    result: dict[str, Any] = (
        json.loads(data.read_text("utf-8")) if data.exists() else {})
    with ThreadPoolExecutor(8) as pool:
        for name, (emotion, lines) in CAST.items():
            if args.only not in name:
                continue
            folder = DEMO / name
            folder.mkdir(parents=True, exist_ok=True)
            jobs = [
                pool.submit(speak, client, line, ACTING[emotion], scene,
                            folder / f"{scene}_{number}.wav")
                for scene in SCENES
                for number, line in enumerate(lines_of(lines, scene), 1)
            ]
            result[name] = {
                "emotion": emotion, "voice": ACTING[emotion].voice,
                "step": STEP, "clips": [job.result() for job in jobs],
            }
    data.write_text(json.dumps(result, ensure_ascii=False, indent=1),
                    encoding="utf-8")
    print("保存:", data.name)


if __name__ == "__main__":
    main()
