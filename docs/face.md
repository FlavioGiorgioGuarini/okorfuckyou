# Il volto dell'ospedale

## Il terzo colpo · versione 1.2.0

### Volto, suture e catene

I GLB originali in `public/art/v3` restano integri. Al caricamento [faceRig.ts](../src/art/faceRig.ts) scolpisce gli incavi sotto le orbite, la piega sotto lo zigomo, la sede dei perni e il pavimento della bocca. Corregge le forme relative prima di preparare i buffer grafici. Gli occhi ricalcolano la convergenza dopo l'arresto della testa sui vincoli. Le cicatrici seguono i triangoli della pelle tramite coordinate baricentriche. Nella verifica da sotto, sul modello più leggero, il vecchio metodo basato sul vertice più vicino sollevava alcune graffe dalla fronte.

Le quattro catene si collegano ai carrelli dell'ospedale. Al terzo decesso l'incisivo superiore si scheggia al contatto con il morso. Prima dell'impatto rimane intero. La scheggia mancante è una deformazione del dente. Alla sesta morte l'occhio a destra dello spettatore si spalanca e dilata la pupilla prima del contatto. Le altre pose di soglia e i finali leggono il medesimo orologio di [events.ts](../src/events.ts).

### Recitazione

[faceScore.ts](../src/art/faceScore.ts) contiene 28 sequenze, due per ogni persona. Le azioni e i ritardi sono riferiti ai secondi trascorsi dal verdetto. [reactions.ts](../src/reactions.ts) condivide l'istante del gesto con la traccia sonora. Alla condanna la ferita resta chiusa fino all'accento previsto. La sutura che si strappa è sempre quella indicata da [verdict.ts](../src/art/verdict.ts), indipendentemente da quali altri punti siano già mancanti. I salvataggi tirano i fili rimasti.

La salvezza deforma temporaneamente una sola regione del tessuto nello spazio del volto. Lo spostamento avviene prima della proiezione e del test di profondità. La deformazione segue la posa, compreso lo sguardo laterale. Il gesto doppio ne prolunga la tenuta. Con Effetti ridotti una cicatrice chiara affiora lentamente e si riassorbe entro 2,52 secondi.

| Persona | Punto da sinistra | Trazione a vita salva | Rottura alla morte |
| --- | ---: | ---: | ---: |
| Lea | 7 | 470 ms | 890 ms |
| Dario | 10 | 610 ms | 870 ms |
| Nora | 5 | 520 ms | 690 ms |
| Ivo | 13 | 670 ms | 760 ms |
| Ada | 2 | 530 ms | 870 ms |
| Rami | 8 | 720 ms | 1.080 ms |
| Elia | 12 | 480 ms | 740 ms |
| Mina | 4 | 670 ms | 1.310 ms |
| Vera | 11 | 560 ms | 470 ms |
| Teo | 6 | 540 ms | 820 ms |
| Lia | 1 | 580 ms | 680 ms |
| Bruno | 9 | 750 ms | 1.410 ms |
| Siro | 3 | 680 ms | 1.020 ms |
| Alma | 14 | 760 ms | 1.330 ms |

### Il vetro

[alma.ts](../src/art/alma.ts) disegna due corpi nella stessa ripresa prospettica. Al terzo colpo, dopo una salita di 118 ms, le dita di Alma aderiscono al vetro. Il grido si chiude mentre il volto passa dal terrore al riconoscimento. La condensa trattiene un'impronta generata dalla posa al contatto e reagisce alle due espirazioni. Gli istanti di impatto e di avvio della traccia 16 producono la stessa geometria di Alma. In modalità ridotta l'avvicinamento dura 920 ms, la lastra rimane ferma e la condensa compare gradualmente.

Lea si appoggia con una mano al montante e con l'altra aziona la leva. Le due braccia usano una soluzione cinematica a due segmenti. La barriera scorre fra 6,70 e 8,35 secondi. Il gruppo in prospettiva mantiene il volto e il camice di Alma lungo tutta l'inquadratura. A 6,5 secondi le braccia passano alla geometria articolata in [aftermath.ts](../src/art/aftermath.ts), nello spazio dei polsi del giocatore. La presa si chiude fra 8,35 e 9,5 secondi. Il passaggio alle mani di presa usa una seconda mesh e può mostrare una variazione della luce sul braccio. Le quattordici figure entrano nella luce riflessa sull'acqua solo dopo il passaggio al tornello.

