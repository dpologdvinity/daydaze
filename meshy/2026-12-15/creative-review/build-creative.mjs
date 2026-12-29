// Build a fresh set of local Daydaze variants while preserving each source GLB.
import {readFile, writeFile, mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import path from "node:path";
import {fileURLToPath} from "node:url";
import * as T from "~/git/daydaze/node_modules/three/build/three.module.js";
import {GLTFLoader} from "~/git/daydaze/node_modules/three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "~/git/daydaze/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js";
import {mergeGeometries} from "~/git/daydaze/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js";
const require = createRequire("~/git/daydaze/package.json");
const sharp = require("sharp");
const root = path.dirname(fileURLToPath(import.meta.url));
const batch = path.dirname(root);
const finishes = {
  lacquer: [.82,.69,.03], enamel: [.68,.84,0], velvet: [.64,1,0], satin: [.88,.89,0],
  porcelain: [.53,.74,0], stone: [.50,1,0], patina: [.77,.94,0], obsidian: [.44,.64,0],
  lit: [.78,.81,.29],
};
const repaired = new Set(["lagoon-links-pearl-obstacle","velvet-moon-stage-crown","galleria-celestial-runway-backdrop","vinyl-vault-sound-crown","east-district-jade-tile-moon-gate"]);
globalThis.self ??= globalThis;
globalThis.createImageBitmap = async (blob) => {
  const image = await sharp(Buffer.from(await blob.arrayBuffer())).metadata();
  return {width:image.width,height:image.height,close(){}};
};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const clamp = (x, max = 1) => Math.min(max, Math.max(0, x));
const lerp = (a,b,t) => a+(b-a)*t;
const pad = (data, byte=0) => Buffer.concat([data,Buffer.alloc((4-data.length%4)%4,byte)]);
const rgb = (hex) => hex.match(/../g).map(str=>parseInt(str,16));
const setName = (hex) => /^#[0-9A-F]{6}$/i.test(hex) ? hex : "#"+hex;
const mix = (left,right,t) => left.map((part,index)=>lerp(part,right[index],t));

function unpack(bytes) {
  if (bytes.toString("utf8",0,4)!=="glTF" || bytes.readUInt32LE(4)!==2 || bytes.readUInt32LE(8)!==bytes.length) throw Error("Invalid source GLB");
  const size = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20,20+size));
  const bin = bytes.subarray(28+size);
  return {doc,original:bin,chunks:[bin],offset:bin.length};
}

function addView(model,data,target) {
  const index=model.doc.bufferViews.length;
  model.doc.bufferViews.push({buffer:0,byteOffset:model.offset,byteLength:data.length,...(target?{target}:{})});
  const padded = pad(data);
  model.chunks.push(padded);
  model.offset+=padded.length;
  return index;
}

function addImage(model,data,name) {
  const image=model.doc.images.push({bufferView:addView(model,data),mimeType:"image/webp",name})-1;
  return model.doc.textures.push({extensions:{EXT_texture_webp:{source:image}}})-1;
}

function pack(model) {
  model.doc.buffers[0].byteLength=model.offset;
  const json=pad(Buffer.from(JSON.stringify(model.doc)),32);
  const header=Buffer.alloc(20);
  header.write("glTF"); header.writeUInt32LE(2,4); header.writeUInt32LE(28+json.length+model.offset,8);
  header.writeUInt32LE(json.length,12); header.write("JSON",16);
  const binHeader=Buffer.alloc(8);
  binHeader.writeUInt32LE(model.offset); binHeader.write("BIN\0",4);
  return Buffer.concat([header,json,binHeader,...model.chunks]);
}

const glaze = new Map([
  ["mermaid-cove-coral-gate",[2,.91]],
  ["mermaid-cove-shell-throne",[3,.42]],
  ["starboard-sail-monument",[2,.80]],
  ["beachside-conch-shower",[3,.58]],
  ["beachside-shell-seat",[2,.62]],
  ["copper-leaf-canopy",[3,.54]],
  ["pulse-suspended-light-crown",[2,.47]],
  ["fairground-mango-comet-cart",[3,.89,"cool"]],
  ["sucre-patisserie-ribbon-counter",[3,.87]],
  ["daydaze-catwalk-golden-step",[0,.67]],
  ["east-district-jade-tile-moon-gate",[3,.68,"cool"]],
  ["fairground-pride-celestial-float",[2,.38]],

]);
function palettePixel(r,g,b,palette,pigment) {
  const max=Math.max(r,g,b), min=Math.min(r,g,b), lum=(.213*r+.715*g+.072*b)/255;
  const sat=(max-min)/Math.max(36,max);
  const colorMix=clamp((r-b+35)/85);
  const [shadow,light,warm,cool]=palette;
  const key=mix(cool,warm,colorMix);
  let neutral=mix(shadow,light,Math.pow(lum,.88));
  if(pigment) {
    const [ink,strength,selection]=pigment;
    const tint=mix(palette[ink],light,clamp(lum-.51)*.7);
    const colorMask=selection==='cool'?clamp((g-r+Math.max(0,b-r)+7)/36):1;
    const lightInk=clamp((lum-.33)*1.7)*strength*colorMask;
    neutral=mix(neutral,tint,lightInk);
  }
  const chroma=lum<.5?mix(shadow,key,.22+lum*1.48):mix(key,light,(lum-.5)*1.40);
  const intensity=clamp((sat-.09)*1.12)*.92;
  return mix(neutral,chroma,intensity).map((value,i)=>Math.round(clamp(lerp(value,[r,g,b][i],.13),255)));
}

