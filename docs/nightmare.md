# NIGHTMARE EDITION 2.0 · regia e memoria

Il volto interpreta il verdetto. Una risata accompagna una morte anche se il gesto era un sì. Per un salvataggio con due mani si sentono due registri vocali, le palpebre si contraggono e per un istante il segnale sembra cedere solo sulla pelle. Il contatore, il testo e l’acquisizione delle mani sono indipendenti dall’effetto.

## Cento persone, quindici scelte

Il [catalogo](../src/lives.json) contiene cento domande e due conseguenze per persona. [La formazione](../src/campaign.ts) si compone di tredici incontri nei reparti, uno nel tunnel e uno con Alma alla fine. In ciascuno dei primi tredici reparti si alternano sette persone. Nel tunnel se ne alternano otto. Ognuna compare una volta per ciclo, senza ripetizioni immediate al cambio di ciclo. L’incontro nel tunnel cade tra la quarta e la dodicesima scelta. Nella prima corsa con memoria vuota è l’ottava, con Matilde.

Ogni domanda può avere entrambi gli esiti. Il gesto affermativo vale per la frase mostrata. [La logica della storia](../src/story.ts) ricava il verdetto confrontando la risposta con la polarità di quella domanda. Non c’è un tempo massimo. Un salvataggio tende il filo. Ogni morte strappa il punto assegnato alla scelta e aumenta di un quindicesimo il parametro del sangue sui guanti.

La produzione è modulare. [La scheda di ciascun interprete](../src/art/castScore.ts) lega l’identità a corporatura, costume, oggetto e gesti di attesa, sopravvivenza e morte. [Le pose](../src/art/castBay.ts) e [le reazioni](../src/reactions.ts) combinano animazioni, ritmi, respiri e sguardi con lo storico della persona. Più interpreti condividono scheletri, geometrie e movimenti di base. Le duecento conseguenze del catalogo sono testi distinti. Le scene corrispondenti sono variazioni in tempo reale su queste basi condivise.

## Condotta · 2.0.9

Sette persone attraversano la stessa ala con impianti e tempi diversi. [Dario](../src/art/darioFilter.ts) perde la chiave o batte il filtro due volte dopo essersi issato. Sul tubo di [Nadia](../src/art/nadiaVent.ts) rimane il segno della treccia. Se raggiunge il passaggio, l’elastico si spezza e le ciocche le cadono sugli occhi. Nel pozzo [Valerio](../src/art/valerioWell.ts) perde la direzione dell’ultima incisione. Sull’altra strada si rimette la fede.

Il cavo di [Claudia](../src/art/claudiaCable.ts) regge sulla mensola o si spezza sopra i rulli. Quando cade, i denti trascinano il sangue e le pagliuzze metalliche. [Ernesto](../src/art/ernestoPump.ts) stende tre ricette sulla condotta. Se la pompa lo trascina sotto, dal filtro esce un foglio macchiato. I segni di scrittura sono procedurali. Il gioco non raccoglie la grafia del giocatore.

Le cuffie di [Giada](../src/art/giadaTape.ts) affiorano mentre la sua ultima espirazione disperde il sangue. Quando si salva, la mano batte il tempo sul tubo prima dello spegnimento del registratore. [Youssef](../src/art/youssefTile.ts) accarezza un calco del proprio volto che chiude gli occhi. Se muore la piastrella si gira, mostrando la data a Roma.

Le [registrazioni di contatto](../src/sound/witness.ts) sono sincronizzate con il verdetto. La modalità Effetti ridotti mantiene la telecamera nel tunnel e sopprime gli spruzzi principali.

## Il profilo di Matilde · 2.0.8

La telecamera si sposta verso la parete per tenere il volto di Matilde lontano dalla proiezione delle maglie. La creatura rimane dietro di lei, con la busta e la mano davanti. Il taglio sulla lettera conserva il tempo del distacco. Una [prova di proiezione](../tests/last-letter.test.ts) confronta il profilo e le maglie nei due esiti, alle nove posizioni possibili e in tre formati di schermo.

