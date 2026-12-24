// Run from any directory with Node 18+. This is a DCC interchange export.
// The web renderer still builds all four LODs from the shared model function.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { model } from '../src/birds.js'

const folder = new URL('../models/', import.meta.url)
mkdirSync(folder, {recursive:true})
const linear = c => c <= .04045 ? c / 12.92 : ((c+.055) / 1.055) ** 2.4
const align = length => (length+3) & ~3
const limb = ['Body', 'Wing', 'Tail', 'Eyes', 'Bill and markings', 'Talons']
const stride = {SCALAR:1,VEC2:2,VEC3:3}

function exportSpecies(eagle) {
  const name = eagle ? 'Golden eagle' : 'European starling'
  const metres = eagle ? 1.075 : .206
  const source = model(3,eagle)
  const {position, normal, pigment, plume, part} = source.attributes
  const index = source.index.array
  const faces = new Map()
  let skipped = 0

  // Keep the wings separately selectable and give feather layers their own
  // material slots. The optional captured starling (part 6) stays in-game.
  for(let offset=0;offset<index.length;offset+=3) {
    const tri = [...index.subarray(offset,offset+3)]
    const first = tri[0], k = part.getX(first)
    assert(tri.every(i=>part.getX(i)===k))
    if(k===6) { skipped++; continue }
    const feathers = plume.getZ(first)>0
    assert(tri.every(i=>(plume.getZ(i)>0)===feathers))
    const side = k===1 ? position.getX(first)<0 ? ' L' : ' R' : ''
    const label = limb[k]+side+(feathers ? ' feathers':'')
    if(!faces.has(label))faces.set(label,{points:[],k,feathers})
    faces.get(label).points.push(...tri)
  }

  const root = {name,children:[],extras:{unit:'metre',halfSpanScale:metres,species:eagle?'Aquila chrysaetos':'Sturnus vulgaris'}}
  const doc = {
    asset:{version:'2.0',generator:'Murmuration • tools/export-birds.mjs'},
    scene:0,scenes:[{nodes:[0]}],nodes:[root],meshes:[],materials:[],
    buffers:[],bufferViews:[],accessors:[]
  }
  const chunks = []
  let length = 0
  function accessor(data,type,indices=false,bounds=false){
    const componentType=indices ? 5123 : 5126 // UNSIGNED_SHORT / FLOAT
    const width=indices ? 2 : 4
    const array=Buffer.alloc(align(data.length*width))
    const count=data.length/stride[type]
    assert(Number.isInteger(count) && count>0)
    const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity]
    for(let i=0;i<data.length;i++){
      const n=data[i]
      assert(Number.isFinite(n))
      if(indices)array.writeUInt16LE(n,i*2)
      else array.writeFloatLE(n,i*4)
      if(bounds){
        const j=i%3, val=array.readFloatLE(i*4)
        lo[j]=Math.min(lo[j],val)
        hi[j]=Math.max(hi[j],val)
      }
    }
    const bufferView=doc.bufferViews.push({
      buffer:0, byteOffset:length, byteLength:width*data.length, target:indices?34963:34962
    })-1
    length+=array.length
    chunks.push(array)
    return doc.accessors.push({bufferView,type,componentType,count,...(bounds?{min:lo,max:hi}:{})})-1
  }

  for(const [label,{points,k,feathers}] of faces){
    const P=[],N=[],C=[],UV=[],I=[],remap=new Map()
    for(const id of points){
      if(!remap.has(id)){
        remap.set(id,remap.size)
        const u=plume.getX(id), v=plume.getY(id), wear=plume.getZ(id)
        for(let j=0;j<3;j++){
          P.push(position.array[id*3+j]*metres)
          N.push(normal.array[id*3+j])
          // Approximate worn margins and the pale shaft in vertex colours.
          // glTF COLOR_0 uses linear values, the WebGL shader uses sRGB.
          const abrasion=feathers && Math.abs(u)>.9 && v>.48 ? [.057,.043,.027][j]*wear : 0
          C.push(linear(Math.min(1,pigment.array[id*3+j]+abrasion)))
        }
        if(feathers)UV.push(.5+.5*u,1-v)
      }
      I.push(remap.get(id))
    }
    const attributes={POSITION:accessor(P,'VEC3',false,true),NORMAL:accessor(N,'VEC3'),COLOR_0:accessor(C,'VEC3')}
    if(feathers)attributes.TEXCOORD_0=accessor(UV,'VEC2')
    const material=doc.materials.push({
      name:name+' • '+label,doubleSided:true,
      pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:k===3?.16:feathers?.48:.61}
    })-1
    const primitive={attributes,indices:accessor(I,'SCALAR',true),material}
    const mesh=doc.meshes.push({name:label,primitives:[primitive]})-1
    root.children.push(doc.nodes.push({name:label,mesh,extras:{part:k,isFeatherLayer:feathers}})-1)
  }

  doc.buffers.push({byteLength:length})
  const bytes=Buffer.from(JSON.stringify(doc))
  const json=Buffer.alloc(align(bytes.length),32)
  bytes.copy(json)
  const header=Buffer.alloc(20)
  header.write('glTF',0)
  header.writeUInt32LE(2,4)
  header.writeUInt32LE(28+json.length+length,8)
  header.writeUInt32LE(json.length,12)
  header.write('JSON',16)
  const binary=Buffer.alloc(8)
  binary.writeUInt32LE(length,0)
  binary.write('BIN',4)
  const file = new URL(eagle?'eagle.glb':'starling.glb',folder)
  writeFileSync(file,Buffer.concat([header,json,binary,...chunks]))
  source.dispose()
  verify(file,index.length/3-skipped,eagle)
}