async function grade(model,design) {
  const [metal,rough,emissive]=finishes[design.finish];
  const palette=design.colors.map(rgb);
  const pigment=glaze.get(design.name);
  let graded=0;
  model.doc.materials ??= [];
  const needsMaterial=model.doc.meshes.flatMap(mesh=>mesh.primitives).filter(primitive=>primitive.material===undefined);
  if(needsMaterial.length) {
    const index=model.doc.materials.push({name:"Local base finish"})-1;
    for(const primitive of needsMaterial) primitive.material=index;
  }
  for(const material of model.doc.materials) {
    const pbr=material.pbrMetallicRoughness??={};
    const old= pbr.baseColorTexture;
    pbr.roughnessFactor=(pbr.roughnessFactor??1)*rough;
    pbr.metallicFactor=(pbr.metallicFactor??1)*metal;
    if (!old) {
      const color=(design.finish==="obsidian"?palette[1]:palette[3]).map(n=>n/255);
      pbr.baseColorFactor=[...new T.Color().setRGB(...color,T.SRGBColorSpace).toArray(),1];
      if(!pbr.metallicRoughnessTexture) pbr.metallicFactor=design.finish==="obsidian"?.26:.04;
      continue;
    }
    const source=model.doc.textures[old.index];
    const image=model.doc.images[source.source??source.extensions.EXT_texture_webp.source];
    const slot=model.doc.bufferViews[image.bufferView];
    const byteOffset=slot.byteOffset??0;
    const {data,info:{width,height,channels}}=await sharp(model.original.subarray(byteOffset,byteOffset+slot.byteLength)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    if(channels!==4) throw Error("Unexpected base color texture format");
    const newData=Buffer.alloc(data.length);
    const glow=emissive?Buffer.alloc(data.length/4*3):null;
    for(let i=0,j=0;i<data.length;i+=4,j+=3) {
      const r=data[i],g=data[i+1],b=data[i+2];
      const color=palettePixel(r,g,b,palette,pigment);
      newData[i]=color[0];newData[i+1]=color[1];newData[i+2]=color[2];newData[i+3]=data[i+3];
      if(glow) {
        const spread=(Math.max(r,g,b)-Math.min(r,g,b))/255;
        const bright=Math.max(r,g,b)/255;
        const mask=clamp((spread-.16)*2.5)*clamp((bright-.48)*2.3);
        for(let c=0;c<3;c++) glow[j+c]=Math.round(color[c]*mask*(data[i+3]/255));
      }
    }
    const recolor=await sharp(newData,{raw:{width,height,channels:4}}).webp({quality:88,alphaQuality:100}).toBuffer();
    const view=addView(model,recolor);
    image.bufferView=view;
    image.name=design.title+" color";
    if(glow) {
      const mask=await sharp(glow,{raw:{width,height,channels:3}}).webp({quality:87}).toBuffer();
      material.emissiveTexture={index:addImage(model,mask,design.title+" light mask"),texCoord:old.texCoord??0};
      material.emissiveFactor=[emissive,emissive,emissive];
    }
    graded++;
  }
  return graded;
}

function transform(g, center, scale, color) {
  g.scale(scale.x,scale.y,scale.z);
  g.translate(center.x,center.y,center.z);
  const values=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<values.length;i+=3){values[i]=color.r;values[i+1]=color.g;values[i+2]=color.b;}
  g.setAttribute("color",new T.BufferAttribute(values,3));
  return g;
}

function pedestal(shape,edge) {
  if(shape==="square") return new T.BoxGeometry(1,1,1);
  if(shape==="hex") return new T.CylinderGeometry(edge?.48:.42,.5,1,6);
  return new T.CylinderGeometry(edge?.48:.45,.5,1,24);
}