La webcam virtuale di `campaign-qa` prepara le pose a 640 × 480 prima della calibrazione. In questo modo il ridimensionamento delle foto ad alta risoluzione non entra nel tempo misurato al cambio di gesto. L’ingresso della webcam fisica nel gioco rimane invariato.

## Il momento del distacco · 2.0.7

Quattro scene hanno due esiti ciascuna. Quando Samira [risale dal vano](../src/art/samiraShaft.ts) si vedono gli appoggi successivi sulla scala. Se muore, la spinta dell’acqua finisce sul torace e l’impronta sulla parete resta sopra la spalla che cede.

Nella [garitta di Guido](../src/art/guidoBooth.ts) l’anello batte sul vetro dopo che il corpo ha iniziato ad affondare. La parte fine del [sangue in sospensione](../src/art/submerged.ts) si allarga sott’acqua. Se la lastra si rompe, i tre colpi dalle grate riprendono il ritmo dell’attesa.

Il [banco di Irene](../src/art/ireneTill.ts) scorre e si ribalta. Le lame si macchiano a partire dal contatto e la camera accompagna cinque monete fino alla griglia. Nel salvataggio una resta in equilibrio.

Matilde stringe il sigillo tra due dita. Se viene uccisa il [foglio](../src/art/lastLetter.ts) si sfila, si piega, poi si distende. La prima parola è coperta di sangue. Il gioco non raccoglie il nome del giocatore.

I [suoni degli oggetti](../src/sound/witness.ts) usano il tempo del verdetto, anche alla ripresa di una partita. Gli effetti ridotti conservano la risposta e il movimento essenziale, escludono gli spruzzi secondari e mantengono l’inquadratura larga.

## La traccia che resta · 2.0.6

La camera segue ciò che sfugge alla presa. Marta lascia passare la foto sotto la porta. Dal casco di Giulio cade una moneta. Il ricevitore di Ettore cade in entrambi gli esiti, mentre la tensione del filo cambia. Il cartellino di Lia compie un giro nella corrente e finisce sullo stivale. Il giorno inciso sul cartellino segue il fuso orario di Roma.

Le [gocce](../src/art/trauma.ts) si staccano in quattordici gruppi legati alle contrazioni del corpo. La frazione pesante cade ai piedi del personaggio, la più fine conserva la direzione dell’urto. Al contatto con la superficie, il sangue si espande e riflette la luce. Gli effetti ridotti conservano la traccia sul costume ed escludono gli spruzzi e i cambi d’inquadratura. Un salvataggio azzera le emissioni e la traccia del personaggio. Il sangue dei verdetti precedenti resta sui guanti.

Il [volto di Ettore](../public/art/v12/ettore.glb) usa una scultura di partenza Higgsfield 3D adattata in [Blender](../tools/ettore.py). Mandibola, palpebre, contrazione e rilascio sono quattro deformazioni della stessa mesh. La [cornetta](../tools/receiver.py) è modellata in Blender. Il [cavo](../src/art/ettoreLine.ts) unisce la calotta alla cervicale e segue la presa, la caduta e il rimbalzo.

I controlli geometrici dedicati riguardano [Marta](../tests/marta-portrait.test.ts), [Giulio](../tests/giulio-shutter.test.ts), [Ettore](../tests/ettore-line.test.ts) e [Lia](../tests/lia-drain.test.ts). Il [controllo del sangue](../tests/trauma.test.ts) campiona tutti i cento ruoli, inclusi il contatto col pavimento, il passaggio a effetti ridotti e la successiva scelta di salvataggio.

## Regia e orologi

[L’avvio](../src/main.ts) attende i caratteri, la scena, la preparazione degli shader, il modello di tracking, le risorse sonore e il primo disegno del menu. Il pulsante **ENTRA** avvia la richiesta della webcam. Soltanto i fotogrammi validi del worker fanno avanzare [la conferma](../src/gesture.ts). Un gesto singolo richiede 450 ms, una coppia concorde 700 ms. Questi tempi sono deliberati e distinti dalla latenza di movimento dei guanti.

