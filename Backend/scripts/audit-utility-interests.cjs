const fs = require('node:fs'), path = require('node:path');
const output = path.resolve(__dirname,'../../outputs/search-sample-v2/utilidad-para-ti-15');
const previous = require(path.join(output,'resultados.json'));
const corpus = require(path.join(output,'../active-vectors.json'));
const semantic = '../src/services/semantic/';
const repo = require(semantic+'local-repository');
async function run(){
 require('dns').setServers(['1.1.1.1']);
 const uri = require('dotenv').parse(fs.readFileSync(path.resolve(__dirname,'../.env'))).MONGO_URI;
 const baseUrl=process.env.LOCAL_EMBEDDING_URL||'http://127.0.0.1:11434';
 const config=require(semantic+'config').config({SEMANTIC_SEARCH_ENABLED:'true',SEMANTIC_MODEL_DIGEST:corpus.model.digest,SEMANTIC_OLLAMA_URL:baseUrl,SEMANTIC_TIMEOUT_MS:'60000'});
 const repository=repo.localRepository({identity:config.identity,readChurches:repo.mongoReader(uri)});
 const snapshot=await repository.load({namespace:require(semantic+'contracts').namespace(config.identity)});
 const search=require(semantic+'search').createSearch({config,provider:require(semantic+'ollama').ollama({identity:config.identity,baseUrl}),repository:{load:async()=>snapshot}});
 const cases=[];
 for(const index of [3,7]){
  const query=previous.results[index].query;
  const {proposal}=require('../src/services/discovery-clarification.lab').readDescription(query);
  const r=await search(proposal.review);
  if(r.status!=='available') throw Error(r.code);
  const rows=[...r.accepted,...r.exploratory].map(row=>{
   const raw=snapshot.churches.find(c=>String(c._id)===row.churchId);
   const c=require('../src/services/church.service').publicChurch(raw);
   return {id:row.churchId,name:c.identification.name,checks:row.topicEvidence.checks.map(k=>({interest:k.interest,supported:k.supported,source:k.sources[0],missing:k.unconfirmed})),year:c.identification.yearFounded,description:c.identification.description,features:c.identification.distinctiveFeatures,community:c.community,meetings:c.meetingTypes,linkedNames:c.linkedCommunityNames};
  });
  cases.push({query,rows});
 }
 const client=new(require('mongoose').mongo.MongoClient)(uri,{serverSelectionTimeoutMS:6000});
 try{
  const {ObjectId}=require('mongoose').mongo;
  const rows=cases.flatMap(c=>c.rows);
  const linked=await client.db(repo.database).collection('linkedcommunities').find({churchId:{$in:rows.map(r=>new ObjectId(r.id))},status:'published'},{projection:{churchId:1,name:1,description:1}}).toArray();
  for(const row of rows)row.linked=linked.filter(d=>String(d.churchId)===row.id).map(d=>({name:d.name,description:d.description}));
 }finally{await client.close()}
 fs.writeFileSync(path.join(output,process.argv.includes('--despues')?'auditoria-intereses-despues.json':'auditoria-intereses.json'),JSON.stringify({date:new Date(),previousPlan:previous.planHash,currentPlan:corpus.planHash,cases},null,2));
}
run().catch(e=>{console.error(e.code||e.message);process.exitCode=1});
