# Lettura locale delle mani

## Gioco

Servono HTTPS o localhost, webcam frontale, WebGL 2, WebAssembly e OffscreenCanvas nel worker. Apri entrambi i palmi verso l'obiettivo, dita in alto e mani separate. Mantienili fermi per 650 ms. Il gioco usa la dimensione dei palmi per escludere mani troppo distanti. Uno sfondo uniforme e luce frontale aiutano. Un OK visto di taglio può nascondere le tre dita tese.

Per dire sì, chiudi un cerchio fra pollice e indice e tieni le altre tre dita in alto. Per dire no, alza il solo medio, piegando le altre dita. Mantieni 450 ms o 700 ms a due mani. Dopo ogni scelta riapri la mano nello stesso lato dello schermo, o entrambi i palmi dopo una scelta doppia. Vanno tenuti visibili per almeno 130 ms. La scomparsa della mano non sblocca il voto successivo.

Puoi saltare le introduzioni già viste e gli epiloghi. Mostra entrambi i palmi aperti per 320 ms, poi alza entrambi i medi nella parte alta dell’inquadratura per 1,4 secondi. Dopo il salto devi riaprire entrambi i palmi, anche se hai scelto con una sola mano prima della sequenza. Al replay attendi i quattro secondi della transizione prima del rilascio.

## Dati e dipendenze

Il tasto ENTRA richiede solo il video con `audio: false`. La pipeline usa al massimo un fotogramma in transito verso il worker. Il worker esegue MediaPipe Hand Landmarker con `runningMode: 'VIDEO'` e `numHands: 2` e chiude ogni ImageBitmap dopo il calcolo. La pagina riceve le coordinate dei 21 punti, il rapporto tra larghezza e altezza del fotogramma, il lato sullo schermo e la classificazione. Il codice non registra video, non salva coordinate e non usa servizi di riconoscimento esterni. Nel worker le richieste fetch sono limitate ai tre file locali di inferenza in sola lettura, senza reindirizzamenti o credenziali. Il filtro blocca anche il trasporto di metriche incluso nell'SDK. Il sito statico riceve le normali richieste di pagine e risorse.

Il worker legge le dimensioni effettive di ciascun fotogramma. Il riconoscimento e la calibrazione misurano il palmo in unità di larghezza della videocamera. Per disegnare le dita, il gioco corregge le coordinate di larghezza e profondità prima di adattare la posizione del guanto allo schermo. Un filtro visivo comune a tutte le articolazioni attenua il tremolio dei piccoli spostamenti e segue più rapidamente i movimenti ampi. La forma del guanto usa un arco stabile del palmo e quindici falangi a lunghezza fissa. Il contatto tra pollice e indice si adatta con tre passaggi di cinematica inversa. Durante la presa di Alma, i due polsi disegnati guidano le sue mani. La conferma dei gesti usa sempre i rilevamenti grezzi. Le pose di regia rimangono nel disegno.

Un intervallo tra fotogrammi superiore a 180 ms, un tempo duplicato, mani in conflitto, incertezza, scambio di lato, segnale perso o cambio del numero di mani azzerano la conferma in corso. Se manca un punto di una delle due mani, si scarta l'intero rilevamento. Le risposte tardive di un fotogramma precedente alla pausa, al cambio di formato o all'interruzione del flusso vengono ignorate. Se il segnale manca per oltre 1,8 secondi, l’interfaccia suggerisce di illuminare le mani e riportarle nell’inquadratura. Alla chiusura si fermano le tracce video e il worker, anche se il browser concede il permesso in ritardo.

Le copie locali in [public/vision/v1](../public/vision/v1/) sono immutate. Una nuova versione va servita con una nuova cartella, conservando la precedente per le sessioni già aperte.

