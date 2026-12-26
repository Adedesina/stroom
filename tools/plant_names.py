#!/usr/bin/env python3
"""More everyday names for the plant library, from two free lists, into tools/plants/names.txt (botanical name|everyday names).

    python3 tools/plant_names.py KEW USDA WIKIDATA...

KEW       the folder build_plants.py reads (species.pkl, names.pkl)
USDA      plantlst.txt, the checklist of the USDA PLANTS database (public domain)
WIKIDATA  tab-separated answers of query.wikidata.org: a botanical name and an English name (CC0). docs/PLANTS.md has the questions

A name is kept only when it says which plant is meant. Left out: Latin written as if it were English, the bare name of the whole kin ('barberry' for each of 600 barberries),
and what is no name at all. Old botanical names are followed to the one of today.
"""
import collections, csv, glob, re, sys, unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent / "plants"


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()


def plain(s):
    return re.sub(r"\s+", " ", re.sub(r"['’‘`.,()]", "", fold(s)).replace("-", " ")).strip()


def usda(path):
    for r in csv.DictReader(open(path, encoding="utf-8")):
        n, c = r["Scientific Name with Author"].replace("×", "× "), r["Common Name"].strip()
        if not c or re.search(r" (ssp|var|f|subsp)\. ", n):
            continue
        w = n.split()
        b = " ".join(w[:3] if "×" in w[:2] else w[:2])
        if re.fullmatch(r"(× )?[A-Z][a-zë-]+ (× )?[a-zë-]+", b):
            yield b, c


def wikidata(path):
    for l in open(path, encoding="utf-8"):
        a = l.rstrip("\n").split("\t")
        if len(a) > 1 and a[1].endswith('"@en'):
            yield re.sub(r"×\s*", "× ", a[0].strip('"')), a[1][1:-4].replace('\\"', '"').strip()


def main(kew, first, *rest):
    import pandas as pd
    s, n = pd.read_pickle(Path(kew) / "species.pkl"), pd.read_pickle(Path(kew) / "names.pkl")
    species = set(s.taxon_name.dropna())
    at = dict(zip(n.plant_name_id, n.taxon_name))
    at.update(zip(s.plant_name_id, s.taxon_name))
    now = {}
    for a, b, st in zip(n.taxon_name, n.accepted_plant_name_id, n.taxon_status):
        t = at.get(b)
        if isinstance(a, str) and isinstance(t, str) and (a not in now or st == "Synonym"):
            now[a] = t if t in species else re.sub(r"^((?:× )?\S+ (?:× )?\S+).*$", r"\1", t)
    genera = {plain(g) for g in s.genus} | {plain(x.split()[0]) for x in now}
    rows = [l.rstrip("\n").split("|") for f in sorted(glob.glob(str(HERE / "rows/s-*.txt"))) for l in open(f, encoding="utf-8") if l.strip()]
    kin = collections.defaultdict(set)      # what a whole genus is called
    for f in sorted(glob.glob(str(HERE / "rows/g-*.txt"))):
        for l in open(f, encoding="utf-8"):
            a = l.split("|")
            if len(a) > 2:
                kin[a[0]] |= {plain(x) for x in a[1].split(",") if x.strip()}
    broad = {w for k in kin.values() for w in k if " " not in w}      # 'orchid', 'lotus', 'thistle': a sort of plant, not a plant
    for l in open(HERE / "rows/f-families.txt", encoding="utf-8"):
        broad |= {w for x in l.split("|")[1].split(",") for w in (plain(x), plain(x).removesuffix(" family").strip()) if w and " " not in w}
    pairs = [*((b, c, True) for b, c in usda(first)), *((b, c, False) for f in rest for b, c in wikidata(f))]
    # words that keep their capital: those that have it where names are written with care (English, Virginia, Baker)
    up, down = collections.Counter(), collections.Counter()
    for c in [x for r in rows for x in r[1].split(",")] + [c for _, c in usda(first)]:
        for w in re.findall(r"[^\W\d_]{2,}", c):
            (up if w[0].isupper() else down)[w.lower()] += 1

    # two words with a capital each belong together (Blue Ridge, Black Hills)
    pairs_up = {m.lower() for _, c in usda(first) for m in re.findall(r"(?=\b([A-Z][a-z]+ [A-Z][a-z]+)\b)", c)}

    def neat(c, careful):
        c = re.sub(r"\s*-\s*", "-", re.sub(r"\s+", " ", re.sub(r"\s*\([^)]*\)", "", c.replace("’", "'")))).strip(" .;-")
        if careful:             # USDA writes capitals only where they belong
            return c
        words = re.split(r"([^\W\d_]+)", c.lower() if c.isupper() else c)
        low = [w.lower() for w in words]
        for i in range(1, len(words), 2):
            w = low[i]
            pair = i > 1 and words[i - 1] == " " and f"{low[i - 2]} {w}" in pairs_up or i + 2 < len(words) and words[i + 1] == " " and f"{w} {low[i + 2]}" in pairs_up
            if words[i][0].isupper() and not pair and not words[i + 1].startswith("'") and down[w] >= up[w] and (down[w] or i > 1):
                words[i] = w
        return "".join(words)

    out, left = collections.defaultdict(dict), collections.Counter()
    for b, c, careful in pairs:
        t = b if b in species else now.get(b)
        if t not in species:
            left["no such plant"] += 1
            continue
        for x in re.split(r"[,;/]| or ", c):
            x = neat(x, careful)
            q = plain(x)
            g = t.split()[1] if t.startswith("× ") else t.split()[0]
            if not 3 <= len(q) <= 48 or re.search(r"\d|\||\?|=|:", x) or re.search(r"[^\x00-\u024f]", x):
                left["not a name"] += 1
            elif q.split()[0] in genera and (q == plain(t) or plain(b).startswith(q) or len(q.split()) == 2 and re.search(r"(us|um|is|ii|ae|ensis|oides|ata|ana|ica|osa|a|i|e)$", q.split()[1]) and q.split()[1] not in down):
                left["Latin"] += 1
            elif q in kin[g] or q.rstrip("s") in kin[g] or q == plain(g) or q in broad or q.rstrip("s") in broad:
                left["name of the whole kin"] += 1
            else:
                out[t].setdefault(q, x)
    many = collections.Counter((t.split()[0], q) for t, d in out.items() for q in d)
    for t, d in out.items():
        for q in [q for q in d if many[(t.split()[0], q)] > 7]:
            del d[q]
            left["name of the whole kin"] += 1
    L = [f"{t}|{', '.join(d.values())}" for t, d in sorted(out.items(), key=lambda k: fold(k[0])) if d]
    (HERE / "names.txt").write_text("\n".join(L) + "\n", encoding="utf-8")
    own = {r[0] for r in rows}
    print(len(L), "plants,", sum(len(d) for d in out.values()), "names;", sum(l.split("|")[0] not in own for l in L), "of the plants had none before; left out", dict(left))


if __name__ == "__main__":
    main(*sys.argv[1:])