// Re-read the on-disk bytes. Catch invalid chunk lengths, out-of-bounds
// indices, incorrect unit conversions, and missing attributes before handoff.
function verify(file,expected,eagle){
  const b=readFileSync(file)
  assert.equal(b.toString('ascii',0,4),'glTF')
  assert.equal(b.readUInt32LE(4),2)
  assert.equal(b.readUInt32LE(8),b.length)
  const end=20+b.readUInt32LE(12)
  const doc=JSON.parse(b.toString('utf8',20,end))
  assert.equal(b.readUInt32LE(end),doc.buffers[0].byteLength)
  assert.equal(end+8+doc.buffers[0].byteLength,b.length)
  assert(doc.nodes.every(node=>node.extras.part!==6))
  const data = i=>{
    const a=doc.accessors[i], v=doc.bufferViews[a.bufferView], index=a.componentType===5123
    assert.equal(v.byteOffset%4,0)
    assert.equal(v.byteLength,(index?2:4)*a.count*stride[a.type])
    assert(v.byteOffset+v.byteLength<=doc.buffers[0].byteLength)
    const start=end+8+v.byteOffset
    return Array.from({length:a.count*stride[a.type]},(_,j)=>index?b.readUInt16LE(start+2*j):b.readFloatLE(start+4*j))
  }
  let triangles=0, vertices=0, extent=0
  for(const mesh of doc.meshes){
    const {attributes:a,indices}=mesh.primitives[0]
    const p=data(a.POSITION), c=data(a.COLOR_0), n=data(a.NORMAL), i=data(indices)
    assert.equal(c.length,p.length)
    assert.equal(n.length,p.length)
    assert(c.every(x=>x>=0 && x<=1))
    assert(i.every(j=>j<p.length/3))
    assert.equal(new Set(i).size,p.length/3)
    if(a.TEXCOORD_0!==undefined)assert(data(a.TEXCOORD_0).every(x=>x>=0 && x<=1))
    for(let j=0;j<p.length;j+=3){
      assert(Math.abs(Math.hypot(n[j],n[j+1],n[j+2])-1)<1e-5)
      extent=Math.max(extent,Math.abs(p[j]))
    }
    triangles+=i.length/3
    vertices+=p.length/3
  }
  assert.equal(triangles,expected)
  const span=2*extent
  assert(eagle?span>2 && span<2.4:span>.39 && span<.44)
  console.log(doc.nodes[0].name, {vertices,triangles,spanMetres:+span.toFixed(3),bytes:b.length})
}

exportSpecies(false)
exportSpecies(true)
