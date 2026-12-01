const { test, expect } = require('@playwright/test');
for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
 test('Project 3 startup and reset at '+viewport.width+'px', async ({page}) => {
  await page.setViewportSize(viewport);
  const errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:8080/project3-av-command-center.html');
  await expect(page.locator('#startupHealth')).toContainText('demo running');
  await expect(page.locator('#kAvail')).toHaveText(/\d+\/\d+/);
  await expect(page.locator('#kActive')).toHaveText(/\d+/);
  await expect(page.locator('#vehicleSelect option').first()).toBeAttached();
  await expect(page.locator('#vehicleMarkers > *').first()).toBeAttached();
  await page.locator('#tickClock').click();
  await page.locator('#resetSim').click();
  await expect(page.locator('#kAvail')).toHaveText(/\d+\/\d+/);
  expect(errors).toEqual([]);
 });
}
