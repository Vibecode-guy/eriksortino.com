'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./project3-engine.js');
test('MVP: select AV, create event, assign eligible provider, complete and update KPIs',()=>{
 const s=E.initialState();assert.equal(E.kpis(s).available,100);
 s.selected='AV-101';const i=E.createIncident(s,s.selected,'flatbed');
 assert.equal(E.kpis(s).available,99);assert.equal(E.kpis(s).active,1);
 const candidates=E.eligibleProviders(s,i.id);assert.ok(candidates.length>0);assert.ok(candidates.every(p=>p.capabilities.includes('flatbed')));
 E.assign(s,i.id,candidates[0].id);assert.equal(i.status,'dispatched');
 E.advance(s,i.id);assert.equal(i.status,'en_route');
 E.advance(s,i.id);assert.equal(i.status,'on_scene');const response=i.onSceneAt-i.created;assert.ok(response>0);
 E.advance(s,i.id);assert.equal(i.status,'completed');
 const k=E.kpis(s);assert.equal(k.available,100);assert.equal(k.active,0);assert.equal(k.completed,1);assert.equal(k.meanResponse,response);assert.equal(k.p90Response,response);assert.ok(k.totalCost>0);
});
test('incompatible providers cannot be assigned and duplicate vehicle incidents are rejected',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-104','flatbed');
 assert.throws(()=>E.assign(s,i.id,'P-01'),/not equipped/);
 assert.throws(()=>E.createIncident(s,'AV-104','door_ajar'),/unavailable/);
 assert.throws(()=>E.advance(s,i.id),/Assign provider first/);
});
test('escalation and SLA breaches depend on simulated time',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-107','door_ajar');
 E.tick(s,31);assert.equal(E.kpis(s).breached,1);E.escalate(s,i.id);assert.equal(i.escalated,true);
 E.assign(s,i.id,'P-02');E.advance(s,i.id);E.advance(s,i.id);E.advance(s,i.id);
 assert.equal(E.kpis(s).breached,0);assert.throws(()=>E.escalate(s,i.id),/completed/);
});
test('nearest-rank p90 and mean use only completed incident on-scene times',()=>{
 const s=E.initialState();const first=E.createIncident(s,'AV-101','door_ajar');E.assign(s,first.id,'P-01');
 for(let n=0;n<3;n++)E.advance(s,first.id);
 const second=E.createIncident(s,'AV-112','depot');E.assign(s,second.id,'P-03');for(let n=0;n<3;n++)E.advance(s,second.id);
 const times=s.incidents.map(i=>i.onSceneAt-i.created).sort((a,b)=>a-b),k=E.kpis(s);
 assert.equal(k.meanResponse,(times[0]+times[1])/2);assert.equal(k.p90Response,times[1]);assert.equal(k.completed,2);
});
test('invalid clock advances and completed state transitions fail closed',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');assert.throws(()=>E.tick(s,-2),/Invalid/);
 E.assign(s,i.id,'P-02');for(let n=0;n<3;n++)E.advance(s,i.id);
 assert.throws(()=>E.advance(s,i.id),/already completed/);
 assert.throws(()=>E.assign(s,i.id,'P-02'),/queued/);
});

test('flat tire requires a service decision and flatbed-equipped provider for recovery',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','flat_tire');
 E.assign(s,i.id,'P-02');E.advance(s,i.id);E.advance(s,i.id);
 assert.throws(()=>E.advance(s,i.id),/Choose tire service/);
 E.resolveTire(s,i.id,'flatbed');E.advance(s,i.id);
 assert.equal(i.tireResolution,'flatbed');assert.equal(i.cost,400);
 const t=E.createIncident(s,'AV-102','flat_tire');
 E.assign(s,t.id,'P-01');E.advance(s,t.id);E.advance(s,t.id);
 assert.throws(()=>E.resolveTire(s,t.id,'flatbed'),/lacks flatbed capability/);
 E.resolveTire(s,t.id,'roadside');E.advance(s,t.id);
 assert.equal(t.cost,150);
});

test('roadside-only tire assessment hands off to a separate flatbed crew',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','flat_tire');
 E.assign(s,i.id,'P-01');E.advance(s,i.id);E.advance(s,i.id);
 const firstArrival=i.onSceneAt;
 E.requestRecovery(s,i.id,'P-02');
 assert.equal(i.status,'recovery_dispatched');
 assert.equal(i.recoveryProviderId,'P-02');
 assert.equal(i.onSceneAt,firstArrival);
 E.advance(s,i.id);assert.equal(i.status,'recovery_en_route');
 E.advance(s,i.id);assert.equal(i.status,'recovery_on_scene');
 assert.ok(i.recoveryOnSceneAt>firstArrival);
 E.advance(s,i.id);assert.equal(i.status,'completed');
 assert.equal(i.cost,495);
 assert.equal(E.kpis(s).available,100);
});

test('customer evacuation dispatches a second AV without resolving original recovery',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');
 const candidate=E.availableReplacementAVs(s,i.id)[0];
 const e=E.dispatchReplacement(s,i.id,candidate.id);
 assert.equal(e.status,'en_route');
 assert.equal(E.kpis(s).available,98);
 assert.throws(()=>E.dispatchReplacement(s,i.id,'AV-101'),/already dispatched/);
 assert.throws(()=>E.completePassengerTransfer(s,i.id,true),/must arrive/);
 E.arriveReplacement(s,i.id);
 assert.throws(()=>E.completePassengerTransfer(s,i.id,false),/clearance/);
 E.completePassengerTransfer(s,i.id,true);
 assert.equal(e.status,'transferred');
 assert.equal(i.status,'queued');
 assert.equal(E.kpis(s).available,99);
 assert.equal(s.vehicles.find(v=>v.id===candidate.id).status,'available');
});

