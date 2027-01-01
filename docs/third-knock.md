# Il terzo colpo · Nightmare Edition 1.2.0

## Cosa determina il contatto

Il sito inizia con una chiave sotto vetro. Il secondo colpo fa avvicinare il carrello. La bocca cede soltanto nel corso della partita. La webcam si attiva con **ENTRA** e la calibrazione richiede le due mani. Le pose di stallo al titolo e durante la lettura rimangono incompiute. L’accessibilità conserva tutte le conseguenze nella storia.

La sequenza in `src/events.ts` usa uno storico immutabile ricostruito a ogni risposta accettata. Ogni decisione occupa prima una finestra di 3,5 secondi. Il salvataggio interrompe il respiro della creatura e produce un disturbo nella zona del viso associata alla persona. La morte lascia una lesione e un suono. La scelta successiva resta bloccata fino alla riapertura delle mani.

| Quando | Contatto | Conseguenza |
| --- | --- | --- |
| Terza morte | Morso | Cede un frammento di smalto |
| Sesta morte | Occhio | La testa preme contro la griglia |
| Nona morte | Caduta | Il traverso vibra, cade la polvere |
| Dodicesima morte | Piastra | Il perno superiore destro porta il carico fino al ritorno |
| Pacifist | I palmi di Alma | Il vetro si appanna |
| Neutral | Il doppio | La superficie si apre ai polsi |
| Genocide | Dietro i denti | La camera si rovescia dentro la bocca |

Il primo fotogramma dei 24 secondi di epilogo mostra ancora il contatto. Il titolo appare soltanto dopo. Se la decisione di Alma causa anche uno scatto di soglia, la sequenza inserisce una breve quiete fra i due. I tempi dipendono dalla corsa e dalle persone nel registro. Riprendere un evento mantiene la chiave e il punto di lettura. Il codice non rigioca un suono perduto durante la sospensione. Quando WebGL si ripristina, un disegno con tempo fermo e una barriera sulla GPU precedono la riapertura del suono e dei comandi. Durante la calibrazione si disegna anche il riflesso della pozza in un solo pixel fuori campo. La stessa preparazione si ripete al ripristino in gioco. Se la grafica perde tempo mentre il contesto audio sta avanzando, il contatto già prenotato resta sul tempo della registrazione.

## Ingombri e tolleranze

In questa scena un’unità equivale a un metro. Le specifiche degli appoggi e dei passaggi riservati sono nelle [note dei reparti](places.md). La distanza continua sulle rotaie determina la posizione degli otto assi, i passaggi sui giunti e il verso di rotazione. Il resto della divisione per otto metri serve al riciclo dei moduli. Il movimento di camera non entra nel calcolo della velocità.

* Ogni sede di rotolamento tocca la pista lucida con raggio 0,202 m. Le due facce esterne trattengono la ruota. Fra flangia e profilo rimangono 0,007 m. Sono contatti di montaggio la battuta delle staffe contro il profilo, il perno nella boccola, la testa della vite contro la piastra e l’arresto della piastra sul fermo.
* Le sedici ruote sono istanze rigide. Il banco verifica le matrici entro 0,000001 m e la legge di rotolamento prima della conversione a virgola mobile singola entro 0,0000000001 m. La linea scura del giunto sta sul bordo della pista.
* Ogni catena ha sette anelli. Le sei corde del poligono di sospensione hanno passo 0,525 m. La ricerca dell’angolo usa ventiquattro bisezioni. Il collaudo ammette 0,000003 m sul passo e 0,000005 m sull’ultimo centro. I tondini sono rappresentati con segmenti e raggio 0,048825 m. I fori rimangono vuoti. Le capsule tra anelli, snodi e perni devono restare separate. La posizione del volto viene vincolata alle quattro sfere di portata prima del disegno. La pulsazione ha un limite progressivo, indipendente dal contatto.
* La prova usa stati intermedi fino a 240 Hz intorno agli assalti, alterna fotogrammi regolari e intervalli fino a 200 ms e verifica anche la pelle deformata. Il controllo della pelle confronta i vertici degli anelli con due profili laterali campionati a 156 celle per unità. È una misura per campioni. La corsia libera e la proiezione della posa prevengono l’invasione degli ostacoli fissi. Non c’è una dimostrazione di assenza di intersezioni fra tutti i triangoli in ogni istante possibile.

### Piastra e passaggio sul giunto

