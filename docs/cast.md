# Attori degli epiloghi

## Esportazione

Dal progetto con le dipendenze già installate, eseguire `node tools/cast-build.mjs`. Il generatore locale costruisce il personaggio originale in metri lungo +Y con sguardo verso +Z, prepara la gerarchia di 18 ossa e scrive `public/art/cast.glb`. Il file conserva i pesi, le UV, le normali raccordate alla cucitura, le forme di presa destra e sinistra, la flessione dei gomiti e il respiro. Il corpo base usa 7.637 vertici e 13.046 triangoli.

Per modificare il modello in Blender importare il GLB e isolare il nodo `Ward`, un solo `HairN` e gli accessori `TokenN` previsti da `wardrobe` in `src/art/castMotion.ts`. I pezzi condividono lo scheletro. L'esportatore rigenera anche i pezzi alternativi, perciò le modifiche da mantenere vanno riportate nel generatore. La proprietà per vertice `_CLOTH` codifica classe del materiale e occlusione. Il materiale grigio del GLB facilita l'ispezione, mentre il gioco sostituisce la luce e i tessuti in `castLight.ts`. Le curve degli attori dipendono dal verdetto e dal tempo di scena, valutato anche dopo una pausa. Il GLB contiene il rig, le traiettorie sono nel codice del gioco.

## Regia e verifiche

- **Pacifist**. La mano di Lea raggiunge il perno prima che la manovella ruoti fra 6,36 e 7,44 s. Le sbarre raggiungono il fine corsa a 8,35 s. La presa di Alma parte da quel momento. Alla fine le persone superano la soglia e il primo piano conserva l'ago.
- **Neutral**. L'ordine delle persone vive determina chi sfiora la grata, chi si ferma e chi passa dietro l'anta. Se resta un solo superstite, la stessa persona sosta e cerca l'assente. Il passo viene calcolato dalla distanza, con una fase di doppio appoggio durante la sosta.
- **Genocide**. Un quindicesimo attore si sbilancia prima di partire verso l'occhio. Le sole luci della scena danno rilievo ai vestiti. Le ombre di contatto e le piccole increspature sono superfici locali sul piano bagnato.

Eseguire `node --import tsx --test tests/art-epilogue.ts` e `npx --no-install tsc --noEmit`. La prova controlla l'identità dei vivi sui 16.384 registri, due gruppi diversi di sette, l'uscita dal replay e le posizioni dei vertici del GLB. Sul perno verifica cinque dita in 91 pose. Per l'appoggio verifica le suole su sei interpreti. La distanza dei busti viene campionata a 20 Hz per tutte le coppie compatibili di rango e identità. Il controllo dei busti è un'approssimazione ellittica dello spazio occupato.

`node tools/cast-inspect.mjs` apre un solo Chrome locale senza richiedere la webcam. Salva i provini a 1024 × 576, profilo Cinema senza grana, nella cartella ignorata `test-results/130/cast`. Per una verifica mirata passare i nomi dei piani, per esempio `node tools/cast-inspect.mjs opening grate bars solo`. I piani `fingers`, `post`, `ankle` e `bars` usano lenti di ispezione laterali senza elaborazione finale. I fotogrammi di prova sono separati dalle riprese di gioco e dai master.