| File | Origine e licenza | SHA-256 |
| --- | --- | --- |
| hand_landmarker.task | [Google MediaPipe, float16 v1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task), [scheda Apache-2.0](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full), [hash di riscontro](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/blob/main/hand_landmarker.task) | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| vision_wasm_module_internal.js | [@mediapipe/tasks-vision 1.5.0](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.5.0), Apache-2.0 | `359a23ccd39f2f4184bc5938d5788c859eff7f0760c36dc29b5facc3522210c8` |
| vision_wasm_module_internal.wasm | stesso pacchetto e licenza | `9551169cf8ba633aef26ce709ec4fc9084540b119706440f66ce8f967418cf1a` |

Vedi [guida Google](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js), [LICENSE](../public/vision/v1/LICENSE) e [NOTICE](../public/vision/v1/NOTICE).

## Verifica riproducibile

`node --import tsx --test tests/gesture*.ts` controlla la geometria con punti sintetici, i tempi minimi, gli scambi di lato, i falsi positivi, l'ambiguità, il rilascio e i messaggi di errore. Verifica anche le proporzioni con video verticali, quadrati e orizzontali, il filtro visivo e le interruzioni con un worker simulato. Queste prove sono incluse in `npm test`.

Dopo la build, `node tools/qa.mjs chrome menu` simula un consenso tardivo e verifica che la pagina chiuda il flusso scaduto, ignori gesti discordanti o assenti e spenga la videocamera all'uscita. Il controllo corre anche su Linux e Windows Server con GitHub Actions.

`node tools/qa.mjs chrome all` percorre le tre campagne con pose sintetiche. Accelera solo i pannelli di esito, mantenendo le cutscene sul clock reale. Quando il browser espone `WEBGL_lose_context`, interrompe il rendering durante un voto, ripristina la grafica in verticale e verifica la ripresa in orizzontale. A ogni finale confronta i 14 nomi e gli esiti con i campioni sintetizzati avviati da Web Audio. Il controllo dei campioni riguarda il suono prodotto dal gioco. Non usa ingressi audio.

Con `QA_REALTIME=1 node tools/qa.mjs webkit Neutral` anche gli esiti durano 3,5 secondi. Il test continua a simulare i gesti e il consenso tardivo. Per misurare la cadenza normale del rendering usa questa modalità. Accelerare gli esiti fa intervenire la riduzione dinamica della risoluzione.

Le prove di inferenza usano foto pubbliche come flusso video generato da un canvas o come ingresso di una videocamera virtuale. Riproducono la classificazione completa nel browser ma non misurano il comportamento di una webcam fisica, la varietà delle mani o l'effetto di un ambiente buio. I test avvengono in locale e le fotografie non fanno parte del repository. Inserirle in una cartella temporanea esterna con i nomi indicati. Lo script controlla gli hash prima dell'uso.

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

Per una build WebKit già installata è possibile specificare l'eseguibile in `VISION_WEBKIT`. Le prove richiedono Playwright e il browser scelto. Nelle prove della serie 1.0, Chrome e WebKit su Mac hanno confermato il sì frontale, il medio isolato, i due gesti doppi, la calibrazione e la corretta sospensione su disaccordo. Le immagini con indice, pollice e segno di vittoria non hanno prodotto voti. L'OK laterale non ha prodotto conferma. Nessuna richiesta esterna osservata. Diniego dei permessi simulato.

## Acquisizione nativa simulata in Chrome

Questo controllo passa un filmato Y4M al dispositivo virtuale di un profilo temporaneo di Chrome. Il browser esegue il proprio `getUserMedia` con consenso automatico, il video HTML, il worker e il modello originali. Non coinvolge una webcam fisica. Il campione a 11 Hz alterna palmi aperti, due OK, riapertura, medio singolo e doppio medio. Verificare che un solo medio non confermi le domande a due mani e che i contatori corrispondano alle scelte. Il video si ripete senza sincronizzarsi alla musica. Il momento di avvio e la velocità del dispositivo possono cambiare i voti e far selezionare l’uscita invece del replay.

