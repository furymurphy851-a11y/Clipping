import unittest

from app.services.silence_trimmer import (
    TimeSegment,
    build_trim_concat_filter,
    parse_silencedetect_output,
    remap_keyframes_to_trimmed_timeline,
    remap_words_to_trimmed_timeline,
    silences_to_keep_segments,
)
from app.services.emphasis_zoom import plan_emphasis_zooms
from app.services.caption_renderer import build_ass_subtitles, strip_filler_words
from app.services.audio_polish import build_audio_polish_filter


class TestSilenceTrimmerAndRemapper(unittest.TestCase):
    def test_parse_silencedetect(self):
        log = (
            "[silencedetect @ 0x1] silence_start: 2.0\n"
            "[silencedetect @ 0x1] silence_end: 3.5 | silence_duration: 1.5\n"
        )
        sil = parse_silencedetect_output(log, total_duration=10.0)
        self.assertEqual(sil, [TimeSegment(2.0, 3.5)])

    def test_keep_segments_and_word_remap(self):
        sil = [TimeSegment(2.0, 4.0)]
        keeps = silences_to_keep_segments(sil, total_duration=6.0, padding_sec=0.1)
        self.assertEqual(keeps, [TimeSegment(0.0, 2.1), TimeSegment(3.9, 6.0)])

        words = [
            {"word": "Hi", "start": 0.5, "end": 1.0},
            {"word": "cut", "start": 2.5, "end": 3.0},
            {"word": "back", "start": 4.9, "end": 5.4},
        ]
        remapped = remap_words_to_trimmed_timeline(words, keeps)
        self.assertEqual(len(remapped), 2)
        self.assertEqual(remapped[0]["word"], "Hi")
        self.assertAlmostEqual(remapped[1]["start"], 3.1, places=2)

    def test_keyframe_remap_and_concat_filter(self):
        keeps = [TimeSegment(0.0, 2.0), TimeSegment(4.0, 6.0)]
        kfs = [{"time_sec": 1.0, "x": 0.4}, {"time_sec": 3.0, "x": 0.6}, {"time_sec": 5.0, "x": 0.7}]
        out = remap_keyframes_to_trimmed_timeline(kfs, keeps)
        self.assertEqual(out, [{"time_sec": 1.0, "x": 0.4}, {"time_sec": 3.0, "x": 0.7}])
        flt = build_trim_concat_filter(keeps)
        self.assertIn("concat=n=2:v=1:a=1", flt)


class TestEmphasisZoomAndCaptions(unittest.TestCase):
    def test_emphasis_zoom_planner(self):
        events = plan_emphasis_zooms(
            duration_sec=20.0,
            cut_timestamps=[2.0, 3.0, 10.0],
            strength=1.14,
            mode="auto",
        )
        self.assertEqual(len(events), 2)
        self.assertEqual(events[0].zoom, 1.14)

    def test_caption_presets_and_filler_strip(self):
        words = strip_filler_words(
            [
                {"word": "Um", "start": 0.0, "end": 0.2},
                {"word": "watch", "start": 0.2, "end": 0.5},
                {"word": "this", "start": 0.5, "end": 0.8},
            ]
        )
        self.assertEqual([w["word"] for w in words], ["watch", "this"])
        ass = build_ass_subtitles(words, preset="glow", placement="center", hook_title="big tip")
        self.assertIn("BIG TIP", ass)
        self.assertIn("watch this", ass)

    def test_audio_polish_filter(self):
        flt = build_audio_polish_filter(loudnorm=True, noise_reduction=True)
        self.assertIn("afftdn=nf=-25", flt)
        self.assertIn("loudnorm=I=-14.0", flt)


if __name__ == "__main__":
    unittest.main()
