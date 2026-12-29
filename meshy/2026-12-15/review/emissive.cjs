// Add local night materials using masks derived from the existing atlas.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('~/git/daydaze/node_modules/sharp');

const review = __dirname;
const batch = path.dirname(review);
const rules = [
  ['skyline','moon-glass-cupola','Blue glazing',[0.10,0.28,0.74],(r,g,b)=>Math.min(b-r-24,b-g-14,b-47)*8],
  ['nightlife','pulse-faceted-portal','Magenta light channels',[0.72,0.10,0.48],(r,g,b)=>Math.min(r-g-27,b-g-18,r-73)*8],
  ['shore','mermaid-cove-pearl-luminaire','Pearl glow',[0.64,0.49,0.37],(r,g,b)=>Math.min(Math.min(r,g,b)-177,45-(Math.max(r,g,b)-Math.min(r,g,b)))*8],
];
function padded(buffer, byte) {
  return Buffer.concat([buffer,Buffer.alloc((4-buffer.length%4)%4,byte)]);
}
(async()=>{
  const manifest=[];
  for (const [group,name,label,emissiveFactor,weight] of rules) {
    const source=path.join('variants','placement',group,name+'.glb');
    const bytes=fs.readFileSync(path.join(batch,source));
    const jsonSize=bytes.readUInt32LE(12);
    const model=JSON.parse(bytes.subarray(20,20+jsonSize));
    const bin=bytes.subarray(28+jsonSize);
    const material=model.materials[0];
    const base=model.textures[material.pbrMetallicRoughness.baseColorTexture.index];
    const image=model.images[base.source??base.extensions.EXT_texture_webp.source];
    const view=model.bufferViews[image.bufferView];
    const off=view.byteOffset??0;
    const {data,info:{width,height,channels}}=await sharp(bin.subarray(off,off+view.byteLength)).removeAlpha().raw().toBuffer({resolveWithObject:true});
    if (channels!==3) throw Error('Unexpected atlas layout');
    const pixels=Buffer.alloc(width*height*3);
    let affected=0;
    for (let i=0;i<data.length;i+=3) {
      const alpha=Math.max(0,Math.min(255,Math.round(weight(data[i],data[i+1],data[i+2]))));
      if (alpha>0) affected++;
      pixels.fill(alpha,i,i+3);
    }
    if (affected<width*height*0.001||affected>width*height*0.6) throw Error('Unexpected mask occupancy for '+name+' '+affected);
    const mask=await sharp(pixels,{raw:{width,height,channels:3}}).webp({lossless:true}).toBuffer();
    const start=bin.length;
    const merged=padded(Buffer.concat([bin,mask]),0);
    model.buffers[0].byteLength=merged.length;
    const bufferView=model.bufferViews.push({buffer:0,byteOffset:start,byteLength:mask.length})-1;
    const textureImage=model.images.push({bufferView,name:label,mimeType:'image/webp'})-1;
    const index=model.textures.push({sampler:base.sampler,extensions:{EXT_texture_webp:{source:textureImage}}})-1;
    material.emissiveFactor=emissiveFactor;
    material.emissiveTexture={index};
    const json=padded(Buffer.from(JSON.stringify(model)),32);
    const header=Buffer.alloc(20);
    header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+merged.length,8);
    header.writeUInt32LE(json.length,12);header.write('JSON',16);
    const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(merged.length);binHeader.write('BIN\0',4);
    const file=path.join('variants','night-material',group,name+'.glb');
    fs.mkdirSync(path.dirname(path.join(batch,file)),{recursive:true});
    fs.writeFileSync(path.join(batch,file),Buffer.concat([header,json,binHeader,merged]));
    manifest.push({name,source,file,label,affectedFraction:+(affected/(width*height)).toFixed(3)});
  }
  fs.writeFileSync(path.join(review,'night-material-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(manifest);
})().catch(err=>{console.error(err);process.exitCode=1});
