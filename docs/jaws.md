# La fame · arcata e soggettiva

## Modello

La scultura originale vive in `tools/jaws-build.py`. L'esportatore parametrico scrive il file glTF binario `public/art/v5/jaws.glb` in coordinate craniche del volto. È importabile in Blender. Richiede Python 3 e NumPy. Il materiale di gioco legge l'attributo personalizzato `_SURFACE`, che un'esportazione manuale da Blender potrebbe perdere. Per riprodurre la versione di gioco, modificare i profili, le superfici o l'armatura nell'esportatore e rigenerare il file con il seguente comando.

```sh
python3 tools/jaws-build.py
```

La mesh contiene 38.096 vertici, 71.972 triangoli, normali, UV, quattro articolazioni con pesi continui e due forme correttive sparse. Occupa 3.440.112 byte su disco. Le due file di 16 corone usano sezioni successive dal piano di occlusione alla radice. Curvatura dell'arcata, smusso, solchi, cuspidi, usura, inclinazione e retrazione gengivale seguono la posizione del singolo dente. Il modello include gengive, pieghe vestibolari, guance, palato, archi, ugola, gola, lingua e otto ponti salivari.

`Jaws` condivide la geometria caricata fra volto e doppio. Ogni istanza conserva uno scheletro indipendente che segue `Cranium`, `Jaw`, `TongueBase` e `TongueTip` del volto attivo. I tre livelli di dettaglio mantengono le stesse fauci. La vecchia cavità del volto si prolunga dietro la faringe e le parti sostituite restano invisibili. `Fracture` si attiva al contatto della terza morte sul solo incisivo superiore destro del modello. Il bordo mancante e la fessura sullo smalto rimangono riconoscibili davanti e dietro fino al reset. `Swallow` ritira la lingua e sposta i pilastri del palato.

`jawsWet.ts` usa le coordinate a riposo per le venature, lo smalto e la saliva. La componente rossa rappresenta il sangue. Il modello di luce locale approssima trasmissione al bordo, riflessi umidi e attenuazione in profondità. La rottura dei filamenti segue l'apertura mandibolare. Lo spessore del sangue, le riflessioni e la rottura sono effetti procedurali senza simulazione dei fluidi.

## Camera

`Jaws.frame` aggancia la camera principale alla trasformazione del cranio. La traiettoria avanza fino alla fessura a 7,85 s, punta verso la gola e ruota verso il lato interno della stessa arcata mentre il condilo chiude. A 17,45 s l'asse passa all'orbita sotto il contatto fra due superfici palpebrali animate. L'occlusione del taglio dipende dalla geometria. Il bordo umido si riapre prima a sinistra. Perni, primi anelli e pieghe partecipano alla trazione. Dalla soggettiva, a partire da 19,5 s, lo sguardo scende di 8° per seguire i passi.

## Controlli ripetibili

```sh
node --import tsx --test tests/jaws.test.ts
JAWS_FULL_SCAN=1 node --import tsx --test tests/jaws.test.ts
node tools/jaws-check.mjs --cuts
node tools/jaws-check.mjs --wide bite:0 bite:.06 0 2.1 6.7 7.85 9.14 12.36 13.5 23.08
```

Il controllo CPU legge il GLB reale. Verifica armatura, normali, pesi, UV, singola frattura, reset, attacco, pausa e camera. Confronta le coordinate della superficie orale con la profondità della pelle visibile sui tre livelli di dettaglio. La modalità estesa aggiunge 588 pose per livello alle dieci di base. Si tratta di una verifica frontale sui vertici, con tolleranza 0,004 in coordinate craniche.

Il controllo WebGL serve le sorgenti su loopback e renderizza con Chrome senza webcam, audio o grana. Con `--cuts` campiona a passi di 1/60 s da 12 fotogrammi prima a 12 dopo ciascun passaggio. Le due tavole, i fotogrammi e `cuts.json` restano in `test-results/130/jaws`. La variazione media assoluta sul canale verde è misurata prima della compressione JPEG, su una riduzione a 128 × 72 dell'inquadratura 512 × 288. Questi provini deterministici verificano la continuità fra pose. La frequenza di gioco e la resa UHD richiedono le prove di riproduzione separate.

## Rilievo sul Mac

Nel controllo esteso sono passate le 1.794 pose complessive dei tre livelli. Ho corretto una sporgenza della piega vestibolare nel mento, la curvatura della sommità dei canini e l'angolo del morso che sovrapponeva il filo alla frattura. Ho poi verificato le due finestre in Chrome WebGL senza grana sui 50 fotogrammi, più le pose esterne del morso, dell'apertura e della corsa finale.

| Tempo | Variazione massima di posizione locale tra due fotogrammi | Variazione media assoluta del verde nel passaggio centrale, su 255 | Picco nella finestra, su 255 |
| --- | ---: | ---: | ---: |
| 7,85 s | 0,00434 | 3,177 | 3,289 |
| 17,45 s | 0,70983 | 0,004 | 4,068 |

Il secondo spostamento è intenzionale e avviene a palpebra chiusa. Il test misura la continuità visiva al cambio d'asse. La modalità Effetti ridotti è coperta dalla regressione CPU. I due fogli WebGL misurati usano gli effetti normali.
