// Verify edited GLBs with Daydaze's own meshopt-capable loader and asset checks.
const fs=require("node:fs");
const path=require("node:path");
const {promisify}=require("node:util");
const exec=promisify(require("node:child_process").execFile);
const batch=path.dirname(__dirname);
const check="~/git/daydaze/art/lib/blender/qa_glb.mjs";
const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,"creative-manifest.json")));
const assets=new Map(JSON.parse(fs.readFileSync(path.join(batch,"manifest.json"))).assets.map(asset=>[asset.name,asset]));
const start=Number(process.argv[2]??0), count=Number(process.argv[3]??77);
const revised=process.argv.slice(4);
const out=path.join(__dirname,revised.length?"quality-revised.json":"quality-"+start+".json");

async function verify(item) {
  const original=assets.get(item.name);
  const triangleCap=item.source.includes("/geometry/")?11000:original.request.target_polycount+item.triangles;
  const args=[check,path.join(batch,item.file),"--max-tex","1024","--max-tris",String(triangleCap),
    "--max-draws","4","--max-materials","4","--max-file-mb","4","--no-ground","--json"];
  try {
    const {stdout}=await exec(process.execPath,args,{timeout:20000});
    const row=JSON.parse(stdout.split("\n").find(line=>line.startsWith("{")));
    if(!row.tris||row.nan||row.degenerate||row.missingUv) throw new Error("Invalid geometry statistics");
    const {file,tris,draws,materials,textures,vramMb,bboxMeters,warnings}=row;
    return {name:item.name,file,tris,draws,materials,textures,vramMb,bboxMeters,warnings,sha256:item.sha256,status:"passed"};
  } catch(error) {
    return {name:item.name,status:"failed",error:[error.stdout,error.stderr,error.message].filter(Boolean).join("\n")};
  }
}
(async()=>{
  const rows=revised.length?manifest.filter(row=>revised.includes(row.name)):manifest.slice(start,start+count), saved=[];
  for(let i=0;i<rows.length;i+=2) {
    saved.push(...await Promise.all(rows.slice(i,i+2).map(verify)));
    const failures=saved.filter(row=>row.status==="failed");
    if(i+2>=rows.length) {
      fs.writeFileSync(out,JSON.stringify(saved,null,2)+"\n");
      console.log("GLB checks",rows.length-failures.length,"/",rows.length,"starting at",start);
      failures.forEach(item=>console.log(item.name,item.error));
    }
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
