# /// script
# requires-python = ">=3.10"
# dependencies = ["openai", "pillow", "pydantic", "vtracer>=1.0"]
# ///
"""uv run test_generate_face.py で実行。OpenAIへの通信は行わない。"""
import base64
import io
import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch
from threading import Event

from PIL import Image

from generate_face import face, generate


DEMO = face.HERE / "demo"
SAMPLE = (DEMO / "sign" / "photo.jpg").read_bytes()


def sheet(png):
    return SimpleNamespace(data=[SimpleNamespace(b64_json=base64.b64encode(png))])


class FaceTest(unittest.TestCase):
    def setUp(self):
        self.client = Mock()
        rows = json.loads((DEMO / "demo.json").read_text(encoding="utf-8"))
        self.plan = face.Plan(**next(row for row in rows if row["name"] == "sign")["plan"])
        self.client.responses.parse.return_value.output_parsed = self.plan

    def test_same_photo_drawn_again(self):
        self.client.images.edit.side_effect = [
            sheet((DEMO / "sign" / name).read_bytes()) for name in ("parts.png", "happy_parts.png")
        ]
        first, second = [generate(self.client, SAMPLE, "sign", "B", None) for _ in range(2)]
        self.assertEqual(self.client.responses.parse.call_count, 2)
        self.assertEqual(self.client.images.edit.call_count, 2)
        for call in self.client.images.edit.call_args_list:
            photo, *examples = call.kwargs["image"]
            self.assertEqual(Image.open(photo).size, (896, 672))
            self.assertLess(len(photo.read_bytes()), len(SAMPLE))
            self.assertEqual(call.kwargs["quality"], "low")
            self.assertEqual(examples, face.pick_references("sign"))
            self.assertEqual(len(examples), 2)
        for result in (first, second):
            self.assertEqual(result["source"], "generated")
            self.assertEqual(result["eyes"]["op"], 108)
            self.assertEqual(len(result["mouth"]["layers"]), 3)
            self.assertEqual(result["layout"]["tilt"], self.plan.tilt)
        self.assertTrue(first["eyes"] != second["eyes"])
        self.assertTrue(first["mouth"] != second["mouth"])

    def test_sample_skips_planning_and_draws_each_time(self):
        self.client.images.edit.return_value = sheet((DEMO / "sign/parts.png").read_bytes())
        for _ in range(2):
            result = generate(self.client, SAMPLE, "sign", "B", None, "sign")
            self.assertEqual(result["source"], "generated")
            self.assertEqual(result["layout"]["tilt"], self.plan.tilt)
        self.client.responses.parse.assert_not_called()
        self.assertEqual(self.client.images.edit.call_count, 2)

    def test_preview_arrives_while_drawing(self):
        shown = Event()
        def draw(**kwargs):
            if not shown.wait(timeout=3):
                raise TimeoutError()
            return sheet((DEMO / "sign/parts.png").read_bytes())

        def preview(data):
            self.assertEqual(data["preview"]["source"], "reference")
            shown.set()

        self.client.images.edit.side_effect = draw
        result = generate(self.client, SAMPLE, "sign", "B", None, preview=preview)
        self.assertTrue(shown.is_set())
        self.assertEqual(result["source"], "generated")

    @patch.dict("os.environ", MICHIMON_FACE_QUALITY="medium")
    def test_original_quality(self):
        self.client.images.edit.return_value = sheet((DEMO / "sign/parts.png").read_bytes())
        generate(self.client, SAMPLE, "sign", "B", None)
        request = self.client.images.edit.call_args.kwargs
        self.assertEqual(request["image"][0].read_bytes(), SAMPLE)
        self.assertEqual(request["quality"], "medium")

    def test_local_category_and_retry(self):
        self.plan.target = "rail|ガードレール"
        empty = io.BytesIO()
        Image.new("RGBA", (256, 256)).save(empty, format="PNG")
        self.client.images.edit.return_value = sheet(empty.getvalue())
        result = generate(self.client, SAMPLE, "other", "保留", None)
        self.assertEqual(self.client.images.edit.call_count, 2)
        args = self.client.images.edit.call_args.kwargs
        self.assertEqual(args["quality"], "medium")
        self.assertEqual(args["image"][1:], face.pick_references("rail"))
        self.assertIn("ガードレール", args["prompt"])
        self.assertEqual(result["source"], "reference")
        self.assertEqual(len(result["mouth"]["layers"]), 3)


if __name__ == "__main__":
    unittest.main()
