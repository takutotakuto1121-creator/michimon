# /// script
# requires-python = ">=3.10"
# dependencies = ["fastapi", "openai", "pydantic", "python-dotenv", "python-multipart", "uvicorn"]
# ///
"""ai/talk の聞き取り・返事・音声合成を1ターンずつ実行する。"""
import base64
import io
import json
import sys
from pathlib import Path

from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ai" / "talk"))
import server as talk


def emit(**event):
    print(json.dumps(event, ensure_ascii=False, separators=(",", ":")), flush=True)


def configure_role(profile):
    # 1プロセスで1ターンだけを扱い、本体の判定と写真に対応する役を設定する。
    name = profile.get("sample") or "upload"
    rank = profile["rank"]
    if name == "upload":
        emotion = profile["emotion"]
        talk.cast[name] = {
            "name": profile["name"], "persona": profile["persona"],
            "emotion": emotion if emotion in talk.ACTING else "心配性",
            "seen": profile["seen"], "wish": "見えていることだけを伝えたい",
        }
    talk.cast[name]["rank"] = rank
    if rank in ("なし", "保留"):
        talk.RANK_RULES[rank] = "危険度を決めつけず、分からないことは分からないと伝える。"
    return name


def converse(profile, history=None, text="", audio="", mime="", intro="", voice_output=True):
    name = configure_role(profile)
    if intro:
        emit(clip=talk.voice(talk.Say(name=name, show=intro, speech=intro, mood="normal")))
        return
    if audio:
        voice = UploadFile(io.BytesIO(base64.b64decode(audio, validate=True)),
                           headers=Headers({"content-type": mime}))
        text = talk.hear(name, voice)["text"].strip()
        if not text:
            emit(error="聞き取れませんでした。もう一度話しかけてください。")
            return
        if len(text) > 300:
            emit(error="もう少し短く話しかけてください。")
            return
        emit(heard=text)
    answer = talk.answer(talk.Ask(name=name, text=text, history=history or []))
    emit(answer=answer.model_dump())
    try:
        clip = talk.voice(talk.Say(name=name, **answer.model_dump())) if voice_output else None
    except Exception:
        # 字幕はすでに届いている。ブラウザでの読み上げに切り替える。
        clip = None
    emit(clip=clip)


if __name__ == "__main__":
    try:
        converse(**json.load(sys.stdin))
    except HTTPException as error:
        emit(error=error.detail)