Per lo skip, partire senza memoria e ricaricare alla prima domanda, prima di votare. Con lo stesso profilo l’intro deve ora consentire il salto. Il filmato a 30 Hz mostra prima due palmi aperti e poi due medi nella parte alta. Dopo 1,4 secondi di gesto concorde verificare che parta la prima domanda con zero salvi e zero morti. Il prolungamento del gesto deve lasciare entrambi i contatori a zero. Solo dopo la riapertura dei palmi e un nuovo OK deve risultare una persona salva.

<details>
<summary>Riprodurre le due prove con Node, FFmpeg e Chrome installati</summary>

Dalla cartella del progetto, dopo `npm run build`, impostare `FOTO` sulla cartella temporanea con `two.jpg`, `yes2.jpg` e `no1.jpg` della tabella. Il primo comando prepara quattro filmati temporanei di circa 114 MB totali. Le mani doppie sono copie speculari della stessa foto. `replay.y4m` prolunga l’ultima posa di nove fotogrammi per far arrivare la riapertura più tardi al replay. `one-skip.y4m` entra nel menu con un solo OK e mostra un solo palmo dopo il salto. L’interfaccia deve attendere che si riaprano entrambi.

```sh
VIDEO=$(mktemp -d)
node --input-type=module - "$FOTO" "$VIDEO" <<'JS'
import { execFileSync } from 'node:child_process'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { photos } from './tools/vision-fixtures.mjs'
const [dir,out] = process.argv.slice(2)
await photos(dir,['two','yes2','no1'])
const mirror = ',split=2[a][b];[b]hflip[c];[a][c]hstack=inputs=2'
const raw = 'yuv420p'
function frame(source,filter) {
  const file = typeof source==='string'
  const args = file ? ['-i',join(dir,source+'.jpg')] : ['-f','rawvideo','-pix_fmt',raw,'-s','360x270','-i','-']
  return execFileSync('ffmpeg',['-loglevel','error','-threads','1',...args,
    '-filter_complex_threads','1','-filter_complex','[0:v]'+filter+'[out]','-map','[out]',
    '-frames:v','1','-pix_fmt',raw,'-f','rawvideo','-'], {input:file?undefined:source})
}
const pad = w => ',format=yuv420p,pad='+w+':270:(ow-iw)/2:(oh-ih)/2:color=0xaaaaaa'
const two = pad(180)+mirror
const palms = frame('two','crop=360:382:360:0,scale=102:108'+two)
const yes = frame('yes2','scale=174:130'+two)
const no = frame('no1','scale=312:234'+pad(360))
const both = frame('no1','scale=174:130'+two)
const ready = frame(palms,'crop=102:108:38:80,hflip,rotate=.42:ow=144:oh=144:c=0xaaaaaa,pad=180:270:2:0:color=0xaaaaaa'+mirror)
const raised = frame(both,'crop=360:206:0:64,pad=360:270:0:0:color=0xaaaaaa')
async function write(name,fps,poses) {
  const file = await open(join(out,name+'.y4m'),'wx')
  await file.write('YUV4MPEG2 W360 H270 F'+fps+':1 Ip A1:1 C420jpeg\n')
  for (const [image,n] of poses) {
    const packet=Buffer.concat([Buffer.from('FRAME\n'),image])
    for(let i=0;i<n;i++) await file.write(packet)
  }
  await file.close()
}
await write('full',11,[[palms,28],[yes,32],[palms,23],[no,11],[both,26]])
await write('replay',11,[[palms,28],[yes,32],[palms,23],[no,11],[both,35]])
await write('skip',30,[[palms,95],[yes,33],[ready,40],[raised,78],[palms,22]])
const single = pair => frame(pair,'crop=180:270:0:0,pad=360:270:0:0:color=0xaaaaaa')
await write('one-skip',30,[[palms,95],[single(yes),33],[ready,40],[raised,78],[single(palms),22]])
JS
```

