"""
Rebuild every animal with the v2 generators, then the gallery.

    Blender -b --factory-startup --python blender/build_all_animals.py
    Blender -b --factory-startup --python blender/build_all_animals.py -- bear frog   # only some

Each build_<stem>.py writes blender/<stem>.blend, public/models/<stem>.glb and
blender/previews/<stem>_sheet.png / _review_a.png / _review_b.png.
The old generators in build_mammals.py / build_others.py are kept only for reference
(and for the camphor tree); running their animal builders would overwrite the v2 models.
"""
import os
import runpy
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

STEMS = ["leopardcat", "bear", "muntjac", "civet", "pangolin", "hare",
         "magpie", "frog", "turtle", "salmon", "whale"]


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    stems = [s for s in argv if s in STEMS] or STEMS
    failed = []
    for stem in stems:
        print(f"[BUILD] {stem}")
        try:
            runpy.run_path(os.path.join(HERE, f"build_{stem}.py"), run_name="__main__")
        except Exception:
            traceback.print_exc()
            failed.append(stem)
    import build_others
    build_others.build_master_gallery()
    print("[FAILED] " + ", ".join(failed) if failed else "[ALL OK]")


if __name__ == "__main__":
    main()
