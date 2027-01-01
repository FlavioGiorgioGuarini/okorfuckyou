// Build only the seven named deliverables. The opening and rehearsal footage
// stay private. Run after tools/master.mjs and its same-seed PROBES pass.
import {readFile,writeFile,mkdir,copyFile,stat,link,rename} from 'node:fs/promises'
import {constants} from 'node:fs'
import {execFileSync as exec} from 'node:child_process'
import assert from 'node:assert/strict'
const rows=[
 ['bite','03 · terza morte','Il morso','Una scheggia resta sul filo. Il dente mancante tornerà nelle fauci.','Lo smalto si spezza dietro i punti, sulla stessa arcata del finale.',.042],
 ['eye','06 · sesta morte','La grata','Segui il riflesso della lampada. La barra si piega, la pupilla resta ferma.','L’ombra della barra attraversa la cornea e il bordo umido della palpebra.',.042],
 ['fall','09 · nona morte','Il traverso','Una goccia cade nel vuoto. Arriva il colpo dal basso, poi la ruggine.','Il guanto arretra mentre il traverso assorbe il peso.',.042],
 ['plate','12 · dodicesima morte','Il secondo perno','Guarda il carrello in alto. La seconda battuta ferma la corsa.','Perno, gancio e ferita sotto la stessa luce radente.',.042],
 ['palms','Pacifist · 14 salvi','La sutura','Alma è dietro il vetro. Il suo respiro rallenta quando riconosce le tue mani.','I palmi arrivano prima delle dita. I guanti rispondono più in basso.',.125],
 ['double','Neutral · 11 salvi','La conta','Il tuo doppio emerge dall’acqua. Chi cammina oltre le grate ricorda i posti vuoti.','I superstiti attraversano il corridoio su piani diversi. Il doppio riemerge alle loro spalle.',12.55],
 ['reverse','Genocide · 14 morti','La fame','La luce passa tra i denti. Dall’altra parte del buio qualcuno ricomincia a correre.','La camera è dentro la stessa arcata vista durante il morso. Cerca l’incisivo scheggiato.',13.3]
]
const dir='public/sala/v130/',root='test-results/130/'
await mkdir(dir,{recursive:true})
const films=[]
for(const [key,section,title,description,comment,t] of rows){
 const {fps,seconds,frames,contact,streams}=JSON.parse(await readFile(root+'masters/'+key+'.json'))
 const master=root+'masters/'+key+'.mp4'
 assert.equal(streams[0].width,3840)
 assert.equal(streams[0].height,2160)
 assert.equal(streams[0].avg_frame_rate,'24/1')
 assert.ok(Math.abs((frames/fps)-seconds)<.0001)
 for(const [tag,sub]of [['prima','original'],['dopo','stagecheck']]){
   const src=root+sub+'/'+key+'-'+t.toFixed(3)+'.jpg'
   await copyFile(src,dir+key+'-'+tag+'.jpg',constants.COPYFILE_FICLONE)
 }
 const video=dir+key+'-uhd.mp4',hd=dir+key+'-hd.mp4'
 if(process.env.LINK_MASTERS==='1'){
   // Only on a shared volume, after the final mux. Replacing a previous
   // link must never truncate the output of the renderer.
   await link(master,video+'.new')
   await rename(video+'.new',video)
 }else{
   await copyFile(master,video+'.new',constants.COPYFILE_FICLONE)
   await rename(video+'.new',video)
 }
 const codec=process.platform==='darwin'?['-c:v','h264_videotoolbox','-b:v','5400k','-allow_sw','1']:['-c:v','libx264','-preset','medium','-crf','18','-threads','2']
 exec('ffmpeg',['-v','error','-y','-threads','2','-filter_threads','1','-i',master,'-vf','scale=1920:1080:flags=lanczos,format=yuv420p',...codec,'-g','24','-c:a','copy','-movflags','+faststart',hd],{stdio:'inherit'})
 for(const file of [video,hd]){
   const meta=JSON.parse(exec('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,nb_frames,duration,sample_rate,avg_frame_rate','-of','json',file])).streams
   assert.equal(+meta[0].nb_frames,frames)
   assert.equal(meta[0].avg_frame_rate,fps+'/1')
   assert.equal(meta[0].width,file===hd?1920:3840)
   assert.equal(meta[1].codec_name,'aac')
   assert.ok(meta.every(s=>Math.abs(+s.duration-seconds)<.026))
   assert.ok((await stat(file)).size<99000000)
 }
 films.push({key,section,title,description,note:'1024 × 576 · '+t.toFixed(3).replace('.',',')+' s dopo l’impatto. '+comment,fps,seconds,contact})
 console.log(key,frames,seconds,(await stat(video)).size,(await stat(hd)).size)
}
await writeFile(dir+'catalogo.js','export const films='+JSON.stringify(films,null,2)+'\n')
