// Recheck placement copies with Daydaze's GLB loader.
const fs=require('node:fs');
const path=require('node:path');
const {promisify}=require('node:util');
const run=promisify(require('node:child_process').execFile);
const root=path.dirname(__dirname);
const check='~/git/daydaze/art/lib/blender/qa_glb.mjs';
const variants=JSON.parse(fs.readFileSync(path.join(__dirname,'placement-manifest.json')));
const modelInfo=new Map(JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))).assets.map(row=>[row.name,row]));
const night=JSON.parse(fs.readFileSync(path.join(__dirname,'night-material-manifest.json')));

async function verify(item) {
  const input=modelInfo.get(item.name);
  const args=[check,path.join(root,item.file),'--max-tex','1024','--max-tris',String(input.request.target_polycount),'--json'];
  if(item.mount!=='floor') args.push('--no-ground');
  const {stdout}=await run(process.execPath,args);
  const stats=JSON.parse(stdout.split('\n').find(line=>line.startsWith('{')));
  if(!item.target_axis) return {name:item.name,file:item.file,stats};
  const axis='xyz'.indexOf(item.target_axis);
  if(Math.abs(stats.bboxMeters[axis]-item.target_meters)>.002) throw Error('Size mismatch: '+item.name);
  return {name:item.name,file:item.file,stats};
}
(async()=>{
  const all=[...variants,...night];
  const start=Number(process.argv[2]??0);
  const count=Number(process.argv[3]??all.length);
  const items=all.slice(start,start+count);
  const results=[];
  for(let i=0;i<items.length;i+=2){
    await Promise.all(items.slice(i,i+2).map(async item=>{
      try{results.push(await verify(item));}
      catch(e){results.push({name:item.name,file:item.file,error:e.stderr||e.message});}
    }));
  }
  fs.writeFileSync(path.join(__dirname,'variant-qa-'+start+'.json'),JSON.stringify(results,null,2)+'\n');
  const failed=results.filter(item=>item.error);
  console.log('Loader passes:',results.length-failed.length,'/',results.length);
  if(failed.length){console.log(failed);process.exitCode=1;}
})();
