"""BAY-03 pictures: the wheel shows a number, 2 s of waiting keeps nothing, Enter keeps it. Real input only. OUT=folder python tests/bench/bay03_pics.py"""
import sys, os, json
sys.argv=[sys.argv[0],'none']; os.environ.setdefault('PORT','9301')
from pathlib import Path
here=Path(__file__).parent; src=(here/'bay01.py').read_text().split('\ntry:\n')[0]; exec(compile(src,str(here/'bay01.py'),'exec'))
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome',headless=True); u=window(b); pg=u.p; opened(u,OUT/'rooms.json')
        free(u); near(u,(20,60),8); u.click(20,60); pg.wait_for_timeout(250); u.key('i'); pg.wait_for_timeout(700)
        e=pg.locator('#evC').bounding_box(); pg.mouse.move(e['x']+e['width']/2,e['y']+12); pg.mouse.wheel(0,-40); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT/'1-wheel.png'))
        pg.wait_for_timeout(2000); pg.screenshot(path=str(OUT/'2-after-2s.png')); print('rows after 2 s', [r['n'] for r in u.state()['rows'].values()])
        u.key('Enter'); pg.wait_for_timeout(500); pg.screenshot(path=str(OUT/'3-enter.png')); print('rows after Enter', [r['n'] for r in u.state()['rows'].values()])
        b.close()
finally: srv.terminate()