test('critical customer danger is tracked separately from vehicle recovery',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');
 E.flagCustomerDanger(s,i.id,'exposed_roadway');
 assert.equal(i.severity,'Critical');assert.equal(i.escalated,true);
 assert.equal(i.customerSafety.safeAt,null);
 E.escalateCustomerEmergency(s,i.id);
 assert.notEqual(i.customerSafety.emergencyEscalatedAt,null);
 const second=E.availableReplacementAVs(s,i.id)[0];
 E.dispatchReplacement(s,i.id,second.id);
 E.arriveReplacement(s,i.id);
 assert.equal(i.customerSafety.safeAt,null);
 E.completePassengerTransfer(s,i.id,true);
 assert.ok(i.customerSafety.safeAt>=i.customerSafety.flaggedAt);
 assert.equal(i.status,'queued');
});

test('customer danger takes queue priority and safety metrics exclude vehicle recovery',()=>{
 const s=E.initialState();
 const ordinary=E.createIncident(s,'AV-101','door_ajar');
 const danger=E.createIncident(s,'AV-105','immobilized');
 E.flagCustomerDanger(s,danger.id,'unsafe_location');
 assert.equal(E.prioritizedIncidents(s)[0].id,danger.id);
 assert.equal(E.safetyMetrics(s).awaiting,1);
 assert.equal(E.safetyMetrics(s).meanTimeToSafety,null);
 E.dispatchReplacement(s,danger.id,'AV-102');
 E.arriveReplacement(s,danger.id);
 assert.equal(E.safetyMetrics(s).awaiting,1);
 E.completePassengerTransfer(s,danger.id,true);
 assert.equal(E.safetyMetrics(s).awaiting,0);
 assert.equal(E.safetyMetrics(s).safe,1);
 assert.ok(E.safetyMetrics(s).meanTimeToSafety>0);
 assert.equal(E.prioritizedIncidents(s)[0].id,ordinary.id);
 assert.notEqual(danger.status,'completed');
});

test('customer safety timeline records ordered milestones and prevents duplicate flags',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');
 E.flagCustomerDanger(s,i.id,'exposed_roadway');
 assert.throws(()=>E.flagCustomerDanger(s,i.id,'unsafe_location'),/already flagged/);
 E.escalateCustomerEmergency(s,i.id);
 assert.throws(()=>E.escalateCustomerEmergency(s,i.id),/already recorded/);
 E.dispatchReplacement(s,i.id,'AV-102');
 E.arriveReplacement(s,i.id);
 E.completePassengerTransfer(s,i.id,true);
 const events=E.customerSafetyTimeline(s,i.id);
 assert.deepEqual(events.map(e=>e.label),[
  'Customer danger flagged','Emergency escalation recorded','Replacement AV dispatched',
  'Replacement AV arrived','Passenger transfer confirmed','Customer transfer time recorded'
 ]);
 assert.ok(events.every((e,index)=>index===0||e.minute>=events[index-1].minute));
 assert.equal(i.status,'queued');
});

test('six teams reject double booking and release at completion',()=>{
 const state=E.initialState();
 assert.equal(state.vehicles.length,100);
 assert.equal(E.providerBoard(state).length,6);
 const first=E.createIncident(state,'AV-101','door_ajar');
 E.assign(state,first.id,'P-01');
 const second=E.createIncident(state,'AV-103','door_ajar');
 assert.throws(()=>E.assign(state,second.id,'P-01'),/already assigned/);
 assert.ok(!E.eligibleProviders(state,second.id).some(p=>p.id==='P-01'));
 for(let n=0;n<3;n++)E.advance(state,first.id);
 assert.ok(E.eligibleProviders(state,second.id).some(p=>p.id==='P-01'));
});

test('synthetic health and shift handoff are reproducible and show open work',()=>{
 const a=E.initialState(),b=E.initialState();
 assert.deepEqual(a.vehicles,b.vehicles);
 assert.equal(a.vehicles.length,100);
 assert.equal(a.providers.length,6);
 assert.deepEqual(E.vehicleHealth(a.vehicles[0]),E.vehicleHealth(b.vehicles[0]));
 const incident=E.createIncident(a,'AV-101','immobilized');
 const report=E.shiftHandoff(a);
 assert.equal(report.active,1);
 assert.equal(report.unavailable,1);
 assert.equal(report.items[0].id,incident.id);
 assert.equal(report.availableTeams,6);
 E.assign(a,incident.id,'P-02');
 assert.equal(E.shiftHandoff(a).availableTeams,5);
});

test('response breakdown distinguishes first assistance, replacement, transfer and recovery',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');
 const before=E.responseBreakdown(s,i.id);
 assert.ok(before.every(r=>r.minutes===null));
 E.dispatchReplacement(s,i.id,'AV-102');
 E.arriveReplacement(s,i.id);
 E.completePassengerTransfer(s,i.id,true);
 const mid=E.responseBreakdown(s,i.id);
 assert.equal(mid[0].minutes,null);
 assert.ok(mid[1].minutes>0&&mid[2].minutes>mid[1].minutes);
 assert.equal(mid[3].minutes,null);
 E.assign(s,i.id,'P-02');E.advance(s,i.id);E.advance(s,i.id);E.advance(s,i.id);
 const after=E.responseBreakdown(s,i.id);
 assert.ok(after[0].minutes>0&&after[3].minutes>=after[0].minutes);
 const aggregate=E.responsePerformance(s);
 assert.equal(aggregate.length,4);
 assert.ok(aggregate.every(row=>row.samples===1&&row.meanMinutes!==null));
});

