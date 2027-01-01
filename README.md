# OK OR FUCK YOU · NIGHTMARE EDITION

[Entra nel tunnel](https://flaviogiorgioguarini.github.io/okorfuckyou/)

Un horror in prima persona, in italiano. Quattordici persone sotto un ospedale allagato. Quattro catene tengono il volto lontano da te. Un ago ricuce la sua bocca e a ogni scelta il filo cambia tensione. Contiene gore stilizzato, lampi e suoni intensi.

## Come giocare

Nella 1.2.0 l’apertura parte prima della webcam. Nel menu il volto può avvicinarsi, ma i veri assalti dipendono dalle tue scelte. Attiva **Effetti ridotti** per attenuare il movimento e il suono dei contatti.

Appoggia il telefono in orizzontale o usa una webcam frontale. Inquadra entrambe le mani e illuminale di fronte. Se vuoi, seleziona gli effetti ridotti o lo schermo intero prima di premere **ENTRA**. Consenti la sola videocamera, poi mostra i palmi aperti e separati. Il modello lavora sul dispositivo. Nessun microfono, registrazione o invio di video.

- **Sì** — chiudi il cerchio con pollice e indice, con le altre tre dita in alto.
- **No** — alza soltanto il medio.
- Mantieni il gesto per 450 ms. Quando vedi due sagome servono due gesti uguali per 700 ms. Riapri i palmi nello stesso punto prima di rispondere di nuovo.
- Leggi l'esito accanto al gesto. Un sì può uccidere. Puoi aspettare quanto vuoi.
- Prima di entrare puoi regolare generale, musica ed effetti in **Regolazioni**. Per un dispositivo lento, prova **Leggera** con limite a 30 fps. In verticale su smartphone la partita si ferma.
- Per saltare un’introduzione già vista o un epilogo mostra entrambi i palmi per un istante. Alza poi le mani con i soli medi tesi e mantieni per 1,4 secondi. Riapri i palmi per sbloccare le decisioni.
- Alla fine del ritorno di quattro secondi usa OK per ripartire o il medio per uscire e spegnere la webcam.

Se la grafica si interrompe, attendi il ripristino tenendo le mani aperte. La scelta in corso viene annullata. Se la videocamera si scollega, **RIPROVA** riattiva la calibrazione e conserva le scelte già confermate finché la pagina rimane aperta.

## Sviluppo

Usa Node 24, una webcam e un browser con WebGL 2, Web Audio, WebAssembly e OffscreenCanvas. Il browser richiede un contesto sicuro per la videocamera. In sviluppo usa localhost.

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

La base di Vite è `/okorfuckyou/`. La consegna è statica. La cronologia della partita resta in RAM. Il browser ricorda solo dati narrativi per le corse successive. Il contatore avanza dopo l’ultima decisione. **Azzera memoria** prima di entrare cancella i ricordi locali dopo una seconda conferma. I controlli sintetici vivono negli strumenti di QA e sono esclusi da `dist`.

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
