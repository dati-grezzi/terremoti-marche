(() => {
  const $ = id => document.getElementById(id);
  const num = (v, d = 1) => v.toLocaleString("it-IT", { useGrouping: "always", minimumFractionDigits: d, maximumFractionDigits: d });
  const COL_P = ["#F6C177", "#DE6B2F", "#9C3318", "#3F130C"];
  const NOMI_P = ["0–5 km", "5–10 km", "10–20 km", "oltre 20 km"];
  const COL_F = { distensione: "#1E5AA8", compressione: "#8A2C8F", altro: "#555" };
  const TRATTO = { distensione: null, compressione: "10 7", altro: "2 7" };
  const NOMI_F = { distensione: "Distensione", compressione: "Compressione", altro: "Altro movimento" };
  const AG = [0.18, 0.2, 0.22];
  const COL_AG = ["#D3E6E1", "#93C2B9", "#4A938A", "#1A625C"];
  const NOMI_AG = ["meno di 0,18 g", "0,18–0,20 g", "0,20–0,22 g", "0,22 g e oltre"];
  const classeAg = a => AG.filter(s => a >= s).length;
  const COL_M = ["#F8E3D6", "#EDB79C", "#D67F5C", "#A8452A", "#5E1D10"];
  const NOMI_M = ["fino a 6", "6-7 e 7", "7-8 e 8", "8-9 e 9", "oltre 9"];
  const classeM = v => [6, 7, 8, 9].filter(s => v > s).length;
  const coloreComune = c => colora === "ag" ? COL_AG[classeAg(c.ag)] : c.mcs ? COL_M[classeM(c.mcs[0])] : "#C9C9C9";
  let colora = "ag";
  const A0 = 1985, A1 = +DATI.aggiornato.slice(0, 4);
  const LIV = { eventi: "Terremoti", faglie: "Faglie", storici: "Terremoti prima del 1985", stazioni: "Stazioni sismiche", comuni: "Comuni", rilievo: "Rilievo" };
  const inizio = () => ({
    da: A0, a: A1, mag: 4, fasce: [0, 1, 2, 3],
    liv: { eventi: true, faglie: false, storici: false, stazioni: false, comuni: false, rilievo: true }
  });
  let st = inizio(), scheda = 1, trovati = [];

  // ---- mappa
  const mappa = L.map("mappa", {
    minZoom: 7, maxZoom: 13, zoomSnap: .5, attributionControl: false,
    maxBounds: L.latLngBounds(DATI.area).pad(.3), renderer: L.canvas({ padding: .3, tolerance: 6 })
  });
  mappa.createPane("terra").style.zIndex = 150;
  mappa.createPane("rilievo").style.zIndex = 180;
  const svg = L.svg({ pane: "terra", padding: 1 });
  const fondo = { renderer: svg, pane: "terra", interactive: false };
  L.rectangle(L.latLngBounds(DATI.area).pad(1), { ...fondo, stroke: false, fillColor: "#CFE0E6", fillOpacity: 1 }).addTo(mappa);
  // San Marino non è tra le regioni italiane: terra sotto il buco, coperta tutt'attorno dalle regioni
  L.rectangle([[43.88, 12.39], [44.0, 12.53]], { ...fondo, stroke: false, fillColor: "#FBF5E9", fillOpacity: 1 }).addTo(mappa);
  DATI.regioni.forEach(r => L.geoJSON(r.g, { ...fondo, style: { color: "#A8917C", weight: 1, fillColor: "#FBF5E9", fillOpacity: 1 } }).addTo(mappa));
  const rilievo = L.imageOverlay(DATI.rilievo, DATI.area, { pane: "rilievo", opacity: .75 });
  const gruppo = L.layerGroup().addTo(mappa);
  [["Ancona", 43.617, 13.519], ["Pesaro", 43.91, 12.913], ["Urbino", 43.726, 12.636], ["Macerata", 43.3, 13.453],
   ["Fermo", 43.16, 13.718], ["Ascoli Piceno", 42.854, 13.575], ["Fabriano", 43.336, 12.904], ["Camerino", 43.136, 13.069],
   ["Norcia", 42.793, 13.093], ["L'Aquila", 42.35, 13.4], ["Perugia", 43.111, 12.389]]
    .forEach(([n, a, b]) => L.marker([a, b], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: "citta", html: n, iconSize: null, iconAnchor: [-6, 7] })
    }).addTo(mappa));
  const marche = DATI.regioni.find(r => r.n === "Marche"), confini = L.geoJSON(marche.g).getBounds();
  const inquadra = () => mappa.fitBounds(confini, { padding: [10, 10], animate: false });
  inquadra();

  const raggio = m => 2.5 + Math.pow(Math.max(m - 2.6, 0), 1.45) * 3;
  const quando = d => new Date(d + "Z").toLocaleString("it-IT", {
    timeZone: "Europe/Rome", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
  const testo = e => `<b>Magnitudo ${num(e[4])}</b><br>${Logica.luogo(e[6])}<br>${quando(e[0])}<br>Profondità: ${e[3] == null ? "non nota" : num(e[3]) + " km"}${e[7] ? `<br>Intensità massima (Mercalli): ${e[7]}` : ""}`;
  const mcs = c => c.mcs ? `${c.mcs[1]} (${c.mcs[2]}, ${c.mcs[3]})` : "nessun dato";
  const schedaComune = c => `<b>${c.n}</b> (${c.p})<br>Pericolosità: ${num(c.ag, 2)} g, cioè il ${num(c.ag * 100, 0)}% della gravità<br>Intensità massima osservata (Mercalli): ${mcs(c)}<br>Abitanti: ${num(c.pop, 0)}<br>Zona sismica ufficiale: ${c.z}`;
  const schedaFaglia = s => `<b>${s.nome}</b><br>${NOMI_F[Logica.tipoFaglia(s.rake)]}<br>Profondità: da ${num(s.prof[0])} a ${num(s.prof[1])} km<br>Magnitudo massima stimata: ${num(s.mag)}`;

  const RETI = { IV: "Rete sismica nazionale INGV", MN: "Rete MedNet", VM: "Rete VM", FI: "Rete FI", EL: "Rete EL", "7F": "Rete temporanea 7F" };
  const STRUM = { sa: "sismometro e accelerometro", s: "sismometro", a: "accelerometro" };
  const triangolo = L.divIcon({ className: "stazione", iconSize: [20, 18], html: '<svg width="20" height="18"><path d="M10 1L19 17H1Z" fill="#12324A" stroke="#fff" stroke-width="1.5"/></svg>' });
  const stazioni = L.layerGroup(DATI.stazioni.map(s => L.marker([s[2], s[3]], { icon: triangolo, title: s[5], alt: "Stazione " + s[5] })
    .bindPopup(`<b>${s[5]}</b><br>Sigla: ${s[1]}<br>${RETI[s[0]] || "Rete " + s[0]}<br>Quota: ${num(s[4], 0)} m<br>Strumenti: ${STRUM[s[6]]}${s[0] === "IV" ? `<br><a href="https://terremoti.ingv.it/instruments/station/${s[1]}" target="_blank" rel="noopener">Scheda INGV</a>` : ""}`)));

  // Un solo canvas: l'ordine di aggiunta è l'ordine di disegno e di tocco
  function disegna() {
    gruppo.clearLayers();
    const metti = l => gruppo.addLayer(l);
    if (st.liv.rilievo) rilievo.addTo(mappa); else rilievo.remove();
    if (st.liv.stazioni) stazioni.addTo(mappa); else stazioni.remove();
    if (st.liv.comuni) DATI.comuni.forEach(c => metti(L.geoJSON(c.g, {
      style: { color: "#fff", weight: 1, fillColor: coloreComune(c), fillOpacity: .82 }
    }).bindPopup(schedaComune(c))));
    metti(L.geoJSON(marche.g, { interactive: false, style: { color: "#4A2A18", weight: 2.5, fill: false } }));
    if (st.liv.comuni) [...DATI.comuni].sort((x, y) => y.pop - x.pop).forEach(c => metti(L.circleMarker(c.cen, {
      radius: Math.sqrt(c.pop / 100000) * 26, color: "#2E1C12", weight: 2, fillColor: "#fff", fillOpacity: .45
    }).bindPopup(schedaComune(c))));
    if (st.liv.faglie) {
      DATI.piani.forEach(s => metti(L.geoJSON(s.g, {
        style: { stroke: false, fillColor: COL_F[Logica.tipoFaglia(s.rake)], fillOpacity: .16 }
      }).bindPopup(schedaFaglia(s))));
      DATI.tracce.forEach(s => {
        const t = Logica.tipoFaglia(s.rake);
        metti(L.geoJSON(s.g, { style: { color: COL_F[t], weight: 4, dashArray: TRATTO[t], lineCap: "butt" } }).bindPopup(schedaFaglia(s)));
      });
    }
    if (st.liv.storici) DATI.storici.forEach(s => metti(L.circleMarker([s[3], s[4]], {
      radius: raggio(s[5]), color: "#2E1C12", weight: 2.5, dashArray: "4 3", fillColor: "#fff", fillOpacity: .55
    }).bindPopup(`<b>${s[6]}, ${s[0]}</b><br>Magnitudo stimata: ${num(s[5])}${/^\d/.test(s[7] || "") ? `<br>Intensità massima (Mercalli): ${s[7]}` : ""}<br>Per i terremoti più antichi la stima viene dai danni descritti nei documenti dell'epoca.`)));
    if (st.liv.eventi) [...trovati].sort((x, y) => y[4] - x[4]).forEach(e => metti(L.circleMarker([e[1], e[2]], {
      radius: raggio(e[4]), color: "#2E1C12", weight: .9, fillColor: COL_P[Logica.fascia(e[3])] || "#999", fillOpacity: .85
    }).bindPopup(() => testo(e))));
  }

  // ---- grafico
  let punti = [];
  function grafico() {
    const ev = Logica.misurati(trovati, $("tondi").checked);
    $("tabella").innerHTML = Logica.classi(ev).map(c =>
      `<tr><td>${c.a > 9 ? "5,0 e oltre" : num(c.da) + "–" + num(c.a - .1)}</td><td>${num(c.n, 0)}</td><td>${c.n ? num(c.mediana) + " km" : "–"}</td></tr>`).join("");
    const anni = Logica.misurati(Logica.filtra(DATI.eventi, { ...st, mag: 3, fasce: [0, 1, 2, 3] }), $("tondi").checked);
    $("tabella2").innerHTML = Logica.quote(anni).map((q, i) =>
      `<tr><td>${NOMI_P[i]}</td><td>${num(q.n, 0)}</td><td>${num(q.forti, 0)}</td><td>${q.n >= 50 ? num(q.quota) : "pochi dati"}</td></tr>`).join("");
    const cv = $("grafico"), w = cv.clientWidth, h = cv.clientHeight, r = devicePixelRatio || 1;
    if (!w) return;
    cv.width = w * r; cv.height = h * r;
    const g = cv.getContext("2d");
    g.scale(r, r);
    g.font = '15px "Segoe UI",system-ui,sans-serif';
    const sx = 40, dx = 12, su = 26, giu = 46;
    const pmax = Math.max(20, Math.ceil(Math.max(0, ...ev.map(e => e[3])) / 10) * 10);
    const X = p => sx + p / pmax * (w - sx - dx), Y = m => h - giu - (m - 3) / 4 * (h - su - giu);
    g.strokeStyle = "#E2D6C6"; g.fillStyle = "#6A5548"; g.textAlign = "right"; g.textBaseline = "middle";
    for (let m = 3; m <= 7; m++) {
      g.beginPath(); g.moveTo(sx, Y(m)); g.lineTo(w - dx, Y(m)); g.stroke();
      g.fillText(m, sx - 8, Y(m));
    }
    g.textAlign = "center";
    for (let p = 0; p <= pmax; p += pmax > 40 ? 20 : 10) g.fillText(p, X(p), h - giu + 14);
    g.fillText("Profondità (km)", (sx + w) / 2, h - 10);
    g.textAlign = "left"; g.fillText("Magnitudo", 4, 9);
    punti = ev.map(e => ({ x: X(e[3]), y: Y(e[4]), e }));
    g.fillStyle = "#A8452A"; g.strokeStyle = "#FFFCF6"; g.globalAlpha = ev.length > 600 ? .4 : .75;
    punti.forEach(p => { g.beginPath(); g.arc(p.x, p.y, 4, 0, 7); g.fill(); if (ev.length <= 600) g.stroke(); });
    g.globalAlpha = 1;
    if (!ev.length) { g.fillStyle = "#2E1C12"; g.textAlign = "center"; g.fillText("Nessun terremoto con questi filtri", w / 2, h / 2); }
  }
  const tip = document.createElement("div");
  tip.className = "tip"; tip.hidden = true; document.body.append(tip);
  const suggerisci = v => {
    const b = $("grafico").getBoundingClientRect(), x = v.clientX - b.left, y = v.clientY - b.top;
    let m = null, d = 225;
    punti.forEach(p => { const q = (p.x - x) ** 2 + (p.y - y) ** 2; if (q < d) { d = q; m = p; } });
    tip.hidden = !m;
    if (m) {
      tip.innerHTML = testo(m.e);
      tip.style.left = Math.max(4, Math.min(v.clientX + 12, innerWidth - 270)) + "px";
      tip.style.top = Math.max(4, v.clientY - 120) + "px";
    }
  };
  $("grafico").addEventListener("pointermove", suggerisci);
  $("grafico").addEventListener("pointerdown", suggerisci);
  $("grafico").addEventListener("pointerleave", () => tip.hidden = true);

  // ---- filtri
  const caselle = (dove, voci) => $(dove).innerHTML = voci.map(([k, n, c]) =>
    `<label><input type="checkbox" value="${k}">${c ? `<span class="pallino" style="background:${c}"></span>` : ""}${n}</label>`).join("");
  caselle("fasce", NOMI_P.map((n, i) => [i, n, COL_P[i]]));
  caselle("livelli", Object.entries(LIV));
  $("livelli").querySelector("[value=stazioni]").insertAdjacentHTML("afterend", '<span class="tri"></span>');
  $("da").min = $("al").min = A0;
  $("da").max = $("al").max = A1;
  let attesa = 0;
  function aggiorna() {
    $("da").value = st.da; $("al").value = st.a; $("mag").value = st.mag;
    $("oda").value = st.da; $("oal").value = st.a; $("omag").value = num(st.mag);
    $("fasce").querySelectorAll("input").forEach(i => i.checked = st.fasce.includes(+i.value));
    $("livelli").querySelectorAll("input").forEach(i => i.checked = st.liv[i.value]);
    trovati = Logica.filtra(DATI.eventi, st);
    $("trovati").innerHTML = trovati.length ? `Trovati: <b>${num(trovati.length, 0)}</b>` : "Nessun terremoto: allarga i filtri";
    $("spiega1").hidden = !st.liv.faglie;
    $("accendi").textContent = st.liv.faglie ? "Spegni le faglie" : "Ora accendi le faglie";
    cancelAnimationFrame(attesa);
    attesa = requestAnimationFrame(() => { disegna(); if (scheda === 2) grafico(); });
  }
  $("da").oninput = e => { st.da = +e.target.value; aggiorna(); };
  $("al").oninput = e => { st.a = +e.target.value; aggiorna(); };
  // Al rilascio, se i cursori si sono incrociati, i due anni si scambiano
  $("da").onchange = $("al").onchange = () => { if (st.da > st.a) { [st.da, st.a] = [st.a, st.da]; aggiorna(); } };
  $("mag").oninput = e => { st.mag = +e.target.value; aggiorna(); };
  $("fasce").onchange = () => { st.fasce = [...$("fasce").querySelectorAll(":checked")].map(i => +i.value); aggiorna(); };
  $("livelli").onchange = e => { st.liv[e.target.value] = e.target.checked; aggiorna(); };
  $("accendi").onclick = () => { st.liv.faglie = !st.liv.faglie; aggiorna(); };
  $("tondi").onchange = grafico;
  $("azzera").onclick = () => {
    st = inizio();
    $("tondi").checked = false;
    document.querySelectorAll("[name=ip]").forEach(i => i.checked = false);
    $("prova").hidden = $("verdetto").hidden = true;
    document.querySelectorAll("details").forEach(d => d.open = false);
    colora = "ag"; document.querySelector("[name=col][value=ag]").checked = true; legenda();
    mappa.closePopup(); inquadra(); vai(scheda);
  };

  // ---- schede
  function vai(n) {
    scheda = n;
    [1, 2, 3].forEach(i => { $("s" + i).hidden = i !== n; $("t" + i).setAttribute("aria-selected", i === n); });
    st.liv.comuni = n === 3;
    st.liv.eventi = n !== 3;
    aggiorna();
  }
  [1, 2, 3].forEach(i => $("t" + i).onclick = () => { if (i !== scheda) vai(i); });

  // ---- indagine 2
  $("ipotesi").onchange = () => { $("prova").hidden = false; $("verdetto").hidden = true; grafico(); };
  $("verifica").onclick = () => {
    const v = document.querySelector("[name=ip]:checked")?.value;
    const titolo = { forte: "In parte hai ragione.", debole: "I dati non confermano la tua ipotesi.", nessuno: "Quasi: una regola semplice non c'è, ma una tendenza sì." }[v];
    $("verdetto").innerHTML = `<p class="avviso"><b>${titolo}</b> Conoscere la profondità non basta per sapere la magnitudo: tra 5 e 10 km trovi scosse piccole e scosse molto forti.</p>
      <p>Però, studiando moltissimi terremoti in altre zone del mondo, si è visto che tra circa 5 e 15 km, scendendo, <b>aumenta la quota di scosse forti</b>. Una spiegazione è che più in basso le rocce sono più compresse e, quando una rottura comincia, riesce a propagarsi di più.</p>
      <p>Nelle Marche e dintorni la tendenza è <b>debole</b>: cercala nella tabella delle scosse forti. Oltre i 20 km i terremoti sono pochi, quindi quel valore è meno sicuro.</p>
      <p>La <b>magnitudo</b> dipende da quanto è grande la parte di faglia che si muove e da quanto scivola. La <b>profondità</b> influisce anche sugli effetti: a parità di magnitudo, un terremoto superficiale di solito si sente più forte vicino all'epicentro.</p>`;
    $("verdetto").hidden = false;
  };

  // ---- indagine 3
  function legenda() {
    const [col, nomi] = colora === "ag" ? [COL_AG, NOMI_AG] : [[...COL_M, "#C9C9C9"], [...NOMI_M, "nessun dato"]];
    $("legag").innerHTML = nomi.map((n, i) => `<span class="voce"><span class="pallino q" style="background:${col[i]}"></span>${n}</span>`).join("");
  }
  $("colora").onchange = e => { colora = e.target.value; legenda(); aggiorna(); };
  legenda();
  const opzioni = DATI.comuni.map((c, i) => `<option value="${i}">${c.n}</option>`).join("");
  function confronta() {
    [1, 2].forEach(k => {
      const c = DATI.comuni[$("c" + k).value];
      $("d" + k).innerHTML = `<dt>Pericolosità</dt><dd>${num(c.ag, 2)} g</dd><dt>Intensità massima osservata (Mercalli)</dt><dd>${c.mcs ? c.mcs[1] : "nessun dato"}</dd><dt>Quando</dt><dd>${c.mcs ? `${c.mcs[2]}, ${c.mcs[3]}` : "–"}</dd><dt>Abitanti</dt><dd>${num(c.pop, 0)}</dd><dt>Zona sismica ufficiale</dt><dd>${c.z}</dd><dt>Vulnerabilità</dt><dd>dato mancante</dd>`;
    });
    $("stesso").hidden = $("c1").value !== $("c2").value;
  }
  ["Visso", "Ancona"].forEach((n, i) => {
    const s = $("c" + (i + 1));
    s.innerHTML = opzioni; s.value = DATI.comuni.findIndex(c => c.n === n); s.onchange = confronta;
  });
  confronta();

  $("agg").textContent = new Date(DATI.aggiornato).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
  addEventListener("resize", () => { if (scheda === 2) grafico(); });
  const prof = Logica.misurati(DATI.eventi).map(e => e[3]).sort((x, y) => x - y);
  $("nove").textContent = Math.round(prof[Math.floor(prof.length * .9)]);
  aggiorna();
  window.APP = { mappa, stato: () => st, trovati: () => trovati };
})();
