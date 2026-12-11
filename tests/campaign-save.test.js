import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CAMPAIGN_STORAGE,emptyProgress,readProgress,writeProgress} from '../src/campaign-save.js';

const storageFor=value=>({getItem:key=>{assert.equal(key,CAMPAIGN_STORAGE);return JSON.stringify(value);}});

test('expanded routes retain earned progress and discard incompatible old checkpoint locations',()=>{
  const progress=readProgress(storageFor({version:2,current:5,unlocked:9,levels:{5:{completed:true,memories:[0,2],checkpoint:3,bestTime:8,adventure:{stage:5,switches:['old']}}}}));
  assert.equal(progress.current,5);assert.equal(progress.unlocked,9);
  assert.equal(progress.levels[5].completed,true);assert.deepEqual(progress.levels[5].memories,[0,2]);
  assert.equal(progress.levels[5].checkpoint,0);assert.equal(progress.levels[5].bestTime,null);assert.equal(progress.levels[5].adventure,null);
});

test('campaign save validates untrusted browser progress',()=>{
  const progress=readProgress(storageFor({version:2,routeRevision:2,current:99,unlocked:99,levels:{
    0:{completed:'yes',memories:[0,1,1,2,-1,3,'1',null],checkpoint:999,bestTime:-20,adventure:{stage:'wrong'}},
    29:{completed:true,memories:'invalid',checkpoint:-1,bestTime:'NaN'},
    30:{completed:true,memories:[0]}
  }}));
  assert.equal(progress.current,29);assert.equal(progress.unlocked,29);
  assert.deepEqual(progress.levels[0].memories,[0,1,2]);
  assert.equal(progress.levels[0].completed,false);assert.equal(progress.levels[0].checkpoint,20);
  assert.equal(progress.levels[0].bestTime,0);
  assert.equal(progress.levels[29].completed,true);assert.deepEqual(progress.levels[29].memories,[]);
  assert.equal(progress.levels[29].checkpoint,0);assert.equal(progress.levels[29].bestTime,null);
  assert.equal(progress.levels[30],undefined);
});

test('corrupt, old and unavailable campaign storage recover with a playable first stage',()=>{
  for(const storage of [null,{getItem(){throw Error('disabled');}},{getItem:()=>'{broken'},storageFor({version:1}),storageFor(null)]){
    assert.deepEqual(readProgress(storage),emptyProgress());
  }
  assert.equal(writeProgress(null,emptyProgress()),false);
  assert.equal(writeProgress({setItem(){throw Error('quota');}},emptyProgress()),false);
});

test('campaign save round trip preserves per-stage progress and rejects oversized runtime data',()=>{
  const progress=emptyProgress();progress.current=3;progress.unlocked=4;
  progress.levels[2]={completed:true,memories:[0,2],checkpoint:1,bestTime:72.4,adventure:null};
  let encoded;assert.equal(writeProgress({setItem(key,value){assert.equal(key,CAMPAIGN_STORAGE);encoded=value;}},progress),true);
  assert.deepEqual(readProgress({getItem:()=>encoded}),progress);
  const oversized=readProgress(storageFor({version:2,levels:{0:{adventure:{text:'x'.repeat(50001)}}}}));
  assert.equal(oversized.levels[0].adventure,null);
});
