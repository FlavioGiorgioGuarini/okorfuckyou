# Regia dell’ospedale allagato

La partita attraversa quattordici reparti dello stesso edificio. I vani si ripetono ogni otto metri. In ogni reparto il pozzo di luce, l’altezza della volta, i passaggi sulle pareti e la quantità d’acqua cambiano insieme. Un braccio scorrevole porta l’oggetto della persona accanto al giocatore. La guida di servizio che lo sostiene corre all’esterno delle quattro rotaie delle catene.

## Oggetti e conseguenze

| Reparto e persona | Salvataggio | Morte |
| --- | --- | --- |
| Tornelli · Lea | Manovella indietro di un dente | Cricchetto in tre tempi, chiave e goccia producono due onde distinte |
| Condotta · Dario | Livello in discesa, il quadrante scarica pressione | La piena piega le stecche del filtro verso il giocatore |
| Ascensore · Nora | Frenata della cabina e slittamento della barella | Il cavo si libera, la cabina cade e l’ombra delle pale rallenta |
| Corsia · Ivo | Quattordici croci sul vetro | Due pinze scattano sfalsate, il sangue risale i tubi |
| Caldaia · Ada | Il vapore si ritira, il volantino resta in ombra | Una striscia di condensa scende sulla lastra |
| Ghiacciaia · Rami | Il plico si piega, la brina si apre dal centro | I frammenti precipitano dal bordo gelato |
| Archivio · Elia | Il foglio sfugge al timbro | La pressa imprime il sangue, sei registri vibrano in ritardo |
| Cappella · Mina | Si fermano le canne una alla volta | Cede la canna più alta, il sangue segue la vibrazione |
| Sala operatoria · Vera | L’ago smette di oscillare | Sangue nella cruna e ombra fissa sul vassoio |
| Cavi · Teo | Un fiammifero rivela due guanti nel vetro del relè aperto | Il relè chiude il circuito, le lampade riprendono corrente |
| Pompe · Lia | Il riflesso del mento anticipa la risalita | Il vortice trascina il cartellino al centro della pozza |
| Obitorio · Bruno | Il nome viene avanti sul cassetto | La lamiera si richiude e la guida resta macchiata |
| Gabbia · Siro | Una mano passa fra le sbarre | Due pressioni piegano il ferro e lasciano sangue |
| Gola · Alma | Gli anelli del condotto si aprono al respiro | Due deglutizioni successive, la seconda più piccola |

La regia legge il verdetto dal registro della corsa. La posizione della persona in `torn` stabilisce la morte e il sincronismo viene da `reactionTiming`. I quattordici alloggiamenti sulle due ringhiere riproducono il registro esatto. Un alloggiamento vuoto resta scuro, la targhetta di chi supera la soglia è bianca, il sangue identifica chi muore. La ripetizione del corridoio conserva l’ordine dei nomi.

Durante il finale Neutral le prime due onde nella pozza precedono l’impatto di 1,72 e 0,98 secondi. Il terzo colpo parte dal centro. Dal secondo 6 al 12 dell’epilogo rientra l’oggetto dell’ultima vittima. Da 18,75 secondi il nome appare specchiato sulla superficie. Le onde sono calcolate sulle coordinate del pavimento. Le lettere seguono lo stesso piano quando il tunnel si restringe.

## Guida continua

`Corridor.draw` aggiorna `rail` una sola volta prima della posa delle catene. La velocità segue un raccordo esponenziale integrato in forma chiusa, con costante di tempo di 183 ms. La distanza conserva il segno e supera la lunghezza di una campata. Soltanto la posizione dei moduli visivi usa il resto modulo otto. Una pausa con intervallo nullo conserva distanza e velocità senza aggiungere attraversamenti.

Ogni quattro metri un sostegno collega la faccia esterna della guida alla volta o al pavimento. La scarpa è larga 0,496 m su una sede larga 0,54 m. Le sedi superiori sono a quota 3,511 m, le inferiori a −2,391 m. Durante la compressione cambia la lunghezza del montante. La piastra esterna segue anche le falde inclinate. Nei tratti di Gabbia che fiancheggiano il montante alto i traversi finiscono prima della sua sede.

## Verifiche locali

```sh
QA_PLACES_LOG=1 node --import tsx --test tests/places.test.ts
node tests/places-inspect.mjs before
node tests/places-inspect.mjs after
node tests/places-inspect.mjs lift
node tests/places-inspect.mjs plate
```

