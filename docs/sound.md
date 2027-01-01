# Il suono del tunnel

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
