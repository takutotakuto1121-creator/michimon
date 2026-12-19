# /// script
# requires-python = ">=3.10"
# dependencies = ["openai", "pillow", "pydantic", "vtracer"]
# ///
"""目と口のPNGを、軽いベクターのLottieに変える。AIは使わない。

使い方: python lottie_face.py
demo/ の今ある2体を変換して、demo/lottie.js に書く。声や demo.json は変えない。
"""
import json
import re
from pathlib import Path
from typing import Any

import vtracer
from PIL import Image, ImageFilter

import face as f

DEMO = f.HERE / "demo"
FPS = 30
EYE_FRAMES = 108  # 目は約3.6秒で1周し、その間に1回まばたきする
BLINK = ((0, 100), (68, 100), (71, 8), (75, 100), (EYE_FRAMES, 100))
# 口の形ごとのコマの範囲。本体のモックと同じく 5=閉じる 10=半分 15=大きく
MOUTH_FRAMES = ((0, 8), (8, 13), (13, 21))
MOUTH_CANVAS = 1.6  # 口の画面の幅は、大きく開いた口のこの倍。player.js も同じ値
TRACE_WIDTH = 400  # 目をこの幅に縮めてから図形にする
COLORS = 20  # 先にこの色数へ絞る。絞らないと、黒い輪郭が灰色と混ざって崩れる
Point = tuple[float, float]
Json = dict[str, Any]


def fixed(value: Any) -> Json:
    """動かない値。"""
    return {"a": 0, "k": value}


def contours(path: str) -> list[Json]:
    """SVGの線を、Lottieの閉じた図形に変える。"""
    tokens = re.findall(r"[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)", path)
    found: list[Json] = []
    points: list[Point] = []
    enter: list[Point] = []
    leave: list[Point] = []
    now: Point = (0.0, 0.0)
    start = now
    command = ""
    index = 0

    def numbers(count: int) -> list[float]:
        nonlocal index
        values = [float(v) for v in tokens[index:index + count]]
        index += count
        return values

    def add(first: Point, second: Point, end: Point) -> None:
        nonlocal now
        leave[-1] = (first[0] - now[0], first[1] - now[1])
        points.append(end)
        enter.append((second[0] - end[0], second[1] - end[1]))
        leave.append((0.0, 0.0))
        now = end

    def close() -> None:
        if len(points) < 2:
            return
        if len(points) > 2 and points[0] == points[-1]:
            enter[0] = enter[-1]
            del points[-1], enter[-1], leave[-1]
        shape = {
            "c": True,
            "v": [[round(v, 1) for v in p] for p in points],
            "i": [[round(v, 1) for v in p] for p in enter],
            "o": [[round(v, 1) for v in p] for p in leave],
        }
        found.append({"ty": "sh", "ks": fixed(shape)})

    while index < len(tokens):
        if tokens[index].isalpha():
            command = tokens[index]
            index += 1
        base = now if command.islower() else (0.0, 0.0)
        kind = command.upper()
        if kind == "Z":
            close()
            now = start
            points, enter, leave = [], [], []
        elif kind == "M":
            x, y = numbers(2)
            now = start = (base[0] + x, base[1] + y)
            points, enter, leave = [now], [(0.0, 0.0)], [(0.0, 0.0)]
            command = "l" if command == "m" else "L"
        elif kind == "L":
            x, y = numbers(2)
            end = (base[0] + x, base[1] + y)
            add(now, end, end)
        elif kind == "C":
            v = numbers(6)
            add((base[0] + v[0], base[1] + v[1]),
                (base[0] + v[2], base[1] + v[3]),
                (base[0] + v[4], base[1] + v[5]))
        else:
            raise ValueError(f"知らない線の命令です: {command}")
    return found