test('dispatcher ownership, acknowledgment, notes and pending actions survive shift handoff',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');
 assert.equal(E.shiftHandoff(s).unowned,1);
 E.assignIncidentOwner(s,i.id,'Day Shift Dispatcher');
 assert.equal(E.shiftHandoff(s).unacknowledged,1);
 E.acknowledgeIncident(s,i.id,'Day Shift Dispatcher');
 assert.equal(E.shiftHandoff(s).unacknowledged,0);
 assert.throws(()=>E.addIncidentNote(s,i.id,'Unknown','test'),/Unknown note author/);
 E.addIncidentNote(s,i.id,'Day Shift Dispatcher','Awaiting replacement AV');
 const action=E.addPendingAction(s,i.id,'Confirm passenger transfer');
 assert.equal(E.shiftHandoff(s).openActions,1);
 assert.match(E.shiftHandoff(s).items[0].actions[0],/Confirm passenger transfer/);
 E.assignIncidentOwner(s,i.id,'Swing Shift Dispatcher');
 assert.equal(i.acknowledgedAt,null);
 assert.equal(E.shiftHandoff(s).unacknowledged,1);
 assert.equal(i.notes.length,1);
 E.completePendingAction(s,i.id,action.id);
 assert.equal(E.shiftHandoff(s).openActions,0);
 assert.throws(()=>E.completePendingAction(s,i.id,action.id),/already completed/);
});

test('SLA monitor warns, breaches and stops at first assistance',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');
 const limit=i.sla;
 s.minute=limit-3;
 assert.equal(E.incidentSla(s,i.id).status,'warning');
 s.minute=limit+1;
 assert.equal(E.incidentSla(s,i.id).status,'breached');
 E.assign(s,i.id,E.eligibleProviders(s,i.id)[0].id);
 E.advance(s,i.id);E.advance(s,i.id);
 const result=E.incidentSla(s,i.id);
 assert.equal(result.closed,true);
 const snapshot=result.elapsed;
 s.minute+=30;
 assert.equal(E.incidentSla(s,i.id).elapsed,snapshot);
});
test('critical customer safety SLA measures time to transfer independently',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-105','immobilized');
 E.flagCustomerDanger(s,i.id,'exposed_roadway');
 assert.equal(E.incidentSla(s,i.id).limit,10);
 s.minute=6;
 assert.equal(E.incidentSla(s,i.id).status,'warning');
 s.minute=11;
 assert.equal(E.incidentSla(s,i.id).status,'breached');
 E.dispatchReplacement(s,i.id,'AV-102');E.arriveReplacement(s,i.id);E.completePassengerTransfer(s,i.id,true);
 assert.equal(E.incidentSla(s,i.id).closed,true);
 assert.equal(E.incidentSla(s,i.id).status,'breached');
 assert.equal(E.slaMonitoring(s).critical,0);
});

test('provider offer acceptance rate counts accepted declined and timed out offers',()=>{
 const s=E.initialState();
 const a=E.createIncident(s,'AV-105','immobilized');
 E.recordProviderOffer(s,a.id,'P-02','declined');
 assert.throws(()=>E.recordProviderOffer(s,a.id,'P-02','accepted'),/already offered/);
 const b=E.createIncident(s,'AV-106','immobilized');
 E.recordProviderOffer(s,b.id,'P-02','timed_out');
 const d=E.createIncident(s,'AV-108','immobilized');
 E.recordProviderOffer(s,d.id,'P-02','accepted');
 assert.equal(d.providerId,'P-02');
 const p=E.providerAcceptance(s).find(p=>p.providerId==='P-02');
 assert.deepEqual([p.offers,p.accepted,p.declined,p.timedOut,p.rate],[3,1,1,1,100/3]);
 assert.equal(E.providerAcceptance(s).find(p=>p.offers===0).rate,null);
});

test('provider quality tracks cancellation, additional charges and customer scores',()=>{
 const s=E.initialState();
 const a=E.createIncident(s,'AV-105','immobilized');
 E.recordProviderOffer(s,a.id,'P-02','accepted');
 E.recordAdditionalCharge(s,a.id,25,'Extra labor');
 E.recordProviderSurvey(s,a.id,10);
 E.cancelProviderAssignment(s,a.id,'Unable to service');
 assert.equal(a.status,'queued');
 const b=E.createIncident(s,'AV-106','immobilized');
 E.recordProviderOffer(s,b.id,'P-02','accepted');
 E.recordAdditionalCharge(s,b.id,15,'Extra labor');
 E.recordProviderSurvey(s,b.id,4);
 const q=E.providerQuality(s).find(x=>x.providerId==='P-02');
 assert.equal(q.cancellations,1);
 assert.equal(q.averageAdditional,20);
 assert.equal(q.cancellationRate,50);
 const x=E.providerExperience(s).find(x=>x.providerId==='P-02');
 assert.equal(x.nps,0);
 assert.throws(()=>E.recordProviderSurvey(s,b.id,8),/already recorded/);
});

