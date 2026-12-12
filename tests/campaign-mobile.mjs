import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {STAGES} from '../src/campaign.js';
const browser=await chromium.launch({channel:'msedge',headless:true});
const base=process.env.IX_SOULS_URL||'http://localhost:4173/';
const errors=[];
try{
  const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForFunction(()=>window.ixSouls);
  await page.screenshot({path:'docs/campaign-mobile-menu.png'});
  await page.click('#menu-map');await page.screenshot({path:'docs/campaign-mobile-map.png'});
  assert.equal(await page.locator('[data-stage]').count(),STAGES.length);
  await page.click('#close-map');await page.click('#start');
  await page.waitForFunction(()=>window.ixSouls.state.mode==='playing');
  await page.waitForTimeout(500);
  const state=()=>page.evaluate(()=>window.ixSouls.state);
  assert.equal((await state()).touch,true);
  const client=await context.newCDPSession(page);
  const point=async(control,id)=>{const b=await page.locator(`[data-control="${control}"]`).boundingBox();assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=845&&b.y+b.height<=391,control+' within viewport');return{x:b.x+b.width/2,y:b.y+b.height/2,id,radiusX:5,radiusY:5};};
  const right=await point('right',1),jump=await point('jump',2);
  const touch=points=>client.send('Input.dispatchTouchEvent',{type:points.length?'touchStart':'touchEnd',touchPoints:points});
  const start=await state();await touch([right]);await page.waitForTimeout(300);
  await touch([right,jump]);await page.waitForTimeout(180);
  const airborne=await state();assert.ok(airborne.x>start.x+30);assert.ok(!airborne.grounded);assert.ok(airborne.y<start.y-20);
  await touch([]);await page.waitForFunction(()=>Math.abs(window.ixSouls.state.vx)<1,null,{timeout:2000});
  await page.waitForTimeout(700);
  await page.locator('[data-control="slow"]').tap();
  assert.equal(await page.locator('[data-control="slow"]').getAttribute('aria-pressed'),'true');
  await touch([right]);await page.waitForTimeout(500);
  assert.ok((await state()).vx<=101,'quiet walk caps speed');
  await touch([]);await page.waitForTimeout(400);
  await page.screenshot({path:'docs/campaign-mobile-play.png'});
  await page.click('#pause');assert.equal((await state()).mode,'paused');
  assert.equal(await page.locator('[data-control="slow"]').getAttribute('aria-pressed'),'false');
  await page.waitForTimeout(800);
  const pauseBox=await page.locator('#pause-panel .modal-content').boundingBox();
  assert.ok(pauseBox.y>=0&&pauseBox.y+pauseBox.height<=391,'pause controls fit landscape viewport');
  await page.screenshot({path:'docs/campaign-mobile-pause.png'});
  await page.click('#resume');await page.reload();await page.waitForFunction(()=>window.ixSouls);
  assert.ok(await page.locator('#continue').isVisible());await page.click('#continue');
  await page.waitForFunction(()=>window.ixSouls.state.mode==='playing');
  assert.equal((await state()).stage,0);assert.ok((await state()).grounded);
  await page.setViewportSize({width:390,height:844});assert.ok(await page.locator('#rotate').isVisible());

  const narrow=await browser.newPage({viewport:{width:599,height:793},hasTouch:false});
  narrow.on('pageerror',e=>errors.push(e.message));await narrow.goto(base);
  await narrow.waitForFunction(()=>window.ixSouls);
  assert.equal(await narrow.locator('#rotate').isVisible(),false,'desktop windows do not require phone rotation');
  await narrow.click('#start');await narrow.waitForFunction(()=>window.ixSouls.state.mode==='playing');
  assert.equal(await narrow.locator('#pause').isVisible(),true);
  assert.deepEqual(await narrow.locator('.topbar button:visible').evaluateAll(buttons=>buttons.map(button=>button.id)),['pause']);
  assert.equal(await narrow.locator('#journey').isVisible(),false,'progress stays out of the playing view');
  await narrow.screenshot({path:'docs/campaign-narrow-desktop.png'});
  await narrow.locator('#pause').click();
  assert.equal(await narrow.locator('#journey').isVisible(),true,'progress is available in the pause menu');
  await narrow.close();

  // Exercise the real service-worker precache even though local development
  // deliberately doesn't register it automatically.
  const offline=await browser.newContext(),op=await offline.newPage();
  op.on('pageerror',e=>errors.push(e.message));
  await op.goto(base);await op.waitForFunction(()=>window.ixSouls);
  await op.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;});
  await op.waitForFunction(()=>navigator.serviceWorker.controller);
  await offline.setOffline(true);await op.reload();await op.waitForFunction(()=>window.ixSouls);
  await op.click('#start');await op.waitForFunction(()=>window.ixSouls.state.mode==='playing');
  assert.equal(await op.evaluate(()=>window.ixSouls.state.totalStages),STAGES.length);
  await offline.close();

  const denied=await browser.newContext();
  await denied.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Denied','SecurityError');}}));
  const dp=await denied.newPage();dp.on('pageerror',e=>errors.push(e.message));
  await dp.goto(base);await dp.waitForFunction(()=>window.ixSouls);await dp.click('#start');
  await dp.waitForFunction(()=>window.ixSouls.state.mode==='playing');
  assert.match(await dp.locator('#notice').textContent(),/не сохраняет/);
  assert.deepEqual(errors,[]);
  console.log('Campaign mobile QA passed: simultaneous touch, jump, quiet walk, release/pause, save reload, portrait guard, offline boot, and denied storage.');
}finally{await browser.close();}
