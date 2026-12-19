"""A benchmark 'user': mouse and keyboard only. It may READ the app (to check results and to know where a plan point is on
screen) but never writes: no commit(), no state changes, no view changes except by wheel and trackpad scroll. `lint()` fails a script that does."""
import re, time, math
from pathlib import Path

READS = re.compile(r'\.commit\(|siteCommit|applyOp|recompute\(|localStorage\.setItem|rg\.view\.\w+\s*=|\bv\.(scale|ox|oy)\s*=')


def lint(path):
    bad = [f'{i}: {l.strip()}' for i, l in enumerate(Path(path).read_text().splitlines(), 1) if READS.search(l)]
    if bad: raise SystemExit('benchmark scripts may only use real input:\n' + '\n'.join(bad))


class User:
    def __init__(self, page, shots):
        self.p, self.shots = page, Path(shots); self.n = {'clicks': 0, 'keys': 0, 'drags': 0, 'wheel': 0}; self.log = []; self.errors = []
        page.on('pageerror', lambda e: self.errors.append(str(e)))

    def read(self, js, arg=None): return self.p.evaluate(js, arg) if arg is not None else self.p.evaluate(js)
    def state(self): return self.read('JSON.parse(JSON.stringify(window.__rg.state))')
    def scr(self, x, y): return self.read(f'window.__rg.toScreen({x},{y})')
    def scale(self): return self.read('window.__rg.view.scale')
    def toast(self): return self.read('(document.getElementById("toast")||{}).innerText')
    def move(self, x, y, steps=4): self.p.mouse.move(*self.scr(x, y), steps=steps)
    def click(self, x, y): self.move(x, y); self.p.mouse.down(); self.p.mouse.up(); self.n['clicks'] += 1
    def dbl(self, x, y): self.p.mouse.dblclick(*self.scr(x, y)); self.n['clicks'] += 2
    def css(self, sel, timeout=3000): self.p.click(sel, timeout=timeout); self.n['clicks'] += 1
    def key(self, k): self.p.keyboard.press(k); self.n['keys'] += 1
    def type(self, t): self.p.keyboard.type(t, delay=5); self.n['keys'] += len(t)
    def drag(self, a, b): self.move(*a); self.p.mouse.down(); self.p.mouse.move(*self.scr(*b), steps=8); self.p.mouse.up(); self.n['drags'] += 1

    def zoom_to(self, x0, y0, x1, y1):
        """wheel and scroll until the box fills the open middle of the window, as a hand does"""
        cx, cy, W, H = 700, 470, 720, 620
        for _ in range(60):
            sc = self.scale(); want = min(W / (x1 - x0), H / (y1 - y0)); r = want / sc
            sx, sy = self.scr((x0 + x1) / 2, (y0 + y1) / 2); dx, dy = sx - cx, sy - cy
            if abs(dx) > 3 or abs(dy) > 3:      # two-finger scroll: steps under 40 px, with a sideways part, so the app pans
                self.p.mouse.move(cx, cy); k = max(1, math.ceil(max(abs(dx), abs(dy)) / 600))
                for _ in range(k): self.p.mouse.wheel(dx / k or .01, dy / k); self.n['wheel'] += 1
                if abs(dx) < .5: pass
            if abs(math.log(r)) < .04: break
            self.p.mouse.move(cx, cy); self.p.mouse.wheel(0, max(-400, min(400, (-1 if r > 1 else 1) * max(40, abs(math.log(r)) / .0015)))); self.n['wheel'] += 1
            s2 = self.scale()
            if abs(s2 - sc) < 1e-9: break      # the app's own zoom limit
        return self.scale()

    def shot(self, name): self.shots.mkdir(parents=True, exist_ok=True); self.p.screenshot(path=str(self.shots / f'{name}.png'))

    def step(self, name, fn):
        n0, t = dict(self.n), time.time()
        try: out = fn()
        except Exception as e: out = f'ERROR {type(e).__name__}: {str(e).splitlines()[0][:160]}'
        r = {'step': name, 'result': out, 's': round(time.time() - t, 1), **{k: self.n[k] - n0[k] for k in self.n}}
        self.log.append(r); print(r, flush=True); return out
