"""Build Stroom's own website into dist/ (Vercel runs this; also fine locally).

    python3 tools/build_site.py

dist/
  index.html, site.css, favicon.svg   the front page   (from site/)
  updates/index.html                  every release    (generated from CHANGELOG.md)
  app/                                the planner      (index.html, styles.css, src, vendor)
Tests, docs and tools are not shipped.
"""
import html, re, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dist"
APP = ["index.html", "styles.css", "src", "vendor"]


def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    return re.sub(r"`(.+?)`", r"<code>\1</code>", s)


def updates_page():
    """CHANGELOG.md -> one block per '## ' release: title, date and its bullets/paragraphs."""
    blocks, cur = [], None
    for line in (ROOT / "CHANGELOG.md").read_text().splitlines():
        if line.startswith("## "):
            cur = {"head": line[3:].strip(), "items": [], "paras": []}
            blocks.append(cur)
        elif cur is None or not line.strip():
            continue
        elif line.lstrip().startswith("- "):
            cur["items"].append(line.lstrip()[2:])
        else:
            cur["paras"].append(line.strip())
    out = []
    for b in blocks:
        parts = [p.strip() for p in re.split(r"\s+·\s+|\s+\((?=\d)", b["head"].rstrip(")"))]
        title, sub = parts[0], " · ".join(parts[1:])
        body = "".join(f"<p>{inline(p)}</p>" for p in b["paras"])
        if b["items"]:
            body += "<ul>" + "".join(f"<li>{inline(i)}</li>" for i in b["items"]) + "</ul>"
        cls = "rel next" if title.lower() == "next" else "rel"
        num = html.escape(title.upper(), quote=True)
        out.append(f'<section class="{cls}"><div class="head"><svg class="num" data-dots="{num}" aria-hidden="true"></svg>'
                   f'<h2><span class="vh">{inline(title)}</span><small>{inline(sub)}</small></h2></div><div>{body}</div></section>')
    page = (ROOT / "site/updates.html").read_text()
    return page.replace("<!--RELEASES-->", "\n".join(out))


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for f in (ROOT / "site").iterdir():
        if f.name == "updates.html" or f.name.startswith("."):
            continue
        if f.is_dir():
            shutil.copytree(f, OUT / f.name, ignore=shutil.ignore_patterns(".DS_Store"))
        else:
            shutil.copyfile(f, OUT / f.name)
    shutil.copyfile(ROOT / "src/glass.js", OUT / "glass.js")  # shared with the planner (src/glass.js)
    (OUT / "updates").mkdir()
    (OUT / "updates/index.html").write_text(updates_page())
    app = OUT / "app"
    app.mkdir()
    for name in APP:
        src = ROOT / name
        if src.is_dir():
            shutil.copytree(src, app / name, ignore=shutil.ignore_patterns(".DS_Store", "__pycache__"))
        else:
            shutil.copyfile(src, app / name)
    page = app / "index.html"
    html = page.read_text().replace('<a href="../">About Stroom</a>', '<a href="/">About Stroom</a>')
    # /app and /app/ are the same page, but without the slash a browser looks for src/app.js at /src/: the base keeps every relative path in /app/
    assert "<base " not in html and html.count("<head>") == 1
    page.write_text(html.replace("<head>", '<head>\n<base href="/app/">', 1))
    print("built", sum(1 for _ in OUT.rglob("*") if _.is_file()), "files into", OUT)


if __name__ == "__main__":
    main()
