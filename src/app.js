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
      icon: L.divIcon({ className: "citta" + (n === "Macerata" ? " macerata" : ""), html: n, iconSize: null, iconAnchor: [-6, 7] })
    }).addTo(mappa));
  // La scuola
  L.marker([43.30096, 13.71463], {
    interactive: false, keyboard: false, zIndexOffset: 1000,
    icon: L.divIcon({
      className: "citta scuola", iconSize: null, iconAnchor: [12, 12],
      html: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l3.2 6.9 7.5.9-5.5 5.2 1.4 7.4L12 18.2l-6.6 3.7 1.4-7.4L1.3 9.3l7.5-.9z" fill="#E3A445" stroke="#2E1C12" stroke-width="1.6" stroke-linejoin="round"/></svg><span>Civitanova Marche</span>'
    })
  }).addTo(mappa);
  const marche = DATI.regioni.find(r => r.n === "Marche"), confini = L.geoJSON(marche.g).getBounds();
  const inquadra = () => mappa.fitBounds(confini, { padding: [10, 10], animate: false });
  inquadra();

  const raggio = m => 2.5 + Math.pow(Math.max(m - 2.6, 0), 1.45) * 3;
  const quando = d => new Date(d + "Z").toLocaleString("it-IT", {
    timeZone: "Europe/Rome", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
  const testo = e => `<b>Magnitudo ${num(e[4])}</b><br>${Logica.luogo(e[6])}<br>${quando(e[0])}<br>Profondità: ${e[3] == null ? "non nota" : num(e[3]) + " km"}${e[7] ? `<br>Intensità massima (Mercalli): ${e[7]}` : ""}`;
  const mcs = c => c.mcs ? `${c.mcs[1]} (${c.mcs[2]}, ${c.mcs[3]})` : "nessun dato";
  const pendenza = c => Math.round(+num(c.ag, 2).replace(",", ".") * 100);
  const schedaComune = c => `<b>${c.n}</b> (${c.p})<br>Pericolosità: ${num(c.ag, 2)} g, come una strada con pendenza del ${pendenza(c)}%<br>Intensità massima osservata (Mercalli): ${mcs(c)}<br>Abitanti: ${num(c.pop, 0)}<br>Zona sismica ufficiale: ${c.z}`;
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
    if (scheda === 4) DATI.singole.forEach(s => {
      const t = Logica.tipoFaglia(s.rake);
      metti(L.geoJSON(s.g, { style: { color: COL_F[t], weight: 2.5, dashArray: TRATTO[t], fillColor: COL_F[t], fillOpacity: .28 } })
        .bindPopup(`<b>${s.nome}</b><br>${s.anno ? "Terremoto del " + s.anno : "Nessun terremoto storico noto"}<br>Lunghezza ${num(s.l)} km, larghezza ${num(s.w)} km<br>Spostamento medio: ${num(s.d * 100, 0)} cm<br>Magnitudo: ${num(s.m)}`)
        .on("click", () => carica(s)));
    });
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
    attesa = requestAnimationFrame(() => { disegna(); if (scheda === 2) grafico(); if (scheda === 4) costruttore(); });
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
    [1, 2, 3, 4].forEach(i => { $("s" + i).hidden = i !== n; $("t" + i).setAttribute("aria-selected", i === n); });
    $("filtri").hidden = n === 4;
    st.liv.comuni = n === 3;
    st.liv.eventi = n < 3;
    aggiorna();
  }
  [1, 2, 3, 4].forEach(i => $("t" + i).onclick = () => { if (i !== scheda) vai(i); });

  // ---- costruisci il terremoto
  const VERI = [["ITIS149", "Pesaro 2022"], ["ITIS145", "Visso 2016"], ["ITIS131", "L'Aquila 2009"], ["ITIS146", "Norcia 2016"], ["ITIS002", "Fucino 1915"]];
  let faglia = null;
  const metri = d => d < 1 ? num(d * 100, 0) + " cm" : num(d) + " m";
  function carica(s) {
    $("lu").value = s.l; $("la").value = s.w; $("sp").value = Math.round(s.d * 100);
    faglia = s; costruttore();
  }
  function costruttore() {
    const l = +$("lu").value, w = +$("la").value, d = $("sp").value / 100, m = Logica.magnitudo(l, w, d);
    $("olu").value = num(l) + " km"; $("ola").value = num(w) + " km"; $("osp").value = num(d * 100, 0) + " cm";
    $("emme").textContent = num(m);
    $("confronto").textContent = faglia
      ? `${faglia.nome}${faglia.anno ? ", " + faglia.anno : ""}: il database delle faglie indica magnitudo ${num(faglia.m)}.${num(faglia.m) === num(m) ? "" : " La differenza dipende dalle misure, che hanno sempre un margine di errore."}`
      : `Area rotta: ${num(l * w, 0)} km². Per questa magnitudo lo spostamento tipico è circa ${metri(Logica.spostamentoTipico(m))}.`;
    // Blocchi: 45 px = 1 m, faglia inclinata di 60 gradi
    const px = 45, y0 = 84, v = d * px * Math.sin(Math.PI / 3), X = y => 190 + (y - y0) / Math.tan(Math.PI / 3), y1 = y0 + v, f = 205;
    const strato = 26, sp = 12;
    $("gradino").innerHTML = `<path d="M0 ${y0}H190L${X(f)} ${f}H0Z" fill="#E3A445"/>
      <path d="M0 ${y0 + strato}H${X(y0 + strato)}L${X(y0 + strato + sp)} ${y0 + strato + sp}H0Z" fill="#8C3A1E"/>
      <path d="M${X(y1)} ${y1}H430V${f}H${X(f)}Z" fill="#EFC25E"/>
      ${y1 + strato < f ? `<path d="M${X(y1 + strato)} ${y1 + strato}H430V${Math.min(f, y1 + strato + sp)}H${X(Math.min(f, y1 + strato + sp))}Z" fill="#8C3A1E"/>` : ""}
      <path d="M190 ${y0}L${X(f)} ${f}" stroke="#2E1C12" stroke-width="3"/>
      <g fill="#12324A" transform="translate(330 ${y1})"><circle cy="-64" r="8"/><path d="M-9 -54H9V-28H5V0H-5V-28H-9Z"/></g>
      <text x="348" y="${y1 - 30}">1,60 m</text><text x="10" y="${y0 - 10}">Spostamento: ${num(d * 100, 0)} cm</text>`;
    const k = 9, op = .25 + .7 * Math.min(1, d / 1.2);
    $("rottura").innerHTML = `<rect x="30" y="26" width="360" height="144" fill="#EBD9BC"/>
      <rect x="${210 - l * k / 2}" y="26" width="${l * k}" height="${w * k}" fill="#A8452A" fill-opacity="${op}" stroke="#4A2A18" stroke-width="2"/>
      <text x="30" y="18">Parte che si rompe: ${num(l)} × ${num(w)} km</text><text x="30" y="187">Riquadro: 40 × 16 km</text>`;
    graficoD();
  }
  let puntiD = [];
  function graficoD() {
    const cv = $("graficoD"), W = cv.clientWidth, h = cv.clientHeight, r = devicePixelRatio || 1;
    if (!W) return;
    cv.width = W * r; cv.height = h * r;
    const g = cv.getContext("2d");
    g.scale(r, r); g.font = '15px "Segoe UI",system-ui,sans-serif';
    const sx = 46, dx = 14, su = 28, giu = 46, M0 = 5, M1 = 7, D1 = 1.4;
    const X = m => sx + (m - M0) / (M1 - M0) * (W - sx - dx), Y = d => h - giu - d / D1 * (h - su - giu);
    g.strokeStyle = "#E2D6C6"; g.fillStyle = "#6A5548"; g.textAlign = "right"; g.textBaseline = "middle";
    for (let c = 0; c <= 125; c += 25) { const y = Y(c / 100); g.beginPath(); g.moveTo(sx, y); g.lineTo(W - dx, y); g.stroke(); g.fillText(c, sx - 8, y); }
    g.textAlign = "center";
    for (let m = M0; m <= M1; m += .5) g.fillText(num(m), X(m), h - giu + 15);
    g.fillText("Magnitudo", (sx + W) / 2, h - 10);
    g.textAlign = "left"; g.fillText("Spostamento medio (cm)", 4, 10);
    g.strokeStyle = "#1A625C"; g.lineWidth = 2.5; g.beginPath();
    for (let m = M0; m <= M1 + 1e-9; m += .05) g.lineTo(X(m), Y(Logica.spostamentoTipico(m)));
    g.stroke();
    puntiD = DATI.singole.map(s => ({ x: X(s.m), y: Y(s.d), s }));
    g.lineWidth = 1.5; g.strokeStyle = "#4A2A18";
    [...puntiD].sort((a, b) => (a.s.anno >= 1997) - (b.s.anno >= 1997)).forEach(p => {
      g.fillStyle = p.s.anno >= 1997 ? "#A8452A" : "#fff"; g.beginPath(); g.arc(p.x, p.y, 5.5, 0, 7); g.fill(); g.stroke();
    });
    const d = $("sp").value / 100, m = Logica.magnitudo(+$("lu").value, +$("la").value, d);
    if (m >= M0 && m <= M1 && d <= D1) {
      const x = X(m), y = Y(d);
      g.fillStyle = "#E3A445"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 11, y); g.lineTo(x, y + 11); g.lineTo(x - 11, y); g.closePath(); g.fill(); g.stroke();
    }
  }
  const suggerisciD = v => {
    const b = $("graficoD").getBoundingClientRect(), x = v.clientX - b.left, y = v.clientY - b.top;
    let m = null, q = 225;
    puntiD.forEach(p => { const t = (p.x - x) ** 2 + (p.y - y) ** 2; if (t < q) { q = t; m = p.s; } });
    tip.hidden = !m;
    if (m) {
      tip.innerHTML = `<b>${m.nome}</b>${m.anno ? ", " + m.anno : ""}<br>Magnitudo ${num(m.m)}, spostamento ${num(m.d * 100, 0)} cm`;
      tip.style.left = Math.max(4, Math.min(v.clientX + 12, innerWidth - 270)) + "px";
      tip.style.top = Math.max(4, v.clientY - 70) + "px";
    }
  };
  $("graficoD").addEventListener("pointermove", suggerisciD);
  $("graficoD").addEventListener("pointerdown", suggerisciD);
  $("graficoD").addEventListener("pointerleave", () => tip.hidden = true);
  ["lu", "la", "sp"].forEach(i => $(i).oninput = () => { faglia = null; costruttore(); });
  $("veri").innerHTML = VERI.map(([id, n]) => `<button class="btn" data-id="${id}">${n}</button>`).join("");
  $("veri").onclick = e => { const id = e.target.dataset.id; if (id) carica(DATI.singole.find(s => s.id === id)); };
  $("tabella4").innerHTML = [4, 5, 6, 7].map(m => `<tr><td>${m}</td><td>${num(Logica.areaTipica(m), 0)} km²</td><td>circa ${metri(Logica.spostamentoTipico(m))}</td></tr>`).join("");
  $("lu").value = 10; $("la").value = 8; $("sp").value = 30;

  // ---- indagine 2
  $("ipotesi").onchange = () => { $("prova").hidden = false; $("verdetto").hidden = true; grafico(); };
  $("verifica").onclick = () => {
    const v = document.querySelector("[name=ip]:checked")?.value;
    const titolo = { forte: "In parte hai ragione.", debole: "I dati non confermano la tua ipotesi.", nessuno: "Quasi: una regola semplice non c'è, ma una tendenza sì." }[v];
    $("verdetto").innerHTML = `<p class="avviso"><b>${titolo}</b> Conoscere la profondità non basta per sapere la magnitudo: tra 5 e 10 km trovi scosse piccole e scosse molto forti.</p>
      <p>Però, studiando moltissimi terremoti in altre zone del mondo, si è visto che tra circa 5 e 15 km, scendendo, <b>aumenta la quota di scosse forti</b>. Una spiegazione è che più in basso le rocce sono più compresse e, quando una rottura comincia, riesce a propagarsi di più.</p>
      <p>Nelle Marche e dintorni la tendenza è <b>debole</b>: cercala nella tabella delle scosse forti. Oltre i 20 km i terremoti sono pochi, quindi quel valore è meno sicuro.</p>
      <p>La <b>magnitudo</b> dipende da quanto è grande la parte di faglia che si muove e da quanto scivola: lo hai provato nella scheda Magnitudo. La <b>profondità</b> influisce anche sugli effetti: a parità di magnitudo, un terremoto superficiale di solito si sente più forte vicino all'epicentro.</p>`;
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
  // Una spinta orizzontale di 0,24 g sbilancia quanto una pendenza del 24%: disegno in scala
  function pendenze() {
    $("pendenze").innerHTML = [...new Set([$("c1").value, $("c2").value])].map(i => {
      const c = DATI.comuni[i], p = pendenza(c), y = x => 138 - x * p / 100;
      return `<div><svg viewBox="0 0 200 142" role="img" aria-label="Persona in piedi su una strada con pendenza del ${p}%">
        <path d="M0 138H200V${y(200)}Z" fill="#E3A445"/><path d="M0 138L200 ${y(200)}" stroke="#2E1C12" stroke-width="4"/>
        <g fill="#12324A" transform="translate(110 ${y(110)})"><circle cy="-64" r="8"/><path d="M-9 -54H9V-28H5V2H-5V-28H-9Z"/></g></svg>
        <b>${c.n}</b><br>${num(c.ag, 2)} g = pendenza del <b>${p}%</b></div>`;
    }).join("");
  }
  function confronta() {
    [1, 2].forEach(k => {
      const c = DATI.comuni[$("c" + k).value];
      $("d" + k).innerHTML = `<dt>Pericolosità</dt><dd>${num(c.ag, 2)} g</dd><dt>Intensità massima osservata (Mercalli)</dt><dd>${c.mcs ? c.mcs[1] : "nessun dato"}</dd><dt>Quando</dt><dd>${c.mcs ? `${c.mcs[2]}, ${c.mcs[3]}` : "–"}</dd><dt>Abitanti</dt><dd>${num(c.pop, 0)}</dd><dt>Zona sismica ufficiale</dt><dd>${c.z}</dd><dt>Vulnerabilità</dt><dd>dato mancante</dd>`;
    });
    pendenze();
    $("stesso").hidden = $("c1").value !== $("c2").value;
  }
  ["Visso", "Civitanova Marche"].forEach((n, i) => {
    const s = $("c" + (i + 1));
    s.innerHTML = opzioni; s.value = DATI.comuni.findIndex(c => c.n === n); s.onchange = confronta;
  });
  confronta();

  $("agg").textContent = new Date(DATI.aggiornato).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
  addEventListener("resize", () => { if (scheda === 2) grafico(); if (scheda === 4) graficoD(); });
  const prof = Logica.misurati(DATI.eventi).map(e => e[3]).sort((x, y) => x - y);
  $("nove").textContent = Math.round(prof[Math.floor(prof.length * .9)]);
  aggiorna();
  window.APP = { mappa, stato: () => st, trovati: () => trovati };
})();