function floatAccessor(model, attr, type, limits) {
  const data=Buffer.from(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength);
  const accessor={bufferView:addView(model,data,34962),componentType:5126,count:attr.count,type};
  if(limits) {
    const values=new T.Box3().setFromBufferAttribute(attr);
    accessor.min=values.min.toArray();
    accessor.max=values.max.toArray();
  }
  return model.doc.accessors.push(accessor)-1;
}

async function embellish(model,sourceBytes,design) {
  if(design.ops==="-") return {pieces:0,triangles:0,details:[]};
  const detached=sourceBytes.buffer.slice(sourceBytes.byteOffset,sourceBytes.byteOffset+sourceBytes.byteLength);
  const object=(await loader.parseAsync(detached,"")).scene;
  const box=new T.Box3().setFromObject(object,true);
  const size=box.getSize(new T.Vector3());
  const center=box.getCenter(new T.Vector3());
  const point=(x,y,z)=>new T.Vector3(center.x+x*size.x,box.min.y+y*size.y,center.z+z*size.z);
  const palette=design.colors.map(hex=>new T.Color(setName(hex)));
  const group=[];
  const ray=new T.Raycaster();
  const trace=(origin,direction) => {
    ray.set(origin,direction);
    return ray.intersectObject(object,true)[0]?.point;
  };
  const bump = (at, radius, shape, shade, elongation=1) => {
    const g=shape==="diamond"?new T.OctahedronGeometry(.5):new T.IcosahedronGeometry(.5,1);
    group.push(transform(g,at,new T.Vector3(radius,radius*elongation,radius),palette[shade]));
  };
  const ornamentSize=Math.min(size.x,size.y);
  const used=[];
  for(const operation of design.ops.split(";")) {
    const [kind,value]=operation.split(":");
    const [shape,...remaining]=value.split(",");
    const args=remaining.map(Number);
    const countBefore=group.length;
    if(kind==="plinth") {
      const [x,z,height]=args;
      group.push(transform(pedestal(shape,false),point(0,height*.24,0),new T.Vector3(size.x*x,size.y*height*.48,size.z*z),palette[0]));
      group.push(transform(pedestal(shape,true),point(0,height*.72,0),new T.Vector3(size.x*x*.91,size.y*height*.52,size.z*z*.91),palette[2]));
    } else if(kind==="orbit") {
      const [tilt,turn,radius,tube,y] = args;
      const major=ornamentSize*radius;
      const ring=new T.TorusGeometry(major,ornamentSize*tube,8,44);
      ring.rotateX(tilt).rotateY(turn);
      group.push(transform(ring,point(0,y,0),new T.Vector3(1,1,1),palette[2+Number(shape)]));
    } else if(kind==="inlay") {
      const [left,right,y,relative]=args;
      const radius=ornamentSize*relative;
      const samples=[];
      for(let i=0;i<11;i++) {
        const x=lerp(left,right,i/10);
        const found=trace(point(x,y,.5+10/size.z),new T.Vector3(0,0,-1));
        if(found) samples.push(found.add(new T.Vector3(0,0,radius*.28)));
      }
      if(samples.length===11 && samples.slice(1).every((p,i)=>p.distanceTo(samples[i])<size.x*.16)) {
        const curve=new T.CatmullRomCurve3(samples);
        const trim=new T.TubeGeometry(curve,36,radius,7,false);
        group.push(transform(trim,new T.Vector3(),new T.Vector3(1,1,1),palette[2+Number(shape)]));
        for(const end of [samples[0],samples[samples.length-1]]) bump(end,radius*2.6,"round",2+Number(shape));
      }
    } else if(kind==="top") {
      const [x,y,z,sx,sy,sz]=args;
      const at=point(x,y,z);
      const base=trace(new T.Vector3(at.x,box.max.y+10,at.z),new T.Vector3(0,-1,0));
      if(base) {
        base.y+=size.y*sy*.26;
        group.push(transform(new T.OctahedronGeometry(.5),base,new T.Vector3(size.x*sx,size.y*sy,size.z*sz),palette[2]));
      }
    } else {
      const count=Number(shape);
      if(kind==="studs") {
        const [left,right,y,relative,which]=args;
        for(let i=0;i<count;i++) {
          const x=lerp(left,right,count===1?.5:i/(count-1));
          const found=trace(point(x,y,.5+10/size.z),new T.Vector3(0,0,-1));
          if(found) bump(found,ornamentSize*relative,"round",2+which);
        }
      } else if(kind==="crest") {
        const [radius,relative,which]=args;
        for(let i=0;i<count;i++) {
          const a=2*Math.PI*i/count;
          const found=trace(point(radius*Math.cos(a),1+10/size.y,radius*Math.sin(a)),new T.Vector3(0,-1,0));
          if(found) bump(found,ornamentSize*relative,"round",2+which);
        }
      } else if(kind==="hang"||kind==="hanglow") {
        const [left,right,z,drop,which]=args;
        for(let i=0;i<count;i++) {
          const x=lerp(left,right,count===1?.5:i/(count-1));
          const found=trace(point(x,-10/size.y,z),new T.Vector3(0,1,0));
          if(!found||(kind==='hang'&&found.y<box.min.y+size.y*drop)) continue;
          const length=size.y*drop*(i%2===0?1:.72);
          const wire=new T.CylinderGeometry(.5,.5,1,6);
          group.push(transform(wire,new T.Vector3(found.x,found.y-length*.29,found.z),new T.Vector3(length*.08,length*.65,length*.08),palette[2+which]));
          bump(found.clone().add(new T.Vector3(0,-length*.72,0)),length*.33,"diamond",2+which,1.45);
        }
      } else throw Error("Unknown detailing operation "+kind);
    }
    if(group.length>countBefore) used.push(kind);
  }
  if(!group.length) return {pieces:0,triangles:0,details:[]};
  // Merge all ornament meshes into one draw call regardless of the number of pieces.
  const united=mergeGeometries(group.map(shape=>shape.index?shape.toNonIndexed():shape));
  if(!united) throw Error("Could not merge ornament geometry");
  const positions=united.getAttribute("position");
  const material=model.doc.materials.push({
    name:design.title+" fittings",
    pbrMetallicRoughness:{metallicFactor:.42,roughnessFactor:.37},
    ...(design.finish==="lit"?{emissiveFactor:[.025,.014,.012]}:{}),
  })-1;
  const mesh=model.doc.meshes.push({name:design.title+" fittings",primitives:[{attributes:{
    POSITION:floatAccessor(model,positions,"VEC3",true),
    NORMAL:floatAccessor(model,united.getAttribute("normal"),"VEC3"),
    COLOR_0:floatAccessor(model,united.getAttribute("color"),"VEC3"),
  },material}]})-1;
  const node=model.doc.nodes.push({name:"Local variant fittings",mesh})-1;
  model.doc.scenes[model.doc.scene??0].nodes.push(node);
  return {pieces:group.length,triangles:positions.count/3,details:used};
}

