# NIGHTMARE EDITION · note di regia

Il volto interpreta il verdetto. Una risata accompagna una morte anche se il gesto era un sì. Per un salvataggio con due mani si sentono due registri vocali, le palpebre si contraggono e per un istante il segnale sembra cedere solo sulla pelle. Il contatore, il testo e l’acquisizione delle mani sono indipendenti dall’effetto.

## Regia e orologi

[main.ts](../src/main.ts) è il punto di ingresso per ogni voto. Soltanto i fotogrammi validi del worker fanno avanzare la conferma in [gesture.ts](../src/gesture.ts). Solo la fase di gioco può aggiungere una riga di cronologia. Il quattordicesimo verdetto chiude la campagna. Il riepilogo, i punti strappati e il finale si ottengono dalla stessa cronologia.

Le reazioni usano le 28 curve di [reactions.ts](../src/reactions.ts). Ogni finestra dura 3,5 secondi, compreso l’assestamento. Le sorgenti audio sono pianificate alla prima immagine dell’esito. La voce guida l’animazione attraverso la curva di pressione. In mancanza di audio continua il tempo grafico. La sospensione blocca il conteggio e invalida il voto parziale. Una webcam interrotta richiede una nuova calibrazione prima della ripresa.

Il cancello d’ingresso si alza in sei secondi. ENTRA rimane accessibile. I fili si riavvolgono durante i quattro secondi del ritorno e il controllo richiede di riaprire i palmi. Ogni introduzione dura quattordici secondi e usa i tempi dell’ago esportati da ossia. Le inquadrature di [prologue.ts](../src/art/prologue.ts) recuperano dalla stessa posizione dopo una pausa.

| Corsa | Inquadratura | Azione principale |
|---|---|---|
| 1 | La sutura | L’ago attraversa le labbra e posa i quattordici punti. |
| 2 | Ti riconosco | Il movimento si ferma e lo sguardo resta fisso. |
| 3 | Sei tornato | Il sorriso precede la chiusura. |
| 4 | Il ricordo | La maschera riprende la sorte precedente. |
| 5 | La cicatrice | Le vecchie tracce affiorano sul cranio. |
| 6 | L’attesa | Un piccolo cedimento rompe l’immobilità. |
| 7 | La metà | Un filo divide le due metà in conflitto. |
| 8 | La fame | La mandibola tenta di opporsi all’ago. |
| 9 | L’eco | Oscillano i richiami delle persone incontrate. |
| 10 | L’inganno | L’invito del sorriso si tramuta in minaccia. |
| 11 | Il giudizio | Lo sguardo scende verso i guanti e risale. |
| 12 | L’ossessione | Fiato e spasmi disallineano il viso. |
| 13 | L’ultimo punto | La musica si ritira, una fessura svela gli occhi. |
| 14 | L’eterno ritorno | Tre movimenti riuniscono i ricordi. |

Dopo la quattordicesima corsa, il numero della campagna, l’ultima maschera e i finali recenti determinano taglio, variazioni del respiro e del movimento, e una persona da ricordare. La regia evita di ripetere subito l’ultima introduzione. Il gesto per saltare resta separato da quello di scelta. Servono due palmi aperti per 320 ms, poi due medi contemporanei nella metà alta per 1.400 ms. Si possono saltare gli epiloghi e le introduzioni viste fino alla fine.

## Archivio locale

[Director](../src/director.ts) usa una sola chiave versionata di localStorage, `okorfuckyou.corse.v1`. I contatori sono interi decimali arbitrariamente lunghi. Si conservano il totale delle campagne, i salvataggi e le morti per persona, i conteggi dei tre epiloghi e delle nove transizioni, la serie corrente, gli ultimi 32 epiloghi in ordine, la maschera delle quattordici perdite precedenti, l’ultimo taglio e le introduzioni viste. La prima visione completa può segnare un’introduzione come vista anche se si abbandona prima del voto. Le altre statistiche cambiano in un’unica scrittura al quattordicesimo verdetto e un secondo completamento della stessa corsa viene ignorato. Una pagina aperta su un conteggio superato rinuncia alla propria scrittura. Il gioco è pensato per una scheda attiva per origine.

Se lo spazio è esaurito si può continuare in memoria. Dati incompatibili vengono ignorati. L’azzeramento richiede due tocchi prima di entrare. La memoria non include riprese, coordinate, riconoscimenti, testo libero o identificativi personali.

## Luci, superfici e contatti

Il rendering avviene in luce lineare con buffer a mezza precisione dove disponibile, altrimenti a otto bit. Un ambiente di luce procedurale, il controluce dell’uscita, la sorgente principale con ombre filtrate e una semisfera illuminano la creatura. Il tunnel usa rugosità, microdislivelli e riflessi speculari GGX differenziati su metallo e cemento. Le quattordici sezioni hanno valori distinti di umidità, foschia e intensità dei neon. Il postprocessing approssima occlusione, riflessi dell’acqua, diffusione e raggi dalla profondità visibile. I guanti rimangono sul primo piano. La qualità dinamica alleggerisce i passaggi di profondità e ombre e seleziona il modello facciale. Gli effetti ridotti attenuano il movimento e disattivano lo strappo dell’immagine.

