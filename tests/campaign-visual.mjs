import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(process.env.IX_QA_URL||'http://localhost:4173/');
  await page.waitForFunction(()=>window.ixSouls);
  await page.screenshot({path:'docs/campaign-menu.png'});
  await page.click('#menu-map');
  assert.equal(await page.locator('[data-stage]').count(),await page.evaluate(()=>window.ixSouls.state.totalStages));
  await page.screenshot({path:'docs/campaign-map.png'});
  const montage=await page.evaluate(async()=>{
    const [{STAGES,createStage},{Adventure},{CampaignRenderer},{createPlayer},{drawCat,updateCatRig},art]=await Promise.all([
      import('./src/campaign.js'),import('./src/adventure.js'),import('./src/campaign-world.js'),import('./src/physics.js'),import('./src/cat.js'),import('./src/adventure-art.js')]);
    const sheet=document.createElement('canvas');sheet.width=1800;sheet.height=Math.ceil(STAGES.length/5)*230;
    const sc=sheet.getContext('2d');sc.fillStyle='#061020';sc.fillRect(0,0,sheet.width,sheet.height);
    const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
    const c=canvas.getContext('2d'),world=new CampaignRenderer();
    for(const {index:i} of STAGES){
      const stage=createStage(i),adventure=new Adventure(stage);
      const late=stage.entities.filter(e=>e.id.startsWith('passage-'));
      const focus=late.find(e=>e.id.startsWith('passage-3'))||late.at(-1)||stage.entities[0];
      const wanted=(focus?.x||stage.end*.7)-120;
      const ground=stage.platforms.filter(surface=>!surface.optional&&!surface.adventure&&!surface.requires)
        .sort((a,b)=>Math.abs(a.x+a.w/2-wanted)-Math.abs(b.x+b.w/2-wanted))[0];
      const x=Math.max(ground.x+30,Math.min(ground.x+ground.w-30,wanted));
      const player=createPlayer(x,ground.y);
      for(let f=0;f<60;f++)updateCatRig(player,1/120);
      const view={w:1351.1,h:760,camera:{x:Math.max(0,x-420),y:player.y-540},time:17,zoom:1};
      const state={menu:false,mode:'playing',level:stage,adventure,player,switches:adventure.switches,collected:new Set(),checkpoint:stage.checkpoints[0],particles:[]};
      c.setTransform(canvas.width/view.w,0,0,canvas.height/view.h,0,0);
      world.draw(c,view,state);art.drawAdventureBackground(c,view,state,world.p);art.drawAdventure(c,view,state,world.p);
      world.foreground(c,view,state);
      c.save();c.translate(-view.camera.x,-view.camera.y);drawCat(c,player,view.time,{light:world.catLight});c.restore();
      const sx=(i%5)*360,sy=Math.floor(i/5)*230;
      sc.drawImage(canvas,sx,sy,360,202.5);sc.fillStyle='#b9c9d7';sc.font='12px Arial';
      sc.fillText(`${String(i+1).padStart(2,'0')} · ${stage.title}`,sx+10,sy+220);
    }
    return sheet.toDataURL('image/png').split(',')[1];
  });
  await writeFile('docs/campaign-visual-audit-06.png',Buffer.from(montage,'base64'));
  assert.deepEqual(errors,[]);console.log('Campaign visual harness: all renderer/prop combinations; menu/map captured; no runtime errors.');
}finally{await browser.close();}
