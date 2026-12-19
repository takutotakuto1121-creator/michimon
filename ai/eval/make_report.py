"""写真・AIの評価・Claudeの評価を並べた「results.md」を作る。

使い方: python make_report.py results/結果1.json results/結果2.json ...
"""
import csv
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
HEAD = """# 写真の判定結果

- **AIの評価**: gpt-6.2-sol が、写真とRAGの基準を見て付けたランク
- **Claudeの評価**: AIの結果を見る前に、Claude が写真を見て決めたランク。「S か A」はどちらでも正解とした

ランク: SS=1時間以内 / S=24時間以内 / A=5営業日以内 / B=28日以内 / C=6か月以内 に対応する危なさ。
なし=傷みがない、保留=写真では分からない。
"""
TABLE = """
| 写真 | AIの評価 | Claudeの評価 |
|---|---|---|
"""


def row(number: int, items: list[dict[str, Any]],
        label: dict[str, str]) -> str:
    """写真1枚分の行を作る。"""
    first = items[0]
    info = first["detail"]["judgement"]
    counts = Counter(item["rank"] for item in items)
    rank = f"**{first['rank']}**"
    if first["rank"] not in ("なし", "保留"):
        rank += f"({info['likelihood']}×{info['impact']})"
    if len(counts) > 1:
        rank += "<br>" + str(len(items)) + "回の内訳: " + "、".join(
            f"{name} {count}回" for name, count in counts.items())
    reason = info["reason"].replace("|", "/").replace("\n", " ")
    mine = " か ".join(label["ranks"].split("/"))
    return (
        f'| {number}<br><img src="photos/{first["file"]}" width="260"> '
        f"| {rank}<br>{reason} | **{mine}**<br>{label['why']} |\n"
    )


def main() -> None:
    """結果と正解の表を読み、1つのMarkdownにまとめる。"""
    labels: dict[str, dict[str, str]] = {}
    for name in ("labels.csv", "labels_new.csv"):
        with (HERE / name).open(encoding="utf-8") as file:
            labels.update({r["file"]: r for r in csv.DictReader(file)})
    groups: dict[str, list[dict[str, Any]]] = {}
    for name in sys.argv[1:]:
        for item in json.loads(Path(name).read_text(encoding="utf-8")):
            if "error" not in item:
                groups.setdefault(item["file"], []).append(item)
    # 1回でも正解から外れた写真は「分かれた」に入れる
    split = [f for f, i in groups.items() if any(x["gap"] != 0 for x in i)]
    same = [f for f in groups if f not in split]
    text = HEAD
    number = 0
    for title, names in (("評価が分かれた写真", split), ("評価が一致した写真", same)):
        text += f"\n## {title}({len(names)}枚)\n{TABLE}"
        for name in names:
            number += 1
            text += row(number, groups[name], labels[name])
    text += "\n## 写真の出典\n\n"
    for name in groups:
        text += f"- {name}: {labels[name]['credit']}\n"
    (HERE / "results.md").write_text(text, encoding="utf-8")
    print(f"分かれた {len(split)}枚、一致 {len(same)}枚")


if __name__ == "__main__":
    main()
