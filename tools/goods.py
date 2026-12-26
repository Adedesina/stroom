"""Check one file of pieces and take pictures of them: python tools/goods.py living [looks]. Needs Playwright and Chrome. Pictures of 30 at a time go to /tmp/goods-<file>-<n>.png"""
import sys, socket, subprocess, time, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent; f = sys.argv[1]; s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome'); p = b.new_page(viewport={'width': 1010, 'height': 860}); errs = []; p.on('pageerror', lambda e: errs.append(str(e))); p.goto(f'http://127.0.0.1:{port}/tools/goods.html?file={f}' + ('&looks' if 'looks' in sys.argv else ''))
        try: p.wait_for_function('window.__goods', timeout=20000)
        except Exception: print('THE FILE DOES NOT LOAD', errs[:3]); sys.exit(1)
        r = p.evaluate('window.__goods'); print(f"{r['families']} families, {r['sizes']} sizes, {r['looks']} with their looks, {(root / 'src/goods' / (f + '.js')).stat().st_size} bytes"); print('\n'.join(r['bad'][:60]) or 'ALL RIGHT')
        h = p.evaluate('document.documentElement.scrollHeight')
        for i in range(0, max(1, -(-h // 860))): p.evaluate(f'scrollTo(0, {i * 860})'); p.screenshot(path=f'/tmp/goods-{f}-{i + 1}.png'); print(f'/tmp/goods-{f}-{i + 1}.png')
        if errs: print('PAGE ERRORS', errs[:4])
        b.close()
finally: srv.terminate()