### Studio delle superfici

[face-maps.ts](../tools/face-maps.ts) dipinge una superficie originale da 2.048 pixel per lato, poi produce i due livelli per il gioco. Un PNG RGBA contiene il rilievo tonale, la rugosità e le due componenti tangenti della normale. Il contatore di memoria è la stima dei soli texel con piramide di mipmap completa, senza copie CPU o memoria del driver. La maschera delle ferite resta indipendente. Il riferimento a 2.048 rimane fuori dalla build. Il caricatore sceglie 512 quando il lato corto è inferiore a 470 pixel CSS o il browser espone al massimo quattro processori logici, altrimenti 1.024.

Confronto locale in Chrome 158 su macOS con WebGL 2, ritratto 900 × 900. Le due pose sono Lea salva a 2,77 s e Mina morta a 2,31 s. Stessa luce, stessa camera e stessa storia per ogni terna. Il PSNR misura lo scarto del canale rosso rispetto all'immagine a 2.048, a parità di elaborazione. Il valore più alto corrisponde allo scarto più piccolo. Le quattro misure confrontano il fotogramma completo, sfondo compreso. Non stabiliscono da sole la qualità percettiva.

| Lato | Byte PNG | MiB con mipmap | Caricamento locale | Mondo pronto | Primo disegno | PSNR grezzo in dB, Lea / Mina | PSNR filtrato in dB, Lea / Mina |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 512 | 564.505 | 1,33 | 22,3 ms | 64,7 ms | 137,7 ms | 46,69 / 45,80 | 41,97 / 41,51 |
| 1.024 | 2.319.335 | 5,33 | 24,7 ms | 79,9 ms | 127,7 ms | 50,66 / 49,26 | 44,58 / 43,84 |
| 2.048 | 10.143.812 | 21,33 | 166,6 ms | 209,6 ms | 120,3 ms | riferimento | riferimento |

Sulla fronte e intorno all'occhio, 1.024 conserva buona parte del dettaglio che rimane visibile a 2.048 dopo la grana. Il riferimento da 2.048 occuperebbe quattro volte la memoria della texture. Si tratta di una singola apertura locale per taglia in ordine crescente, con compilazione e cache del browser. Il tempo del primo disegno misura il ritorno della chiamata grafica. Questi tempi non misurano il caricamento pubblico o la latenza del monitor.

### Riproduzione delle prove

La scansione delle tre mesh conta 588 pose per livello e 1.764 complessive. Nessuno dei campioni controllati ha superato la soglia frontale di 0,004 unità, con le esclusioni geometriche descritte sotto. I controlli delle 28 reazioni verificano le differenze delle pose campionate, la continuità del segnale di salvezza a 30 e 60 fotogrammi al secondo, la ferita e il suo istante. Il controllo dei palmi verifica il piano del vetro in tre formati, con le due impostazioni visive. Le simulazioni non misurano quanto spavento provochi la scena o quanto bene una persona riconosca le pose.

```sh
node --import tsx --test --test-concurrency 1 tests/face*.ts tests/reactions*.ts tests/art-epilogue.ts tests/kinematics.test.ts tests/gesture-visual.test.ts
node --import tsx tools/face-scan.ts 0 --all
node --import tsx tools/face-scan.ts 1 --all
node --import tsx tools/face-scan.ts 2 --all
```

Le prove visive usano il browser Chrome locale, Playwright, la porta di loopback 4627 e FFmpeg per il filmato. Il primo comando seguente rigenera anche i due PNG pubblici. I successivi salvano esclusivamente materiale locale in `test-results/120/volto`. La tavola confronta salvezza e morte a parità di storia prima del bivio. Il video di controllo dura 49 secondi e accosta le reazioni a 30 fotogrammi al secondo. È muto per facilitare il confronto visivo. Le 84 viste comprendono sette contatti su tre livelli, da sinistra, destra, sopra e sotto. La verifica del vetro campiona 24 istanti nel mondo di gioco.

