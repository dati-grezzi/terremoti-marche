# Terremoti nelle Marche
Mappa interattiva per la scuola secondaria di primo grado. GeoDAM, powered by datigrezzi.

- `python strumenti/prepara_dati.py` aggiorna i dati (servono Pillow, numpy e openpyxl)
- `python strumenti/costruisci.py` crea `mappa.html`, che funziona anche senza rete
- `python test/prova.py` esegue le prove (serve Playwright e Chrome)

La pagina pubblica è https://datigrezzi.it/didattica/terremoti-marche/: copia `mappa.html` come `didattica/terremoti-marche/index.html` nel repo `dati-grezzi.github.io`. Qui `index.html` rimanda soltanto a quell'indirizzo.

Fonti e licenze sono elencate in fondo alla pagina.
