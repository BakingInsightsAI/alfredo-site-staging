"""Put data-theme="light" on the <html> of one built page."""
import pathlib, re, sys

p = pathlib.Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
if 'data-theme="light"' in s:
    raise SystemExit(0)
new, n = re.subn(r"<html(\s|>)", r'<html data-theme="light"\1', s, count=1)
if n != 1:
    print("  no <html> in", p.name)
    raise SystemExit(1)
p.write_text(new, encoding="utf-8")
