"""Prove nel browser. Uso: python test/prova.py [indirizzo] [cartella immagini]"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright

R = pathlib.Path(__file__).resolve().parent.parent
URL = sys.argv[1] if len(sys.argv) > 1 else (R / "mappa.html").as_uri()
IMG = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
ev = json.loads((R / "src/dati.js").read_text(encoding="utf-8")[11:-2])["eventi"]
atteso = lambda da, a, m: sum(da <= int(e[0][:4]) <= a and e[4] >= m for e in ev)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    for nome, w, h in (("lim", 1920, 1080), ("tablet", 1024, 768), ("telefono", 390, 844)):
        pg = b.new_page(viewport={"width": w, "height": h})
        err, rete = [], []
        pg.on("pageerror", lambda e: err.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and err.append(m.text))
        pg.on("request", lambda r: r.url.startswith("http") and r.url != URL and rete.append(r.url))
        pg.goto(URL)
        pg.wait_for_timeout(700)
        L = pg.evaluate
        foto = lambda n: IMG and pg.screenshot(path=str(IMG / f"{nome}-{n}.png"))
        n = lambda: L("APP.trovati().length")
        usa = lambda i, v: L("([i,v])=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}", [i, v])

        # logica
        assert L("Logica.mediana([3,1,2])") == 2 and L("Logica.mediana([4,1,2,3])") == 2.5 and L("Logica.mediana([])") is None
        assert [L(f"Logica.tipoFaglia({r})") for r in ([260, 280], [80, 100], [170, 230])] == ["distensione", "compressione", "altro"]
        assert [L(f"Logica.fascia({x})") for x in ("null", -1, 0, 5, 10, 20, 70)] == [-1, -1, 0, 1, 2, 3, 3]
        assert L("Logica.misurati([['',0,0,null,4],['',0,0,-1,4],['',0,0,5,4],['',0,0,7,4]],true).length") == 1
        assert L("Logica.luogo('6 km SW Norcia (PG)')") == "6 km a SO di Norcia (PG)"

        # indagine 1 e filtri
        assert n() == atteso(1985, 2026, 4), n()
        assert " ".join(pg.inner_text(".scuola").split()) == "Civitanova Marche"
        q = pg.locator(".scuola").bounding_box(); z = pg.locator("#mappa").bounding_box()
        assert q["x"] >= z["x"] and q["x"] + q["width"] <= z["x"] + z["width"], "nome della scuola tagliato"
        assert L("getComputedStyle(document.querySelector('.scuola')).fontWeight") == "800"
        foto("1")
        pg.click("#accendi")
        pg.wait_for_timeout(300)
        assert pg.is_visible("#spiega1")
        L("scrollTo(0,0)")
        foto("1b")
        usa("da", 2016); usa("al", 2016); usa("mag", 3)
        assert n() == atteso(2016, 2016, 3)
        usa("da", 2022)
        assert n() == atteso(2016, 2022, 3) and L("[APP.stato().da,APP.stato().a]") == [2016, 2022]

        # indagine 2: i filtri restano
        pg.click("#t2")
        assert n() == atteso(2016, 2022, 3) and not pg.is_visible("#prova")
        usa("da", 1985); usa("al", 2026)
        pg.check("[value=forte]")
        pg.click("#verifica")
        pg.wait_for_timeout(400)
        assert "In parte" in pg.inner_text("#verdetto")
        assert sum(int(x.replace(".", "")) for x in pg.locator("#tabella2 td:nth-child(2)").all_inner_texts()) == len(ev)
        assert pg.text_content("#nove") == "11"
        assert sum(int(x.replace(".", "")) for x in pg.locator("#tabella td:nth-child(2)").all_inner_texts()) == len(ev)
        L("document.querySelector('#grafico').scrollIntoView({block:'center'})")
        foto("2")
        L("document.querySelector('#verdetto').scrollIntoView({block:'start'})")
        foto("2b")
        L("document.querySelector('#sezione').scrollIntoView({block:'center'})")
        foto("2c")
        for c in pg.locator("#fasce input").all(): c.uncheck()
        assert n() == 0 and "Nessun" in pg.inner_text("#trovati")
        pg.wait_for_timeout(200)
        pg.click("#azzera")
        assert n() == atteso(1985, 2026, 4)

        # indagine 3
        pg.click("#t3")
        pg.wait_for_timeout(500)
        L("scrollTo(0,0);document.querySelector('aside').scrollTo(0,400)")
        foto("3")
        assert "dato mancante" in pg.inner_text("#d1")
        pend = pg.inner_text("#pendenze")
        assert all(x in pend for x in ("Visso", "0,24 g = pendenza del 24%", "Civitanova Marche", "0,18 g = pendenza del 18%")), pend
        assert "42.005" in pg.inner_text("#d2") and pg.locator("#peso").count() == 0
        L("document.querySelector('#pendenze').scrollIntoView({block:'center'})")
        foto("3a")
        # ogni comune: la percentuale corrisponde sempre al valore g scritto accanto
        assert L("""[...document.querySelectorAll('#c1 option')].every(o=>{const s=document.getElementById('c1');s.value=o.value;s.onchange();
            const m=document.querySelector('#pendenze div').innerText.match(/0,(\\d\\d) g = pendenza del (\\d+)%/);return m&&+m[1]===+m[2]})""")
        L("()=>{const s=document.getElementById('c1');s.value=[...s.options].find(o=>o.text==='Visso').value;s.onchange()}")
        pg.check("[value=mcs]")
        pg.wait_for_timeout(400)
        assert "nessun dato" in pg.inner_text("#legag")
        L("scrollTo(0,0)")
        foto("3b")
        pg.select_option("#c1", pg.input_value("#c2"))
        assert pg.is_visible("#stesso") and pg.locator("#pendenze svg").count() == 1
        assert L("document.documentElement.scrollWidth<=innerWidth"), "scorrimento orizzontale"

        # magnitudo e spostamento
        assert abs(L("Logica.magnitudo(22,13.1,.8)") - 6.49) < .01 and abs(L("Logica.spostamentoTipico(6)") - .42) < .01
        assert L("DATI.singole.filter(s=>Math.abs(Logica.magnitudo(s.l,s.w,s.d)-s.m)>.15).map(s=>s.nome)") == ["Bagnacavallo"]
        pg.click("#t4")
        pg.wait_for_timeout(400)
        assert not pg.is_visible("#filtri")
        L("scrollTo(0,0);document.querySelector('aside').scrollTo(0,0)")
        foto("5")
        for id_, m in (("ITIS149", "5,5"), ("ITIS145", "5,9"), ("ITIS146", "6,5"), ("ITIS002", "6,7")):
            pg.click(f"[data-id={id_}]")
            assert pg.inner_text("#emme") == m, (id_, pg.inner_text("#emme"))
        pg.click("[data-id=ITIS146]")
        L("document.querySelector('#lu').scrollIntoView({block:'start'})")
        foto("5b")
        L("document.querySelector('#graficoD').scrollIntoView({block:'center'})")
        foto("5c")
        usa("lu", 1); usa("la", 1); usa("sp", 1)
        assert pg.inner_text("#emme") == "3,6"
        usa("lu", 40); usa("la", 16); usa("sp", 200)
        assert pg.inner_text("#emme") == "7,0"
        assert L("document.documentElement.scrollWidth<=innerWidth")

        # logo e stazioni
        assert pg.get_attribute(".pow a", "href") == "https://datigrezzi.it/"
        pg.click("#t1")
        pg.check("[value=stazioni]")
        pg.wait_for_timeout(300)
        assert pg.locator(".stazione").count() == L("DATI.stazioni.length") > 100
        L("scrollTo(0,0);document.querySelector('aside').scrollTo(0,0)")
        foto("4")
        pg.uncheck("[value=stazioni]")
        pg.wait_for_timeout(300)
        assert pg.locator(".stazione").count() == 0

        # il terremoto di Norcia si apre al tocco
        pg.click("#t1")
        usa("mag", 6.5)
        L("APP.mappa.setView([42.83,13.109],11,{animate:false});0")
        pg.wait_for_timeout(400)
        L("scrollTo(0,0)")
        q = pg.locator("#mappa").bounding_box()
        pg.mouse.click(q["x"] + q["width"] / 2, q["y"] + q["height"] / 2)
        pg.wait_for_timeout(400)
        t = pg.inner_text(".leaflet-popup-content")
        assert "Mercalli" in t and "6,5" in t and "30 ottobre 2016" in t, t
        assert not err, err
        assert not [u for u in rete if "favicon" not in u], rete
        print(nome, "ok")
        pg.close()
    b.close()
