"""Unisce i file di src/ in un solo mappa.html. Uso: python strumenti/costruisci.py"""
import base64, pathlib, re

R = pathlib.Path(__file__).resolve().parent.parent
S = R / "src"
svg = lambda n: "data:image/svg+xml;base64," + base64.b64encode((S / n).read_bytes()).decode()
t = lambda p: (S / p).read_text(encoding="utf-8")
pezzi = {
    "geodam": svg("geodam.svg"), "datigrezzi": svg("datigrezzi.svg"), "leaflet.css": t("lib/leaflet.css"),
    "leaflet.js": t("lib/leaflet.js").replace("//# sourceMappingURL=leaflet.js.map", ""),
    **{n: t(n) for n in ("stile.css", "dati.js", "logica.js", "app.js")},
}
for n, v in pezzi.items():
    assert not (n.endswith(".js") and "</script" in v.lower()), n
html = re.sub(r"\{\{([\w.]+)\}\}", lambda m: pezzi[m[1]], t("pagina.html"))
(R / "mappa.html").write_text(html, encoding="utf-8")
print(len(html) // 1024, "KB")
