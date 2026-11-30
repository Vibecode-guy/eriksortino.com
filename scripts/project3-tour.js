/* Guided local scenario; uses the same engine transitions as manual dispatch. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AVTour=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function start(E){const state=E.demoState();state.selected='AV-101';const incident=E.createIncident(state,state.selected,'immobilized');return {state,id:incident.id,step:0,baseline:E.kpis(state)};}
function next(E,tour){
 const i=tour.state.incidents.find(x=>x.id===tour.id);
 if(tour.step===0){const p=E.eligibleProviders(tour.state,tour.id)[0];if(!p)throw Error('No compatible response team available');E.recordProviderOffer(tour.state,tour.id,p.id,'accepted');}
 else if(tour.step<=3)E.advance(tour.state,tour.id);
 else throw Error('Guided demonstration is complete');
 tour.step++;return i;
}
return {start,next};
});
