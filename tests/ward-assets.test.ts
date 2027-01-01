import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

for(const [name,triangles,side] of [['carter',18126,1024],['fasce',32074,1536]] as const){
  test(name+' · GLB autonomo, orientamento, tre mappe PBR e mesh reale',async()=>{
    const bytes=await readFile('public/art/v6/'+name+'.glb')
    assert.equal(bytes.readUInt32LE(0),0x46546c67)
    assert.equal(bytes.readUInt32LE(4),2)
    assert.equal(bytes.readUInt32LE(8),bytes.length)
    const end=20+bytes.readUInt32LE(12)
    const header=bytes.toString('utf8',20,end)
    assert.doesNotMatch(header,/https?:|\/Users\/|file:|data:|tripo_node|\.blend/i)
    const glb=JSON.parse(header)
    assert.equal(glb.buffers.length,1)
    assert.equal(glb.buffers[0].uri,undefined)
    assert.equal(end+8+bytes.readUInt32LE(end),bytes.length)
    assert.equal(glb.meshes.length,1)
    const prim=glb.meshes[0].primitives[0],pos=glb.accessors[prim.attributes.POSITION]
    assert.equal(glb.accessors[prim.indices].count,triangles*3)
    assert.equal(glb.accessors[prim.attributes.NORMAL].count,pos.count)
    assert.equal(glb.accessors[prim.attributes.TEXCOORD_0].count,pos.count)
    for(let i=0;i<3;i++)assert.ok(pos.max[i]-pos.min[i]>.4)
    if(name==='carter'){
      assert.ok(pos.max[2]<-.04)
      assert.ok(pos.min[1]+.079>-.81)
    }else{
      assert.ok(pos.max[1]<-.44)
      assert.ok(pos.min[1]>-1)
    }
    const mat=glb.materials[prim.material],pbr=mat.pbrMetallicRoughness
    const sources=new Set([pbr.baseColorTexture,mat.normalTexture,pbr.metallicRoughnessTexture].map(t=>glb.textures[t.index].source))
    assert.equal(sources.size,3)
    assert.equal(glb.images.length,3)
    for(const i of sources){
      const img=glb.images[i],view=glb.bufferViews[img.bufferView]
      assert.equal(img.uri,undefined)
      assert.equal(img.mimeType,'image/png')
      const start=end+8+(view.byteOffset??0)
      assert.ok(start+view.byteLength<=bytes.length)
      assert.equal(bytes.readUInt32BE(start),0x89504e47)
      assert.equal(bytes.readUInt32BE(start+16),side)
      assert.equal(bytes.readUInt32BE(start+20),side)
    }
  })
}