Ciascun epilogo dura 24 secondi. I nomi e i suoni seguono quattro gruppi di ricordi, di quattro, tre, quattro e tre persone. La cinepresa e il livello ortografico condividono la [stessa timeline](../src/art/cinema.ts).

- Pacifist. Lea gira la leva. Le mani di Alma seguono i polsi dei guanti durante la presa. Il bianco si apre sui superstiti e sul ritorno dell’ago.
- Neutral. I corpi dietro le grate e i richiami sono determinati dalle scelte. I guanti lasciano il loro riflesso nel tunnel che si stringe.
- Genocide. Le mani raggiungono la bocca, la mandibola chiude il campo, una palpebra raccorda lo sguardo del giocatore con quello della creatura.

[kinematics.ts](../src/art/kinematics.ts) risolve due segmenti con un piano di flessione e mantiene la lunghezza di braccio e avambraccio. Il passo alterna una fase portante e una fase di recupero. Le figure secondarie sono costruite in proiezione ortografica e le ombre dei superstiti sono disegnate nella stessa scena. La verifica numerica delle lunghezze va affiancata all’ispezione dei contatti nei fotogrammi.

## Riproduzione delle prove

Esegui i comandi locali con Node 24, Chrome e una build aggiornata. Per l’ultimo comando occorre la cartella di foto pubbliche indicata nella [nota sul tracking](vision.md). Le prove di rendering non aprono la webcam. Il collaudo di durata usa inferenza reale sul video sintetico e controlla l’impronta della copia isolata di dist.

```sh
npm test
npm run build
node tools/nightmare.mjs reference
node tools/nightmare.mjs fallback --low
node tools/art-probe.mjs --bench
QA_REALTIME=1 node tools/qa.mjs chrome all
node tools/endurance.mjs "$FOTO"
```

Gli output locali in test-results sono esclusi da Git e da Pages. I tempi tra frame e le latenze software si riferiscono al computer di prova. Per misurare la latenza fino alla luce emessa dal display o al suono fisico occorre attrezzatura esterna.

Con `node tools/art-probe.mjs --bench --costs` si misurano il ritmo del rendering e il costo delle singole operazioni.
La prima parte campiona gli intervalli del browser durante il disegno della fase con più triangoli. La seconda ripete la quattordicesima sezione del tunnel a parità di gesti. Per ogni configurazione sono misurati 24 gruppi da 8 fotogrammi, alternando l’ordine dei confronti dopo il riscaldamento. La lettura di un pixel attende che la GPU abbia terminato i comandi precedenti. Il valore per immagine include questo costo. I confronti escludono una funzione alla volta, quindi le differenze non si sommano. Il tempo del processo GPU non è la percentuale di utilizzo del chip.

`node tools/pacing.mjs` riproduce una cadenza simulata di 40 Hz per verificare la riduzione di risoluzione e la selezione di 30 immagini al secondo, poi ripristina i 60 Hz. `QA_CUTS=1 QA_REALTIME=1 node tools/qa.mjs chrome Neutral` verifica la rotazione in verticale durante l’introduzione, la decima reazione, il secondo gruppo di ricordi e il ritorno. Controlla che l’orologio audio si fermi e riprenda senza modificare lo storico. Il test seleziona gli effetti ridotti e la grafica leggera.

`node tools/endurance-report.mjs` aggrega il registro più recente. Per un’altra sessione passa il percorso della cartella come argomento. Una sessione interrotta rimane tale anche se ha già attraversato tutti i finali. Il profilo separa il tempo della funzione del worker, il ritorno dell’inferenza e il successivo invio del disegno. Le misure iniziano alla disponibilità di un fotogramma video nel browser. Il profilo è locale.

Con `QA_LIGHT=1 QA_REALTIME=1 node tools/qa.mjs webkit Neutral` si misura l'epilogo leggero senza rotazione durante la scena. A 30 Hz il nome viene evidenziato sul fotogramma più vicino all’attacco previsto. Il campionamento ammette 1,5 ms di tolleranza per i timestamp con precisione ridotta. Il gesto non usa tale tolleranza. Per tenere separate le immagini di più prove si può assegnare a `QA_OUTPUT` un nome di cartella composto da lettere, numeri e trattini.

Per montare una copia di ispezione senza interfaccia usa `node tools/nightmare.mjs film --film`. Il video muto presenta il cancello, la prima sutura, un salvataggio, una morte, i tre finali e la preparazione del replay. Il montaggio riunisce storie incompatibili fra loro per poter confrontare le tre regie. Le [istruzioni audio](sound.md) consentono di ricreare la colonna sonora di ispezione.