const notes=(await readFile(path.join(root,"designs.tsv"),"utf8")).trim().split("\n").map(line=>{
  const [name,title,finish,shadow,light,warm,cool,ops,summary]=line.split("\t");
  return {name,title,finish,colors:[shadow,light,warm,cool],ops,summary};
});
const original=JSON.parse(await readFile(path.join(batch,"manifest.json"),"utf8")).assets;
if(notes.length!==original.length||new Set(notes.map(x=>x.name)).size!==original.length) throw Error("Missing or duplicate art direction");
const index=new Map(original.map(row=>[row.name,row]));
const named=process.argv.slice(2);
const selected=named.length?notes.filter(row=>named.includes(row.name)):notes;
const results=[];
for(const design of selected) {
  const origin=index.get(design.name);
  const filename=repaired.has(design.name)?"geometry":"placement";
  const source=path.join("variants",filename,origin.group,design.name+".glb");
  const src=await readFile(path.join(batch,source));
  const model=unpack(src);
  const graded=await grade(model,design);
  const detailing=await embellish(model,src,design);
  model.doc.asset.extras={...(model.doc.asset.extras??{}),daydazeCreativeVariant:{title:design.title,source}};
  const file=path.join("variants","creative",origin.group,design.name+".glb");
  const result=pack(model);
  await mkdir(path.dirname(path.join(batch,file)),{recursive:true});
  await writeFile(path.join(batch,file),result);
  results.push({...design,...detailing,graded,group:origin.group,source,file,sourceSha256:createHash("sha256").update(src).digest("hex"),sha256:createHash("sha256").update(result).digest("hex"),bytes:result.length});
  console.log(design.title,origin.group,detailing.pieces,detailing.triangles,result.length);
}
let replaced=[];
try{replaced=JSON.parse(await readFile(path.join(root,"creative-manifest.json"),"utf8"));}
catch(error){if(error.code!=="ENOENT")throw error;}
const rows=new Map(replaced.map(asset=>[asset.name,asset]));
for(const asset of results) rows.set(asset.name,asset);
await writeFile(path.join(root,"creative-manifest.json"),JSON.stringify(notes.filter(x=>rows.has(x.name)).map(x=>rows.get(x.name)),null,2)+"\n");
