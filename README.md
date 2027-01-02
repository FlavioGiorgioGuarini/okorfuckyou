# OK OR FUCK YOU · NIGHTMARE EDITION 2.0

[Entra nel tunnel](https://flaviogiorgioguarini.github.io/okorfuckyou/)

Un horror in prima persona, in italiano. Cento persone sotto un ospedale allagato. Ne incontri quindici per partita. Quattro catene tengono il volto lontano da te. Un ago ricuce la sua bocca e a ogni scelta il filo cambia tensione. Contiene gore stilizzato, lampi e suoni intensi.

[Sala di proiezione](https://flaviogiorgioguarini.github.io/okorfuckyou/sala/) · [Alma al vetro](https://flaviogiorgioguarini.github.io/okorfuckyou/sala/?film=palms#confronto) · [Le grate](https://flaviogiorgioguarini.github.io/okorfuckyou/sala/?film=double#confronto) · [Le fauci](https://flaviogiorgioguarini.github.io/okorfuckyou/sala/?film=reverse#confronto)

La sala è un archivio delle versioni 1.2.0 e 1.3.0 e contiene spoiler. Per ogni sequenza puoi saltare al contatto, rallentare a un quarto della velocità e confrontare lo stesso istante a 1024 × 576. I filmati sono render della scena a 24 fotogrammi al secondo, con audio del gioco. Il lettore parte in 1080p. Seleziona 4K per il master 3840 × 2160. La sala funziona senza webcam. La campagna 2.0 viene disegnata in tempo reale.

## Come giocare

Attraversi quattordici reparti collegati. Una persona in più ti ferma nel tunnel. Alma ti aspetta all’ultima soglia. Puoi salvare tutti, condannare tutti o cambiare strada a ogni incontro.

Con la memoria vuota, in Condotta trovi Dario sotto il filtro. Dopo l’Archivio incontri Matilde, la portalettere. Alle corse successive cambiano le persone nei reparti e il punto del tunnel in cui qualcuno ti ferma. Se continui a giocare nello stesso browser, in otto corse complete incontri tutte le cento persone.

Quando Matilde ti porge la lettera, guarda il sigillo. Se la lasci vivere, continua a pulsare mentre lei ritira la mano. Se lo rompi, le dita perdono la presa e la carta le scivola via. Le gocce che si staccano dal corpo proseguono la loro traiettoria mentre lei cede sulle ginocchia. Con **Effetti ridotti** le macchie compaiono più lentamente e gli schizzi in aria sono disattivati.

A ogni terza morte le catene trattengono un assalto. Alla quindicesima c’è ancora un attimo di tregua prima del terrore finale. A parità di vittime, torna a guardare la grata dopo aver cambiato il destino di Alma.

Il browser ricorda chi hai incontrato. Se chiudi la pagina dopo una scelta, al prossimo ingresso calibra le mani e conferma con OK. Riparti dalla prima domanda ancora aperta. Al quindicesimo verdetto la corsa è conclusa, anche se chiudi prima dell’epilogo. Per cancellare i ricordi e la partita in sospeso, prima di entrare premi **Azzera memoria** e conferma entro quattro secondi. Se blocchi l’archiviazione locale, i ricordi durano solo nella scheda aperta.

L’occhio dietro la grata ha capillari diversi sui due lati. La piega della palpebra tiene in ombra il bulbo mentre un velo di lacrime prende luce e si ritira quando l’occhio si chiude.

Puoi seguire la crepa dell’incisivo dal primo morso fino all’interno della bocca. Il sangue penetra nel tessuto dei guanti. Davanti alle grate le dita del doppio stringono i polsini, mentre nel finale con quindici morti le tue dita cercano presa sul labbro. Le scene usano geometrie animate in tempo reale.

Il profilo Cinema adatta il dettaglio al dispositivo. Usa Leggera se l’animazione rallenta. Il menu si anima prima dell’attivazione della webcam. Gli assalti dipendono dalle tue scelte. Attiva **Effetti ridotti** per attenuare il movimento e il suono dei contatti.

Appoggia il telefono in orizzontale o usa una webcam frontale. Inquadra entrambe le mani e illuminale di fronte. Se vuoi, seleziona gli effetti ridotti o lo schermo intero prima di premere **ENTRA**. Consenti la sola videocamera, poi mostra i palmi aperti e separati. Il modello lavora sul dispositivo. Nessun microfono, registrazione o invio di video.

- **Sì** — chiudi il cerchio con pollice e indice, con le altre tre dita in alto.
- **No** — alza soltanto il medio.
- Mantieni il gesto per 450 ms. Quando vedi due sagome servono due gesti uguali per 700 ms. Riapri i palmi nello stesso punto prima di rispondere di nuovo.
- Leggi la domanda e il rischio. Un sì può uccidere. Scoprirai l’esito dopo il gesto. Puoi aspettare quanto vuoi.
- Prima di entrare puoi regolare generale, musica ed effetti in **Regolazioni**. Per un dispositivo lento, prova **Leggera** con limite a 30 fps. In verticale su smartphone la partita si ferma.
- Per saltare un’introduzione già vista o un epilogo mostra entrambi i palmi per un istante. Alza poi le mani con i soli medi tesi e mantieni per 1,4 secondi. Riapri i palmi per sbloccare le decisioni.
- Alla fine del ritorno di quattro secondi usa OK per ripartire o il medio per uscire e spegnere la webcam.

Se la grafica si interrompe, attendi il ripristino tenendo le mani aperte. La scelta in corso viene annullata. Se la videocamera si scollega, **RIPROVA** riattiva la calibrazione e conserva le scelte già confermate nella sessione. Con la memoria locale disponibile puoi anche chiudere la pagina e riprendere la partita.

## Sviluppo

Usa Node 24, una webcam e un browser con WebGL 2, Web Audio, WebAssembly e OffscreenCanvas. Il browser richiede un contesto sicuro per la videocamera. In sviluppo usa localhost.

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

La base di Vite è `/okorfuckyou/`. La consegna è statica. Sullo stesso dispositivo, origine e profilo del browser, `localStorage` conserva la formazione, le risposte confermate e i ricordi narrativi. La 2.0 importa i progressi validi della 1.x e conserva la vecchia copia fino all’azzeramento esplicito.

Per misurare la fluidità con la tua webcam, apri l’indirizzo locale stampato da Vite e aggiungi `?diagnosi` dopo `/okorfuckyou/`. Il pannello distingue le immagini del gioco, i fotogrammi della camera e le inferenze sulle mani. La latenza indicata arriva all’invio del disegno. I tempi di conferma del gesto sono separati. La diagnostica è disponibile solo su localhost e sugli indirizzi di loopback.

La [guida alla 2.0](docs/nightmare.md) descrive varianti dei personaggi, memoria, finali e copertura delle prove. Gli strumenti di prova con gesti sintetici sono esclusi da `dist`. Le altre note di produzione includono anche passaggi storici della serie 1.x.

- [Ospedale, modelli e prove locali](docs/ospedale.md)
- [Alma e il vetro](docs/alma.md)
- [Lea, le comparse e il corridore](docs/cast.md)
- [Continuità fra morso e gola](docs/jaws.md)
- [Il terzo colpo · eventi e controlli della 1.2.0](docs/third-knock.md)
- [I quattordici reparti e le guide](docs/places.md)
- [Fonti e condizioni delle registrazioni](docs/audio-credits.md)
- [Regia e memoria narrativa](docs/nightmare.md)
- [Rig, sguardo e forme del volto](docs/face.md)
- [Cronologia delle versioni](CHANGELOG.md)
- [Scena, GLB e maschere del sangue](docs/art.md)
- [Webcam, modello e casi di prova](docs/vision.md)
- [Musica, licenze e importazione di future cover](docs/sound.md)
- [Regia, esportazione e distribuzione](docs/production.md)

## Dipendenze distribuite

[Three.js](public/licenses/three.txt) con licenza MIT. [Anton](public/licenses/anton.txt) e [IBM Plex Mono](public/licenses/ibm-plex-mono.txt) con SIL Open Font License. MediaPipe e il modello di riconoscimento sono accompagnati da [licenza](public/vision/v1/LICENSE) e [avvisi](public/vision/v1/NOTICE). Le fonti dei campioni CC0 sono elencate nella documentazione audio.