Per `before` serve una copia locale di `v1.1.1` con le dipendenze disponibili. Il file privato `test-results/120/reference.path` contiene il percorso della copia. Lo strumento confronta i file del motore con il tag prima di aprire la scena. I comandi video richiedono Chrome, FFmpeg e FFprobe. Il browser usa la porta locale 4478, un profilo temporaneo e una scena controllata con i moduli del gioco. Non attiva webcam o microfono.

La prova Ascensore parte da distanza e impulso musicale nulli, con la seconda campata traslata di −8 m. Il punto (−5,10, −2,52, −12) nella 1.1.1 ricade nel cavo e dentro la piastra per almeno 0,14 m. La prova inverte la matrice della piastra e controlla i vertici del cavo in spazio mondo. Il nuovo cavo passa a −10,14 m in X. Il giocatore e le viste `side-fixed` e `top-fixed` usano le stesse pose nelle due versioni. Le due viste supplementari `side` e `top` seguono il centro della rispettiva piastra.

Il rapporto `test-results/120/rail-clearance.json` salva la posa più vicina per reparto, carrello e tipo di coppia. I margini delle pareti sono limiti inferiori conservativi sul volume spazzato lungo tutta la guida. Quelli degli strumenti sono campionati a 60 Hz. Per gli appoggi è indicata la tolleranza residua rispetto al limite di 0,000002 m. Il test indipendente delle maglie usa la mesh animata e verifica ciascuna sagoma rispetto al volume riservato e ai montanti.

I filmati `rail-lift/passaggio.mp4` e `rail-plate/passaggio.mp4` sotto la stessa cartella affiancano il giocatore e due camere diagnostiche. Il tratteggio delinea la piastra. Le linee uniscono i centri delle ruote e i cerchi indicano i contatti teorici, confrontati con le superfici misurate delle guide. Il primo passaggio usa un fotogramma ogni quattro. Il secondo mostra tutte le pose a un quarto della velocità. Il motore avanza di 1/120 s per posa. La frequenza del file è 30 fps. Sono viste tecniche mute. La misura delle prestazioni e le registrazioni del mix di gioco vanno valutate separatamente.

I rapporti e le riprese rimangono in `test-results`, esclusi dal sito. Il banco di prova risiede in `tests` e non ha un punto di ingresso nella partita.
## Risultati del banco locale

La sessione del 1º gennaio 2027 ha usato il renderer WebGL del progetto in Chrome su macOS con tempo e verdetti controllati. Il banco ha registrato le posizioni di prova senza videocamera. Queste misure riguardano il motore e le geometrie della scena.

| Controllo | Risultato osservato |
| --- | --- |
| 16.384 registri di verdetti | Identità dell’ultima vittima conservata quando il finale è Neutral |
| 28 interpretazioni degli oggetti a 60 Hz | 28 sequenze geometriche distinte |
| Cartellino di Lia | Il bordo inferiore rimane immerso durante il rientro del braccio. La posa resta identica in pausa anche con effetti ridotti |
| Pareti verso le quattro corsie | Margine minimo 0,05896 m in Condotta |
| Oggetti animati verso le corsie | Margine minimo 0,03718 m in Obitorio |
| 33.936 appoggi su sezioni variabili | Errore massimo alle superfici di contatto inferiore a 0,00000043 m |
| Ferramenta delle guide verso i sostegni | Margine conservativo 0,009 m |
| 1.487 pose con maglie e occhielli | Margine minimo 0,33447 m verso i sostegni in Obitorio |
| Ascensore | 208 pose, due attraversamenti dei giunti a 0,733 e 0,867 s |
| S12 | 308 pose, bullone a 0,650 s, arresto a 1,125 s, rotazione di 18,048° |
| Quattro ruote del carrello inquadrato | Distanza massima fra il raggio nominale e il piano misurato inferiore a 0,000000018 m |

I controlli esaminano i vertici disegnati e i volumi riservati in coordinate del mondo. La distanza dalla superficie di rotolamento usa il raggio nominale della ruota, quindi resta distinta dall’approssimazione poligonale del suo bordo. Le firme numeriche delle 28 pose misurano il cambiamento della geometria e del pigmento. La leggibilità di ogni gesto richiede anche il confronto visivo delle scene.
