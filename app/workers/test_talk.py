# /// script
# requires-python = ">=3.10"
# dependencies = ["fastapi", "openai", "pydantic", "python-dotenv", "python-multipart", "uvicorn"]
# ///
"""会話の流れを通信なしで確認する。uv run test_talk.py"""
import base64
import os
import unittest
from unittest.mock import Mock, patch

with patch.dict(os.environ, OPENAI_API_KEY="unit-test"):
    import talk_worker as worker


class ConversationTest(unittest.TestCase):
    def setUp(self):
        self.client = Mock()
        self.client.responses.parse.return_value.output_parsed = worker.talk.Answer(
            show="ありがとう！", speech="ありがとう！", mood="happy")
        self.client.audio.speech.create.return_value.content = b"\x00\x08" * 4800
        self.events = []

    def converse(self, *args, **kwargs):
        with patch.object(worker.talk, "client", self.client), \
             patch.object(worker, "emit", lambda **event: self.events.append(event)):
            worker.converse(*args, **kwargs)

    def test_road_uses_app_rank_and_recent_history(self):
        history = [{"who": "user", "text": str(i)} for i in range(15)]
        self.converse({"sample": "road", "rank": "A"}, history, text="直ったよ")
        args = self.client.responses.parse.call_args.kwargs
        self.assertFalse(args["store"])
        self.assertIn("危険度: A", args["input"][0]["content"])
        self.assertEqual(args["input"][1]["content"], "3")
        self.assertEqual(self.client.audio.speech.create.call_args.kwargs["voice"], "shimmer")
        self.assertEqual(self.events[0]["answer"]["mood"], "happy")
        clip = self.events[1]["clip"]
        self.assertTrue(clip["audio"].startswith("data:audio/wav;base64,"))
        self.assertTrue(clip["shapes"])

    def test_intro_and_reply_keep_generated_character_voice(self):
        profile = {"name": "ガードレール", "persona": "心配性の見守り役", "emotion": "心配性",
                   "seen": "板に曲がりがある", "rank": "保留"}
        self.converse(profile, intro="板が曲がっているよ。")
        self.client.responses.parse.assert_not_called()
        intro = self.client.audio.speech.create.call_args.kwargs
        self.converse(profile, text="元気？")
        reply = self.client.audio.speech.create.call_args.kwargs
        self.assertEqual(intro["voice"], reply["voice"])
        self.assertEqual(intro["model"], reply["model"])
        self.assertEqual(intro["voice"], "nova")

    def test_uncertain_recording_does_not_generate_answer(self):
        transcript = self.client.audio.transcriptions.create.return_value
        transcript.logprobs = [Mock(logprob=-0.8)]
        self.converse({"sample": "sign", "rank": "B"}, [],
                      audio=base64.b64encode(b"test").decode(), mime="audio/webm")
        self.assertIn("error", self.events[0])
        self.client.responses.parse.assert_not_called()

    def test_upload_hearing_and_voice_failure(self):
        transcript = self.client.audio.transcriptions.create.return_value
        transcript.logprobs = [Mock(logprob=-0.03)]
        transcript.text = "元気？"
        self.client.audio.speech.create.side_effect = RuntimeError()
        profile = {"name": "ガードレール", "persona": "心配性の見守り役", "emotion": "心配性",
                   "seen": "板に曲がりがある", "rank": "保留"}
        self.converse(profile, [], audio=base64.b64encode(b"test").decode(), mime="audio/mp4")
        system = self.client.responses.parse.call_args.kwargs["input"][0]["content"]
        for word in ("ガードレール", "心配性の見守り役", "板に曲がりがある", "保留"):
            self.assertIn(word, system)
        self.assertEqual(self.events[0], {"heard": "元気？"})
        self.assertIn("answer", self.events[1])
        self.assertIsNone(self.events[2]["clip"])


if __name__ == "__main__":
    unittest.main()