test('unified scorecard is transparent, denominator-safe and provisional for small samples',()=>{
 const s=E.initialState(),empty=E.providerScorecard(s);
 assert.equal(empty.length,s.providers.length);
 assert.ok(empty.every(x=>x.score===null&&!x.eligibleForRanking&&x.coverageWeight===0));
 const i=E.createIncident(s,'AV-105','immobilized');
 E.recordProviderOffer(s,i.id,'P-02','accepted');
 E.recordAdditionalCharge(s,i.id,20,'Extra mileage');
 E.recordProviderSurvey(s,i.id,9);
 const p=E.providerScorecard(s).find(x=>x.providerId==='P-02');
 assert.equal(p.acceptance.rate,100);
 assert.equal(p.experience.nps,100);
 assert.equal(p.quality.averageAdditional,20);
 assert.equal(p.coverageWeight,70);
 assert.ok(p.score>=0&&p.score<=100);
 assert.equal(p.eligibleForRanking,false);
 assert.equal(p.dimensions.find(x=>x.name==='additionalCharges').value,90);
});

test('synthetic provider history is deterministic, complete and isolated from live dispatch',()=>{
 const s=E.initialState(),before=E.kpis(s),history=E.providerHistory(s);
 assert.equal(history.length,s.providers.length);
 assert.ok(history.every(p=>p.periods.length===2&&p.periods.every(r=>r.offers>0&&r.responses>0&&r.score>=0&&r.score<=100)));
 assert.deepEqual(E.providerHistory(s),history);
 assert.deepEqual(E.kpis(s),before);
 assert.equal(s.incidents.length,0);
 assert.ok(history.some(p=>p.recommendation==='Quality review'));
});

test('provider quality improvement plan requires ownership, tracks progress and closure',()=>{
 const s=E.initialState();
 assert.throws(()=>E.openQualityPlan(s,'P-02','','Review arrival SLA'),/Owner/);
 const p=E.openQualityPlan(s,'P-02','Network manager','Coach provider on dispatch acceptance');
 assert.equal(p.status,'open');
 assert.throws(()=>E.openQualityPlan(s,'P-02','Manager','Duplicate'),/active quality plan/);
 E.updateQualityPlan(s,p.id,'in_progress','Coaching session scheduled');
 E.updateQualityPlan(s,p.id,'review_due','30-day review scheduled');
 assert.throws(()=>E.updateQualityPlan(s,p.id,'closed','Completed'),/follow-up index/);
 E.updateQualityPlan(s,p.id,'closed','Follow-up score reviewed',89);
 assert.equal(E.providerQualityPlans(s)[0].improvement,89-p.baselineScore);
 assert.throws(()=>E.updateQualityPlan(s,p.id,'in_progress','Reopen'),/Closed/);
 assert.equal(E.openQualityPlan(s,'P-02','Manager','Second review').status,'open');
});

test('automatic provider review queue flags deterioration without creating a plan',()=>{
 const s=E.initialState(),queue=E.providerReviewQueue(s);
 assert.equal(queue.length,s.providers.length);
 assert.ok(queue.some(p=>p.flagged));
 assert.equal(s.qualityPlans.length,0);
 const target=queue.find(p=>p.flagged);
 E.openQualityPlan(s,target.providerId,'Operations manager','Coach and review in 30 days');
 const updated=E.providerReviewQueue(s).find(p=>p.providerId===target.providerId);
 assert.equal(updated.action,'Plan active');
 assert.ok(updated.activePlanId);
});


test('100-vehicle six-team fixture has unique stable identities, valid geographic ranges and independent resets',()=>{
 const a=E.initialState(),b=E.initialState();
 assert.equal(a.vehicles.length,100);
 assert.equal(a.providers.length,6);
 assert.equal(new Set(a.vehicles.map(v=>v.id)).size,100);
 assert.equal(new Set(a.providers.map(p=>p.id)).size,6);
 assert.ok(a.vehicles.every(v=>Number.isFinite(v.lat)&&Number.isFinite(v.lon)&&v.lat>=33.65&&v.lat<=34.4&&v.lon>=-118.8&&v.lon<=-118.1));
 assert.deepEqual(a.vehicles,b.vehicles);
 assert.deepEqual(a.providers,b.providers);
 const original=b.vehicles[0].status;
 E.createIncident(a,a.vehicles[0].id,'immobilized');
 assert.equal(b.vehicles[0].status,original);
 assert.equal(E.initialState().vehicles[0].status,original);
});
test('six-provider capacity remains enforced across concurrent incidents and frees on completion',()=>{
 const s=E.initialState();
 const assignments=[];
 for(const p of s.providers){
  const v=s.vehicles.find(v=>v.status==='available'&&p.capabilities.includes('door_ajar'))||s.vehicles.find(v=>v.status==='available');
  const type=p.capabilities.includes('door_ajar')?'door_ajar':p.capabilities.includes('flatbed')?'flatbed':'immobilized';
  const i=E.createIncident(s,v.id,type);
  E.assign(s,i.id,p.id);
  assignments.push(i);
 }
 assert.equal(E.providerBoard(s).filter(p=>p.busy).length,6);
 const waiting=E.createIncident(s,s.vehicles.find(v=>v.status==='available').id,'immobilized');
 assert.equal(E.eligibleProviders(s,waiting.id).length,0);
 assert.throws(()=>E.assign(s,waiting.id,'P-02'),/already assigned|busy/i);
 for(let step=0;step<3;step++)E.advance(s,assignments[1].id);
 assert.equal(E.providerBoard(s).filter(p=>p.busy).length,5);
 assert.ok(E.eligibleProviders(s,waiting.id).some(p=>p.id==='P-02'));
});

