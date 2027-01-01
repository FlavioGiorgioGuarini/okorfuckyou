# Il volto dell'ospedale

## Modello e provenienza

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

## Recitazione

[faceMotion.ts](../src/art/faceMotion.ts) combina 27 coppie laterali e sei forme centrali. Si ispira alle unità di azione FACS. Le 60 forme comprendono correzioni per palpebre e mandibola, tensione cicatriziale e trasformazione delle tempie. La rotazione della mandibola e della lingua avviene mediante cinematica diretta. Ciascun occhio calcola la sua rotazione verso la camera virtuale nello spazio della testa. Il battito si arresta al primo contatto dei margini delle palpebre. Le deviazioni brevi verso le mani leggono unicamente i punti già disponibili al gioco. Il volto non accede alla webcam.

La clip di respirazione inclusa nel GLB serve all'ispezione del modello. Nel gioco le curve di [reactions.ts](../src/reactions.ts) coordinano la voce e le 28 reazioni con il tempo trascorso dal verdetto. A queste si aggiungono le espressioni delle introduzioni, i movimenti dei tre finali, 20 microespressioni, sei comportamenti respiratori e otto varianti del battito. Identità delle persone, sequenze di scelte, crudeltà e memoria narrativa alterano la recitazione. Il volto riceve il verdetto già risolto e non decide l'esito dei gesti.

## Ferite e materiali

[faceDetails.ts](../src/art/faceDetails.ts) interpola gli ancoraggi dopo la deformazione della mesh. L'ago attraversa le labbra da sinistra a destra. La tabella di [verdict.ts](../src/art/verdict.ts) stabilisce quale punto appartiene a ciascuna persona. Le estremità strappate restano sulle labbra. Le suture intatte reagiscono alla tensione. Lacrime, saliva, filamenti, gocce e particelle usano un unico buffer dinamico. La gravità viene riportata nel sistema di riferimento della testa.

[faceMaterial.ts](../src/art/faceMaterial.ts) genera localmente le mappe di pelle, pori, capillari e rugosità. L'atlante delle ferite segue la pelle e cambia quando cambiano i punti strappati o la ferita più recente. Il sangue fresco riflette più luce dei coaguli. La parete interna attenua il contributo del controluce. Il materiale degli occhi usa una finitura trasparente superficiale. Solo il sangue introduce colore nella scena. Le soglie dei sei livelli di ferita sono 0, 1, 3, 6, 10 e 14 morti. Il finale Genocide porta al massimo l'apertura della mandibola e la deformazione delle tempie.

## Quattro catene

Le [maglie](../src/art/chains.ts) uniscono due perni alle tempie e due sotto gli zigomi a quattro piastre fisse nel tunnel. Ogni perno segue un punto della pelle deformata. A riposo il peso incurva le catene. Durante lo scatto le maglie scorrono attraverso le piastre mantenendo dimensioni costanti e orientamenti alternati. Il limite di avanzamento è il minore dei quattro valori consentiti dalla lunghezza disponibile. La curva approssima la gravità. I singoli anelli non simulano collisioni indipendenti.

La [regia dello scatto](../src/art/attack.ts) coordina arretramento, morso, arresto, vibrazione e ritorno. Il primo impatto è a 8,22 secondi di scena nel menu. In corsa l'attesa cambia con la fase e i decessi. Una condanna a due mani provoca una reazione più forte. Il movimento non invia gesti, non comanda il passaggio di fase e non uccide il giocatore. Con effetti ridotti i vincoli rimangono visibili e lo scatto è disattivato.

## Verifiche e limiti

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
