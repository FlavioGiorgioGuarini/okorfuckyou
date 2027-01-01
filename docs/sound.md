# Il suono del tunnel

Per la versione corrente leggi [registrazioni, carrelli e contatti della 1.2.0](#registrazioni-carrelli-e-contatti-della-120) e i [crediti delle 62 sorgenti](audio-credits.md). Le sezioni 1.1.0 e 1.1.1 documentano il comportamento delle versioni precedenti.

La musica è costruita su 19 partiture originali di 16 battute in 4/4. Il menu apre con una pulsazione dimezzata, l'intro fa rispondere le punte metalliche dell'ago a un oscillatore disarmonico. La corsa accelera da 130 a 170 BPM. Nei finali, *Pietà inversa* lascia respirare gli accordi sospesi, *Debito residuo* alterna vuoti a sincopi e *Pelle nuova* arriva a 174 BPM con un ostinato abrasivo.

[Partiture](../tools/sound/score.py) e [renderer](../tools/sound/render.py) definiscono per ogni brano discesa in frequenza e saturazione della cassa, riflessioni e accenti del sub, swing, percussioni, altezze, forme d'onda, accordi e successione delle sezioni. Le code di ambiente e delay rientrano all'inizio del loop. I FLAC mono a 32 kHz e 16 bit risiedono in `public/sound/v1/`. Il gioco li carica dallo stesso dominio. Le versioni future devono preservare i file dei percorsi ancora in uso.

## Sorgenti e produzione

- Otto campioni di batteria di Fugue State Audio dal [pacchetto Stargate](https://github.com/stargatedaw/stargate-sample-pack/tree/dbfd6ec52d4ed53b60bdbea5fc6adf295127c027/stargate-sample-pack/fugue-state-audio/drums), con [licenza CC0 1.0 del pacchetto](https://github.com/stargatedaw/stargate-sample-pack/blob/dbfd6ec52d4ed53b60bdbea5fc6adf295127c027/LICENSE). Per ciascun WAV è stata verificata la corrispondenza con l'oggetto Git. L'elenco completo con nomi e SHA-256 è in [sources.json](../tools/sound/sources.json).
- Sul Mac di produzione è stata installata la [release 2.5.1 di Infinite](https://github.com/n1m21n/Infinite/releases/tag/v2.5.1). Il rendering offline usa l'[oscillatore nativo di Infinite](https://github.com/n1m21n/Infinite/blob/79f095d09019e8675baedb2ef5440b884115df53/src/audio/dsp/BlepOscillator.h), pubblicato sotto [licenza MIT](https://github.com/n1m21n/Infinite/blob/79f095d09019e8675baedb2ef5440b884115df53/LICENSE), tramite [instrument.cpp](../tools/sound/instrument.cpp). Ogni voce combina due oscillatori con scostamento, modulazione e sincronizzazione selettiva. L'interfaccia desktop non interviene nel render. Il sito distribuisce i master e lascia all'esterno il codice e i binari di Infinite.
- Per riprodurre la sessione usa una cartella privata `BUNDLE` contenente `Infinite/src/audio/dsp/BlepOscillator.h` con la licenza a fianco del sorgente e gli otto file di `sources.json` direttamente sotto `stargate/`. Su macOS servono clang++, Python, NumPy, SoundFile e FFmpeg. Il comando di render riscrive i master e il manifesto. Eseguilo in una copia di lavoro pulita, confronta i risultati e conserva la versione già distribuita.

```sh
clang++ -O2 -std=c++17 -dynamiclib -I"$BUNDLE/Infinite/src" tools/sound/instrument.cpp -o "$BUNDLE/instrument.dylib"
python3 -B tools/sound/render.py "$BUNDLE"
python3 -B tools/sound/measure.py
node --import tsx --test tests/sound*.ts
node tools/sound/check-browser.mjs
```

## Esecuzione e controlli

Il [motore Web Audio](../src/audio.ts) segue BPM e quattro marker esportati da ossia in [cues.json](../src/cues.json). I colpi includono swing e variazioni di ogni battuta. Il battito comprime il tunnel, lo spettro basso controlla il volto e la banda da 4,4 a 11,5 kHz muove la cenere. La traccia successiva viene precaricata. Quando è decodificata, il passaggio avviene al primo inizio di battuta disponibile con un breve incrocio dei livelli. L'audio si sospende insieme al gioco. L'avvio automatico dipende dal browser.

In caso di errore di rete transitorio il brano richiesto ha due tentativi aggiuntivi, dopo 0,8 e 2,2 secondi. Una richiesta ferma per 12 secondi viene interrotta. Il timer si rinnova quando arrivano dati. Finché il nuovo master non è pronto resta in loop il precedente. Una nuova scelta annulla il passaggio superato. I test di recupero includono pausa, chiusura, risposte lente, interruzione e cambio di scena. Su entrambi i browser un errore simulato HTTP 503 al precaricamento e al primo avvio dell’intro è stato recuperato automaticamente.

Le 14 firme sonore sono [sintetizzate nel browser](../src/sound/foley.ts), dal mazzo di chiavi di Lea alla voce rovesciata di Alma. Dopo ogni morte si sente subito il suo oggetto. Durante la corsa le persone scomparse tornano a rotazione, con un nuovo richiamo ogni due beat.

Nel finale la rotazione si spegne e ciascuna delle 14 scelte ha un richiamo associato al suo nome. Per chi è sopravvissuto si sente il suono del salvataggio, per chi è morto torna l’oggetto personale. Le quattro schede durano sei secondi ciascuna. Gli [attacchi](../src/sound/recall.ts) cadono sui sedicesimi del brano e distano almeno 1,45 secondi, così un’eco di 1,30 secondi termina prima della successiva. Nella schermata di replay resta la musica.

L’intro e il finale seguono l’inizio effettivo del brano, attendendo al massimo 1,8 secondi. Se il brano tarda, manca l’audio o il clock si arresta, la scena prosegue sul tempo grafico senza saltare indietro quando l’audio torna. I richiami già trascorsi vengono saltati. I test su Node simulano i tre esiti, i ritardi, la pausa, l’interruzione del clock e il replay.

Su macOS, WebKit 27.2 e Chrome 158 hanno decodificato i 19 master. Il test locale a uscita silenziata ha renderizzato ogni giuntura in OfflineAudioContext. La finestra meno intensa di 512 campioni intorno al loop ha RMS 0,01766. L'errore massimo di durata prima della compensazione è inferiore a 0,015 ms. Verificati anche passaggio menu/intro alla prima battuta, attività FFT, arresto del clock, ripresa e azzeramento dei 14 ricordi.

FFmpeg, filtro `ebur128=peak=true` sull'intera durata dei singoli master, misura da −16,9 a −15,8 LUFS integrati e picco massimo −2,9 dBTP. I valori precedono gli effetti e il compressore di gioco. Restano da verificare l'ascolto completo, la resa su altoparlanti fisici e i livelli di ogni combinazione durante una partita.

## Nightmare Edition 1.1.0

### Le 28 recitazioni

Le [partiture del volto e della voce](../src/reactions.ts) usano il verdetto `dead` e la proprietà `pair` della persona. Ogni coppia di file in `public/sound/v2/` contiene prima il salvataggio, poi la morte. I 19 FLAC musicali della versione precedente restano separati in `public/sound/v1/`. Il gioco precarica soltanto le due voci dell’incontro successivo. Se il caricamento è in ritardo, il [sintetizzatore locale di riserva](../src/sound/rescue.ts) segue gli stessi accenti con un timbro mono semplificato.

| Persona | Salvataggio | Morte |
| --- | --- | --- |
| Lea | Contrazione delle labbra, tosse trattenuta | Il primo sorriso sfugge e si ricompone |
| Dario | Palpebre abbassate e lamento represso | Un angolo della bocca precede l’altro |
| Nora | La mandibola trema sulla nota lunga | Le pupille restano dilatate oltre la risata |
| Ivo | Respiro interrotto da due sussulti | Gli zigomi si tendono con il doppio registro |
| Ada | Le sopracciglia si chiudono | I denti emergono gradualmente |
| Rami | Sguardo basso, poi ritorno alla camera | Scatto laterale prima della risata |
| Elia | La mandibola si torce contro il sigillo | Due attacchi soffocati, poi la voce si apre |
| Mina | Le palpebre vibrano sulla nota tenuta | Il sorriso resta disteso dopo l’ultima sillaba |
| Vera | Una lacrima precede il lamento | Contrazioni alternate ai due lati |
| Teo | Labbra serrate, poi cedimento | La mandibola cade e la lingua si solleva |
| Lia | Pianto silenzioso fino al lamento a 630 ms | La deformazione attraversa il viso |
| Bruno | La fronte guida il capo verso il basso | Avvicinamento e ritorno controllati |
| Siro | Inspirazioni irregolari | Euforia e tensione delle suture |
| Alma | Contrazione finale e cedimento | Bocca, lingua, pupille e ferite cambiano insieme |

Ivo, Elia, Teo, Siro e Alma sono gli incontri a due mani. Nei loro salvataggi lo spasmo asimmetrico si accompagna a due brevi impulsi di distorsione del volto, assenti con effetti ridotti. Le decisioni precedenti, le serie consecutive, la crudeltà, l’identità della persona e il numero di campagna modificano intensità, registro, fase del tremore e lato dominante. La recitazione non modifica le regole del verdetto.

### Trattamento sonoro

Il [generatore originale](../tools/sound/render-voices.ts) usa una glottide sintetica con aperture e chiusure diseguali, variazioni per ciclo, fiato turbolento e cinque formanti mobili. La lettura a 32 kHz del segnale calcolato a 48 kHz abbassa di circa 7,02 semitoni anche il tratto vocale. Gli incontri a due mani aggiungono un secondo registro più basso, sfalsato di 18 o 23 ms. La voce dura più a lungo e le prime riflessioni sono più presenti. Il riverbero stereo usa otto linee di ritardo con smorzamento. Scatti mandibolari, cigolii dei punti e rumori umidi seguono le sillabe. La voce è interamente sintetica, senza registrazioni di persone, campioni vocali esterni o clonazione. Il riverbero e la coda sono inclusi nei 3,35 secondi di ciascun master. Il tempo di esecuzione varia con la cronologia e rimane entro la finestra di 3,5 secondi.

All’esito si sente la conseguenza fisica. Il volto anticipa la voce nel primo quarto di secondo, poi segue gli accenti, la variazione delle vocali e l’assestamento verso lo stato persistente. Le sillabe singole terminano fra 2,13 e 2,44 s, quelle doppie fra 2,71 e 2,89 s sul master. Il clock di animazione segue lo stesso istante Web Audio della sorgente e applica lo stesso rapporto di riproduzione alla partitura. Se l’audio si ferma, prosegue il tempo grafico. La musica si abbassa al 57% del proprio guadagno durante la reazione. Il compressore, la limitazione morbida e la riserva sul livello generale agiscono dopo la somma. Volume generale, musica ed effetti hanno regolazioni separate. Con effetti ridotti il guadagno degli effetti scende ulteriormente al 68% e i sussurri ambientali si fermano.

Le [indicazioni di regia](../src/sound/direction.ts) differenziano l’ingresso, la transizione al replay e le 14 introduzioni. Le introduzioni 4, 9 e 14 recuperano i suoni delle persone perdute nell’ultima campagna, oppure richiami di salvataggio se tutti sono vivi. L’introduzione 13 interrompe la musica e lascia udire soltanto la mandibola e l’ultimo punto. Le pause conservano la posizione. Il salto annulla i richiami futuri e sfuma quelli in corso.

Se il browser interrompe il solo contesto audio, i punti e le conferme trascorsi vengono scartati. Alla ripresa, una voce appena confermata può agganciarsi alla fase già raggiunta dall’animazione entro 80 ms. Oltre quella soglia la reazione resta visiva e non viene riprodotta in ritardo. Il salto annulla subito gli attacchi ancora in attesa, lasciando 30 ms di dissolvenza soltanto ai suoni già iniziati. I test su Node simulano questi casi, inclusi una seconda pausa e un cambio di scena prima del ripristino.

### Misure e riproducibilità

```sh
node --import tsx --test tests/reactions*.ts tests/sound*.ts
node tools/sound/check-reactions.mjs
```

Per rigenerare i 28 master in una copia di lavoro privata, usa `node --import tsx tools/sound/render-voices.ts` con FFmpeg disponibile. Il comando riscrive i FLAC della cartella v2. Dopo un rilascio, conserva i file distribuiti e usa una nuova cartella versionata per gli aggiornamenti.

Le prove su Node 24 verificano 229.376 transizioni sui 16.384 percorsi, le 28 firme di animazione, i 28 master stereo, le 28 alternative sintetiche, l’ordine delle scelte, l’accessibilità degli effetti, il reset e il recupero del clock. Questo controllo riguarda i dati delle pose. La verifica della geometria renderizzata richiede anche il collaudo grafico.

Il [test Web Audio](../tools/sound/check-reactions.mjs) ha generato 52 mix stereo a 48 kHz in Chrome 158 su macOS con OfflineAudioContext e tempo di chiamata simulato. Copre i 28 esiti e, su quattro casi, voce di riserva, soli effetti, sola musica, silenzio, riduzione degli effetti e azzeramento in corso. Ciascuna prova invoca due volte la stessa reazione per controllare che il secondo richiamo non duplichi né la morte né il salvataggio. Gli eventi sono risultati coerenti in tutti i casi.

Il picco massimo misurato con FFmpeg EBU R128 sui mix provati è stato −2,7 dBTP. Nelle 28 prove complete la sonorità integrata è compresa fra −15,7 e −13,6 LUFS. La media degli estratti con risata passa da −15,30 LUFS negli incontri singoli a −14,24 in quelli doppi. Sono misure digitali su estratti di 4,25 s. Non indicano la pressione acustica sugli altoparlanti.

Lo scarto assoluto massimo di allineamento è stato 22,06 ms. Il test confronta l’inviluppo RMS del master decodificato su finestre di 25 ms con il canale vocale che pilota il volto, a passi di 1 ms e con compensazione della velocità di lettura. Il calcolo usa il massimo della correlazione normalizzata sull’intera frase. La misura riguarda il sincronismo nominale, non la latenza fisica di schermo e cuffie, la singola consonante o i fotogrammi effettivamente presentati. Restano da verificare la resa su altoparlanti e cuffie fisiche e l’ascolto completo in condizioni reali. Il rapporto tecnico locale è `test-results/sound-review/reactions.json`.

## Colonna per il montaggio di regia

Il comando `node tools/sound/preview.mjs` produce `test-results/sound-review/regia.wav` e un rapporto tecnico `regia.json` per il filmato di `tools/nightmare.mjs --film`. Il percorso di prova è escluso dalla pubblicazione. Chrome usa OfflineAudioContext e il motore sonoro del gioco, senza webcam, microfono, registrazione di sistema o riproduzione sugli altoparlanti. I tre volumi sono 86%, 94% e 100% nell’ordine generale, musica, effetti.

| Secondi | Inquadratura | Musica |
| --- | --- | --- |
| 0–6 | Ingresso | Timbro a secco |
| 6–20 | La sutura, 14 punti | L'asola |
| 20–23,5 | Ivo salvo | Bocca di lupo |
| 23,5–27 | Elia morto | Fosso comune |
| 27–51 | Pacifist, maschera 0 | Pietà inversa |
| 51–75 | Neutral, maschera 5871 | Debito residuo |
| 75–99 | Genocide, maschera 16383 | Pelle nuova |
| 99–103 | Ritorno al replay | Pelle nuova, prosecuzione |

Il montaggio accosta percorsi mutuamente esclusivi. Per allineare la musica ai tagli, la battuta di ogni traccia inizia sul primo fotogramma della scena, con una dissolvenza della precedente di 55 ms. In una partita l’inizio dipende dalla battuta e dal caricamento. L’ago e i richiami degli epiloghi seguono le partiture del gioco, con avanzamento simulato a 120 Hz. Il video di regia campiona le pose a 24 fotogrammi al secondo e approssima la risposta visiva delle bande sonore. La traccia omette l’attesa dei gesti, il rumore ambientale esterno e le latenze del dispositivo. Gli ultimi 120 ms sfumano per evitare un taglio netto. Il file WAV è stereo a 48 kHz, PCM a 24 bit. FFprobe ha contato 4.944.000 campioni per canale, pari a 103,000 secondi. FFmpeg ha misurato −16,7 LUFS integrati e −3,8 dBTP sull’intero WAV, senza silenzi di 100 ms o più sotto −70 dB.

## Importazione privata di future cover autorizzate

Esporta 16 battute ai BPM dello slot scelto. Indica il punto di partenza in secondi e le posizioni della cassa in sedicesimi contati da zero. È possibile indicare valori frazionari per gli accenti ritardati. L'importatore richiede una cassa all'inizio di ciascuna delle quattro sezioni. Questo esempio usa lo slot dell'intro. Imposta `authorized` a `true` solo dopo aver verificato i diritti.

```json
{
  "authorized": false,
  "slot": 1,
  "bpm": 128,
  "title": "Titolo della cover",
  "startSeconds": 0,
  "kickSteps": [0,4,8,12,16,20,24,28,32,36,40,44,48,52,56,60,64,68,72,76,80,84,88,92,96,100,104,108,112,116,120,124,128,132,136,140,144,148,152,156,160,164,168,172,176,180,184,188,192,196,200,204,208,212,216,220,224,228,232,236,240,244,248,252]
}
```

```sh
python3 -B tools/sound/import-cover.py "$TRACCIA" "$MARKER_JSON" "$NUOVA_CARTELLA_PRIVATA"
```

Il convertitore scrive solo nella nuova cartella esterna al progetto. Il FLAC viene ricostruito senza metadati del file di partenza. `candidate.json` contiene lo slot e la voce pronta per [score.json](../src/sound/score.json). Per un futuro rilascio, dopo autorizzazione, integra la voce nello slot scelto, prepara un percorso audio versionato, verifica la licenza e ripeti gli ascolti e i test di loop e volume. Il convertitore non pubblica file. Il test con un master originale ha verificato la conversione e il rifiuto di quattro casi, ossia destinazione interna, diritti assenti, tempo errato e durata insufficiente.

## Arresto delle catene · 1.1.1

Il [sintetizzatore](../src/sound/restraint.ts) costruisce un colpo stereo di 1,14 secondi a 32 kHz. Combina la risonanza grave dell'ancoraggio, gli urti ravvicinati degli anelli e due riflessioni sfasate sulle pareti del tunnel. Il segnale viene generato in memoria una sola volta per contesto. Non richiede campioni o download aggiuntivi.

Il [rilevatore di impatto](../src/art/attack.ts) usa il tempo della stessa inquadratura che muove il rig. La transizione attraverso il punto di arresto attiva il suono sul canale Effetti. Se il browser sospende l'audio, il colpo passato non viene rimesso in coda alla ripresa. Cambiando inquadratura o attivando gli effetti ridotti si annullano gli impatti ancora da eseguire. Nel menu valgono le normali limitazioni del browser sull'audio automatico.

## Registrazioni, carrelli e contatti della 1.2.0

Il menu offre due colpi sul vetro a 1,24 e 2,45 secondi. Il terzo arriva soltanto al termine della partita. Nel frattempo il fiuto, un arresto del fiato e le maglie sotto carico sostengono l'attesa. Il personaggio cerca la presenza di chi gioca anche se il browser richiede un gesto prima di consentire l'audio.

### Sorgenti e montaggio

I 19 brani in `v1` e la griglia musicale rimangono invariati. Le 28 recitazioni in `v2` restano a disposizione delle partite aperte con il codice precedente. Il motore attuale usa 82 missaggi finiti in `v3`. Tutti i nuovi FLAC sono stereo, a 44,1 kHz e 24 bit. Pesano insieme 24.961.072 byte. Il [registro delle sorgenti](audio-credits.md) riporta i titoli, la scheda di ciascuna registrazione, il formato nativo, l'autore, la licenza, la durata, il picco, l'attacco misurato e l'impronta SHA-256.

Ho ascoltato estratti delle 28 recitazioni precedenti e delle nuove, le quattro proposte di Alesia-Davina e alternative per la gola, il fiato e la mandibola. Nella versione precedente la successione di vocali basse ricorreva in molte morti. La nuova partitura usa aria fra gli accenti, aspirazioni, colpi di tosse e registri diversi. Il fiuto della preda accompagna la ricerca nell'apertura. Dal respiro roco provengono quattro prese distinte. L'attacco breve è un elemento del raschio vicino all'occhio laterale. Nel finale Pacifist si sente il respiro umano sotto sforzo. La pressione segue le sillabe del volto. La voce di Alma era in anticipo di 40 ms nella prima prova, quindi ho spostato la presa prima di ripetere le misure.

Il [montaggio](../tools/sound/render-third.py) legge soltanto file privati verificati. La conversione polifase dei frammenti, la spazializzazione, il controllo dinamico e le riflessioni avvengono in virgola mobile. Per il corpo degli impatti il modello di pressione gira a 44,1 kHz, sotto le prese reali. Le registrazioni non attraversano il sintetizzatore a 24 kHz. Il risultato è quantizzato una volta sola. Per rigenerarlo servono Python 3 con NumPy e SoundFile, FFmpeg e le dipendenze Node del progetto. Il pacchetto di lavorazione contiene `raw/<ID>.wav` e `verified.json` con i campi `sha256` e `page` per ogni ID. Il comando deposita anche un manifesto in quella cartella privata.

```sh
python3 -B tools/sound/render-third.py "$BUNDLE" "$BUNDLE/masters"
```

Per [Uppbeat](https://uppbeat.io/sfx/category/horror/horror-movie) manca una copia scaricabile con autorizzazione verificata per questo gioco. Nessuna anteprima è nella build. Le maglie, il trascinamento e il lamento prima del cedimento usano registrazioni CC0 di Stargate. Il rotolamento è un montaggio di frammenti di catena e metallo con una componente grave ricavata da tuoni registrati. Una presa diretta di ruote su rotaia rimane da confrontare. Nessuna libreria esterna riceve richieste durante la partita.

### Movimento e contatti

Nel [carrello](../src/sound/carriage.ts) il rotolamento e il cuscinetto hanno durate diverse e una sovrapposizione di 180 ms sui raccordi. L'intensità dipende dalla velocità, il filtro dal carico. Una breve presa apre il moto e la frenata trasferisce il suono sull'asse anteriore. Da fermo il guadagno decade con costante di 9 ms. Il rilevatore fisico fornisce i passaggi degli assi sui giunti. Il seed seleziona tre battute, tre urti delle maglie e due strappi, escludendo la ripetizione immediata all'interno di ciascun gruppo. Il contatto del perno innesca il lamento della piastra. La prima verifica in movimento ha mostrato una sovrapposizione fra lo strappo e il fermo già inciso. Ora negli ultimi 96 ms e per i primi 220 ms dal contatto si sente il solo fermo della partitura, mentre le ruote che attraversano i giunti restano udibili.

| Evento | Prima | Al contatto |
|---|---|---|
| Morso | Deglutizione | Denti, maglie e un frammento di smalto |
| Occhio | Raschio sul lato opposto | Fiato vicino e piega breve del ferro |
| Caduta | Goccia dal traverso | Massa del traverso, polvere e frammenti in ritardo |
| Piastra | Rondella, lamento del metallo | Perno secondario sotto carico |
| Pacifist | Condensa | Due palmi e fiato di Alma |
| Neutral | Pressione da sotto l'acqua | Superficie rotta e presa bagnata |
| Genocide | Risucchio | Denti ai lati della testa e risonanza interna |

La [partitura](../src/sound/impact.ts) prenota i transienti rispetto alla stessa origine di Web Audio usata per l'immagine. Negli ultimi tre eventi prenota anche il campione zero del brano 16, 17 o 18. Le due battute precedono il contatto di 1,72 e 0,98 secondi. La pausa esplicita sospende il contesto. Se il primo fotogramma parte senza audio e il contesto si attiva prima del contatto, si prenotano una volta sola gli eventi ancora futuri. Una ripresa successiva al contatto lascia avanzare l'immagine senza ripescare gli attacchi persi. Il mixer mantiene master, musica, effetti e muto. Gli effetti ridotti attenuano i transienti e allungano l'attacco.

Le richieste di piccoli effetti entrano in una coda di tre decodifiche. Si prepara la coppia di recitazioni della domanda corrente e poi quella successiva, i materiali prossimi alle soglie e, all'ultima domanda, i tre ingressi finali. Le etichette `cue` e `asset` identificano la sorgente di ogni nodo. Il prefisso `model:` segnala la riserva in caso di rete o decodifica indisponibile. Il suono di conferma dell'interfaccia resta sintetico. Una presa assente sul carrello resta silenziosa fino al caricamento successivo.

### Prove del 1º gennaio 2027

```sh
node --import tsx --test tests/sound*.test.ts
node tests/sound-mix.mjs
node tools/sound/check-reactions.mjs
node tests/sound-browser.mjs chrome webkit
node tests/sound-browser.mjs chrome --stress
```

* I 30 test audio coprono lo stallo grafico prima del doppio e verificano i 48 passaggi fisici su 48 metri con quattro carrelli, due assi e giunti distanti otto metri. Lo stesso seed produce le medesime varianti e lo stesso ordine a 30 e 60 fps e con intervalli fino a 200 ms. Sul fermo il passaggio dell'asse resta udibile, lo strappo già inciso non si ripete.
* Chrome 158.0.8127.38 e WebKit 27.2 sul Mac hanno decodificato entrambi tutti gli 82 FLAC. La discontinuità massima al raccordo tra ultimo e primo campione dei due rotolamenti vale 0,00160 e 0,00467, contro salti interni massimi di 0,124 e 0,381. Due eseguibili di test Firefox non hanno potuto aprire il profilo temporaneo. WebKit sul Mac non verifica un iPhone fisico.
* In Chrome, 75 prove di missaggio con `OfflineAudioContext` a 48 kHz hanno prodotto un picco reale massimo di −2,7 dBTP secondo EBU R128. Sono inclusi i 28 verdetti, i sette contatti, musica isolata, effetti isolati, muto, effetti ridotti, ritardi di caricamento e interruzioni simulate. Nei profili con segnale il rapporto minimo fra ampiezza efficace mono e stereo è 0,797. Con un filtro mono che attenua bassi e acuti scende a 0,459. È un'approssimazione software del piccolo altoparlante. I primi campioni del lato sinistro dei sette impatti sopra 0,017 in valore assoluto arrivano entro 0,146 ms dal contatto programmato.
* Le 52 prove separate sulle recitazioni, incluse quattro perdite del master vocale indotte per verificare la riserva, danno uno scarto massimo di 15,88 ms fra inviluppo vocale e pressione del volto. Picco reale massimo −2,9 dBTP.
* Due prove con un vero `AudioContext` di Chrome, uscita silenziosa e progressione accelerata, hanno misurato i buffer PCM referenziati in 17 momenti per percorso. Il massimo osservato è 49.235.020 byte a 48 kHz nella Pacifist e 103.111.480 byte a 96 kHz nella Genocide. Sono esclusi memoria grafica, cache HTTP e memoria interna del decodificatore. Durante 350 ms di pausa il contesto è avanzato di 0 ms e non è partita alcuna sorgente. Al risveglio a 850 ms dall'inizio di un evento rimasto muto, sono stati programmati soltanto il secondo colpo e il terzo al contatto. Nel test offline, un risveglio dopo il contatto lascia trascorrere tutti e tre i colpi in silenzio.

### Riprese in presa diretta

Le quattro registrazioni locali derivano da due build private Vite di World e Sound. Un percorso di prova riproducibile, con seed 1 e master 0,88, mette in sequenza apertura, salvezza di Lea, morte di Dario, i quattro attacchi di soglia e i tre ingressi negli epiloghi. Le scelte sono simulate e i materiali necessari alle scene saltate sono precaricati. La versione di confronto conserva i suoni immediatamente precedenti all'integrazione delle registrazioni, con la stessa regia. I due flussi WebGL e Web Audio sono entrati simultaneamente in MediaRecorder. L'audio di ciascun video è quello emesso dal gioco. Ogni video dura circa 47 secondi, a 768 × 432 in VP8 con audio stereo Opus a 48 kHz.

| Confronto | Volume integrato | Picco reale | Rendering medio |
|---|---:|---:|---:|
| Prima, soli effetti | −19,5 LUFS | −4,4 dBTP | 29,89 fps |
| Nuova versione, soli effetti | −20,5 LUFS | −4,3 dBTP | 29,93 fps |
| Prima, mix completo | −16,1 LUFS | −4,0 dBTP | 29,88 fps |
| Nuova versione, mix completo | −16,1 LUFS | −3,6 dBTP | 29,91 fps |

Ognuna delle due riprese V3 usa mix che comprendono 23 registrazioni di Alesia-Davina e 15 di Stargate. Incrociando i nodi avviati nelle prove browser e nelle riprese compaiono tutte le 46 prese di Alesia-Davina e tutte le 16 di Stargate. In ciascun video V3 sono state prenotate 353 sorgenti, senza ricorrere alla riserva di sintesi. Il motore ha prodotto 200 battute sui 200 attraversamenti degli assi. I due montaggi mostrano rispettivamente sei e sette strappi. Il numero dipende dalla variazione istantanea di tensione misurata durante il rendering. Nei sette attacchi il tempo software fra contatto audio e primo invio della posa è al massimo 18,67 ms con gli effetti e 34,31 ms con il mix. Il secondo valore cade nel singolo intervallo effettivo di 34,67 ms del fotogramma. L'intervallo peggiore nelle finestre di ±250 ms intorno ai contatti è 42,67 ms. Nei tre finali il marcatore dell'impatto e l'avvio del brano condividono esattamente il tempo di Web Audio. La latenza fisica di cuffie, schermo e altoparlanti resta da misurare.

Gli estratti delle registrazioni e i confronti sono stati ascoltati internamente, senza attivare microfono, webcam o altoparlanti del Mac. Le prove con hardware audio esterno e dispositivi mobili restano separate. I rapporti di test, le quattro riprese e i riferimenti dei master originali sono conservati localmente e restano fuori dal sito.
