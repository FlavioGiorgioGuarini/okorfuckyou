"""16 bars per scene. Pitch in MIDI, offsets in sixteenths.
P: pulse, T: tension, X: impact, B: breakdown, F: fill, H: half-time."""
from typing import NamedTuple

class Cut(NamedTuple):
    title: str
    bpm: int
    root: int
    pitch_drop: int
    crunch: float
    subs: str
    swing: float
    hats: str
    accent: str
    motif: str
    notes: tuple
    osc: int
    ratio: float
    chord: tuple
    arrangement: str

SCORE = [
    Cut("Timbro a secco",124,29,116,2.1,"2a",.09,"267ae","4c","039c",(0,7,-1,0,12),2,1.008,(0,7,13),"HHPPTTPFXXTTHHBF"),
    Cut("L'asola",128,27,178,3.8,"37bf",.01,"1369be","69d","25a",(0,1,6,5),0,3.43,(0,1,13),"HHTTHHTTPPXFTXXB"),
    Cut("Porta tagliafuoco",130,31,96,2.7,"26ae",.06,"267ae","4c","06ae",(0,3,7,6,0,-1),2,1.496,(0,3,7),"PPTFXXTTBPPTXXTF"),
    Cut("Vetro cavo",133,28,139,3.1,"39e",.18,"2569ade","47c","357d",(0,12,1,13,0,7),0,5.067,(0,12,13),"TTPPXXXFBHHTTXXF"),
    Cut("Calce",136,30,190,2.8,"26bde",.12,"1267aef","3b","27be",(0,-5,0,3,-2,7),3,.505,(0,5,10),"XTPFTTXXBBPTXXTF"),
    Cut("Bocca di lupo",139,26,158,4.1,"26ce",.07,"2367ae","4cd","0358b",(0,-1,6,0,1,7,0),1,2.03,(0,6,12),"PPPXTHHTXTXFBBTX"),
    Cut("Ago nel rame",142,32,127,3.9,"279ae",.22,"2679bde","49c","149c",(0,-7,0,-1,11,6),2,2.72,(0,4,11),"TXXFHTTXPPPFXXBB"),
    Cut("Scavo cieco",145,29,215,3.3,"27af",.03,"2567abe","6e","06c",(0,1,-1,7,-5,1),3,1.47,(0,1,8),"XPPTXTXFBHTTXXFX"),
    Cut("Fosso comune",148,27,178,4.6,"267abf",.11,"23689be","4bc","257ac",(0,0,3,2,0,-5,-6),1,3.003,(0,3,6),"TTPFXXHXBBXTXXXF"),
    Cut("Nervi scoperti",151,31,202,4.5,"2679ae",.19,"12679aef","37c","259d",(0,12,-1,7,1),2,4.2,(0,7,8),"XHHFTTXXBPTXXFXT"),
    Cut("Stomaco d'acciaio",154,28,236,4.1,"36abe",.14,"2567adef","4ac","0379e",(0,-1,7,6,12,-1,0,1),0,1.993,(0,6,13),"TTXFXXPFBBTXXTXX"),
    Cut("Cella frigorifera",157,30,171,5.1,"236aef",.0,"1236abde","369c","16ad",(0,1,12,13,-1,6),3,3.54,(0,1,5),"XTXXTHHFXPXTBBXF"),
    Cut("Sotto la lingua",160,33,213,4.8,"267bde",.09,"235679ae","4cef","0369cf",(0,0,-5,-3,-1,6),2,.998,(0,7,14),"PXTXBBXFHXXFTTXX"),
    Cut("Recisione",163,29,255,5.2,"2579af",.16,"2679adef","259c","248bc",(0,1,0,7,6,-6,5),1,4.31,(0,1,11),"XTPFXXTXXBHFXTXX"),
    Cut("Ultima falange",166,31,225,5.8,"2367ae",.04,"12567abef","47bce","1368bd",(0,12,3,1,0,6,-1),3,2.085,(0,6,7),"XXTFPXXFHHXBXXTX"),
    Cut("Lacerazione",170,28,278,6.1,"2367abef",.1,"235679abef","369cf","02579ce",(0,12,0,-1,6,0,1,-1),2,5.1,(0,1,6),"XXFTXXXFHBXXFXXX"),
    Cut("Pietà inversa",134,30,108,2.45,"26ae",.04,"26ae","48c","06b",(0,7,14,10,5,3,2),1,1.503,(0,5,9,14),"HHTXPPTTBBHHXXTP"),
    Cut("Debito residuo",152,27,192,3.7,"36ade",.21,"1679ae","49bc","369d",(0,-5,2,7,0,-1),0,2.618,(0,2,10),"TXHHXXPFHTTBXHPT"),
    Cut("Pelle nuova",174,29,319,6.8,"237abde",.02,"1235679bef","34bcf","03689bf",(0,0,6,0,3,-1,-1,12),3,6.51,(0,1,6,13),"XXFXXXHXXFXXBXXX"),
]