Solo la fase di gioco aggiunge verdetti. Una reazione dura 3,5 secondi, compreso l’assestamento. La voce guida l’animazione attraverso la curva di pressione. In mancanza di audio continua il tempo grafico. La sospensione blocca il conteggio e invalida il voto parziale. Una webcam interrotta richiede una nuova calibrazione prima della ripresa.

Ogni introduzione dura quattordici secondi. L’ago posa quindici punti. La [regia iniziale](../src/art/prologue.ts) usa l’ordine seguente, tenendo conto delle corse importate dalla 1.x.

| Corsa | Inquadratura | Azione principale |
|---|---|---|
| 1 | La sutura | L’ago attraversa le labbra e posa i quindici punti. |
| 2 | Ti riconosco | Lo sguardo cerca il lato della mano ricordata. |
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
| 15 | Il quindicesimo punto | Il volto porge il labbro all’ago per l’ultimo punto. |

Dopo la quindicesima corsa, il numero della campagna, le perdite precedenti e i finali recenti contribuiscono alla scelta del taglio, delle variazioni del movimento e della persona da ricordare. La regia evita di ripetere subito l’ultima introduzione. Per saltare un epilogo o un’introduzione già vista servono due palmi aperti per 320 ms, poi due medi contemporanei nella metà alta per 1.400 ms. Il gesto per saltare resta separato da quello di scelta.

## Archivio locale

[Director](../src/director.ts) scrive in `okorfuckyou.corse.v2` nello spazio locale del browser. Se la chiave manca, importa i dati validi di `okorfuckyou.corse.v1` conservando l’originale. Le corse storiche contano quattordici decisioni. Alla persona in più nel tunnel non viene attribuito alcun verdetto retroattivo.

La formazione resta fissa per la corsa. Ogni scelta confermata aggiorna la partita in sospeso. Dopo una ricarica, la calibrazione e un nuovo OK portano alla prima domanda senza risposta. Le reazioni già avviate non vengono riprodotte. La quindicesima risposta chiude la corsa e aggiorna in un’unica scrittura i conteggi, prima degli assalti e dell’epilogo. Ricaricando a quel punto si accede alla corsa successiva.

Il gioco ricorda le introduzioni viste, l’ultimo taglio, i finali e le transizioni, fino a 32 finali recenti in ordine, l’ultima formazione, le perdite e il lato dell’ultima mano registrata. Per ciascuna identità conserva salvataggi, morti, ultimo esito e ripetizioni consecutive. La [creatura](../src/art/faceScore.ts) anticipa un comportamento ripetuto e reagisce a un cambio di scelta con la mandibola, l’occhio e la pupilla. La memoria riguarda i personaggi e le decisioni. I fotogrammi della camera e le coordinate delle mani restano fuori dal salvataggio.

È preferibile una sola scheda. Se un’altra aggiorna la partita, la scheda rimasta indietro invita a rientrare. Lo stato viene confrontato prima della scrittura e il gioco usa Web Locks quando disponibili. Con spazio esaurito, archiviazione bloccata o dati incompatibili si può continuare nella scheda, senza garanzia di ripresa dopo la chiusura. **Azzera memoria** richiede due tocchi entro quattro secondi e rimuove entrambe le versioni dei dati.

## Luci, superfici e contatti

Il rendering avviene in luce lineare con buffer a mezza precisione dove disponibile, altrimenti a otto bit. Un ambiente di luce procedurale, il controluce dell’uscita, la sorgente principale con ombre filtrate e una semisfera illuminano la creatura. Il tunnel usa rugosità, microdislivelli e riflessi speculari GGX differenziati su metallo e cemento. Le quattordici sezioni hanno valori distinti di umidità, foschia e intensità dei neon. Il postprocessing approssima occlusione, riflessi dell’acqua, diffusione e raggi dalla profondità visibile. I guanti rimangono sul primo piano. La qualità dinamica alleggerisce i passaggi di profondità e ombre e seleziona il modello facciale. Gli effetti ridotti attenuano il movimento e disattivano lo strappo dell’immagine.

