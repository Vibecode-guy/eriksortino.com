const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('saved City summary renders without any live API access and discloses its date',async()=>{
 const html=fs.readFileSync('la-service-operations.html','utf8'),snapshot=JSON.parse(fs.readFileSync('data/myla311-summary.json'));
 const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{textContent:'',replaceChildren(){}});return elements.get(id);};
 const context={URLSearchParams,fetch:async url=>{assert.equal(url,'data/myla311-summary.json');return {ok:true,json:async()=>snapshot};},document:{getElementById:get},enc:encodeURIComponent,monthlyData:[],bars(){},renderPareto(){},renderTrend(){},q(){throw Error('Live access must not be needed');}};
 vm.createContext(context);
 const saved=html.slice(html.indexOf('let snapshotPromise;'),html.indexOf('const q=u=>'));
 const loader=html.slice(html.indexOf('async function loadData()'),html.indexOf('let bottleneckGroups'));
 vm.runInContext(saved+'\n'+loader,context);await vm.runInContext('loadData()',context);
 assert.equal(get('total').textContent,'1,442,347');assert.match(get('liveMsg').textContent,/Verified saved City summary/);assert.match(get('liveMsg').textContent,/not a live refresh/);assert.equal(context.monthlyData.reduce((a,b)=>a+b.c,0),1442347);
});
test('dispatch dropdown uses the engine cost contract',()=>{
 const html=fs.readFileSync('project3-av-command-center.html','utf8');assert(!html.includes('estimatedInitialCost'));assert(html.includes('option.estimatedCost'));
});
test('EV results reconcile to station snapshot with finite scores',()=>{
 const data=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync('data/ev-stations.json.gz'))),results=JSON.parse(fs.readFileSync('data/ev-market-results.json'));
 assert.equal(new Set(data.records.map(x=>x.id)).size,data.records.length);
 assert.equal(results.markets.length,5);
 for(const x of results.markets){assert(x.score>=0&&x.score<=100);assert.equal(x.score,Math.round((x.stationGap+x.dcGap)/2*10)/10);assert(x.dcSites<=x.stations);}
 assert.equal(results.markets[0].market,'Salt Lake City');
});