test('configurable fleet generation is deterministic, bounded and isolated from defaults',()=>{
 const baseline=E.initialState();
 const a=E.initialState({seed:42,count:100});
 const b=E.initialState({seed:42,count:100});
 const other=E.initialState({seed:43,count:100});
 assert.deepEqual(a.vehicles,b.vehicles);
 assert.notDeepEqual(a.vehicles,other.vehicles);
 assert.equal(E.initialState({seed:0,count:12}).vehicles.length,12);
 assert.equal(E.initialState({seed:4294967295,count:240}).vehicles.length,240);
 assert.equal(new Set(E.initialState({seed:7,count:240}).vehicles.map(v=>v.id)).size,240);
 assert.deepEqual(E.initialState().vehicles,baseline.vehicles);
 assert.equal(a.providers.length,6);
 for(const bad of [{seed:-1,count:100},{seed:2.5,count:100},{seed:1,count:11},{seed:1,count:241},{seed:1,count:100.5}])
  assert.throws(()=>E.initialState(bad),/seed|size/i);
});


test('crew ranking is deterministic, capability-safe, capacity-safe and explains modeled cost and ETA',()=>{
 const state=E.initialState(),incident=E.createIncident(state,'AV-101','flatbed');
 const offers=E.eligibleProviders(state,incident.id);
 assert.ok(offers.length>=2);
 assert.ok(offers.every(p=>p.capabilities.includes('flatbed')&&Number.isFinite(p.estimatedCost)&&p.estimatedCost===p.baseCost+125));
 assert.ok(offers.every(p=>p.estimatedOnSceneMinutes===p.estimatedMinutes+E.TYPES.flatbed.minutes[0]));
 assert.ok(offers.every(p=>p.estimateBasis.includes('no road routing')));
 for(let n=1;n<offers.length;n++){
  const a=offers[n-1],b=offers[n];
  assert.ok(a.estimatedOnSceneMinutes<b.estimatedOnSceneMinutes||a.estimatedOnSceneMinutes===b.estimatedOnSceneMinutes&&(a.estimatedCost<b.estimatedCost||a.estimatedCost===b.estimatedCost&&a.id.localeCompare(b.id)<=0));
 }
 assert.deepEqual(E.eligibleProviders(state,incident.id),offers);
 E.assign(state,incident.id,offers[0].id);
 const second=E.createIncident(state,'AV-102','flatbed');
 assert.ok(E.eligibleProviders(state,second.id).every(p=>p.id!==offers[0].id));
});

test('240-vehicle stress fixture keeps incident lifecycle, capacity, and KPI denominators consistent',()=>{
 const s=E.initialState({seed:4294967295,count:240});
 assert.equal(s.vehicles.length,240);
 assert.equal(E.kpis(s).available,240);
 const ids=['AV-113','AV-157','AV-201','AV-252','AV-300','AV-340'];
 const types=['door_ajar','flat_tire','immobilized','flatbed','depot','door_ajar'];
 const incidents=ids.map((id,index)=>E.createIncident(s,id,types[index]));
 assert.equal(E.kpis(s).available,234);
 assert.equal(E.kpis(s).active,6);
 assert.equal(new Set(incidents.map(i=>i.vehicleId)).size,6);
 const first=incidents[0],offers=E.eligibleProviders(s,first.id);
 assert.ok(offers.length>0);
 E.assign(s,first.id,offers[0].id);
 for(let step=0;step<3;step++)E.advance(s,first.id);
 const k=E.kpis(s);
 assert.equal(k.available,235);
 assert.equal(k.active,5);
 assert.equal(k.completed,1);
 assert.equal(k.meanResponse,first.onSceneAt-first.created);
 assert.equal(k.p90Response,k.meanResponse);
 assert.ok(k.totalCost>0);
 assert.equal(s.incidents.filter(i=>i.status==='queued').length,5);
 const reset=E.initialState({seed:4294967295,count:240});
 assert.equal(E.kpis(reset).available,240);
 assert.equal(reset.incidents.length,0);
 assert.deepEqual(reset.vehicles,E.initialState({seed:4294967295,count:240}).vehicles);
});

test('scheduled arrivals are chronological, stable at ties and deterministic across clock steps',()=>{
 const make=()=>{const s=E.initialState();E.scheduleIncident(s,20,'AV-102','flatbed');E.scheduleIncident(s,10,'AV-101','door_ajar');E.scheduleIncident(s,10,'AV-103','depot');return s;};
 const a=make(),b=make();E.runScheduled(a,30);E.runScheduled(b,10);E.runScheduled(b,20);
 assert.deepEqual(a,b);assert.equal(a.minute,30);
 assert.deepEqual(a.incidents.slice().reverse().map(i=>[i.vehicleId,i.created]),[['AV-101',10],['AV-103',10],['AV-102',20]]);
 assert.equal(E.runScheduled(a,0).length,0);
});
test('scheduler records unavailable arrivals without duplicating incidents or bypassing safety',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','flat_tire');E.flagCustomerDanger(s,i.id,'unsafe_location');
 E.scheduleIncident(s,5,'AV-101','depot');E.scheduleIncident(s,5,'AV-102','door_ajar');
 const events=E.runScheduled(s,5);
 assert.deepEqual(events.map(e=>e.outcome),['skipped_unavailable','created']);
 assert.equal(s.incidents.length,2);assert.equal(i.status,'queued');assert.equal(i.customerSafety.safeAt,null);
 assert.equal(s.incidents[0].providerId,null);assert.equal(E.kpis(s).totalCost,0);
});
test('scheduler survives serialization and manual clock advances without backdating',()=>{
 let s=E.initialState();E.scheduleIncident(s,5,'AV-101','door_ajar');E.tick(s,10);
 s=JSON.parse(JSON.stringify(s));const [e]=E.runScheduled(s,0);
 assert.equal(e.at,5);assert.equal(e.processedAt,10);assert.equal(s.incidents[0].created,10);
 assert.throws(()=>E.scheduleIncident(s,9,'AV-102','depot'),/Invalid/);
 assert.throws(()=>E.scheduleIncident(s,10,'AV-102','toString'),/Unknown/);
 assert.throws(()=>E.runScheduled(s,-1),/Invalid/);
 assert.equal(E.runScheduled(s,0).length,0);
});

