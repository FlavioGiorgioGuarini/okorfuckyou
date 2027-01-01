# Regia e distribuzione

## Cue

L'animazione iniziale dura 14 secondi. [Lo script](../tools/score/suture.js) crea un'automazione con quattordici picchi non equidistanti in [ossia score](https://ossia.io/score/download.html) 3.9.1 per Apple Silicon. Il convertitore legge i segmenti salvati e passa gli istanti a [cues.cpp](../tools/score/cues.cpp). Usa i valori tipizzati di [libossia 2.1.0](https://github.com/ossia/libossia/releases/tag/v2.1.0) per produrre una rappresentazione JSON di indirizzi, tipi e valori OSC. Non occorre un server OSC in rete.

Il canale `/volto/ago` pilota ago, suono e contatore. Il canale `/musica/bpm` alimenta il clock insieme ai marker da 16 beat. Per rigenerare i dati, usa una cartella nuova e il percorso della directory ossia-cpp-mac del pacchetto ufficiale. Confronta il file cues.json prodotto con [la versione nel gioco](../src/cues.json).

```sh
python3 tools/score/run.py "$SESSIONE" "$SDK"
```

## Postproduzione

Il frammento GLSL [print.glsl](../src/print.glsl) comprime i grigi e separa il pigmento del sangue. Il test [cables.mjs](../tools/cables.mjs) lo monta in un CGL.Shader e ne controlla compilazione e link con il motore CGL di [cables standalone](https://cables.gl/standalone) 0.12.1. L'argomento è una directory privata con `cables.js` da `dist/ui/js/` e `cgl.js` da `dist/public/js/libs_core/` dell'app installata. Il sito riutilizza solo lo shader originale.

## Verifiche e rilascio

```sh
node tools/qa.mjs chrome ui
node tools/qa.mjs chrome all
node tools/qa.mjs webkit ui
```

Il test UI controlla dodici formati, comprese le altezze ridotte a 260 e 280 px dalle barre mobili, la rotazione e il permesso negato. Il percorso `all` sostituisce webcam e risposte del worker nel solo browser di prova, percorre i tre finali e verifica la persistenza. In locale puoi usare `QA_REALTIME=1` per mantenere la durata dei risultati, come nel controllo richiesto dal workflow su Ubuntu. Verifica anche che un consenso tardivo spenga il flusso scaduto, che la disconnessione a metà voto preservi la domanda corrente e il conteggio e che alla fine si chiudano webcam e worker. I test su immagini pubbliche usano il worker reale e conservano le durate di gioco. Le foto restano fuori dal repository.

Sui runner GitHub, `QA_SOFTWARE=1` seleziona SwiftShader e avvia le campagne in modalità Leggera a 667 × 375 pixel CSS con rapporto di pixel 0,5, mantenendo le prove di rotazione e ridimensionamento. Questo profilo su CPU controlla gli esiti, le interruzioni e i richiami. Il controllo dei dodici formati resta indipendente. L’unico timeout abbreviato riguarda il primo permesso volutamente tardivo. Dopo la perdita di WebGL il test richiede che entrambe le mani tornino visibili e che il gesto mantenuto resti bloccato per oltre 700 ms. Le soglie del gioco non cambiano. Per riprodurre le tre campagne con questo profilo usa `QA_SOFTWARE=1 QA_REALTIME=1 node tools/qa.mjs chrome all`.

Per una nuova versione aggiorna il numero in package.json e il lockfile. Conserva gli asset pubblici preesistenti. Usa percorsi diversi per i nuovi modelli, campioni, shader compilati o altri file permanenti. Dopo le prove su dist, `node tools/release.mjs --freeze` scrive un elenco SHA-256 per quella versione, senza sovrascrivere i precedenti.

Le Actions su main ricostruiscono con il lockfile, eseguono i test e confrontano la build Linux con quella approvata. Il controllo interrompe il rilascio se è mutato un file permanente. I bundle col nome derivato dal contenuto delle precedenti versioni sono recuperati dal sito e confrontati con le impronte approvate prima di aggiungerli al nuovo deploy. In caso di errore rimane la versione pubblicata. Solo la cartella dist viene distribuita da Pages.
