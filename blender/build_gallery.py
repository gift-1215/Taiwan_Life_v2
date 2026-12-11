"""Re-stitch blender/previews/all_animals_gallery.png from the existing *_sheet.png files."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_others  # noqa: E402

build_others.build_master_gallery()