test('seeded demand is reproducible, bounded and uses the existing fleet and queue',()=>{
 const a=E.initialState(),b=E.initialState(),c=E.initialState();
 E.tick(a,10);E.tick(b,10);E.tick(c,10);
 const options={seed:42,count:120,horizon:60};
 const events=E.scheduleDemand(a,options);
 assert.deepEqual(events,E.scheduleDemand(b,options));
 assert.notDeepEqual(events,E.scheduleDemand(c,{...options,seed:43}));
 assert.equal(events.length,120);
 assert.ok(events.every(e=>e.at>=11&&e.at<=70&&a.vehicles.some(v=>v.id===e.vehicleId)&&Object.hasOwn(E.TYPES,e.type)));
 assert.equal(a.incidents.length,0);
 E.runScheduled(a,60);for(let n=0;n<12;n++)E.runScheduled(b,5);
 assert.deepEqual(a,b);
 assert.equal(a.scheduledEvents.filter(e=>e.outcome==='created').length,a.incidents.length);
 assert.ok(a.scheduledEvents.some(e=>e.outcome==='skipped_unavailable'));
 assert.equal(new Set(a.incidents.map(i=>i.vehicleId)).size,a.incidents.length);
 assert.ok(a.incidents.every(i=>i.providerId===null));
});
test('invalid seeded demand is rejected without modifying the queue',()=>{
 const s=E.initialState(),before=JSON.stringify(s);
 for(const options of [{seed:-1},{seed:2.5},{count:0},{count:241},{horizon:0},{horizon:1441}])
  assert.throws(()=>E.scheduleDemand(s,options),/Invalid demand/);
 assert.equal(JSON.stringify(s),before);
});

test('versioned session round trip preserves active assignments and scheduled arrivals',()=>{
 const s=E.demoState();E.scheduleIncident(s,s.minute+5,'AV-101','door_ajar');
 const restored=E.restoreSession(E.serializeSession(s));assert.deepEqual(restored,s);
 E.runScheduled(restored,5);assert.equal(restored.scheduledEvents[0].outcome,'created');assert.equal(s.scheduledEvents[0].outcome,'pending');
});
test('session codec rejects unsupported versions, broken references and duplicate active crews',()=>{
 const s=E.initialState();const a=E.createIncident(s,'AV-101','door_ajar');E.assign(s,a.id,'P-01');
 const b=E.createIncident(s,'AV-102','door_ajar');E.assign(s,b.id,'P-05');
 const raw=E.serializeSession(s);const edit=fn=>{const x=JSON.parse(raw);fn(x);return JSON.stringify(x);};
 assert.throws(()=>E.restoreSession(edit(x=>x.version=2)),/version/);
 assert.throws(()=>E.restoreSession(edit(x=>x.state.selected='missing')),/Invalid/);
 assert.throws(()=>E.restoreSession(edit(x=>x.state.incidents[0].providerId='P-01')),/Invalid/);
 assert.throws(()=>E.restoreSession('{'));
});

test('recovery completion preserves unresolved passenger safety and crew capacity',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','immobilized');
 E.assign(s,i.id,'P-01');E.advance(s,i.id);E.advance(s,i.id);
 E.flagCustomerDanger(s,i.id,'unsafe_location');
 const before=JSON.stringify(s);
 assert.throws(()=>E.advance(s,i.id),/Passenger transfer clearance/);
 assert.equal(JSON.stringify(s),before);
 E.dispatchReplacement(s,i.id,'AV-102');E.arriveReplacement(s,i.id);
 assert.throws(()=>E.advance(s,i.id),/Passenger transfer clearance/);
 E.completePassengerTransfer(s,i.id,true);E.advance(s,i.id);
 assert.equal(i.status,'completed');assert.equal(E.kpis(s).available,100);
});
test('unflagged passenger replacement also requires transfer before recovery completion',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');
 E.assign(s,i.id,'P-01');E.advance(s,i.id);E.advance(s,i.id);
 E.dispatchReplacement(s,i.id,'AV-102');
 const before=JSON.stringify(s);
 assert.throws(()=>E.advance(s,i.id),/Passenger transfer clearance/);
 assert.equal(JSON.stringify(s),before);
 E.arriveReplacement(s,i.id);E.completePassengerTransfer(s,i.id,true);
 E.advance(s,i.id);assert.equal(E.kpis(s).available,100);
});

