#!/usr/bin/env python3
"""Build the plant library: src/plants/ (what the app loads) from Kew's list of every plant and Stroom's own rows of facts.

    python3 tools/build_plants.py KEW ROWS

KEW   a folder with species.pkl and names.pkl: the World Checklist of Vascular Plants as tables (docs/PLANTS.md says where it is from and how to get it)
ROWS  a folder with the rows of facts: s-*.txt a plant or a garden variety a line, g-*.txt a genus a line, f-families.txt, f-forms.txt (docs/PLANTS.md, "A row")

Writes
  own-0.txt ...   plants with facts of their own, one line each, 17 fields
  genera.txt      every genus: name|family|how many species|facts (empty: its family's), and names of genera that are no longer used: name|=
  families.txt    family|facts;   kinds.txt  the ways a plant can live (Kew), each with its row
  names/ab.txt    every species of the genera that begin with Ab, by kind and climate, and every old name with the one it has now
  wild/ab.txt     where each of them grows wild, a line a species, in the same order
  said.txt        everyday names of wild plants that have no row of their own: name|names
  about.json      how many, which version, from whom
"""
import collections, glob, json, os, pickle, re, shutil, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "src/plants"
CLIMATE = {"wet tropical": "w", "seasonally dry tropical": "s", "subtropical": "u", "subtropical or tropical": "u", "temperate": "t", "desert or dry shrubland": "d", "subalpine or subarctic": "a", "montane tropical": "m"}
TREES = set("spire pine flame cedar column round oval spread vase pyramid umbrella open".split())
A36 = "0123456789abcdefghijklmnopqrstuvwxyz"


def kind_of(d):
    """Kew's words for how a plant lives -> one of the rows of f-forms.txt"""
    d = d or ""
    for has, k in (("bamboo", "bamboo"), ("holomycotrophic", "holomycotrophic"), ("holoparasit", "holoparasite"), ("hemiparasit", "hemiparasite"), ("hydroannual", "hydroannual"), ("hydro", "hydroperennial"), ("helophyte", "helophyte"),
                   ("succulent tree", "succulent tree"), ("succulent shrub", "succulent shrub"), ("succulent subshrub", "succulent subshrub"), ("succulent", "succulent perennial"), ("pseudobulbous epiphyte", "pseudobulbous epiphyte"),
                   ("climbing shrub", "climbing shrub"), ("liana", "liana"), ("climb", "climber"), ("scrambling shrub", "scrambling shrub"), ("scrambling", "climber"), ("epiphyte", "epiphyte"), ("epiphytic", "epiphyte"), ("lithophyt", "lithophyte"),
                   ("bulbous geophyte", "bulbous geophyte"), ("tuberous", "tuberous geophyte"), ("shrub or tree", "shrub or tree"), ("subshrub", "subshrub"), ("tree", "tree"), ("shrub", "shrub"), ("perennial", "perennial"), ("rhizomatous", "rhizomatous geophyte"), ("biennial", "biennial"), ("annual", "annual"), ("geophyte", "tuberous geophyte")):
        if has in d and not (k == "bulbous geophyte" and "pseudobulbous" in d):
            return k
    return ""


def shard(genus):
    s = re.sub(r"[^a-z]", "", fold(genus))[:2]
    return s if len(s) == 2 else (s + "_")[:2]