```sh
node --import tsx tools/face-maps.ts
node tools/face-portraits.mjs uv
node tools/face-portraits.mjs angles
node tools/face-portraits.mjs board
node tools/face-portraits.mjs movie
node tools/face-board.mjs
node tools/face-portraits.mjs alma
node tools/face-report.mjs
```

## Documentazione delle versioni 1.1.0 e 1.1.1

Le note seguenti conservano i riferimenti e i risultati delle versioni precedenti, compreso l'attacco nel menu poi rimosso dalla versione 1.2.0.

### Modello e provenienza

La versione 1.1.1 usa un modello originale generato in Blender a partire dalle superfici, dalla topologia e dalle pose definite in [face-build.py](../tools/face-build.py). Le orbite sono incavate, gli zigomi sporgono e la mandibola resta socchiusa. Il sorriso si costruisce con i verdetti. Le quattordici suture mantengono le corrispondenze con i personaggi. Le sessioni già aperte possono ancora caricare `public/art/maschera.glb` e i modelli in `public/art/v2`. Il nuovo volto non incorpora scansioni, fotografie o modelli esterni.

Con Blender 5.3.1 si possono rigenerare i tre modelli dalla radice del progetto. Il comando riscrive i tre file in `public/art/v3`.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 --python tools/face-build.py
```

| File | Triangoli del modello | Vertici della pelle | Byte |
| --- | ---: | ---: | ---: |
| volto-0.glb | 18.702 | 6.257 | 3.140.088 |
| volto-1.glb | 10.406 | 2.945 | 1.636.588 |
| volto-2.glb | 6.006 | 1.427 | 1.033.328 |

I conteggi escludono gli effetti costruiti a ogni fotogramma. Il gioco precarica i tre modelli e ne disegna uno per volta. In primo piano privilegia il livello più dettagliato, compatibilmente con la qualità dinamica. Se un file manca, usa un livello disponibile. Se mancano tutti, la promessa di caricamento fallisce.

La superficie segue il bordo delle palpebre e continua dalle labbra nella gola per cinque anelli. Le arcate portano 32 denti a profilo irregolare. Lo scheletro ha otto ossa per cranio, mandibola, due occhi, due pupille e due segmenti della lingua. I muscoli del viso, incluse le palpebre, usano le forme della pelle. Per questo il numero di ossa è inferiore al riferimento facoltativo di 20–35. Gli ancoraggi esportati in `Maschera.extras` identificano vertici della mesh finale anche quando l'esportatore li riordina.

### Recitazione

[faceMotion.ts](../src/art/faceMotion.ts) combina 27 coppie laterali e sei forme centrali. Si ispira alle unità di azione FACS. Le 60 forme comprendono correzioni per palpebre e mandibola, tensione cicatriziale e trasformazione delle tempie. La rotazione della mandibola e della lingua avviene mediante cinematica diretta. Ciascun occhio calcola la sua rotazione verso la camera virtuale nello spazio della testa. Il battito si arresta al primo contatto dei margini delle palpebre. Le deviazioni brevi verso le mani leggono unicamente i punti già disponibili al gioco. Il volto non accede alla webcam.

La clip di respirazione inclusa nel GLB serve all'ispezione del modello. Nel gioco le curve di [reactions.ts](../src/reactions.ts) coordinano la voce e le 28 reazioni con il tempo trascorso dal verdetto. A queste si aggiungono le espressioni delle introduzioni, i movimenti dei tre finali, 20 microespressioni, sei comportamenti respiratori e otto varianti del battito. Identità delle persone, sequenze di scelte, crudeltà e memoria narrativa alterano la recitazione. Il volto riceve il verdetto già risolto e non decide l'esito dei gesti.

### Ferite e materiali

[faceDetails.ts](../src/art/faceDetails.ts) interpola gli ancoraggi dopo la deformazione della mesh. L'ago attraversa le labbra da sinistra a destra. La tabella di [verdict.ts](../src/art/verdict.ts) stabilisce quale punto appartiene a ciascuna persona. Le estremità strappate restano sulle labbra. Le suture intatte reagiscono alla tensione. Lacrime, saliva, filamenti, gocce e particelle usano un unico buffer dinamico. La gravità viene riportata nel sistema di riferimento della testa.

[faceMaterial.ts](../src/art/faceMaterial.ts) genera localmente le mappe di pelle, pori, capillari e rugosità. L'atlante delle ferite segue la pelle e cambia quando cambiano i punti strappati o la ferita più recente. Il sangue fresco riflette più luce dei coaguli. La parete interna attenua il contributo del controluce. Il materiale degli occhi usa una finitura trasparente superficiale. Solo il sangue introduce colore nella scena. Le soglie dei sei livelli di ferita sono 0, 1, 3, 6, 10 e 14 morti. Il finale Genocide porta al massimo l'apertura della mandibola e la deformazione delle tempie.

### Quattro catene

Le [maglie](../src/art/chains.ts) uniscono due perni alle tempie e due sotto gli zigomi a quattro piastre fisse nel tunnel. Ogni perno segue un punto della pelle deformata. A riposo il peso incurva le catene. Durante lo scatto le maglie scorrono attraverso le piastre mantenendo dimensioni costanti e orientamenti alternati. Il limite di avanzamento è il minore dei quattro valori consentiti dalla lunghezza disponibile. La curva approssima la gravità. I singoli anelli non simulano collisioni indipendenti.

La [regia dello scatto](../src/art/attack.ts) coordina arretramento, morso, arresto, vibrazione e ritorno. Il primo impatto è a 8,22 secondi di scena nel menu. In corsa l'attesa cambia con la fase e i decessi. Una condanna a due mani provoca una reazione più forte. Il movimento non invia gesti, non comanda il passaggio di fase e non uccide il giocatore. Con effetti ridotti i vincoli rimangono visibili e lo scatto è disattivato.

### Verifiche e limiti

```sh
node --import tsx --test tests/face.test.ts tests/chains.test.ts tests/sound-restraint.test.ts
node --import tsx tools/face-scan.ts 0 --all
node --import tsx tools/face-scan.ts 1 --all
node --import tsx tools/face-scan.ts 2 --all
```

Cinque test controllano le forme dei GLB, le pose, gli ancoraggi, l'attivazione delle 60 forme, lo sguardo, il buffer degli effetti e l'andamento emotivo su tutti i 16.384 percorsi. La verifica esaustiva riguarda il segnale di sorriso meno quello di sofferenza a riposo. Non equivale a renderizzare tutte le campagne.

Il controllo geometrico separato ha campionato 252 pose per livello, 756 in totale. Non ha rilevato inversioni dei bordi di occhi o bocca né sporgenze sopra soglia. Confronta la profondità dei vertici degli organi e della cavità con la pelle esterna in una proiezione frontale di 512 × 512 celle, con tolleranza 0,004 nelle unità locali del modello. Il controllo esclude le aperture anatomiche. Non verifica tutte le collisioni triangolo per triangolo, tutte le angolazioni o ogni combinazione continua dei pesi.

In 1.1.1 altri sei campioni per livello controllano la superficie durante lo scatto del menu. Il test delle catene misura il limite di avanzamento, il passo delle maglie, il ritorno e il conteggio degli impatti a 30 e 60 fps simulati.

I primi piani di controllo della versione 1.1.0 in Chrome headless su macOS hanno mostrato una sporgenza della gengiva sotto le guance e della parete orale sotto il labbro. Dopo la correzione sono stati ricontrollati ingresso, sutura, risata, lamento e finali. Anche il riflesso di un molare inferiore, che nel sorriso esteso sembrava separato dalla gengiva, è stato corretto arretrando insieme denti e gengiva e attenuando i riflessi dello smalto nell'ombra della guancia. Il controllo finale comprende i tre livelli geometrici e dodici fotogrammi in Chrome. Il controllo visivo usa pose sintetiche senza webcam. Queste prove non misurano il comportamento su telefoni fisici.
