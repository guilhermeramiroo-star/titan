"""Teste de ponta a ponta. Uso: pip install playwright && playwright install chromium && python test_app.py"""
import json, pathlib, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', str(root)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True)
        pg = ctx.new_page(); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.on('dialog', lambda d: d.accept())
        pg.clock.set_fixed_time('2027-01-04T10:00:00')  # segunda
        tab = lambda t: pg.click(f'nav [data-tab={t}]')
        def serie(i, w, r):
            row = pg.locator(f'[data-ex=supino-reto] .set[data-i="{i}"]')
            row.locator('.w').fill(w); row.locator('.r').fill(r); row.locator('.r').blur()
            pg.wait_for_timeout(150); row.locator('button').click()
            pg.wait_for_selector(f'[data-ex=supino-reto] .set.ok[data-i="{i}"]')
        pg.goto('http://localhost:8765'); pg.wait_for_selector('text=Treino de hoje')
        pg.screenshot(path='/tmp/1.png')
        tab('treino'); pg.click('[data-ex=supino-reto] summary')
        pg.fill('[data-ex=supino-reto] .notes', 'boa forma')
        for i in range(4): serie(i, '50', '6')
        assert pg.input_value('[data-ex=supino-reto] .notes') == 'boa forma', 'observação perdida'
        assert pg.is_visible('#timer')
        pg.screenshot(path='/tmp/2.png'); pg.click('#skip')
        pg.reload(); tab('treino'); pg.click('[data-ex=supino-reto] summary')
        assert pg.locator('[data-ex=supino-reto] .set.ok').count() == 4, 'persistência'
        pg.clock.set_fixed_time('2027-01-11T10:00:00'); pg.reload(); tab('treino'); pg.click('[data-ex=supino-reto] summary')
        assert '52 kg' in pg.inner_text('[data-ex=supino-reto]'), 'progressão'
        serie(0, '52,5', '5'); pg.click('#skip')
        tab('evolucao'); t = pg.inner_text('main'); assert '52,5 kg' in t and '04/01/2027' in t and '11/01/2027' in t
        pg.screenshot(path='/tmp/3.png')
        tab('atividades'); pg.fill('#act [name=km]', '5'); pg.fill('#act [name=time]', '30:00'); pg.click('#act button')
        pg.wait_for_selector('text=6:00/km')
        pg.select_option('#acttype', 'muay'); pg.fill('#act [name=min]', '60'); pg.select_option('#act [name=intensity]', '5'); pg.fill('#act [name=notes]', '<img src=x onerror=alert(1)>'); pg.click('#act button')
        pg.wait_for_selector('text=intensidade 5/5'); assert pg.locator('main img').count() == 0
        tab('perfil'); pg.fill('#bw [name=kg]', '80,5'); pg.click('#bw button'); pg.wait_for_selector('text=80,5 kg')
        pg.fill('#wgoal [name=kg]', '85'); pg.click('#wgoal button'); pg.wait_for_timeout(300)
        with pg.expect_download() as d: pg.click('#export')
        bk = pathlib.Path(tempfile.mkdtemp()) / 'b.json'; d.value.save_as(bk)
        data = json.loads(bk.read_text()); assert len(data['sessions']) == 2 and len(data['activities']) == 2
        pg.set_input_files('#import', str(bk)); pg.wait_for_selector('text=0 registro(s)')  # sem duplicar
        other = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); other.goto('http://localhost:8765')
        other.click('nav [data-tab=perfil]'); other.set_input_files('#import', str(bk)); other.wait_for_selector('text=restaurado')
        other.click('nav [data-tab=evolucao]'); assert '52,5 kg' in other.inner_text('main'), 'restauração'
        tab('treino'); pg.select_option('#type', 'muay'); pg.wait_for_selector('text=Registrar Muay Thai')
        pg.select_option('#type', 'academia'); pg.wait_for_selector('#workout'); pg.select_option('#workout', '4'); pg.wait_for_selector('[data-ex=rosca-scott]', state='attached')
        tab('inicio'); pg.screenshot(path='/tmp/4.png', full_page=True)
        assert pg.evaluate('document.documentElement.scrollWidth') <= 390, 'rolagem horizontal'
        pg.evaluate('navigator.serviceWorker.ready'); pg.reload(); ctx.set_offline(True); pg.reload(); pg.wait_for_selector('text=Treino de hoje')
        assert not errors, errors
        print('TODOS OS TESTES PASSARAM')
finally:
    srv.terminate()
