export const CAMPAIGN_STORAGE='ix-souls-campaign-v2';
export const ROUTE_REVISION=2;
export function emptyProgress(){return {version:2,routeRevision:ROUTE_REVISION,current:0,unlocked:0,levels:{}};}
export function readProgress(storage,count=30){
  try{
    const data=JSON.parse(storage.getItem(CAMPAIGN_STORAGE));
    if(data?.version!==2)return emptyProgress();
    const progress=emptyProgress();
    progress.unlocked=Number.isInteger(data.unlocked)?Math.max(0,Math.min(count-1,data.unlocked)):0;
    progress.current=Number.isInteger(data.current)?Math.max(0,Math.min(progress.unlocked,data.current)):0;
    for(let i=0;i<count;i++){
      const saved=data.levels?.[i];if(!saved||typeof saved!=='object')continue;
      progress.levels[i]={completed:saved.completed===true,
        memories:Array.isArray(saved.memories)?[...new Set(saved.memories.filter(n=>Number.isInteger(n)&&n>=0&&n<3))]:[],
        checkpoint:Number.isInteger(saved.checkpoint)?Math.max(0,Math.min(20,saved.checkpoint)):0,
        bestTime:Number.isFinite(saved.bestTime)?Math.max(0,Math.min(360000,saved.bestTime)):null,
        adventure:saved.adventure&&typeof saved.adventure==='object'&&JSON.stringify(saved.adventure).length<50000?saved.adventure:null};
      if(data.routeRevision!==ROUTE_REVISION){
        // Old checkpoints and speed records describe the former short layouts.
        // Retain earned unlocks and memories, but start the expanded route safely.
        progress.levels[i].checkpoint=0;
        progress.levels[i].adventure=null;
        progress.levels[i].bestTime=null;
      }
    }
    return progress;
  }catch{return emptyProgress();}
}
export function writeProgress(storage,progress){
  try{storage.setItem(CAMPAIGN_STORAGE,JSON.stringify(progress));return true;}catch{return false;}
}
