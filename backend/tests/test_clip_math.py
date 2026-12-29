import unittest

from app.services.tracking import (
    apply_deadzone_smoothing,
    clamp_timestamps,
    compute_crop_rect,
    compute_split_stack_rects,
)
from app.services.ffmpeg_builder import RenderOptions, build_ffmpeg_command, build_srt_from_words
from app.services.jobs import assert_transition, can_transition


class TestTimestampClamping(unittest.TestCase):
    def test_clamps_out_of_bounds(self):
        start, end = clamp_timestamps(-5.0, 200.0, 60.0)
        self.assertEqual((start, end), (0.0, 60.0))

    def test_swaps_reversed_timestamps(self):
        start, end = clamp_timestamps(40.0, 15.0, 60.0)
        self.assertEqual((start, end), (15.0, 40.0))

    def test_enforces_min_duration(self):
        start, end = clamp_timestamps(58.0, 59.0, 60.0, min_clip_sec=5.0)
        self.assertEqual((start, end), (55.0, 60.0))

    def test_enforces_max_duration(self):
        start, end = clamp_timestamps(10.0, 250.0, 300.0, max_clip_sec=60.0)
        self.assertEqual((start, end), (10.0, 70.0))

    def test_invalid_duration_raises(self):
        with self.assertRaises(ValueError):
            clamp_timestamps(0.0, 10.0, 0.0)


class TestAspectRatioMath(unittest.TestCase):
    def test_9_16_crop_from_1080p(self):
        rect = compute_crop_rect(1920, 1080, "9:16", center_x_norm=0.5, center_y_norm=0.5)
        self.assertEqual(rect.height, 1080)
        self.assertEqual(rect.width % 2, 0)
        self.assertAlmostEqual(rect.width / rect.height, 9 / 16, places=2)
        self.assertGreaterEqual(rect.x, 0)
        self.assertLessEqual(rect.x + rect.width, 1920)

    def test_1_1_crop_clamps_to_edge(self):
        rect = compute_crop_rect(1920, 1080, "1:1", center_x_norm=0.0, center_y_norm=1.0)
        self.assertEqual((rect.x, rect.y), (0, 0))
        self.assertEqual((rect.width, rect.height), (1080, 1080))

    def test_split_stack_rects(self):
        top, bot = compute_split_stack_rects(1920, 1080, speaker_x_norm=0.2, screen_x_norm=0.8)
        self.assertEqual(top.width, bot.width)
        self.assertEqual(top.height, bot.height)
        self.assertLess(top.x, bot.x)

    def test_deadzone_smoothing_ignores_jitter(self):
        out = apply_deadzone_smoothing([0.5, 0.51, 0.49, 0.8], deadzone=0.04, alpha=0.5)
        self.assertEqual(out[1], 0.5)
        self.assertEqual(out[2], 0.5)
        self.assertGreater(out[3], 0.5)


class TestJobStateTransitions(unittest.TestCase):
    def test_valid_lifecycle(self):
        self.assertTrue(can_transition("queued", "running"))
        self.assertTrue(can_transition("running", "completed"))
        self.assertTrue(can_transition("running", "failed"))
        self.assertTrue(can_transition("failed", "queued"))
        self.assertTrue(can_transition("queued", "cancelled"))
        self.assertTrue(can_transition("cancelled", "queued"))

    def test_invalid_transitions_rejected(self):
        self.assertFalse(can_transition("completed", "running"))
        self.assertFalse(can_transition("completed", "queued"))
        self.assertFalse(can_transition("queued", "completed"))
        with self.assertRaises(ValueError):
            assert_transition("completed", "failed")


class TestFFmpegBuilderAndSRT(unittest.TestCase):
    def test_9_16_split_stack_command(self):
        opts = RenderOptions(
            input_path="in.mp4",
            output_path="out.mp4",
            src_width=1920,
            src_height=1080,
            start_sec=10.0,
            end_sec=40.0,
            aspect_ratio="9:16",
            focus_mode="split_stack",
            captions_enabled=False,
            trim_silence=True,
            loudnorm_enabled=True,
        )
        cmd = build_ffmpeg_command(opts)
        joined = " ".join(cmd)
        self.assertIn("vstack=inputs=2", joined)
        self.assertIn("silenceremove", joined)
        self.assertIn("loudnorm=I=-14", joined)

    def test_srt_offset_relative_to_clip_start(self):
        words = [
            {"word": "Hello", "start": 10.5, "end": 11.0},
            {"word": "world", "start": 11.0, "end": 11.6},
        ]
        srt = build_srt_from_words(words, clip_start=10.0, clip_end=15.0)
        self.assertIn("00:00:00,500 --> 00:00:01,600", srt)
        self.assertIn("Hello world", srt)


if __name__ == "__main__":
    unittest.main()
