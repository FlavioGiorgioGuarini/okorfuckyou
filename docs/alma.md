# Alma al vetro · Pacifist

## Sorgente e riproduzione

Il modello è originale. [Lo scultore parametrico](../tools/alma-build.mjs) costruisce le sezioni del cranio in millimetri, le orbite, il bordo delle palpebre, il profilo dei padiglioni auricolari e la cavità orale. Le arcate sono separate dalla pelle. Il generatore usa Three.js e il suo esportatore glTF. Le unità del GLB sono metri. La scala di regia è applicata dal gioco.

Si può rigenerare il modello su una macchina con le dipendenze del progetto e `cwebp` nel percorso dei comandi. L'esportatore esegue il proprio disegno delle superfici. Non richiede connessioni, fotografie o un servizio di generazione.

```sh
node tools/alma-build.mjs
node --import tsx --test tests/alma.test.ts tests/face-events.test.ts
node tools/alma-camera.mjs --head
node tools/alma-camera.mjs
```

Gli output di distribuzione sono [alma.glb](../public/art/alma/alma.glb) e [alma-derma.webp](../public/art/alma/alma-derma.webp). L'esportatore conserva posizioni e normali in virgola mobile. Usa pesi e coordinate UV a 16 bit, colore lineare normalizzato, indici delle ossa su un byte e accessori sparsi glTF standard per le forme. La carta del derma 2048 × 2048 è un dato lineare. R e G contengono le pendenze dei pori, B il dettaglio di pigmento e rugosità. Il seme fisso consente di ripetere l'esportazione. Il file di lavoro per la compressione WebP è temporaneo.

## Recitazione

[almaPose.ts](../src/art/almaPose.ts) scandisce i movimenti in secondi dal contatto. La bocca arriva già aperta. All'arresto i capelli proseguono per inerzia. Uno sguardo oltre la spalla, una palpebra in anticipo e due inspirazioni spezzate precedono il rilascio del mento. A 1,77 s le labbra tentano di articolare una parola. Il riconoscimento completa il movimento degli zigomi mentre il corpo cede sul vetro.

[almaRig.ts](../src/art/almaRig.ts) controlla le ossa della testa, della mandibola e delle ciocche. Le cinque forme `Terror`, `Blink_L`, `Blink_R`, `Speak` e `Recognise` muovono sia la pelle sia ciglia e sopracciglia. Per ciascun occhio lo shader proietta un raggio rifratto verso il piano dell'iride. Il riflesso si muove sulla cornea. La lacrima percorre una serie di indirizzi della superficie deformata, memorizzati negli extra della mesh della pelle.

[almaBody.ts](../src/art/almaBody.ts) costruisce superfici a sezioni anulari per collo, camice, maniche e mani. Le dita affondano separatamente nell'impronta. Il pigmento si schiarisce soltanto nelle zone sotto pressione. Il vetro scorre fra 6,7 e 8,35 s. La presa parte dopo lo sgombero e segue i polsi visibili. Il secondo passaggio di profondità usa gli stessi vertici delle mani a contatto per avvolgere il bracciale.

## Prove

Le foto private dello strumento di controllo finiscono sotto `test-results/130/alma`. I fotogrammi a 768 × 432 permettono il confronto alla risoluzione di `palms.jpg` della 1.2.0. Il ritaglio da 832 pixel di altezza serve a cercare discontinuità. I provini senza postproduzione usano la medesima camera prospettica del vetro e inquadrature di lato e di tre quarti. L'ospedale, la regia completa dei superstiti e il missaggio si verificano nella cattura del gioco.

La prova numerica ricarica l'asset effettivo e misura normali, UV, somme dei pesi e presenza delle cinque forme. Verifica gli istanti dello sguardo e del mento, la continuità fra impatto ed epilogo, la profondità dei vertici davanti al vetro e il passaggio fra rilascio del vetro e presa dei polsi. Si tratta di campioni di geometria e pose, non di una misura della percezione del giocatore o degli fps in partita.
