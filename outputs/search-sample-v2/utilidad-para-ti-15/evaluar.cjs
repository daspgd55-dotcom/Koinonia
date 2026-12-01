const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const corpus=JSON.parse(read('../active-vectors.json')),expectations=read('expectativas.psv');
async function run(){
 const count=new Set(corpus.items.map(i=>i.churchId)).size;
 if(count!==101)throw Error('Muestra inesperada');
 const results=[];
 for(const line of expectations.trim().split(/\r?\n/).slice(1)){
  const [query]=line.split('|'),base='http://127.0.0.1:5173';
  const start=performance.now();
  const response=await fetch(base+'/local/discovery-description',{method:'POST',redirect:'error',headers:{origin:base,'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(90000)});
  const {status,data,diagnostic}=await response.json();
  if(!response.ok||!Array.isArray(data))throw Error('Servicio no disponible: '+response.status+' '+diagnostic?.code);
  const {evidence=[],...diagnostics}=diagnostic;
  const top=data.slice(0,3).map((x,i)=>({position:i+1,id:x.churchId,name:x.church.identification.name,explanation:x.explanation,evidence:evidence.find(e=>e.churchId===x.churchId)}));
  results.push({query,status,total:data.length,elapsedMs:Math.round(performance.now()-start),diagnostics,top});
 }
 fs.writeFileSync(path.join(__dirname,'resultados.json'),JSON.stringify({timestamp:new Date(),route:'/local/discovery-description',count,planHash:corpus.planHash,versions:corpus.versions,expectationsHash:crypto.createHash('sha256').update(expectations).digest('hex'),results},null,2));
 for(const [i,r] of results.entries())console.log(i+1,r.status,r.total,r.diagnostics.reason||'',r.top.map(x=>x.name).join(', '));
}
run().catch(e=>{console.error(e.message,e.cause?.code||'');process.exitCode=1});