const concurrent={progressRecoveries:true};
test('six assigned crews recover concurrently with independently calculated deadlines and costs',()=>{
 const make=()=>{
  const s=E.initialState();
  const jobs=s.providers.map((p,n)=>{
   const i=E.createIncident(s,s.vehicles[n].id,'immobilized');
   E.assign(s,i.id,p.id);
   const travel=E.estimateTravel(s.vehicles[n],p);
   return {i,arrival:5+travel,complete:5+travel+15,cost:p.baseCost};
  });
  return {s,jobs};
 };
 const a=make(),b=make(),end=Math.max(...a.jobs.map(j=>j.complete));
 E.runScheduled(a.s,end,concurrent);
 for(let t=0;t<end;t++)E.runScheduled(b.s,1,concurrent);
 assert.deepEqual(a.s,b.s);
 for(const j of a.jobs){
  assert.equal(j.i.enRouteAt,5);assert.equal(j.i.onSceneAt,j.arrival);
  assert.equal(j.i.completedAt,j.complete);assert.equal(j.i.cost,j.cost);
 }
 assert.equal(a.s.minute,end);
 assert.ok(end<a.jobs.reduce((n,j)=>n+j.complete,0));
 assert.equal(E.kpis(a.s).totalCost,a.jobs.reduce((n,j)=>n+j.cost,0));
 assert.equal(E.kpis(a.s).available,100);assert.equal(E.providerBoard(a.s).filter(p=>p.busy).length,0);
});
test('concurrent completion precedes tied arrival and leaves new demand unassigned',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');
 const p=s.providers[0];E.assign(s,i.id,p.id);
 const due=4+E.estimateTravel(s.vehicles[0],p)+6;
 E.scheduleIncident(s,due-1,i.vehicleId,'depot');E.scheduleIncident(s,due,i.vehicleId,'depot');
 const events=E.runScheduled(s,due,concurrent);
 assert.deepEqual(events.map(e=>e.outcome),['skipped_unavailable','created']);
 assert.equal(i.completedAt,due);assert.equal(s.incidents[0].status,'queued');
 assert.equal(s.incidents[0].providerId,null);
});
test('concurrent recovery waits for explicit transfer and unresolved tire decision',()=>{
 const s=E.initialState(),a=E.createIncident(s,'AV-101','immobilized'),b=E.createIncident(s,'AV-102','flat_tire');
 E.assign(s,a.id,'P-01');E.assign(s,b.id,'P-02');
 E.flagCustomerDanger(s,a.id,'unsafe_location');E.dispatchReplacement(s,a.id,'AV-103');
 E.runScheduled(s,120,concurrent);
 assert.equal(a.status,'on_scene');assert.equal(b.status,'on_scene');
 assert.equal(a.evacuation.status,'en_route');assert.equal(a.customerSafety.safeAt,null);
 assert.equal(E.kpis(s).totalCost,0);assert.equal(E.providerBoard(s).filter(p=>p.busy).length,2);
 E.arriveReplacement(s,a.id);assert.throws(()=>E.completePassengerTransfer(s,a.id,false),/clearance/);
 E.runScheduled(s,50,concurrent);assert.equal(a.status,'on_scene');
 E.completePassengerTransfer(s,a.id,true);E.requestRecovery(s,b.id,'P-03');
 E.runScheduled(s,120,concurrent);
 assert.equal(a.status,'completed');assert.equal(b.status,'completed');
 assert.ok(b.recoveryOnSceneAt!==null);assert.equal(E.kpis(s).available,100);
});
test('mid-stage cancellation and manual controls invalidate or consume deadlines safely',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');
 E.assign(s,i.id,'P-01');E.runScheduled(s,2,concurrent);
 assert.equal(i.recoveryDueAt,4);
 E.cancelProviderAssignment(s,i.id,'Simulated no-show');assert.equal(i.recoveryDueAt,undefined);
 E.assign(s,i.id,'P-05');E.runScheduled(s,1,concurrent);assert.equal(i.recoveryDueAt,6);
 E.advance(s,i.id);assert.equal(s.minute,6);assert.equal(i.status,'en_route');
 E.runScheduled(s,1,concurrent);assert.ok(i.recoveryDueAt>7);
 E.runScheduled(s,50);assert.equal(i.status,'en_route');assert.equal(i.recoveryDueAt,undefined);
 E.runScheduled(s,100,concurrent);assert.equal(i.status,'completed');
 assert.equal(i.cost,125);assert.equal(E.providerBoard(s).filter(p=>p.busy).length,0);
});
test('saved concurrent timer resumes deterministically and malformed timers are rejected',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');E.assign(s,i.id,'P-01');
 E.runScheduled(s,2,concurrent);
 const raw=E.serializeSession(s),restored=E.restoreSession(raw);assert.deepEqual(s,restored);
 E.runScheduled(s,100,concurrent);E.runScheduled(restored,100,concurrent);assert.deepEqual(s,restored);
 for(const deadline of [-1,1.25,100000,null]){
  const x=JSON.parse(raw);x.state.incidents[0].recoveryDueAt=deadline;
  assert.throws(()=>E.restoreSession(JSON.stringify(x)),/Invalid/);
 }
});
test('new passenger replacement interrupts a timed service stage without releasing crew',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');E.assign(s,i.id,'P-01');
 const arrival=4+E.estimateTravel(s.vehicles[0],s.providers[0]);
 E.runScheduled(s,arrival+1,concurrent);assert.equal(i.status,'on_scene');assert.equal(i.recoveryDueAt,arrival+6);
 E.dispatchReplacement(s,i.id,'AV-102');assert.equal(i.recoveryDueAt,undefined);
 E.runScheduled(s,100,concurrent);assert.equal(i.status,'on_scene');assert.equal(E.providerBoard(s)[0].busy,true);
 E.arriveReplacement(s,i.id);E.completePassengerTransfer(s,i.id,true);
 const cleared=s.minute;E.runScheduled(s,6,concurrent);assert.equal(i.completedAt,cleared+6);
});

