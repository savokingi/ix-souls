import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CAMPAIGN_STORAGE,ORDER_REVISION,ROUTE_REVISION,emptyProgress,readProgress,writeProgress} from '../src/campaign-save.js';
import {STAGES,createStage} from '../src/campaign.js';
import {Adventure} from '../src/adventure.js';

const storageFor=value=>({getItem:key=>{assert.equal(key,CAMPAIGN_STORAGE);return JSON.stringify(value);}});

test('expanded routes retain earned progress and discard incompatible old checkpoint locations',()=>{
  const progress=readProgress(storageFor({version:2,current:5,unlocked:9,levels:{5:{completed:true,memories:[0,2],checkpoint:3,bestTime:8,adventure:{stage:5,switches:['old']}}}}));
  assert.equal(progress.current,5);assert.equal(progress.unlocked,9);
  assert.equal(progress.levels[5].completed,true);assert.deepEqual(progress.levels[5].memories,[0,2]);
  assert.equal(progress.levels[5].checkpoint,0);assert.equal(progress.levels[5].bestTime,null);assert.equal(progress.levels[5].adventure,null);
});

test('campaign save validates untrusted browser progress',()=>{
  const progress=readProgress(storageFor({version:2,routeRevision:2,orderRevision:ORDER_REVISION,current:99,unlocked:99,levels:{
    0:{completed:'yes',memories:[0,1,1,2,-1,3,'1',null],checkpoint:999,bestTime:-20,adventure:{stage:'wrong'}},
    29:{completed:true,memories:'invalid',checkpoint:-1,bestTime:'NaN'},
    [STAGES.length]:{completed:true,memories:[0]}
  }}));
  assert.equal(progress.current,STAGES.length-1);assert.equal(progress.unlocked,STAGES.length-1);
  assert.deepEqual(progress.levels[0].memories,[0,1,2]);
  assert.equal(progress.levels[0].completed,false);assert.equal(progress.levels[0].checkpoint,20);
  assert.equal(progress.levels[0].bestTime,0);
  assert.equal(progress.levels[29].completed,true);assert.deepEqual(progress.levels[29].memories,[]);
  assert.equal(progress.levels[29].checkpoint,0);assert.equal(progress.levels[29].bestTime,null);
  assert.equal(progress.levels[STAGES.length],undefined);
});

test('adding locations retains homeward level saves and their adventure state',()=>{
  const old=readProgress(storageFor({version:2,routeRevision:ROUTE_REVISION,current:28,unlocked:29,levels:{
    28:{completed:true,memories:[1],checkpoint:2,bestTime:83.2,adventure:{stage:28,checkpoint:2,switches:['return-safe']}},
    29:{memories:[0,2],checkpoint:3,adventure:{stage:29,checkpoint:3,switches:[]}}
  }}));
  const home=STAGES.find(({id})=>id===28);
  const finale=STAGES.at(-1);
  assert.equal(old.current,home.index);assert.equal(old.unlocked,finale.index);
  assert.equal(old.levels[28],undefined);assert.equal(old.levels[29],undefined);
  assert.equal(old.levels[home.index].bestTime,83.2);
  assert.deepEqual(old.levels[home.index].memories,[1]);
  assert.deepEqual(old.levels[finale.index].memories,[0,2]);
  const adventure=new Adventure(createStage(home.index),old.levels[home.index].adventure);
  assert.equal(adventure.checkpointIndex,2);
  assert.equal(adventure.isOpen('return-safe'),true);
  assert.deepEqual(readProgress(storageFor(old)),old);
});

test('corrupt, old and unavailable campaign storage recover with a playable first stage',()=>{
  for(const storage of [null,{getItem(){throw Error('disabled');}},{getItem:()=>'{broken'},storageFor({version:1}),storageFor(null)]){
    assert.deepEqual(readProgress(storage),emptyProgress());
  }
  assert.equal(writeProgress(null,emptyProgress()),false);
  assert.equal(writeProgress({setItem(){throw Error('quota');}},emptyProgress()),false);
});

test('the first expansion and both home stages keep their saves when new locations are inserted',()=>{
  const record=stage=>({completed:true,memories:[2],checkpoint:3,bestTime:72,adventure:{stage,switches:['saved']}});
  const saved=readProgress(storageFor({version:2,routeRevision:ROUTE_REVISION,orderRevision:1,
    current:31,unlocked:33,levels:{28:record(30),31:record(33),32:record(28),33:record(29)}}));
  assert.equal(STAGES[saved.current].id,33);
  assert.equal(STAGES[saved.unlocked].id,29);
  for(const id of [30,33,28,29]){
    const level=saved.levels[STAGES.find(stage=>stage.id===id).index];
    assert.deepEqual(level,record(id));
  }
  assert.equal(saved.levels[32],undefined);
  assert.equal(saved.levels[33],undefined);
  assert.deepEqual(readProgress(storageFor(saved)),saved);
});

test('campaign save round trip preserves per-stage progress and rejects oversized runtime data',()=>{
  const progress=emptyProgress();progress.current=3;progress.unlocked=4;
  progress.levels[2]={completed:true,memories:[0,2],checkpoint:1,bestTime:72.4,adventure:null};
  let encoded;assert.equal(writeProgress({setItem(key,value){assert.equal(key,CAMPAIGN_STORAGE);encoded=value;}},progress),true);
  assert.deepEqual(readProgress({getItem:()=>encoded}),progress);
  const oversized=readProgress(storageFor({version:2,levels:{0:{adventure:{text:'x'.repeat(50001)}}}}));
  assert.equal(oversized.levels[0].adventure,null);
});
