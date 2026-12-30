"""Run after changing a .js file: puts each file's fingerprint in index.html,
so a phone never mixes a new page with an old script it had saved."""
import hashlib, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
page = root / "index.html"

def stamp(m):
    return 'src="{}?v={}"'.format(m[1], hashlib.sha256((root / m[1]).read_bytes()).hexdigest()[:8])

page.write_text(re.sub(r'src="([\w-]+\.js)(?:\?v=\w+)?"', stamp, page.read_text()))
