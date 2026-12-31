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
