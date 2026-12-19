# /// script
# requires-python = ">=3.10"
# dependencies = ["openai", "pydantic", "python-dotenv"]
# ///
"""photos/ の写真を判定し、正解の表と比べる。

使い方:
  uv run evaluate.py [--no-rag] [--repeat 3]
      [--labels labels_new.csv]
"""
import argparse
import csv
import json
import os
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from time import monotonic
from typing import Any

from dotenv import load_dotenv
from openai import OpenAI

from judge import judge

HERE = Path(__file__).resolve().parent
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
ORDER = ["C", "B", "A", "S", "SS"]


def distance(rank: str, expected: list[str]) -> int | None:
    """正解から何段ずれたか。保留・なしは段で比べられないので None。"""
    if rank in expected:
        return 0
    if rank not in ORDER:
        return None
    gaps = [
        abs(ORDER.index(rank) - ORDER.index(e))
        for e in expected if e in ORDER
    ]
    return min(gaps) if gaps else None


def run_one(client: OpenAI, row: dict[str, str], rag: bool) -> dict[str, Any]:
    """1枚を判定して、正解と比べた結果を返す。"""
    expected = row["ranks"].split("/")
    base: dict[str, Any] = {"file": row["file"], "expected": expected}
    start = monotonic()
    try:
        result = judge(client, HERE / "photos" / row["file"], rag)
    except Exception as error:  # 1枚の失敗で全体を止めない
        return {**base, "error": f"{type(error).__name__}: {error}"}
    return {
        **base,
        "rank": result.rank,
        "seconds": round(monotonic() - start, 1),
        "gap": distance(result.rank, expected),
        "category_ok": result.look.category in row["category"].split("/"),
        "detail": result.model_dump(),
    }


def main() -> None:
    """全部の写真を判定して、結果を表示・保存する。"""
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-rag", action="store_true")
    parser.add_argument("--repeat", type=int, default=1)
    parser.add_argument("--labels", default="labels.csv")
    args = parser.parse_args()
    load_dotenv(ENV_FILE)
    if not os.environ.get("OPENAI_API_KEY"):
        raise SystemExit(f"{ENV_FILE} に OPENAI_API_KEY を書いてください")
    if not os.environ.get("OPENAI_MODEL"):
        raise SystemExit(f"{ENV_FILE} に OPENAI_MODEL を書いてください")
    client = OpenAI(timeout=40, max_retries=1)
    with (HERE / args.labels).open(encoding="utf-8") as file:
        rows = list(csv.DictReader(file)) * args.repeat
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(
            lambda row: run_one(client, row, not args.no_rag), rows))

    for item in results:
        if "error" in item:
            print(f"失敗 {item['file']}: {item['error'][:150]}")
            continue
        mark = "○" if item["gap"] == 0 else "×"
        info = item["detail"]["judgement"]
        print(f"{mark} {item['file']}: 判定 {item['rank']}"
              f"({info['likelihood']}×{info['impact']})"
              f" / 正解 {'/'.join(item['expected'])} / {info['reason']}")
    done = [item for item in results if "error" not in item]
    total = len(done)
    print(f"\n判定できた {total} / {len(results)} 枚")
    if total:
        exact = sum(item["gap"] == 0 for item in done)
        near = sum(item["gap"] in (0, 1) for item in done)
        kind = sum(item["category_ok"] for item in done)
        bad = sum(bool(item["detail"]["bad_ids"]) for item in done)
        print(f"ランク一致 {exact}/{total}、1段以内 {near}/{total}、"
              f"種類一致 {kind}/{total}、存在しない根拠 {bad}/{total}")
        times = sorted(item["seconds"] for item in done)
        print(f"1枚の時間(中央値) {times[total // 2]}秒")
    if args.repeat > 1:
        for name in dict.fromkeys(item["file"] for item in done):
            ranks = Counter(i["rank"] for i in done if i["file"] == name)
            print(f"ぶれ {name}: {dict(ranks)}")
    model = os.environ["OPENAI_MODEL"]
    mode = "norag" if args.no_rag else "rag"
    mode += "_" + Path(args.labels).stem
    out = HERE / "results" / f"{datetime.now():%H%M%S}_{model}_{mode}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(results, ensure_ascii=False, indent=1),
                   encoding="utf-8")
    print(f"保存: {out.name}")


if __name__ == "__main__":
    main()