Il montante della piastra superiore destra parte dal fianco del telaio a 372 mm dal centro. Lo spessore di 38 mm lo porta all’asse della cerniera. Il ponte misura esattamente `450 × sin(0,315)` mm. Il cantonale della piastra raggiunge l’arresto dopo una rotazione di 0,315 radianti, senza oltrepassarlo. Per i quattro accoppiamenti fra telaio, montante, ponte, sostegno e arresto la tolleranza della misura sulle matrici delle istanze è di 2 micrometri sulla normale. La prova richiede anche un’area di contatto, con estensione maggiore di 10 mm in entrambe le altre direzioni.

Nell’apertura l’evento di attraversamento emesso da ciascun asse alimenta insieme il suono e il moto. Il bullone vibra per 220 ms. L’occhiello recupera 12 mm di gioco con 13 ms di ritardo e torna in sede entro 260 ms. Le maglie sono risolte dopo questa variazione. Effetti ridotti conserva il passaggio sul giunto e toglie la vibrazione. Se il caricamento tarda, l’inquadratura della chiave si ferma a 1,34 s, prima del primo giunto. Il primo disegno dei modelli azzera il tempo trascorso da integrare. ENTRA rimane accessibile.

Nel finale Neutral il restringimento passa in 400 ms alla posa richiesta dalle mani o a quella automatica. Il passaggio conserva l’ampiezza istantanea in caso di cambio di gesto o perdita del segnale. La pausa congela la posa. Il replay la azzera.

### Spazio tra le pose

La prova `rail-sweep.ts` esamina gli intervalli dei sette assalti, sia normali sia ridotti. Per ogni istante ricostruisce le 28 maglie e i 20 tratti dei perni dalle matrici delle istanze. Se in 1/240 di secondo un centro si sposta di oltre 12 mm o la rotazione può far percorrere oltre 12 mm al profilo, il test calcola un’altra posa del meccanismo a metà intervallo. La distanza percorsa sulla guida avanza una sola volta.

Fra pose così ravvicinate, la prova considera la traslazione lineare dei centri e la rotazione sferica delle basi. Dal margine a metà intervallo sottrae il massimo avvicinamento delle capsule, stimato con la traslazione relativa, il raggio dei profili moltiplicato per l’angolo, l’eventuale cambio di lunghezza dei perni e 5 micrometri di tolleranza. Suddivide gli intervalli incerti. Il registro conserva l’intervallo peggiore per carrello e famiglia di contatto. Il limite vale per i tratti interpolati delle traiettorie controllate. In gioco la posa è calcolata direttamente con i vincoli a ogni disegno.

Con l’opzione `--entry` il banco percorre anche i primi cinque secondi di apertura in avanti a 480 Hz. Verifica gli otto passaggi sui giunti e i profili dei tondini e dei perni anche durante il recupero del gioco. Il tempo del caricamento a scena ferma si verifica separatamente con il ritardo artificiale di 3,5 s in Chrome.

## Ripetere i controlli in locale

Servono le dipendenze del progetto, Chrome, Playwright e FFmpeg per le clip. I comandi scrivono prove locali in `test-results`. Le riprese usano la superficie WebGL e il bus audio del gioco, con ingressi di controllo simulati. I file grezzi WebM rimangono disponibili. Le copie MP4 ritagliano soltanto inizio e fine. La misura di sincronia confronta il tempo Web Audio del transiente col primo disegno del contatto, senza misurare la latenza del monitor o degli altoparlanti.

```sh
mkdir -p test-results/120
QA_PLACES_LOG=1 npm test
npm run build
RAIL_SWEEP=1 node --import tsx tools/rail-scan.ts
RAIL_SWEEP=1 node --import tsx tools/rail-contact.ts 120
node --import tsx tools/rail-sweep.ts
node --import tsx tools/rail-sweep.ts --entry
RAIL_SWEEP=1 node --import tsx tools/skin-clearance.ts 60
RAIL_STRESS=1 RAIL_MOBILE=1 node --import tsx tools/rail-contact.ts 120
node tools/contact-sheets.mjs angles angles
node tools/entry-qa.mjs prima
node tools/entry-qa.mjs dopo
node tools/recovery-qa.mjs
node tools/recovery-qa.mjs --s3=contatto
node tools/recovery-qa.mjs --s3=uscita
node tools/film.mjs Apertura
node tools/film.mjs Condotta
node tools/neutral-qa.mjs
node tools/film.mjs Genocide
node tools/film.mjs Neutral
node tools/film.mjs Pacifist
node tools/cinema-report.mjs --clips
QA_REALTIME=1 node tools/qa.mjs chrome all
```

Per le prove musicali e le licenze consultare [il mix](sound.md) e [le fonti dei campioni](audio-credits.md). Le registrazioni di Alesia-Davina sono incorporate nel gioco finito. I relativi effetti sono riservati a questa produzione e non sono offerti come libreria o per il riuso. Le prese originali restano fuori dal progetto distribuito.
