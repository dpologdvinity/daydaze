"""Checks thumbnail_hair.py without Blender: source material selection and the
sRGB-to-linear root color conversion.

    cd art/doll/blender && python3 test_thumbnail_hair.py
"""
import unittest

from thumbnail_hair import explicit_styles, original, root_colour


class ThumbnailHairTest(unittest.TestCase):
    def test_explicit_trial_styles(self):
        self.assertEqual(explicit_styles(["trial-new", "crop"]), ["trial-new", "crop"])
        for styles in ([], ["../bad"], ["two words"], ["crop", "crop"]):
            with self.subTest(styles=styles), self.assertRaises(ValueError):
                explicit_styles(styles)

    def test_source_slots_only(self):
        self.assertTrue(original("hair_original_style_0"))
        self.assertFalse(original("hair_style_roots_cap"))

    def test_root_color_uses_valid_source_metadata(self):
        fallback = (0.1, 0.2, 0.3, 1)
        self.assertEqual(root_colour([("hair_original_a", "invalid")], fallback), fallback)
        self.assertEqual(root_colour([("hair_other", "#ffffff")], fallback), fallback)
        self.assertEqual(root_colour([("hair_original_a_tie", "#ff00ff")], fallback), fallback)
        result = root_colour([("hair_original_a_tie", "#ff00ff"), ("hair_original_a", "#808000")], fallback)
        self.assertAlmostEqual(result[0], 0.21586, places=5)
        self.assertEqual(result[0], result[1])
        self.assertEqual(result[2:], (0.0, 1.0))


if __name__ == "__main__":
    unittest.main()
