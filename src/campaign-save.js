import {STAGES} from './campaign.js?v=0.7.0';

export const CAMPAIGN_STORAGE='ix-souls-campaign-v2';
export const ROUTE_REVISION=2;
export const ORDER_REVISION=2;
const originalOrder=Array.from({length:30},(_,index)=>index);
const firstExpansionOrder=[...originalOrder.slice(0,28),30,31,32,33,28,29];
const mapIndexById=new Map(STAGES.map(({id,index})=>[id,index]));

export function emptyProgress(){return {version:2,routeRevision:ROUTE_REVISION,orderRevision:ORDER_REVISION,current:0,unlocked:0,levels:{}};}
export function readProgress(storage,count=STAGES.length){
  try{
    const data=JSON.parse(storage.getItem(CAMPAIGN_STORAGE));
    if(data?.version!==2)return emptyProgress();
    const progress=emptyProgress();
    const savedOrder=data.orderRevision===ORDER_REVISION?null:data.orderRevision===1?firstExpansionOrder:originalOrder;
    const savedCount=Math.min(count,savedOrder?.length??count);
    const mapIndex=i=>savedOrder&&count===STAGES.length?mapIndexById.get(savedOrder[i])??i:i;
    const savedUnlocked=Number.isInteger(data.unlocked)?Math.max(0,Math.min(savedCount-1,data.unlocked)):0;
    const savedCurrent=Number.isInteger(data.current)?Math.max(0,Math.min(savedUnlocked,data.current)):0;
    progress.unlocked=mapIndex(savedUnlocked);
    progress.current=mapIndex(savedCurrent);
    for(let i=0;i<savedCount;i++){
      const saved=data.levels?.[i];if(!saved||typeof saved!=='object')continue;
      const currentIndex=mapIndex(i);
      progress.levels[currentIndex]={completed:saved.completed===true,
        memories:Array.isArray(saved.memories)?[...new Set(saved.memories.filter(n=>Number.isInteger(n)&&n>=0&&n<3))]:[],
        checkpoint:Number.isInteger(saved.checkpoint)?Math.max(0,Math.min(20,saved.checkpoint)):0,
        bestTime:Number.isFinite(saved.bestTime)?Math.max(0,Math.min(360000,saved.bestTime)):null,
        adventure:saved.adventure&&typeof saved.adventure==='object'&&JSON.stringify(saved.adventure).length<50000?saved.adventure:null};
      if(data.routeRevision!==ROUTE_REVISION){
        // Old checkpoints and speed records describe the former short layouts.
        // Retain earned unlocks and memories, but start the expanded route safely.
        progress.levels[currentIndex].checkpoint=0;
        progress.levels[currentIndex].adventure=null;
        progress.levels[currentIndex].bestTime=null;
      }
    }
    return progress;
  }catch{return emptyProgress();}
}
export function writeProgress(storage,progress){
  try{storage.setItem(CAMPAIGN_STORAGE,JSON.stringify(progress));return true;}catch{return false;}
}
