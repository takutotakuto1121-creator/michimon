"""voice/demo の声を、顔のデモ(ai/face/demo)に入れる。APIは使わない。

使い方: uv run build_voice.py のあとに uv run install_voice.py
ai/face/build_demo.py を実行し直したときも、これをもう一度実行する。
"""
import json
import shutil
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
DEMO = HERE.parent / "face" / "demo"


def main() -> None:
    """音声を写し、字幕と口の形のデータを書き換える。"""
    voices = json.loads((HERE / "demo" / "voice.json").read_text("utf-8"))
    rows = json.loads((DEMO / "demo.json").read_text("utf-8"))
    for row in rows:
        name = row["name"]
        tapped: list[dict[str, Any]] = []
        for clip in voices[name]["clips"]:
            number = len(tapped) + 1
            audio = {"found": "voice.wav", "fixed": "thanks.wav",
                     "tapped": f"tapped_{number}.wav"}[clip["scene"]]
            shutil.copyfile(HERE / "demo" / name / clip["audio"],
                            DEMO / name / audio)
            data = {"line": clip["line"], "speech": clip["speech"],
                    "audio": audio, "shapes": clip["shapes"]}
            if clip["scene"] == "tapped":
                tapped.append(data)
            else:
                mood = "normal" if clip["scene"] == "found" else "happy"
                row[mood].update(data)
        row["tapped"] = tapped
        row["step"] = voices[name]["step"]
    text = json.dumps(rows, ensure_ascii=False, indent=1)
    (DEMO / "demo.json").write_text(text, encoding="utf-8")
    (DEMO / "data.js").write_text(
        f"window.MichimonDemo = {text};\n", encoding="utf-8")
    print(f"{len(rows)}体の声を入れました")


if __name__ == "__main__":
    main()