def fold(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()


def rows(path, n=17):
    for i, l in enumerate(open(path, encoding="utf-8"), 1):
        l = l.rstrip("\n")
        if not l.strip():
            continue
        f = [x.strip() for x in l.split("|")]
        if len(f) != n:
            print(f"left out, {len(f)} fields: {path}:{i} {l[:70]}")
            continue
        yield f


def main(kew, rowdir):
    import pandas as pd
    kew, rowdir = Path(kew), Path(rowdir)
    sp = pd.read_pickle(kew / "species.pkl")
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "names").mkdir(parents=True), (OUT / "wild").mkdir()
    # ---- the ways to live
    forms = {f[0]: f for f in rows(rowdir / "f-forms.txt")}
    words = sorted({d for d in sp.lifeform_description.dropna().unique()})
    code = {d: A36[i // 36] + A36[i % 36] for i, d in enumerate(words)}
    code[None] = "--"
    with open(OUT / "kinds.txt", "w", encoding="utf-8") as o:
        for f in forms.values():
            o.write("=" + "|".join(f) + "\n")
        for d in words:
            o.write(f"{code[d]}|{d}|{kind_of(d)}\n")
    # ---- every species, and every old name
    who = collections.defaultdict(dict)   # genus -> epithet -> (kind, climate, area)
    fam = {}
    ok = lambda x: x if isinstance(x, str) and x else None
    for g, s, gh, sh, f, k, c, a in zip(sp.genus, sp.species, sp.genus_hybrid, sp.species_hybrid, sp.family, sp.lifeform_description, sp.climate_description, sp.geographic_area):
        G = ("× " if ok(gh) else "") + g
        fam[G] = f
        who[G][("× " if ok(sh) else "") + s] = (code[ok(k)], CLIMATE.get(ok(c), "-"), ok(a) or "")
    known = {f"{g} {e}" for g in who for e in who[g]}
    old = collections.defaultdict(dict)
    infra = collections.defaultdict(dict)
    for l in open(kew / "kew.tsv", encoding="utf-8"):
        n, acc, rank, life, family = (l.rstrip("\n").split("\t") + [""] * 5)[:5]
        if n in known:
            continue
        p = n.split(" ")
        g = " ".join(p[:2]) if p[0] in ("×", "+") else p[0]
        rest = n[len(g) + 1:]
        if not rest:
            continue
        deep = " subsp. " in n or " var. " in n or " f. " in n
        if acc:
            if not deep and rank not in ("Ge",):
                # an old name of a form of a species is an old name of the species
                old[g][rest] = acc
        elif deep:
            infra[g][rest] = 1
    # names that Kew has not settled yet, and garden hybrids that it keeps apart: findable, and said to be so
    loose = collections.defaultdict(set)
    nm = pd.read_pickle(kew / "names.pkl")
    for n, rank, st in zip(nm.taxon_name, nm.taxon_rank, nm.taxon_status):
        if rank == "Species" and (st == "Unplaced" or st == "Artificial Hybrid") and isinstance(n, str) and n not in known:
            g = " ".join(n.split(" ")[:2]) if n[0] in "×+" else n.split(" ")[0]
            if n[len(g) + 1:] and n[len(g) + 1:] not in old[g] and ";" not in n:
                loose[g].add(n[len(g) + 1:] + ("*" if st == "Artificial Hybrid" else ""))
    files, wild = collections.defaultdict(list), collections.defaultdict(list)
    for g in sorted(set(who) | set(old) | set(loose), key=fold):
        groups = collections.defaultdict(list)
        for e, (k, c, a) in who.get(g, {}).items():
            groups[k + c].append((e, a))
        L = [f"={g}"]
        W = [f"={g}"]
        for k in sorted(groups):
            E = sorted(groups[k])
            L.append(k + ";".join(e for e, _ in E))
            W += [a for _, a in E]
        if infra.get(g):
            L.append("+" + ";".join(sorted(infra[g])))
        if loose.get(g):
            L.append("?" + ";".join(sorted(loose[g])))
        if old.get(g):
            L.append(">" + ";".join(f"{e}={a[len(g) + 1:] if a.startswith(g + ' ') else a}" for e, a in sorted(old[g].items())))
        files[shard(g)].append("\n".join(L))
        if groups:
            wild[shard(g)].append("\n".join(W))
    for k, v in files.items():
        (OUT / "names" / f"{k}.txt").write_text("\n".join(v) + "\n", encoding="utf-8")
    for k, v in wild.items():
        (OUT / "wild" / f"{k}.txt").write_text("\n".join(v) + "\n", encoding="utf-8")
    # ---- facts of families and genera
    F = {}
    for f in rows(rowdir / "f-families.txt"):
        F.setdefault(f[0], f)
    with open(OUT / "families.txt", "w", encoding="utf-8") as o:
        for f in sorted(F.values()):
            o.write("|".join(f) + "\n")
    G = {}
    for p in sorted(glob.glob(str(rowdir / "g-*.txt"))):
        for f in rows(p):
            G.setdefault(f[0], f)
    with open(OUT / "genera.txt", "w", encoding="utf-8") as o:
        for g in sorted(who, key=fold):
            f = G.get(g) or G.get(g.replace("× ", ""))
            o.write(f"{g}|{fam[g]}|{len(who[g])}" + ("|" + "|".join(f[1:]) if f else "") + "\n")
        for g in sorted((set(old) | set(loose)) - set(who), key=fold):
            o.write(f"{g}|=\n")
    # ---- plants with facts of their own
    seen, own, early = {}, [], {}
    now = {f"{g} {e}": a for g in old for e, a in old[g].items()}
    for p in sorted(glob.glob(str(rowdir / "s-*.txt"))):
        for at, f in enumerate(rows(p)):
            b = re.sub(r"\s+'.*$", "", f[0])
            if b in now and b not in known:      # renamed since: the name of today, the old one still findable
                f[1] += ", " + b
                f[0] = now[b] + f[0][len(b):]
            b = re.sub(r"\s+'.*$", "", f[0])
            early[b] = min(early.get(b, at), at)
            if f[0] in seen:
                a = seen[f[0]]
                more = [x for x in f[1].split(", ") if x and x.lower() not in a[1].lower()]
                a[1] = ", ".join([a[1], *more])
                continue
            seen[f[0]] = f
            own.append(f)
    # everyday names from the two free lists (tools/plant_names.py): added to the row a plant has, and a list of their own for the wild plants without one
    said = [l.rstrip("\n").split("|") for l in open(HERE / "plants/names.txt", encoding="utf-8")] if (HERE / "plants/names.txt").exists() else []
    bare = lambda x: re.sub(r"[-' .]", "", fold(x))
    with open(OUT / "said.txt", "w", encoding="utf-8") as o:
        for n, c in said:
            if n in seen:
                have = {bare(x) for x in seen[n][1].split(",")}
                seen[n][1] = ", ".join([seen[n][1], *(x for x in c.split(", ") if bare(x) not in have)])
            elif n in known:
                o.write(f"{n}|{c}\n")
    # heights that the USDA has measured (tools/plants/heights.txt: name|feet). A tree's full height goes up to it, never down; a row that agrees with it is marked as checked
    tall = dict(l.rstrip("\n").split("|") for l in open(HERE / "plants/heights.txt", encoding="utf-8")) if (HERE / "plants/heights.txt").exists() else {}
    checked = raised = 0
    for n, m in tall.items():
        f, m = seen.get(n), float(m)
        if not f or "usda" in f[16].split():
            continue
        h, most = float(f[11]), max(float(f[11]), float(f[13] or 0))
        if f[2] in TREES and h >= 12 and most * 1.1 < m <= most * 2.1:
            f[13] = f"{m:g}"
            raised += 1
        elif not h * 0.85 <= m <= most * 1.15:
            continue
        f[16] = f"{f[16]} usda".strip()
        checked += 1
    # the ones people grow most come first: those with the most garden varieties, and those that head the list of their kind
    many = collections.Counter(re.sub(r"\s+'.*$", "", f[0]) for f in own if "'" in f[0])
    grown = lambda b: many[b] + max(0, 12 * (1 - early[b] / 500))
    own.sort(key=lambda f: (-grown(re.sub(r"\s+'.*$", "", f[0])), fold(re.sub(r"\s+'.*$", "", f[0])), "'" in f[0], fold(f[0])))
    n = 4
    size = (len(own) + n - 1) // n or 1
    for i in range(n):
        (OUT / f"own-{i}.txt").write_text("".join("|".join(f) + "\n" for f in own[i * size:(i + 1) * size]), encoding="utf-8")
    total = sum(len(v) for v in who.values())
    lv = collections.Counter("own" if f"{g} {e}" in seen else "genus" if (G.get(g) or G.get(g.replace("× ", ""))) else "family" if fam[g] in F else "kind" for g in who for e in who[g])
    about = dict(species=total, genera=len(who), families=len(set(fam.values())), old=sum(len(v) for v in old.values()), named=sum(n in known and n not in seen for n, _ in said), loose=sum(len(v) for v in loose.values()), checked=checked, raised=raised, own=len(own), varieties=sum("'" in f[0] for f in own), forms=sum("'" not in f[0] and f[0] not in known for f in own), by=dict(lv), parts=n, kew="World Checklist of Vascular Plants, version 16 (2026-06-04)",
                 credit="Govaerts R (ed.). 2026. WCVP: World Checklist of Vascular Plants. Facilitated by the Royal Botanic Gardens, Kew. https://doi.org/10.34885/nswv-8994. CC BY")
    (OUT / "about.json").write_text(json.dumps(about, indent=1) + "\n")
    print(json.dumps(about, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:3])