La [sequenza degli eventi](../src/events.ts) prevede un assalto non letale alla terza, sesta, nona, dodicesima e quindicesima morte. L’assalto dipende dal numero di vittime, a prescindere da quante persone sono già passate. Prima dell’epilogo arriva un ulteriore assalto specifico del finale. Se la scelta di Alma attiva anche un assalto di soglia, un momento di quiete separa i due contatti.

Ciascun epilogo dura 24 secondi. [La cinepresa](../src/art/cinema.ts) e [i richiami](../src/sound/recall.ts) seguono quattro gruppi di quattro, quattro, quattro e tre persone. Il ritorno dura quattro secondi.

| Finale | Morti | Cosa cambia |
|---|---:|---|
| Pacifist | 0 | Chi hai salvato all’ingresso apre il varco. Alma ti prende le mani. I guanti restano bianchi. |
| Neutral | 1–14 | Le persone dietro le grate e i richiami seguono le scelte. Il sangue copre solo parte dei guanti. |
| Genocide | 15 | Le mani arrivano alla bocca, la mandibola si chiude. Le tue dita sono rosse fino ai polsi. |

**7A e 7B** sono due casi di controllo di Neutral nella prima formazione. In entrambi muoiono sette persone. In 7A Alma sopravvive e Siro muore. In 7B Alma muore e Siro sopravvive. Anche a parità di conteggio cambiano presenze, sguardo e ricordo finale.

[kinematics.ts](../src/art/kinematics.ts) risolve due segmenti con un piano di flessione e mantiene la lunghezza di braccio e avambraccio. Il passo alterna una fase portante e una fase di recupero. Le figure secondarie sono costruite in proiezione ortografica e le ombre dei superstiti sono disegnate nella stessa scena. La verifica numerica delle lunghezze va affiancata all’ispezione dei contatti nei fotogrammi.

## Prove della 2.0

Con Node 24 e Chrome, dopo `npm ci --ignore-scripts`, dalla radice del progetto si possono ripetere le prove seguenti.

```sh
npm test
npm run build
node tools/qa.mjs chrome ui
node tools/qa.mjs chrome menu
QA_REALTIME=1 node tools/qa.mjs chrome all
QA_CUTS=1 QA_REALTIME=1 node tools/qa.mjs chrome Neutral
node tools/neutral-qa.mjs 7A 7B
```

I [test delle storie](../tests/story.ts) controllano cento identità e duecento conseguenze e attraversano le 32.768 sequenze di scelte su due formazioni. I [test degli eventi](../tests/events.test.ts) verificano soglie, raccordi e guanti. Le [prove della memoria](../tests/director.test.ts) coprono anche migrazione e ripresa. Questi controlli verificano la logica. L’ispezione della resa dei modelli, delle transizioni e dei contatti richiede prove visive nel motore.

La prova `chrome all` percorre tre campagne con 45 decisioni complessive e gesti simulati. La variante `QA_CUTS=1` aggiunge sospensioni durante introduzione, reazione, epilogo e ritorno. Il confronto 7A/7B usa il percorso senza Web Audio. Il [workflow Pages](../.github/workflows/pages.yml) usa rendering software e include le tre corse su Linux e i controlli di interfaccia e menu anche su Windows Server. Le prove con input sintetici non misurano il comportamento di una webcam fisica.

Con `?diagnosi` sulla copia locale si possono leggere cadenza del gioco, fotogrammi video, frequenza di inferenza e tempo fino all’invio del disegno. La confidenza esposta riguarda il lato della mano. Le prestazioni su una GPU reale o su un telefono vanno misurate sul relativo dispositivo.

Gli output locali in test-results sono esclusi da Git e da Pages. I tempi tra frame e le latenze software si riferiscono al computer di prova. Per misurare la latenza fino alla luce emessa dal display o al suono fisico occorre attrezzatura esterna.

### Ripetere i controlli 2.0

