const {test}=require('node:test'),assert=require('node:assert/strict');
const E=require('./project3-engine.js'),Tour=require('./project3-tour.js');
test('guided incident uses real dispatch lifecycle and yields one additional recovery',()=>{
 const tour=Tour.start(E),baseline=tour.baseline;
 const i=tour.state.incidents.find(x=>x.id===tour.id);
 assert.equal(i.vehicleId,'AV-101');assert.equal(i.status,'queued');
 const best=E.eligibleProviders(tour.state,tour.id)[0];
 Tour.next(E,tour);assert.equal(i.providerId,best.id);assert.equal(i.status,'dispatched');
 Tour.next(E,tour);assert.equal(i.status,'en_route');
 Tour.next(E,tour);assert.equal(i.status,'on_scene');assert(i.onSceneAt>i.created);
 Tour.next(E,tour);assert.equal(i.status,'completed');assert.equal(tour.step,4);
 assert.equal(E.kpis(tour.state).completed,baseline.completed+1);assert.equal(E.kpis(tour.state).available,baseline.available+1);
 assert.equal(i.cost,best.estimatedCost);assert.throws(()=>Tour.next(E,tour),/complete/);
});
test('restarting the tour is deterministic and isolated from prior state',()=>{
 const first=Tour.start(E);Tour.next(E,first);const second=Tour.start(E);
 assert.equal(second.step,0);assert.equal(second.state.incidents.find(x=>x.id===second.id).status,'queued');
 assert.notEqual(first.state,second.state);assert.equal(first.state.incidents.find(x=>x.id===first.id).status,'dispatched');
});
