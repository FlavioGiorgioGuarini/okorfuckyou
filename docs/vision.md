# Lettura locale delle mani

## Gioco

Servono HTTPS o localhost, webcam frontale, WebGL 2, WebAssembly e OffscreenCanvas nel worker. Apri entrambi i palmi verso l'obiettivo, dita in alto e mani separate. Mantienili fermi per 650 ms. Il gioco usa la dimensione dei palmi per escludere mani troppo distanti. Uno sfondo uniforme e luce frontale aiutano. Un OK visto di taglio può nascondere le tre dita tese.

Per dire sì, chiudi un cerchio fra pollice e indice e tieni le altre tre dita in alto. Per dire no, alza il solo medio, piegando le altre dita. Mantieni 450 ms o 700 ms a due mani. Dopo ogni scelta riapri la mano nello stesso lato dello schermo, o entrambi i palmi dopo una scelta doppia. Vanno tenuti visibili per almeno 130 ms. La scomparsa della mano non sblocca il voto successivo.

## Dati e dipendenze

Il tasto ENTRA richiede solo il video con `audio: false`. La pipeline usa al massimo un fotogramma in transito verso il worker. Il worker esegue MediaPipe Hand Landmarker con `runningMode: 'VIDEO'` e `numHands: 2` e chiude ogni ImageBitmap dopo il calcolo. La pagina riceve solo coordinate, lato sullo schermo e classificazione. Il codice non registra video, non salva coordinate e non usa servizi di riconoscimento esterni. Nel worker le richieste fetch sono limitate ai tre file locali di inferenza in sola lettura, senza reindirizzamenti o credenziali. Il filtro blocca anche il trasporto di metriche incluso nell'SDK. Il sito statico riceve le normali richieste di pagine e risorse.

Un intervallo tra fotogrammi superiore a 180 ms, mani in conflitto, incertezza, scambio di lato, segnale perso o cambio del numero di mani azzerano la conferma in corso. La pausa invalida i risultati del worker che arrivano in ritardo. Alla chiusura si fermano le tracce video e il worker.

Le copie locali in [public/vision/v1](../public/vision/v1/) sono immutate. Una nuova versione va servita con una nuova cartella, conservando la precedente per le sessioni già aperte.

| File | Origine e licenza | SHA-256 |
| --- | --- | --- |
| hand_landmarker.task | [Google MediaPipe, float16 v1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task), [scheda Apache-2.0](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full), [hash di riscontro](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/blob/main/hand_landmarker.task) | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| vision_wasm_module_internal.js | [@mediapipe/tasks-vision 1.5.0](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.5.0), Apache-2.0 | `359a23ccd39f2f4184bc5938d5788c859eff7f0760c36dc29b5facc3522210c8` |
| vision_wasm_module_internal.wasm | stesso pacchetto e licenza | `9551169cf8ba633aef26ce709ec4fc9084540b119706440f66ce8f967418cf1a` |

Vedi [guida Google](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js), [LICENSE](../public/vision/v1/LICENSE) e [NOTICE](../public/vision/v1/NOTICE).

## Verifica riproducibile

`npm test` controlla con punti sintetici la geometria, il tempo minimo, i falsi positivi, l'ambiguità, il rilascio, le interruzioni e i messaggi di errore.

Dopo la build, `node tools/qa.mjs chrome menu` simula un consenso tardivo e verifica che la pagina chiuda il flusso scaduto, ignori gesti discordanti o assenti e spenga la videocamera all'uscita. Il controllo corre anche su Linux e Windows Server con GitHub Actions.

`node tools/qa.mjs chrome all` percorre le tre campagne con pose sintetiche. Accelera solo i pannelli di esito, mantenendo le cutscene sul clock reale. Quando il browser espone `WEBGL_lose_context`, interrompe il rendering durante un voto, ripristina la grafica in verticale e verifica la ripresa in orizzontale. A ogni finale confronta i 14 nomi e gli esiti con i campioni sintetizzati avviati da Web Audio. Il controllo dei campioni riguarda il suono prodotto dal gioco. Non usa ingressi audio.

Con `QA_REALTIME=1 node tools/qa.mjs webkit Neutral` anche gli esiti durano 3,5 secondi. Il test continua a simulare i gesti e il consenso tardivo. Per misurare la cadenza normale del rendering usa questa modalità. Accelerare gli esiti fa intervenire la riduzione dinamica della risoluzione.

Le prove di inferenza usano foto pubbliche come flusso video generato da un canvas. Riproducono la classificazione completa nel browser ma non misurano il comportamento di una webcam fisica, la varietà delle mani o l'effetto di un ambiente buio. I test avvengono in locale e le fotografie non fanno parte del repository. Inserirle in una cartella temporanea esterna con i nomi indicati. Lo script controlla gli hash prima dell'uso.

| Nome | Fonte |
| --- | --- |
| yes1.jpg | [Wikimedia Commons, OK Sign](https://commons.wikimedia.org/wiki/File:OK_Sign.jpg), Steven H. Keys, adattata da Cheeser1 |
| yes2.jpg | [Wikimedia Commons, OK Hand Gesture](https://commons.wikimedia.org/wiki/File:OK_Hand_Gesture.jpg), Faceofwiki |
| no1.jpg | [Wikimedia Commons, Middle finger](https://commons.wikimedia.org/wiki/File:Middle_finger.jpg) |
| no2.jpg | [Wikimedia Commons, Middle ̠finger](https://commons.wikimedia.org/wiki/File:Middle_%CC%A0finger.JPG), Pogrebnoj-Alexandroff |
| two.jpg | [Google MediaPipe, right_hands](https://storage.googleapis.com/mediapipe-assets/right_hands.jpg) |
| pointing_up.jpg | [Google MediaPipe, pointing_up](https://storage.googleapis.com/mediapipe-assets/pointing_up.jpg) |
| victory.jpg | [Google MediaPipe, victory](https://storage.googleapis.com/mediapipe-assets/victory.jpg) |
| thumb.jpg | [Google MediaPipe, thumb_up](https://storage.googleapis.com/mediapipe-assets/thumb_up.jpg) |

```sh
node tools/vision-smoke.mjs "$FOTO" chrome
node tools/vision-smoke.mjs "$FOTO" webkit
npm run build
node tools/vision-journey.mjs "$FOTO" webkit Pacifist
node tools/vision-journey.mjs "$FOTO" chrome Genocide
node tools/vision-journey.mjs "$FOTO" webkit Neutral
```

Per una build WebKit già installata è possibile specificare l'eseguibile in `VISION_WEBKIT`. Le prove richiedono Playwright e il browser scelto. Chrome e WebKit su Mac hanno confermato il sì frontale, il medio isolato, i due gesti doppi, la calibrazione e la corretta sospensione su disaccordo. Le immagini con indice, pollice e segno di vittoria non hanno prodotto voti. L'OK laterale non ha prodotto conferma. Nessuna richiesta esterna osservata. Diniego dei permessi simulato.
