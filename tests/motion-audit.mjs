import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
const b=await chromium.launch({channel:'msedge',headless:true});
try{const p=await b.newPage();await p.goto('http://localhost:4173/src/math.js');
const result=await p.evaluate(async()=>{
const {createPlayer,stepPlayer}=await import('/src/physics.js'),{drawCatContour,updateCatRig}=await import('/src/cat.js'),{sampleCatPose}=await import('/src/cat-motion.js');
const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=1120;const c=canvas.getContext('2d');c.fillStyle='#102239';c.fillRect(0,0,1800,1120);
const dt=1/120,floor={id:1,x:-10000,w:40000,y:120,type:'roof'},stats=[];
function paint(cat,row,col,label){const pose=sampleCatPose(cat,cat.rig.elapsed);c.save();c.translate(col*300+165,row*160+128);c.fillStyle='#a8bdce';c.font='12px Arial';c.fillText(label,-155,-110);c.strokeStyle='#688196';c.beginPath();c.moveTo(-145,0);c.lineTo(130,0);c.stroke();c.scale(1.7,1.7);c.translate(-cat.x,-cat.y);drawCatContour(c,cat,cat.rig.elapsed);c.restore();return pose;}
for(const [row,speed,name] of [[0,100,'walk100'],[1,180,'walk180'],[2,245,'trot'],[3,318,'gallop']]){const cat=createPlayer(500,120);cat.vx=speed;let maxReach=0,minBone=99,maxBone=0;for(let f=0;f<360;f++){cat.x+=speed*dt;updateCatRig(cat,dt);const pose=sampleCatPose(cat,cat.rig.elapsed);for(const limb of pose.feet){const r=Math.hypot(limb.root.x-limb.foot.x,limb.root.y-limb.foot.y);maxReach=Math.max(maxReach,r);let bone=Math.hypot(limb.root.x-limb.knee.x,limb.root.y-limb.knee.y);minBone=Math.min(minBone,bone);maxBone=Math.max(maxBone,bone);}}
const frames=Math.round((name==='gallop'?.405:name==='trot'?.45:speed===100?.54:.36)/dt);for(let f=0;f<frames;f++){cat.x+=speed*dt;updateCatRig(cat,dt);if(f%Math.ceil(frames/6)===0)paint(cat,row,Math.floor(f/Math.ceil(frames/6)),name+' '+f);}stats.push({name,maxReach,minBone,maxBone});}
let cat=createPlayer(500,120);for(let f=0;f<200;f++){const inp={right:true};const ev=stepPlayer(cat,inp,dt,[floor],new Set());updateCatRig(cat,dt,{input:inp,events:ev});}
for(let f=0,col=0;f<70;f++){const inp={left:true};const ev=stepPlayer(cat,inp,dt,[floor],new Set());updateCatRig(cat,dt,{input:inp,events:ev});if([0,10,20,30,40,55].includes(f))paint(cat,4,col++,'turn '+f);}
cat=createPlayer(500,120);for(let f=0,col=0;f<102;f++){const inp={right:true,jump:true,jumpPressed:f===0};const ev=stepPlayer(cat,inp,dt,[floor],new Set());updateCatRig(cat,dt,{input:inp,events:ev,platforms:[floor],switches:new Set()});if([0,8,20,40,65,90].includes(f))paint(cat,5,col++,'jump '+f);}
cat=createPlayer(500,120);for(let f=0,col=0;f<250;f++){cat.sit=f<160?1:0;updateCatRig(cat,dt);if([0,30,130,165,200,245].includes(f))paint(cat,6,col++,'sit/stand '+f);}
return{png:canvas.toDataURL().split(',')[1],stats};});await writeFile('docs/motion-after.png',Buffer.from(result.png,'base64'));console.log(result.stats);
}finally{await b.close();}
