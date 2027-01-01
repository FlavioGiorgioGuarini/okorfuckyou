# Maschera, tunnel e guanti

Il volto, i guanti, le architetture e i materiali sono originali per questo gioco. Dalla 1.1.0 sono in uso i tre livelli di dettaglio di [volto](../public/art/v2/) e il rig di [Blender](../tools/face-build.py). Ogni fotogramma usa la cronologia della partita e l’orologio audiovisivo. La [regia](nightmare.md) descrive i nuovi materiali, la cinepresa e i contatti.

## Versione 1.0 mantenuta per le sessioni aperte
 [Lo script di modellazione](../tools/art-mask.py) costruisce la testa in Blender. Il file [maschera.glb](../public/art/maschera.glb) contiene anche una deformazione animata di sei secondi, attivata da Three.js. La scena genera sul momento gli occhi, le ferite, i denti, il filo, l'ago e le superfici a grana grossa. Nessuna fotografia viene usata per il volto o i guanti.

Il primo GLB, esportato con Blender 5.3.1, misura 163.604 byte. Il suo SHA-256 è `c2c078a677c61997da3ed4bd432286da1c27c7a71ea1746bdf967e409a26bfed`. Per una nuova versione del modello, esportarlo con un nome nuovo e conservare il precedente per le sessioni attive. Il comando seguente rigenera il modello nella copia di sviluppo.

```sh
blender --background --factory-startup --threads 2 --python-exit-code 1 --python tools/art-mask.py
```

## Regia

Ogni luogo possiede un modulo di otto metri ripetuto quattro volte, con architettura diversa per ciascuna delle quattordici domande. La cassa comprime la sezione del corridoio, i bassi deformano le labbra e il cranio, le alte frequenze agitano la cenere. La modalità a movimento ridotto attenua gli spostamenti.

L'ago lavora da sinistra a destra. Ogni persona è legata a un [punto preciso](../src/art/verdict.ts), con i primi strappi al centro. La crudeltà cumulata incide sulla curvatura del sorriso. Il salvataggio restringe la bocca e ne abbassa gli angoli. Nel finale i punti si illuminano nell'ordine degli incontri.

I 21 riferimenti di ciascuna mano muovono dita, palmo e polso. Le macchie seguono la superficie articolata. La soglia dello shader compensa la distribuzione irregolare del pigmento affinché il rosso cresca a ogni morte. La porzione realmente visibile cambia quando si piegano le dita o le si sovrappone.

## I quattro tempi dei finali

Ogni finale dura 24 secondi dall'attacco del brano. Il [movimento della scena](../src/art/cinema.ts) segue le quattro pagine di ricordi. Il nome evidenziato, il richiamo del punto e il suono della persona seguono lo stesso ordine. Il dettaglio delle [figure animate](../src/art/aftermath.ts) cambia con l'esito.

- In *La sutura* Lea agisce sul tornello e Alma prende le mani del giocatore. I superstiti raggiungono l'uscita.
- In *La conta* i vivi e i morti tornano attorno alle sbarre. Il riflesso isola le zone insanguinate dei guanti. Le dita che si chiudono restringono la scena.
- In *La fame* le mani entrano nelle fauci. Dopo il morso, il giocatore osserva un nuovo corridore dagli occhi della creatura.

Durante le prese la regia guida i polsi e conserva parte del movimento rilevato delle dita. Il controllo libero torna alla schermata di replay.

## Verifiche locali

```sh
node --import tsx --test tests/art.ts
node tools/art-probe.mjs --bench
```

Il primo comando attraversa 16.384 percorsi e verifica 229.376 transizioni. Controlla che ogni scelta modifichi davvero l'espressione, che una morte strappi il punto corrispondente e che la conta selezioni la soglia effettiva dei guanti.

Il secondo comando avvia Vite sull'interfaccia locale e Chrome tramite Playwright. Salva 23 immagini della scena in una cartella temporanea. Legge il livello grafico dei soli guanti per entrambi i lati in quattro pose sintetiche e a tutti i 15 conteggi. La prova del 31 dicembre 2026 ha misurato una copertura strettamente crescente, dallo 0% al 100%, sempre parziale da una a tredici morti. A riposo, a sette morti, il rosso copriva il 49,1% e il 51,0% delle due sagome.

Con `--bench` il test misura la scena isolata dal tracciamento, dalla musica e dall'interfaccia. Chrome headless su Mac con accelerazione ANGLE Metal Apple M5 ha inviato sette chiamate di disegno per fotogramma in tutte le fasi. La scena campionata con più triangoli era l'archivio, con 28.864 triangoli e 690 particelle. Dopo il riscaldamento, 90 intervalli di animazione per risoluzione hanno dato questi risultati.

| Risoluzione interna | Fotogrammi al secondo | 95º percentile del tempo tra fotogrammi |
| --- | ---: | ---: |
| 1100 × 620 | 60,0 | 16,8 ms |
| 550 × 310 | 60,0 | 16,7 ms |

La prova usa pose simulate e misura il ritmo dei callback del browser. La velocità di una partita con webcam e le prestazioni su dispositivi mobili richiedono misure separate.

## Confronto con Nightmare Edition

I dati della sezione precedente riguardano il volto della serie 1.0. Con il nuovo [rig facciale](face.md) il campione più denso durante le scelte ha 57.700 triangoli, 17 chiamate e 690 particelle. Si contano anche i passaggi delle ombre. La verifica del colore dei guanti nelle quattro pose ha dato la stessa progressione da 0 a 14 morti. Per confrontare i costi in isolamento vedi [le istruzioni di misura](nightmare.md).

Negli epiloghi, il disegno dei guanti risolve le lunghezze delle falangi dopo la fusione con il gesto del giocatore. La regia mantiene Lea e la leva dietro il polso. Il passo degli altri superstiti e del corridore in senso inverso è riferito alle coordinate di proiezione. Nei 94.560 campioni del test delle traiettorie, 52.956 sono in appoggio. La prova verifica il contatto fra piede e ombra e l'immobilità del punto portante nelle finestre di sostegno.
