# Il percorso dell’ospedale

La corsa ha un solo asse. Il ponte è a −3,584 metri, il pelo dell’acqua a −3,72. Le quindici soglie di [wards.json](../src/art/wards.json) collegano le quattordici stanze. Ogni reparto ha una quota relativa, due indici di porta, ingombri, percorsi dei tubi e una conseguenza per ciascuna risposta. La scena sposta l’origine nel passaggio tra due settori. La guida continua a integrare la distanza percorsa, anche durante una frenata. Le ruote seguono quella distanza.

## Geometria e provenienza

La versione 1.4 usa due nuove mesh di origine Higgsfield 3D, rielaborate in Blender 5.3 e caricate dal percorso locale `art/v6`. I due oggetti sono specifici di questo gioco. Le sorgenti di lavorazione restano fuori dalla distribuzione.

- Il carter della Condotta ha 18.126 triangoli. La fresatura circolare libera la griglia. Il perno della leva, la lancetta e le nove stecche restano animabili separatamente. Le tre mappe sono da 1024 px.
- Le fasce cervicali hanno 32.074 triangoli. La forma sotto la mandibola segue il cranio con ritardo angolare, reagisce alla tensione e si ripiega sopra il piano di calpestio. Le tre mappe sono da 1536 px. La faccia, le palpebre e le fauci hanno rig distinti da questa aggiunta.
- Il colore è sRGB. Normali tangenti, rugosità e metallo sono dati lineari. Il caricatore legge le immagini incorporate con TextureLoader. La connessione è limitata alla stessa origine.
- Gli asset di base, fra cui il volto in tre livelli, il corpo di Alma e il guardaroba comune, mantengono i rispettivi formati. I generatori precedenti non producono i due GLB di questa versione. Sono già presenti nel repository e bastano per la build da un clone pulito.
- Il gioco non usa la sala per comporre alcun fotogramma. Il manifest della candidata 1.3 è in `releases/candidates`. Il rilascio verifica le sue risorse immutate e conserva i file delle versioni già distribuite.

## Mani e persone nella 1.4.1

La superficie di ogni guanto si estende dalla manica alle cinque dita. Le due mani insieme hanno 5.438 vertici e 10.868 triangoli. Il movimento aggiorna posizioni e normali, lasciando ferme le coordinate delle pieghe e del sangue sul tessuto. Il solutore conserva la lunghezza delle falangi e stima la profondità delle dita ripiegate quando si vedono di fronte. Queste correzioni riguardano il disegno. Solo i punti originali della camera alimentano il riconoscimento del gesto.

Le ciocche di Alma usano lo scheletro del GLB originale. Il motore genera la nuova geometria in memoria, lega le radici al cranio e distribuisce il ritardo sulle punte. I quattordici profili del reparto e il corridore ricevono volumi, capi e dettagli montati sulle articolazioni. Per confrontare profili e schiene senza affidarsi alla luce si possono eseguire i test di `cast-identity`, `gloveSkin` e `almaLocks`. Questi controlli misurano la geometria. La verifica del movimento e dei contatti richiede anche il gioco.

## Articolazioni della 1.4.2

Le nocche curvano la superficie del guanto lungo archi tangenti alle falangi. Il raggio dipende dallo spazio sui due lati della giuntura. Quando il palmo torna in campo, il modello controlla il verso delle dita prima di interpolare dal riposo. La correzione di profondità mantiene il bordo dei polpastrelli al contatto dell’OK.

Il test in `tests/gloveSkin.test.ts` ordina le facce per altezza, confronta i volumi e cerca attraversamenti tra triangoli che non condividono vertici, incluse le facce complanari. Copre le due mani nelle pose di riposo, palmo, OK e medio, il cambio di segno e la perdita e riacquisizione delle mani. La verifica usa punti di prova e tempi definiti. Una posa arbitraria rilevata con la webcam rimane un caso distinto.

## 1.6.3 · Sguardi e prese

Il GLB in `art/v8/cast.glb` conserva la gerarchia di ossa e le cinque deformazioni del guardaroba. `tools/cast-build.mjs` costruisce superfici distinte per gli archi delle palpebre, il bordo delle labbra, il solco centrale e il padiglione dell’orecchio. Il motore aggiunge barba, abiti, ciocche e accessori e regola l’espressione con il tempo di gioco. Le due estremità della cucitura UV sul naso ricevono lo stesso spostamento. Il modello storico resta in `art/cast.glb`.

Le prese di Dario e Nora usano bersagli del mondo. La rotazione del polso conserva il volume dell’avambraccio. La mano di Nora resta chiusa durante la discesa in sicurezza. Il ramo opposto separa il richiamo del cavo dalla caduta. Il respiratore sulla barella di Ivo segue il cranio a un’estremità e la macchina all’altra.

`witnessLens.ts` sceglie la visuale nel breve intervallo successivo all’accento della reazione. Il cambio resta escluso durante la scelta, la frattura visiva e gli assalti. Con Effetti ridotti le persone si animano nella visuale del corridoio. La camera dei guanti rimane indipendente.

## Ispezione locale

Con Node 24, dopo l’installazione delle dipendenze, avvia `npm run dev` e apri il percorso `/okorfuckyou/tools/ward-inspect.html`. Questa pagina separata usa il medesimo World e gli stessi shader. Non apre la webcam e resta fuori da dist.

|Tasto|Azione|
|---|---|
|N|Passa tra Condotta, Alma, morso, gola e diversi gruppi di superstiti|
|Spazio e punto|Riprendi o ferma il tempo e avanza di un sessantesimo|
|Frecce orizzontali|Ruota attorno al soggetto|
|V|Alterna scena, luce senza postproduzione, materiale neutro, luce radente, reticolo, normali, ossa, corsie e ingombri|
|G|Mostra o rimuove il vetro di Alma|
|I|Isola il soggetto selezionato|
|X|Prova una conseguenza nella stanza attuale|

La funzione locale `window.review.expose` accetta reparto da 0 a 13, istante, fase, soggetto, rotazione e maschera delle morti. Per esempio `window.review.expose({id:1,mask:1,phase:'play',kind:null,t:1.55,subject:'filter',yaw:47,mode:'light'})`. Le immagini di controllo usano il buffer corrente. I riquadri di ingombro aiutano a trovare contatti sospetti, mentre i test di collisione misurano le distanze.

```sh
npm test
npm run build
node tools/ward-qa.mjs ispezione full 960
node tools/qa.mjs chrome menu
QA_REALTIME=1 QA_CUTS=1 node tools/qa.mjs chrome all
node tools/neutral-qa.mjs 1 7A 7B 13
node tools/recovery-qa.mjs
```

Per ripetere la verifica delle guide, crea la cartella locale `test-results/140` e ripeti con RAIL_LOD uguale a 0, 1 e 2.

```sh
export RAIL_LOD=0
node --import tsx tools/rail-sweep.ts --entry
node --import tsx tools/rail-sweep.ts
node --import tsx tools/rail-contact.ts 15
node --import tsx tools/skin-clearance.ts 10
```

L’analisi per intervalli considera le coppie della meccanica definite in rail-sweep. Le altre prove campionano pose e superfici distinte. La verifica logica di 16.384 percorsi non implica che tutti i fotogrammi siano stati renderizzati su ogni dispositivo.