- `node tools/portraits-qa.mjs` produce localmente venti tavole. Ogni riga mostra una posa di controllo laterale, il salvataggio e la morte nella scena reale. L’istante scelto può mostrare il corpo già in movimento. Resta necessario controllare i raccordi.
- Dopo la build, `node tools/campaign-qa.mjs <cartella-foto> chrome Genocide` esegue quindici scelte e il replay con il rilevatore reale e una sorgente di prova. Sono disponibili anche Pacifist, 7A, 7B, 8A e 8B. `QA_BASE` può indicare il sito pubblicato. `QA_VERSION` controlla la firma del nome del modulo principale, la parte tra `index-` e `.js`.
- `QA_VERSION=<firma> node tools/soak-qa.mjs <cartella-foto> chrome` usa il server locale e la diagnostica. Attende almeno trenta minuti, esegue quattro campagne e dieci riavvii con verifica della cache. Lascia invariata la cartella dist durante la prova. Il registro locale contiene tempi e conteggi. Gli unici fotogrammi salvati sono immagini del gioco.
- Entrambe le prove con MediaPipe usano soltanto le foto di test riconosciute da `tools/vision-fixtures.mjs`. Queste foto restano fuori dal repository. La prova della videocamera fisica si esegue separatamente.

## Archivio di produzione 1.x

I riferimenti che seguono descrivono le prove storiche a quattordici decisioni. Per riprodurle occorre la versione corrispondente del progetto. In particolare `tools/nightmare.mjs`, `tools/acting-qa.mjs`, `tools/vision-journey.mjs` e `tools/endurance.mjs` sono nati per la vecchia formazione. Per la copertura attuale valgono le prove della 2.0 sopra.

Con `node tools/art-probe.mjs --bench --costs` si misurano il ritmo del rendering e il costo delle singole operazioni.
La prima parte campiona gli intervalli del browser durante il disegno della fase con più triangoli. La seconda ripete la quattordicesima sezione del tunnel a parità di gesti. Per ogni configurazione sono misurati 24 gruppi da 8 fotogrammi, alternando l’ordine dei confronti dopo il riscaldamento. La lettura di un pixel attende che la GPU abbia terminato i comandi precedenti. Il valore per immagine include questo costo. I confronti escludono una funzione alla volta, quindi le differenze non si sommano. Il tempo del processo GPU non è la percentuale di utilizzo del chip.

`node tools/pacing.mjs` riproduce una cadenza simulata di 40 Hz per verificare la riduzione di risoluzione e la selezione di 30 immagini al secondo, poi ripristina i 60 Hz. `QA_CUTS=1 QA_REALTIME=1 node tools/qa.mjs chrome Neutral` verifica la rotazione in verticale durante l’introduzione, la decima reazione, il secondo gruppo di ricordi e il ritorno. Controlla che l’orologio audio si fermi e riprenda senza modificare lo storico. Il test seleziona gli effetti ridotti e la grafica leggera.

`node tools/endurance-report.mjs` aggrega il registro più recente. Per un’altra sessione passa il percorso della cartella come argomento. Una sessione interrotta rimane tale anche se ha già attraversato tutti i finali. Il profilo separa il tempo della funzione del worker, il ritorno dell’inferenza e il successivo invio del disegno. Le misure iniziano alla disponibilità di un fotogramma video nel browser. Il profilo è locale.

Con `QA_LIGHT=1 QA_REALTIME=1 node tools/qa.mjs webkit Neutral` si misura l'epilogo leggero senza rotazione durante la scena. A 30 Hz il nome viene evidenziato sul fotogramma più vicino all’attacco previsto. Il campionamento ammette 1,5 ms di tolleranza per i timestamp con precisione ridotta. Il gesto non usa tale tolleranza. Per tenere separate le immagini di più prove si può assegnare a `QA_OUTPUT` un nome di cartella composto da lettere, numeri e trattini.

Per montare una copia di ispezione senza interfaccia usa `node tools/nightmare.mjs film --film`. Il video muto presenta il cancello, la prima sutura, un salvataggio, una morte, i tre finali e la preparazione del replay. Il montaggio riunisce storie incompatibili fra loro per poter confrontare le tre regie. Le [istruzioni audio](sound.md) consentono di ricreare la colonna sonora di ispezione.
