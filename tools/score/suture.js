// Eseguire con ossia score 3.9.1 --script. OUT viene fornito da run.py.
var scene = Score.find('Scenario.1')
if (scene) Score.remove(scene)
var root = Score.rootInterval()
Score.setIntervalDuration(root, 14000 * 705600)
var proc = Score.createProcess(root, "Automation (float)", "")
var pts = [[0,0]]
var hits = [0.71,1.63,2.52,3.54,4.35,5.58,6.45,6.99,7.53,8.32,9.43,10.36,11.56,12.41,13.43]
for(var i=0;i<hits.length;i++){
  var x = hits[i]/14
  pts.push([x-.015,0],[x,1],[x+.021,0])
}
pts.push([1,0])
Score.setCurvePoints(proc,pts)
Score.saveAs(OUT)
