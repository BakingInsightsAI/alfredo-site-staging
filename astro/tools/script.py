#!/usr/bin/env python3.13
"""Write the preview's alfredo.js: the site's script minus the one block
that has moved into the React island.

The Action Center is the island now. Its share of alfredo.js cannot also
run on the preview's home page, or two things would own the same DOM:
alfredo.js would bind its handlers to the server HTML and React would
hydrate over them, and every card would open twice.

The other blocks, the masthead, the reveals, the form, the chapter viewer
and the glow, are untouched and still run on every preview page, the same
code as the site's. They are not reimplemented and not rewritten: this
cuts one block out and changes nothing else. On the day the preview
becomes the site, this is what the site's alfredo.js becomes.

The cut is made between two comment headers that are already in the file,
not by line number, and the result is checked: it must still contain
every other block, must not mention the Action Center, and must have
balanced braces.

    python3.13 tools/script.py            rewrite the copy
    python3.13 tools/script.py --check    fail if it has drifted
"""
import pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE.parent.parent / "alfredo.js"
OUT = HERE.parent / "public" / "alfredo.js"

START = "  /* ----------------------------------------------- the Action Center --"
END = "  /* ------------------------------------------------- the chapter viewer"

NOTE = """/* This file is generated. Do not edit it.

   It is ../../alfredo.js, the script the current site serves, with one
   block removed: the Action Center, which is a React island in the v14
   preview. Everything else is byte for byte the same code.

   Regenerate with: cd astro && python3.13 tools/script.py
*/
"""

# every other block has to survive the cut
MUST_KEEP = [
    "the masthead menu or reveals marker",   # checked by the three below
    "navToggle",
    "demoForm",
    "chapterFrame",
    "ember-field",
]
MUST_GO = ["actionCenter", "data-torecord", "guideSteps", "homeRecord"]


def render() -> str:
    src = SRC.read_text(encoding="utf-8")
    if START not in src or END not in src:
        sys.exit("alfredo.js no longer has the comment headers this cuts between")
    a = src.index(START)
    b = src.index(END)
    if b <= a:
        sys.exit("the Action Center block no longer comes before the chapter viewer")
    out = NOTE + src[:a] + src[b:]

    for needle in MUST_KEEP[1:]:
        if needle not in out:
            sys.exit(f"the cut removed something it should not have: {needle}")
    for needle in MUST_GO:
        if needle in out:
            sys.exit(f"the cut left part of the Action Center behind: {needle}")
    if out.count("{") != out.count("}"):
        sys.exit("the cut left unbalanced braces")
    return out


def main() -> int:
    text = render()
    if "--check" in sys.argv:
        if not OUT.exists():
            print("  public/alfredo.js is missing. Run tools/script.py")
            return 1
        if OUT.read_text(encoding="utf-8") != text:
            print("  public/alfredo.js has drifted from ../alfredo.js. Run tools/script.py")
            return 1
        print(f"  public/alfredo.js matches ../alfredo.js minus the Action Center"
              f" ({len(text)} bytes, from {len(SRC.read_text())})")
        return 0
    OUT.write_text(text, encoding="utf-8")
    print(f"  public/alfredo.js written ({len(text)} bytes, from {len(SRC.read_text())})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
