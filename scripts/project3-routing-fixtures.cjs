/* Offline capture from an operator-managed local OSRM instance. Never authorizes dispatch. */
'use strict';
const fs=require('node:fs');
const crypto=require('node:crypto');
const R=require('./project3-routing.js');
async function capture(pairs,request,metadata){
 if(!Array.isArray(pairs)||!pairs.length||pairs.length>2000)throw Error('Invalid fixture cohort');
 if(!metadata||!/^[a-f0-9]{64}$/.test(metadata.extractSha256)||typeof metadata.engineVersion!=='string'||!metadata.engineVersion.trim())throw Error('Missing extract digest or engine version');
 const entries=[],ids=new Set();
 for(const p of pairs){
  if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id))throw Error('Invalid or duplicate pair ID');
  ids.add(p.id); R.fallback(p.origin,p.destination);
  const response=await request(p.origin,p.destination);
  const candidate=R.fromRoadResponse(response,p.origin,p.destination);
  entries.push({id:p.id,origin:p.origin,destination:p.destination,response,candidate,operational:R.operationalEstimate(response,p.origin,p.destination)});
 }
 return {schema:1,source:'operator-managed local OSRM; provenance not independently verified',attribution:'© OpenStreetMap contributors',metadata:{extractSha256:metadata.extractSha256,engineVersion:metadata.engineVersion},entries};
}
async function main(){
 const [pairsFile,extractFile,engineVersion,out]=process.argv.slice(2);
 if(!out||!engineVersion)throw Error('Usage: node scripts/project3-routing-fixtures.cjs pairs.json extract.osm.pbf engineVersion output.json');
 const hash=crypto.createHash('sha256');
 for await(const chunk of fs.createReadStream(extractFile))hash.update(chunk);
 const pairs=JSON.parse(fs.readFileSync(pairsFile,'utf8'));
 const result=await capture(pairs,async(a,b)=>{
  const url='http://127.0.0.1:5000/route/v1/driving/'+a.lon+','+a.lat+';'+b.lon+','+b.lat+'?overview=false&steps=false';
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Local OSRM HTTP '+response.status);
  return response.json();
 },{extractSha256:hash.digest('hex'),engineVersion});
 fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
}
module.exports={capture};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
