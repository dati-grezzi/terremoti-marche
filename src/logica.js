// Evento: [data UTC, lat, lon, profondità km, magnitudo, tipo magnitudo, luogo, intensità massima]
const Logica = (() => {
  const FASCE = [[0, 5], [5, 10], [10, 20], [20, Infinity]];
  const CLASSI_M = [[3, 3.5], [3.5, 4], [4, 4.5], [4.5, 5], [5, 10]];
  const fascia = p => p == null || p < 0 ? -1 : FASCE.findIndex(([a, b]) => p >= a && p < b);
  function filtra(eventi, { da, a, mag, fasce }) {
    if (da > a) [da, a] = [a, da];
    return eventi.filter(e => {
      const y = +e[0].slice(0, 4), k = fascia(e[3]);
      return y >= da && y <= a && e[4] >= mag - 1e-9 && (fasce.length === FASCE.length || fasce.includes(k));
    });
  }
  function mediana(v) {
    if (!v.length) return null;
    const s = [...v].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  const misurati = (eventi, senzaTondi) =>
    eventi.filter(e => e[3] != null && e[3] >= 0 && !(senzaTondi && (e[3] === 5 || e[3] === 10)));
  const classi = eventi => CLASSI_M.map(([da, a]) => {
    const v = eventi.filter(e => e[4] >= da && e[4] < a).map(e => e[3]);
    return { da, a, n: v.length, mediana: mediana(v) };
  });
  // Per ogni fascia di profondità: quanti terremoti e quanti di magnitudo 4 o più
  const quote = eventi => FASCE.map((_, i) => {
    const v = eventi.filter(e => fascia(e[3]) === i), forti = v.filter(e => e[4] >= 4).length;
    return { n: v.length, forti, quota: v.length ? forti / v.length * 100 : null };
  });
  function tipoFaglia([a, b]) {
    const m = (a + b) / 2;
    return m >= 225 && m <= 315 ? "distensione" : m >= 45 && m <= 135 ? "compressione" : "altro";
  }
  // Momento sismico M0 = rigidità × area × spostamento (30 GPa, come nel DISS); Mw = 2/3 (log10 M0 − 9,1)
  const magnitudo = (km, larghezza, metri) => 2 / 3 * (Math.log10(3e10 * km * larghezza * 1e6 * metri) - 9.1);
  // Area tipica in km² = 10^(M − 4), da Leonard (2010, 2014); lo spostamento segue dal momento
  const areaTipica = m => 10 ** (m - 4);
  const spostamentoTipico = m => 10 ** (1.5 * m + 9.1) / (3e10 * areaTipica(m) * 1e6);
  const luogo = s => s
    .replace(/^(\d+) km ([NSEW]+) /, (_, k, d) => `${k} km a ${d.replace(/W/g, "O")} di `)
    .replace(/ \[Mare\]/i, " (in mare)");
  return { FASCE, CLASSI_M, fascia, filtra, mediana, misurati, classi, quote, tipoFaglia, magnitudo, areaTipica, spostamentoTipico, luogo };
})();