Per ogni prova lanciare il comando seguente con `full.y4m`, `replay.y4m`, `skip.y4m` oppure `one-skip.y4m`. Leggere nel terminale i millisecondi, la fase, i contatori, i gesti e il messaggio di conferma. La stampa a intervalli di circa 50 ms mostra i cambiamenti visibili e può perdere stati brevi. Il comando usa la porta locale 4396 e chiude il profilo al termine.

```sh
node --input-type=module - "$VIDEO/full.y4m" <<'JS'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { resolve } from 'node:path'
const file = resolve(process.argv[2])
const server = await preview({configFile:false,base:'/okorfuckyou/',preview:{host:'127.0.0.1',port:4396,strictPort:true}})
let browser
try {
  browser = await chromium.launch({channel:'chrome',headless:true,args:[
    '--enable-unsafe-swiftshader','--use-fake-device-for-media-stream',
    '--use-file-for-fake-video-capture='+file,'--use-fake-ui-for-media-stream'
  ]})
  const page=await browser.newPage({viewport:{width:960,height:540}})
  await page.goto(server.resolvedUrls.local[0])
  for (const seen of file.endsWith('skip.y4m')?[false,true]:[false]) {
    if (seen) await page.reload()
    await page.locator('#enter:enabled').click()
    let last='', replay=false
    const t=Date.now()
    while (Date.now()-t<210000) {
      const [phase,label]=await page.evaluate(()=>[document.body.dataset.phase,
        ['#chapter','#counter','#handL','#handR','#hint','#error'].map(q=>document.querySelector(q)?.textContent).join(' ')])
      if (phase+label!==last) console.log(Date.now()-t,phase,label)
      last=phase+label
      if (phase==='entry' || (replay && phase==='intro')) break
      if (file.endsWith('skip.y4m') && phase===(seen?'result':'play')) break
      if (phase==='replay') replay=true
      await page.waitForTimeout(50)
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
JS
```

</details>

## Prova di durata

Dopo `npm run build`, la prova usa le stesse foto verificate. Per la versione breve eseguire `node tools/endurance.mjs "$FOTO" --quick`. Completa una campagna Neutral e controlla che il replay avvii la successiva. La versione estesa si avvia con `node tools/endurance.mjs "$FOTO"`. Richiede almeno due ore di gioco attivo in una sola scheda di Chrome con 21 campagne e 20 replay. Il tempo di lettura viene ricalcolato dopo ogni scelta per distribuire la durata restante tra le domande. Il gioco e il video scorrono a velocità reale.

La build di prova è una copia isolata in `test-results/110/endurance/dist`. Prima di avviare una diversa build, conservare la cartella della prova precedente separatamente. La modalità breve dispone di una cartella per esecuzione. Il controllo confronta l’impronta SHA-256 all’avvio e alla chiusura. Salva uno screenshot della pagina di gioco per campagna e un registro JSONL con passaggi, esiti e campionamento delle risorse ogni minuto. Il primo voto inatteso interrompe la prova.

Le misure sono locali al collaudo con foto pubbliche. Il gioco distribuito non installa gli osservatori. Il tempo di elaborazione del worker include inferenza, classificazione, invio della risposta e chiusura del fotogramma. Il tempo di risposta visiva copre l’intervallo tra il callback video e la prima composizione sul framebuffer predefinito successiva alla ricezione del risultato più recente, durante le fasi con mani visibili. Il test esclude i tempi del sensore fisico, l’assestamento del filtro e la scansione del display. I percentili temporali sono arrotondati a intervalli di 0,05 ms. Le chiamate di disegno e i triangoli sono conteggiati sul contesto WebGL della scena. La CPU del processo GPU è distinta dall’occupazione della GPU.

## Riscontri sulle build locali 1.1.0