def trace(image: Image.Image, scale: float) -> tuple[list[Json], Point]:
    """絵を色ごとの図形に分ける。Lottieは先頭が手前なので逆順にする。"""
    size = (max(1, round(image.width * scale)),
            max(1, round(image.height * scale)))
    small = image.convert("RGBA").resize(size, Image.Resampling.LANCZOS)
    edge = small.getchannel("A").point(lambda v: 255 if v > 110 else 0)
    # 石のざらざらなどの細かい模様をならす。しないとサイズが3倍になる
    flat = Image.new("RGB", size)
    flat.paste(small.convert("RGB").filter(ImageFilter.MedianFilter(3)),
               mask=edge)
    small = flat.quantize(
        COLORS, kmeans=2, dither=Image.Dither.NONE).convert("RGB")
    small.putalpha(edge)
    svg = vtracer.convert_pixels(
        small.tobytes(), small.width, small.height,
        vtracer.Config(filter_speckle=7, color_precision=8,
                       layer_difference=8, path_precision=1, optimize=0))
    groups: list[Json] = []
    for tag in re.findall(r"<path[^>]*>", svg):
        line = re.search(r'\bd="([^"]+)"', tag)
        color = re.search(r'fill="#([0-9a-fA-F]{6})"', tag)
        move = re.search(r'translate\(([-\d.]+)[ ,]+([-\d.]+)\)', tag)
        if line is None or color is None:
            raise ValueError(f"図形を読めません: {tag[:80]}")
        rgb = [round(int(color[1][i:i + 2], 16) / 255, 3) for i in (0, 2, 4)]
        shift = [float(move[1]), float(move[2])] if move else [0, 0]
        groups.append({"ty": "gr", "it": [
            *contours(line[1]),
            {"ty": "fl", "c": fixed([*rgb, 1]), "o": fixed(100), "r": 1},
            {"ty": "tr", "p": fixed(shift), "a": fixed([0, 0]),
             "s": fixed([100, 100]), "r": fixed(0), "o": fixed(100)},
        ]})
    return groups[::-1], (float(size[0]), float(size[1]))


def layer(index: int, shapes: list[Json], size: Point, center: Point,
          frames: tuple[int, int], scale: Json) -> Json:
    """図形を、画面の決まった場所に中心をそろえて置く。"""
    return {
        "ty": 4, "ind": index, "nm": f"part {index}", "sr": 1, "bm": 0,
        "ip": frames[0], "op": frames[1], "st": 0, "shapes": shapes,
        "ks": {"p": fixed([*center, 0]), "r": fixed(0), "o": fixed(100),
               "a": fixed([size[0] / 2, size[1] / 2, 0]), "s": scale},
    }


def movie(size: Point, frames: int, layers: list[Json]) -> Json:
    """1つのLottieにまとめる。"""
    return {"v": "5.13.0", "fr": FPS, "ip": 0, "op": frames,
            "w": round(size[0]), "h": round(size[1]),
            "assets": [], "layers": layers}


def blink() -> Json:
    """まばたきの、縦の伸び縮み。"""
    keys: list[Json] = []
    for time, height in BLINK:
        key: Json = {"t": time, "s": [100, height, 100]}
        if time != EYE_FRAMES:
            key["i"] = {"x": [0.67] * 3, "y": [1] * 3}
            key["o"] = {"x": [0.33] * 3, "y": [0] * 3}
        keys.append(key)
    return {"a": 1, "k": keys}


def to_lottie(face: f.Face) -> Json:
    """目と口の絵を、目のLottieと口のLottieにする。"""
    scale = min(1.0, TRACE_WIDTH / face.eyes.width)
    shapes, size = trace(face.eyes, scale)
    middle = (size[0] / 2, size[1] / 2)
    eyes = movie(size, EYE_FRAMES, [
        layer(1, shapes, size, middle, (0, EYE_FRAMES), blink())])
    drawn = [trace(mouth, scale) for mouth in face.mouths]
    wide = drawn[2][1][0] * MOUTH_CANVAS
    tall = max(size[1] for _, size in drawn)
    layers = [
        layer(index + 1, shapes, size, (wide / 2, tall / 2), frames,
              fixed([100 * min(1.0, wide / size[0])] * 2 + [100]))
        for index, ((shapes, size), frames)
        in enumerate(zip(drawn, MOUTH_FRAMES))
    ]
    return {"eyes": eyes,
            "mouth": movie((wide, tall), MOUTH_FRAMES[-1][1], layers)}


def load_face(folder: Path, head: str) -> f.Face:
    """保存してある目と口の絵を読む。"""
    names = ["eyes", "mouth_0", "mouth_1", "mouth_2"]
    parts = [Image.open(folder / f"{head}{name}.png").convert("RGBA")
             for name in names]
    return f.Face(parts[0], parts[1:])


def write_script(path: Path, name: str, value: Any) -> None:
    """file:// でも読めるように、データをJavaScriptとして保存する。"""
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    path.write_text(f"window.{name} = {text};\n", encoding="utf-8")


def convert_demo() -> None:
    """demo/ にある全員の、普通の顔とうれしい顔を変換する。"""
    rows = json.loads((DEMO / "demo.json").read_text("utf-8"))
    made = {
        row["name"]: {
            mood: to_lottie(load_face(DEMO / row["name"], row[mood]["head"]))
            for mood in ("normal", "happy")
        } for row in rows
    }
    write_script(DEMO / "lottie.js", "MichimonLottie", made)
    for name, moods in made.items():
        for mood, face in moods.items():
            sizes = [len(json.dumps(face[k], separators=(",", ":"))) // 1024
                     for k in ("eyes", "mouth")]
            print(name, mood, f"目 {sizes[0]}KB / 口 {sizes[1]}KB")


if __name__ == "__main__":
    convert_demo()
