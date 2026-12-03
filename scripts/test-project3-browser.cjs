'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('@playwright/test');
const root=path.resolve(__dirname,'..');
test('guided recovery and session restoration in desktop and mobile Chromium',async()=>{
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}
   res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream');res.end(data);});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')?route.continue():route.abort());
    await page.goto('http://127.0.0.1:'+server.address().port+'/project3-av-command-center.html');
    const {expect}=require('@playwright/test');
    await expect(page.locator('#startupHealth')).toContainText('demo running');
    await expect(page.locator('#kAvail')).toContainText('/100');
    assert.equal(await page.locator('#vehicleSelect option').count(),100);
    const before=await page.locator('#kDone').textContent();
    const cost=await page.locator('#kCost').textContent();
    await page.locator('#tourStart').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#tourNext')).toBeVisible();
    for(let i=0;i<4;i++)await page.locator('#tourNext').click();
    await expect(page.locator('#tourResult')).toContainText('Completed recoveries increased by 1');
    await expect(page.locator('#tourNext')).toBeHidden();
    await page.locator('#tourExit').click();
    await expect(page.locator('#kDone')).toHaveText(before);
    await expect(page.locator('#kCost')).toHaveText(cost);
    await expect(page.locator('#tourResult')).toBeHidden();
    await page.locator('[data-workspace="planning"]').click();
    const policy=page.locator('#dispatchPolicyTable');
    await expect(policy.locator('tr')).toHaveCount(12);
    const expected=await page.evaluate(()=>window.AVPlanning.compareDispatch({fleetSize:Number(document.getElementById('planFleet').value),incidentsPer100PerDay:Number(document.getElementById('planRate').value),budget:Number(document.getElementById('planBudget').value)}));
    const row=policy.getByRole('row').filter({hasText:'Generated incidents'});
    await expect(row.locator('td').nth(0)).toHaveText(String(expected.manual.events));
    await expect(row.locator('td').nth(1)).toHaveText(String(expected.optimized.events));
    await expect(policy.getByRole('row').filter({hasText:'Compatible crew pool'}).locator('td').nth(0)).toHaveText('6');
    await expect(page.locator('#dispatchPolicyMethod')).toContainText('not unique vehicle downtime');
    const original=await policy.textContent();
    await page.locator('[data-stress="extreme"]').click();
    await expect(row.locator('td').nth(0)).toHaveText((2160).toLocaleString());
    await expect(row.locator('td').nth(1)).toHaveText((2160).toLocaleString());
    await page.locator('#planReset').click();
    await expect(policy).toHaveText(original);
    await page.locator('[data-workspace="dispatch"]').click();
    await page.locator('#resetSim').click();
    await page.locator('#vehicleSelect').selectOption('AV-101');
    await page.locator('#incidentType').selectOption('door_ajar');
    const completedBefore=Number(await page.locator('#kDone').textContent());
    await page.locator('#createIncident').click();
    await page.locator('#flagDanger').click();
    await expect(page.locator('#customerSafetyTimeline')).toContainText('Customer');
    await page.locator('#emergencyEscalation').click();
    await expect(page.locator('#completeTransfer')).toBeDisabled();
    await page.locator('#dispatchReplacement').click();
    await page.locator('#arriveReplacement').click();
    await page.locator('#transferClearance').uncheck();
    await page.locator('#completeTransfer').click();
    await expect(page.locator('#announcer')).toHaveText('Explicit passenger transfer clearance required');
    await page.locator('#transferClearance').check();
    await page.locator('#completeTransfer').click();
    await expect(page.locator('#customerSafetyTimeline')).toContainText('Passenger transfer confirmed');
    await expect(page.locator('#kDone')).toHaveText(String(completedBefore));
    const first=await page.locator('#providerSelect').inputValue();
    await page.locator('#declineOffer').click();
    assert.notEqual(await page.locator('#providerSelect').inputValue(),first);
    const accepted=await page.locator('#providerSelect').inputValue();
    await page.locator('#assignProvider').click();
    await page.locator('[data-workspace="performance"]').click();
    await page.locator('#qualityReason').fill('Synthetic crew unavailable');
    await page.locator('#cancelProvider').click();
    await expect(page.locator('#announcer')).toHaveText('Provider cancellation recorded');
    await page.locator('[data-workspace="dispatch"]').click();
    await expect(page.locator('#assignProvider')).toBeEnabled();
    assert.notEqual(await page.locator('#providerSelect').inputValue(),accepted);
    await page.locator('#assignProvider').click();
    for(let step=0;step<3;step++)await page.locator('#advanceIncident').click();
    await expect(page.locator('#kDone')).toHaveText(String(completedBefore+1));
    await page.locator('#resetSim').click();
    await expect(page.locator('#kDone')).toHaveText(String(completedBefore));
    assert.deepEqual(errors,[]);
   }finally{await page.close();}
  }
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
});
