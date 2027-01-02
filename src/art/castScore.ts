/** Costume block, age, posture and two pieces of business per actor.
 * The portrait and timing derive from the stable role, never the order
 * of the draw. A mark of 0 on the first two columns is a preserved take. */
type Still='count'|'guard'|'tap'|'read'|'call'|'anchor'|'sing'|'reach'|'watch'
type Release='pass'|'polish'|'pull'|'climb'|'knock'|'jump'|'breath'|'point'|'wipe'|'return'|'fold'|'sign'|'listen'|'bow'|'step'|'turn'|'play'|'hide'|'kiss'|'beat'
type Loss='snap'|'flatten'|'slam'|'drown'|'drop'|'choke'|'burn'|'drain'|'stop'|'freeze'|'hang'|'pierce'|'charge'|'wind'|'bite'|'echo'
type Part=readonly [costume:number,age:number,build:number,token:string,wait:Still,rescue:Release,loss:Loss]
const breakdown={
  V001:[0,0,0,'keys','anchor','pass','snap'],
  V002:[0,52,-.18,'portrait','guard','polish','flatten'],
  V003:[5,28,.32,'coin','sing','pull','snap'],
  V004:[7,39,.2,'badge','call','climb','slam'],
  V005:[6,66,.44,'ring','tap','knock','drown'],
  V006:[13,32,-.61,'coin','count','jump','drop'],
  V007:[9,56,.56,'phone','call','breath','choke'],

  V008:[1,0,0,'wrench','anchor','knock','slam'],
  V009:[2,36,-.21,'lace','guard','wipe','burn'],
  V010:[6,58,.21,'ring','tap','climb','drown'],
  V011:[13,49,-.47,'foil','reach','pull','drop'],
  V012:[11,55,.77,'recipes','guard','fold','drain'],
  V013:[9,35,.27,'tape','tap','beat','drown'],
  V014:[12,43,.6,'tile','count','polish','stop'],

  V015:[2,0,0,'wheel','anchor','pull','drop'],
  V016:[6,64,.07,'ticket','read','fold','slam'],
  V017:[0,57,-.39,'pins','reach','return','flatten'],
  V018:[12,27,.56,'flower','guard','sign','flatten'],
  V019:[13,42,-.22,'string','sing','play','drop'],
  V020:[5,35,.37,'film','watch','climb','drown'],
  V021:[4,51,.1,'tag','call','pass','choke'],

  V022:[3,0,0,'band','reach','sign','choke'],
  V023:[7,64,-.42,'crocus','guard','breath','stop'],
  V024:[12,38,.51,'brace','reach','pull','drown'],
  V025:[13,54,.31,'book','read','return','drop'],
  V026:[11,49,.55,'buckle','guard','wipe','choke'],
  V027:[6,69,-.61,'keysIvory','tap','play','stop'],
  V028:[8,61,-.13,'chart','call','point','burn'],

  V029:[4,0,0,'glasses','watch','polish','burn'],
  V030:[0,66,.74,'cloth','anchor','turn','flatten'],
  V031:[5,29,.26,'wheel','sing','climb','drown'],
  V032:[1,37,-.3,'seal','tap','pass','choke'],
  V033:[12,59,.8,'cloth','reach','sign','flatten'],
  V034:[2,28,-.48,'fan','count','sign','choke'],
  V035:[9,49,.2,'watch','watch','listen','stop'],

  V036:[5,0,0,'letter','guard','pass','freeze'],
  V037:[4,61,.58,'book','read','breath','freeze'],
  V038:[6,41,-.09,'pencil','tap','point','flatten'],
  V039:[8,34,-.51,'vial','guard','hide','drain'],
  V040:[12,57,.48,'knot','anchor','pull','drown'],
  V041:[2,36,-.17,'camera','watch','breath','freeze'],
  V042:[5,47,.79,'mail','reach','return','choke'],

  V043:[6,0,0,'register','read','pass','flatten'],
  V044:[0,65,-.08,'thread','guard','wipe','choke'],
  V045:[14,30,.19,'chart','count','pull','flatten'],
  V046:[7,45,-.58,'card','read','sign','stop'],
  V047:[5,56,.62,'portrait','watch','polish','stop'],
  V048:[2,40,-.36,'pencil','tap','breath','drown'],
  V049:[6,52,.71,'letter','reach','return','stop'],

  V050:[7,0,0,'string','sing','beat','snap'],
  V051:[6,66,-.13,'bell','anchor','bow','hang'],
  V052:[2,48,-.39,'brush','watch','return','drain'],
  V053:[14,42,.49,'keysIvory','tap','play','flatten'],
  V054:[0,67,.4,'thimble','count','fold','pierce'],
  V055:[3,74,-.7,'keys','guard','pass','stop'],
  V056:[13,57,-.16,'score','sing','bow','choke'],

  V057:[8,0,0,'needle','anchor','pull','pierce'],
  V058:[12,34,.43,'brace','sing','breath','drown'],
  V059:[8,45,-.32,'tongs','count','fold','stop'],
  V060:[5,55,.22,'tile','guard','turn','flatten'],
  V061:[13,31,-.34,'thread','call','kiss','choke'],
  V062:[6,59,.09,'watch','tap','beat','stop'],
  V063:[8,52,.28,'tape','guard','breath','choke'],

  V064:[9,0,0,'match','reach','pull','charge'],
  V065:[1,39,.61,'torch','anchor','pass','drop'],
  V066:[7,41,-.19,'phone','call','breath','choke'],
  V067:[5,33,.35,'link','reach','kiss','drop'],
  V068:[9,27,-.23,'jack','watch','listen','stop'],
  V069:[12,57,.44,'helmet','tap','knock','flatten'],
  V070:[2,45,.22,'ribbon','anchor','fold','wind'],

  V071:[10,0,0,'tag','tap','pass','drain'],
  V072:[10,51,.5,'gauge','watch','breath','drown'],
  V073:[0,64,.81,'sheet','guard','pull','drown'],
  V074:[5,47,.24,'portrait','reach','turn','drain'],
  V075:[13,36,-.46,'card','call','breath','drown'],
  V076:[6,59,-.34,'bulb','guard','hide','slam'],
  V077:[2,35,.27,'book','tap','pull','drown'],

  V078:[11,0,0,'tag','reach','point','flatten'],
  V079:[7,39,-.44,'flower','guard','pass','burn'],
  V080:[6,58,.46,'glasses','read','return','stop'],
  V081:[4,47,.35,'cloth','anchor','step','freeze'],
  V082:[12,39,.58,'keys','tap','hide','bite'],
  V083:[13,63,-.26,'mirror','watch','turn','flatten'],
  V084:[3,71,-.54,'notice','read','polish','echo'],

  V085:[12,0,0,'mask','guard','pass','bite'],
  V086:[1,40,.79,'wedge','anchor','wipe','flatten'],
  V087:[6,59,.16,'register','read','fold','pierce'],
  V088:[2,38,-.16,'negative','watch','hide','drain'],
  V089:[14,68,-.46,'fork','sing','beat','stop'],
  V090:[0,52,.43,'shard','guard','hide','choke'],
  V091:[12,44,.68,'stethoscope','count','knock','echo'],

  V092:[15,58,-.34,'letter','reach','return','stop'],
  V093:[5,56,.52,'hat','call','bow','drop'],
  V094:[0,68,.4,'measure','guard','wipe','choke'],
  V095:[6,53,-.42,'ticket','sing','fold','echo'],
  V096:[2,35,-.28,'film','count','sign','wind'],
  V097:[14,56,.27,'bell','anchor','hide','stop'],
  V098:[13,44,-.38,'map','read','point','slam'],
  V099:[6,72,.19,'watch','watch','listen','stop'],
  V100:[13,0,0,'thread','call','breath','choke']
} as const satisfies Record<string,Part>
export type Token=(typeof breakdown)[keyof typeof breakdown][3]
export function part(id:string):Part & {3:Token}{
  return breakdown[id as keyof typeof breakdown]
}
export const serial=(id:string)=>Number(id.slice(1))
export function signature(id:string,channel=1){
  const n=serial(id)
  const raw=Math.sin(9.813*n+1.714*channel+n*channel*.327)*471.387
  return raw-Math.floor(raw)
}
