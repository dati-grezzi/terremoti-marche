"""Scarica i dati pubblici e crea src/dati.js. Uso: python strumenti/prepara_dati.py
Servono Pillow e numpy (rilievo) e openpyxl (intensità)."""
import base64, csv, datetime, io, json, math, pathlib, re, urllib.parse, urllib.request, zipfile
import numpy as np
import openpyxl
from PIL import Image

RADICE = pathlib.Path(__file__).resolve().parent.parent
S, N, W, E = 42.0, 44.5, 11.5, 15.0
OGGI = datetime.date.today().isoformat()

def scarica(url, **h):
    r = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 map-data-script/1.0", **h})
    return urllib.request.urlopen(r, timeout=180).read()

def punti(c):
    if isinstance(c[0], (int, float)):
        yield c[:2]
    else:
        for x in c: yield from punti(x)

def arrotonda(c, n):
    if isinstance(c[0], (int, float)): return [round(c[0], n), round(c[1], n)]
    out = [arrotonda(x, n) for x in c]
    if isinstance(c[0][0], (int, float)):
        out = [p for i, p in enumerate(out) if i == 0 or p != out[i - 1]]
    return out

def geo(g, n): return {"type": g["type"], "coordinates": arrotonda(g["coordinates"], n)}
def nell_area(g): return any(W <= x <= E and S <= y <= N for x, y in punti(g["coordinates"]))

def terremoti():
    q = urllib.parse.urlencode(dict(starttime="1985-01-01", endtime=OGGI, minmag=3, minlat=S, maxlat=N,
                                    minlon=W, maxlon=E, format="text", limit=10000))
    out = []
    for r in scarica("https://webservices.ingv.it/fdsnws/event/1/query?" + q).decode().splitlines()[1:]:
        r = r.split("|")
        prof = float(r[4]) if r[4] else None
        # [data, lat, lon, profondità, magnitudo, tipo magnitudo, luogo]
        out.append([r[1][:16], round(float(r[2]), 3), round(float(r[3]), 3), prof, float(r[10]), r[9], r[12]])
    return sorted(out)

def istante(*v):
    return datetime.datetime(*(int(x) for x in v))

def intensita_eventi(eventi):
    """Aggiunge in fondo a ogni evento l'intensità massima del CPTI15 (o None), abbinando tempo e luogo."""
    u = ("https://emidius.mi.ingv.it/services/italy/wfs/?service=WFS&version=1.1.0&request=GetFeature"
         "&typeName=italy:CPTI15_v4&outputFormat=application/json")
    cat = []
    for f in json.loads(scarica(u))["features"]:
        p = f["properties"]
        if p["Year"] >= 1985 and p["Imax"] and re.match(r"\d", str(p["Imax"])) and p["Mi"] is not None and p["LatDef"] is not None:
            cat.append((istante(p["Year"], p["Mo"], p["Da"], p["Ho"], p["Mi"]), p["LatDef"], p["LonDef"], p["Imax"]))
    for e in eventi:
        t = datetime.datetime.fromisoformat(e[0])
        v = [c for c in cat if abs((c[0] - t).total_seconds()) <= 60 and abs(c[1] - e[1]) < .25 and abs(c[2] - e[2]) < .3]
        e.append(v[0][3] if v else None)
    return eventi

def intensita_comuni(com):
    """Intensità massima osservata in ogni comune (DBMI15), con gli eventi che l'hanno prodotta."""
    b = scarica("https://emidius.mi.ingv.it/CPTI15-DBMI15/data/DBMI15_v4.0.xlsx")
    righe = openpyxl.load_workbook(io.BytesIO(b), read_only=True)["DBMI15 v4"].iter_rows(values_only=True)
    i = {k: n for n, k in enumerate(next(righe))}
    dove, out = {}, {c["c"]: [] for c in com}
    for r in righe:
        val, lat, lon = r[i["MDPint"]], r[i["MDPlat"]], r[i["MDPlon"]]
        if not str(r[i["MDPistat2015"]] or "").startswith("11") or lat is None or not re.match(r"\d", str(val or "")):
            continue
        if (lat, lon) not in dove:
            dove[lat, lon] = next((c["c"] for c in com if dentro(lon, lat, c["g"])), None)
        if dove[lat, lon]:
            out[dove[lat, lon]].append((float(r[i["MDPintNum"]]), str(val), r[i["Year"]], r[i["Ax"]]))
    for c in com:
        v = sorted(out[c["c"]], key=lambda x: (-x[0], -x[2]))
        c["mcs"] = [v[0][0], v[0][1], v[0][2], v[0][3]] if v else None