Il 1° gennaio 2027 su macOS con Chrome 158.0.8127.38 in modalità headless, finestra 960 × 540 e foto pubbliche, la prova breve con canvas ha concluso 14 decisioni Neutral, 7 salvi e 7 morti, e riavviato il gioco. Sulla build `index-Bw4MK2B9.js` la prova ha misurato 59,96 fotogrammi al secondo durante il gioco e 3.328 risposte del worker. Mediana e 95° percentile del tempo di elaborazione sono stati 27,45 e 32 ms. Tra callback video e primo disegno aggiornato sono stati 35,65 e 38,5 ms.

Una prova con il dispositivo virtuale nativo a 11 Hz sulla build `index-D7eo9UW6.js` ha perso il flusso dopo tre scelte. Il gioco ha sospeso i voti ed è tornato alla richiesta di accesso dopo dieci secondi. La causa non è stata isolata.

Sulla build `index-BuCrA2Sm.js` lo stesso filmato ha portato a Neutral con 8 salvi e 6 morti. Il medio singolo è rimasto senza effetto nelle fasi 7 e 13 fino al doppio medio. In tutte le fasi sono stati osservati transitori incerti fra le fotografie e in sette anche assenze di segnale. La barra di conferma è rimasta a zero in questi campioni. Al replay, dopo il blocco di quattro secondi e la riapertura, il medio ha selezionato l’uscita. Durante domande ed esiti sono stati osservati 4.629 fotogrammi a 59,99 fps medi con 95° percentile di 18,1 ms e 99° di 18,7 ms.

Sulla stessa build con la sorgente a 30 Hz, la prima intro ha richiesto 14,11 s. Dopo il ricaricamento è durata 3,37 s grazie al doppio medio alzato. Il gesto mantenuto nella domanda per oltre un secondo ha lasciato i contatori a zero fino alla riapertura di entrambi i palmi e al nuovo OK. Nessuna richiesta esterna osservata durante le due prove.

Sulla build `index-Dz5rw-bM.js` il video `replay.y4m` ha completato la campagna Neutral e ha avviato «Corsa 02 · Ti riconosco» con 14 punti in 133,35 s complessivi. I 14 esiti, compresi tre sì e due no con doppia conferma obbligatoria, corrispondevano ai voti e ai contatori. Le fasi 7 e 13 hanno richiesto il secondo medio anche questa volta. Nelle domande e negli esiti sono stati osservati 5.022 fotogrammi a 59,99 fps medi con 95° percentile di 18,3 ms e 99° di 18,7 ms. La latenza tra callback video e primo disegno è stata di 36,1 ms al 50° percentile e 39,9 ms al 95° su 997 campioni.

Con `one-skip.y4m` sulla stessa build, la prima visione è durata 14,10 s e quella saltata 3,38 s. L’ingresso era avvenuto con un solo OK. Nella prima domanda il doppio medio mantenuto per circa un secondo e un solo palmo visibile per almeno 664 ms non hanno prodotto voti. La scelta si è sbloccata 141 ms dopo la comparsa del secondo palmo. Solo il nuovo OK ha salvato la prima persona. Nessun errore di pagina o richiesta esterna osservati in queste due prove.

Le prove misurano il comportamento delle rispettive build nelle condizioni indicate. Non determinano un tasso di errore su mani reali, il tempo dall’azione fisica alla visione del gesto o le prestazioni su altri dispositivi.
Con la cadenza leggera rifinita, la build `index-Cm2vTYOd.js` ha ripetuto entrambe le prove. La campagna a 11 Hz ha dato 8 salvi e 6 morti e il replay ha aperto la seconda corsa. Nelle scelte e nelle reazioni, 5.024 immagini a 60 fps, p95 di 18,1 ms e p99 di 18,6 ms. Su 996 osservazioni, tra la callback video e il primo disegno il tempo mediano è stato di 35,7 ms, il p95 di 39,1 ms. Anche nella prova separata a 30 Hz il singolo palmo per 664 ms dopo il salto non ha sbloccato i voti. Questi risultati dipendono dal dispositivo virtuale. Per valutare la ripresa di mani reali occorre una persona davanti alla videocamera.