test('automatic response escalation occurs once at first overdue minute, not warning or deadline',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');
 E.runScheduled(s,i.sla-5);assert.equal(E.incidentSla(s,i.id).status,'warning');assert.equal(i.escalated,false);
 E.runScheduled(s,5);assert.equal(i.slaEscalations,undefined);
 E.runScheduled(s,1);assert.equal(i.escalated,true);assert.deepEqual(i.slaEscalations,{response:i.sla+1});
 E.tick(s,40);assert.deepEqual(i.slaEscalations,{response:i.sla+1});assert.equal(E.slaMonitoring(s).autoEscalations,1);
 assert.equal(i.status,'queued');assert.equal(i.providerId,null);assert.equal(i.cost,0);
});
test('response and passenger safety clocks escalate independently with honest clock and incident counts',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');
 E.tick(s,3);E.flagCustomerDanger(s,i.id,'unsafe_location');
 E.runScheduled(s,10);assert.equal(i.slaEscalations,undefined);
 E.runScheduled(s,1);assert.deepEqual(i.slaEscalations,{safety:14});
 E.runScheduled(s,17);assert.deepEqual(i.slaEscalations,{safety:14,response:31});
 const monitor=E.slaMonitoring(s);assert.equal(monitor.breached,2);assert.equal(monitor.breachedIncidents,1);
 assert.equal(E.kpis(s).breached,1);assert.equal(E.shiftHandoff(s).overdue,1);
 assert.equal(i.customerSafety.emergencyEscalatedAt,null);assert.equal(i.customerSafety.safeAt,null);assert.equal(i.evacuation,null);
 E.dispatchReplacement(s,i.id,'AV-102');E.arriveReplacement(s,i.id);
 const before=JSON.stringify(s);assert.throws(()=>E.completePassengerTransfer(s,i.id,false),/clearance/);assert.equal(JSON.stringify(s),before);
 E.completePassengerTransfer(s,i.id,true);assert.equal(E.slaMonitoring(s).breached,1);assert.equal(E.slaMonitoring(s).autoEscalations,2);
});
test('same seed large and small clock steps generate identical escalation records with scheduled arrivals',()=>{
 const make=()=>{const s=E.initialState();E.scheduleIncident(s,2,'AV-101','door_ajar');E.scheduleIncident(s,7,'AV-103','immobilized');return s;};
 const a=make(),b=make();E.runScheduled(a,90,concurrent);for(let n=0;n<90;n++)E.runScheduled(b,1,concurrent);
 assert.deepEqual(a,b);
 for(const i of a.incidents)assert.equal(i.slaEscalations.response,i.created+i.sla+1);
});
test('on-time arrival closes response clock including exact deadline; late arrival retains escalation',()=>{
 const make=offset=>{const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar'),p=s.providers[0];
  const travel=E.estimateTravel(s.vehicles[0],p);E.tick(s,i.sla-4-travel+offset);E.assign(s,i.id,p.id);return {s,i};};
 for(const offset of [0,1]){
  const {s,i}=make(offset);E.runScheduled(s,100,concurrent);assert.equal(i.onSceneAt,i.sla+offset);
  assert.equal(i.slaEscalations?.response,offset?i.sla+1:undefined);
  assert.equal(E.kpis(s).breached,0);assert.equal(E.slaMonitoring(s).autoEscalations,offset);
 }
});
test('manual clock jumps record exact first missed minute and do not release safety-blocked crews',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','immobilized');
 E.assign(s,i.id,'P-01');E.advance(s,i.id);E.advance(s,i.id);
 E.flagCustomerDanger(s,i.id,'unsafe_location');const flagged=s.minute;
 E.dispatchReplacement(s,i.id,'AV-112');E.arriveReplacement(s,i.id);
 assert.equal(i.slaEscalations.safety,flagged+11);assert.equal(i.customerSafety.safeAt,null);
 assert.throws(()=>E.advance(s,i.id),/clearance/);assert.equal(E.providerBoard(s)[0].busy,true);
 E.completePassengerTransfer(s,i.id,true);E.advance(s,i.id);assert.equal(i.status,'completed');
});
test('escalation snapshots validate records and legacy overdue sessions record discovery without backdating',()=>{
 const s=E.initialState(),i=E.createIncident(s,'AV-101','door_ajar');
 E.tick(s,40);const raw=E.serializeSession(s);assert.deepEqual(E.restoreSession(raw),s);
 for(const invalid of [{response:30},{response:41},{response:31,unknown:31},{safety:31},null]){
  const x=JSON.parse(raw);x.state.incidents[0].slaEscalations=invalid;
  assert.throws(()=>E.restoreSession(JSON.stringify(x)),/Invalid/);
 }
 const old=JSON.parse(raw);delete old.state.incidents[0].slaEscalations;old.state.incidents[0].escalated=false;
 const legacy=E.restoreSession(JSON.stringify(old));E.runScheduled(legacy,0);
 assert.deepEqual(legacy.incidents[0].slaEscalations,{response:40});assert.equal(legacy.incidents[0].escalated,true);
});