def stazioni():
    base = ("https://webservices.ingv.it/fdsnws/station/1/query?format=text&" + urllib.parse.urlencode(dict(
        minlat=S, maxlat=N, minlon=W, maxlon=E, endafter=OGGI)))
    tipi = {}
    for r in scarica(base + "&level=channel&channel=HH?,EH?,HN?,HL?,SH?,BH?").decode().splitlines()[1:]:
        r = r.split("|")
        tipi.setdefault((r[0], r[1]), set()).add("a" if r[3][1] in "NL" else "s")
    out = {}
    for r in scarica(base + "&level=station").decode().splitlines()[1:]:
        r = r.split("|")
        # [rete, sigla, lat, lon, quota, nome, strumenti: s = sismometro, a = accelerometro]
        if (r[0], r[1]) in tipi:
            out[r[0], r[1]] = [r[0], r[1], round(float(r[2]), 4), round(float(r[3]), 4), round(float(r[4])), r[5], "".join(sorted(tipi[r[0], r[1]], reverse=True))]
    return sorted(out.values())

def storici():
    u = ("https://emidius.mi.ingv.it/services/italy/wfs/?service=WFS&version=1.1.0&request=GetFeature"
         "&typeName=italy:CPTI15_v4&outputFormat=application/json")
    out = []
    for f in json.loads(scarica(u))["features"]:
        p = f["properties"]
        if p["LatDef"] is None or p["MwDef"] is None: continue
        if p["Year"] < 1985 and p["MwDef"] >= 5.5 and S <= p["LatDef"] <= N and W <= p["LonDef"] <= E:
            out.append([p["Year"], p["Mo"], p["Da"], p["LatDef"], p["LonDef"], p["MwDef"], p["EpicentralArea"], p["Imax"]])
    return sorted(out, key=lambda r: r[0])

def sorgenti(strato):
    u = ("https://services.seismofaults.eu/DISS_current/ows?service=WFS&version=1.1.0&request=GetFeature"
         f"&typeName=DISS331:{strato}&outputFormat=application/json")
    return [{"id": f["properties"]["idsource"], "nome": f["properties"]["sourcename"],
             "rake": [f["properties"]["rakemin"], f["properties"]["rakemax"]],
             "prof": [f["properties"]["mindepth"], f["properties"]["maxdepth"]],
             "mag": f["properties"]["maxmag"], "g": geo(f["geometry"], 3)}
            for f in json.loads(scarica(u))["features"] if f["geometry"] and nell_area(f["geometry"])]

def rettangolo(g):
    """Le geometrie DISS uniscono faglia, freccia e traccia in superficie: resta solo il poligono più grande."""
    area = lambda a: abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(a, a[1:] + a[:1])))
    poligoni = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    return {"type": "Polygon", "coordinates": [[p[:2] for p in max((q[0] for q in poligoni), key=lambda a: area([p[:2] for p in a]))]]}

def singole():
    """Sorgenti individuali DISS: lunghezza e larghezza (km), spostamento medio (m), magnitudo, anno."""
    u = ("https://services.seismofaults.eu/DISS_current/ows?service=WFS&version=1.1.0&request=GetFeature"
         "&typeName=DISS331:iss331&outputFormat=application/json")
    out = []
    for f in json.loads(scarica(u))["features"]:
        p = f["properties"]
        if not f["geometry"] or not nell_area(f["geometry"]): continue
        anno = re.search(r"\b(\d{4})\b", p["latesteq"] or "")
        out.append({"id": p["idsource"], "nome": p["sourcename"], "rake": [p["rake"], p["rake"]], "l": p["length"],
                    "w": p["width"], "d": p["avgdispl"], "m": p["maxmag"], "anno": int(anno[1]) if anno else None,
                    "g": geo(rettangolo(f["geometry"]), 3)})
    return out

def dentro(x, y, g):
    for pol in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]):
        si = False
        for anello in pol:
            for (x1, y1), (x2, y2) in zip(anello, anello[1:] + anello[:1]):
                if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: si = not si
        if si: return True
    return False

def comuni():
    base = "https://raw.githubusercontent.com/openpolis/geojson-italy/master/geojson/"
    feat = json.loads(scarica(base + "limits_R_11_municipalities.geojson"))["features"]
    z = zipfile.ZipFile(io.BytesIO(scarica("https://zonesismiche.mi.ingv.it/elaborazioni/dati/italia_ag_002_txt.zip")))
    griglia = []
    for nome in z.namelist():
        for riga in z.read(nome).decode("latin-1").splitlines():
            v = re.findall(r"-?\d+[.,]\d+", riga)
            if len(v) >= 3:
                x, y, a = (float(t.replace(",", ".")) for t in v[:3])
                if 12 < x < 14.2 and 42.5 < y < 44.2: griglia.append((x, y, a))
    assert griglia, z.namelist()
    pop = {}
    # Copia da Wikidata (CC0), proprietà P635 (codice ISTAT) e P1082 (popolazione), 15/12/2026.
    t = (RADICE / "strumenti" / "popolazione.csv").read_text(encoding="utf-8")
    for r in csv.DictReader(io.StringIO(t)):
        if r["istat"] not in pop or r["date"] > pop[r["istat"]][0]: pop[r["istat"]] = (r["date"], int(float(r["pop"])))
    pag = scarica("https://rischi.protezionecivile.gov.it/it/sismico/attivita/classificazione-sismica/").decode()
    u = "https://rischi.protezionecivile.gov.it" + re.search(r'href="(/static/[^"]*classificazione-sismica[^"]*\.csv)"', pag)[1]
    zona = {r["COD_ISTAT_COMUNE"].zfill(6): r["ZONA_SISMICA"]
            for r in csv.DictReader(io.StringIO(scarica(u).decode("utf-8-sig")), delimiter=";")}
    out = []
    for f in feat:
        p, g = f["properties"], f["geometry"]
        c = p["com_istat_code"]
        ag = [a for x, y, a in griglia if dentro(x, y, g)]
        xs, ys = zip(*punti(g["coordinates"])); cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        if not ag: ag = [min(griglia, key=lambda q: (q[0] - cx) ** 2 + (q[1] - cy) ** 2)[2]]
        out.append({"c": c, "n": p["name"], "p": p["prov_acr"], "ag": round(sum(ag) / len(ag), 3),
                    "pop": pop.get(c, (None, None))[1], "al": pop.get(c, ("",))[0][:10], "z": zona.get(c),
                    "cen": [round(cy, 4), round(cx, 4)], "g": geo(g, 4)})
    reg = json.loads(scarica(base + "limits_IT_regions.geojson"))["features"]
    regioni = [{"n": f["properties"]["reg_name"], "g": geo(f["geometry"], 3)} for f in reg if nell_area(f["geometry"])]
    return sorted(out, key=lambda c: c["n"]), regioni

def rilievo(z=9):
    n = 2 ** z
    px = lambda lon: (lon + 180) / 360 * n * 256
    py = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256
    x0, x1, y0, y1 = round(px(W)), round(px(E)), round(py(N)), round(py(S))
    tx0, ty0 = x0 // 256, y0 // 256
    tela = Image.new("RGB", ((x1 // 256 - tx0 + 1) * 256, (y1 // 256 - ty0 + 1) * 256))
    for tx in range(tx0, x1 // 256 + 1):
        for ty in range(ty0, y1 // 256 + 1):
            b = scarica(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png")
            tela.paste(Image.open(io.BytesIO(b)).convert("RGB"), ((tx - tx0) * 256, (ty - ty0) * 256))
    a = np.asarray(tela, float)
    h = np.maximum(a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768, 0)
    passo = 40075016 * math.cos(math.radians(43.2)) / (n * 256)
    dy, dx = np.gradient(h * 2.2, passo)
    luce = (0.5 * dx + 0.5 * dy + 0.707) / np.sqrt(dx ** 2 + dy ** 2 + 1)
    im = Image.fromarray((np.clip(luce / 0.707 * 0.8, 0, 1) * 255).astype("uint8"))
    im = im.crop((x0 - tx0 * 256, y0 - ty0 * 256, x1 - tx0 * 256, y1 - ty0 * 256))
    b = io.BytesIO(); im.save(b, "JPEG", quality=72)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

if __name__ == "__main__":
    com, reg = comuni()
    intensita_comuni(com)
    d = dict(aggiornato=OGGI, area=[[S, W], [N, E]], eventi=intensita_eventi(terremoti()), stazioni=stazioni(), storici=storici(),
             piani=sorgenti("csspln331"), tracce=sorgenti("csstop331"), singole=singole(), comuni=com, regioni=reg, rilievo=rilievo())
    mancanti = [c["n"] for c in com if not (c["pop"] and c["z"] and c["ag"])]
    assert len(com) == 225 and not mancanti, mancanti
    (RADICE / "src" / "dati.js").write_text("const DATI=" + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    for k, v in d.items(): print(k, len(v), len(json.dumps(v)) // 1024, "KB")
