import {WorldRenderer} from './world.js';
import {random,mixColor,lerp} from './math.js';

const COLORS={
  city:[[7,17,40],[29,55,88],[92,115,140],[35,54,76],[8,17,30]],
  bridge:[[65,16,30],[189,49,22],[242,112,39],[129,43,32],[38,16,25]],
  forest:[[3,12,65],[8,42,158],[17,93,207],[12,39,119],[3,12,47]],
  canal:[[5,23,43],[21,64,92],[78,133,145],[22,62,81],[6,22,34]],
  garden:[[9,27,34],[32,75,65],[124,153,119],[35,73,58],[8,26,25]],
  cave:[[4,10,26],[14,37,63],[35,99,113],[17,49,67],[4,14,25]],
  observatory:[[12,15,43],[51,50,91],[146,116,146],[51,54,92],[14,17,38]],
  home:[[27,21,43],[98,60,78],[193,130,99],[76,55,74],[24,22,34]],
};
const KEYS=['top','mid','bottom','far','near'];
export class CampaignRenderer extends WorldRenderer{
  draw(c,view,state){
    const region=state.menu?'city':state.level.region;
    const colors=COLORS[region]||COLORS.city;
    // Each authored location has its own restrained shift within its biome.
    const variation=state.menu?0:((state.level.seed%7)-3)*1.25;
    this.p=Object.fromEntries(KEYS.map((key,i)=>[key,colors[i].map((n,j)=>Math.max(0,Math.min(255,n+variation*(j===0?.8:.25))))]));
    this.forest=region==='forest'?1:0;
    const p=this.p,{w,h,camera,time}=view;
    const weights={city:0,bridge:0,forest:0,canal:0,garden:0,cave:0,observatory:0,home:0};weights[region]=1;
    this.weights=weights;this.playerScreenX=state.player.x-camera.x;
    const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,`rgb(${p.top})`);sky.addColorStop(.58,`rgb(${p.mid})`);sky.addColorStop(1,`rgb(${p.bottom})`);
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    const background={...view,camera:{x:camera.x+(state.menu?0:state.level.index*683),y:camera.y}};
    this.environment.sky(c,background,p,weights);
    for(let i=0;i<5;i++){
      c.save();const factor=region==='forest'?this.trees[i].factor:this.layers[i].factor;
      c.translate(-background.camera.x*factor,-camera.y*factor);
      if(['city','home'].includes(region))this.cityLayer(c,background,i,p);
      if(region==='bridge'&&(i===1||i===3))this.arcades(c,background,i,p,1);
      if(region==='forest')this.treeLayer(c,background,i,p);
      c.restore();
      if(['canal','garden','cave','observatory'].includes(region))this.environment.layer(c,background,i,p,weights);
      if(i<3){const mist=c.createLinearGradient(0,330,0,h);mist.addColorStop(0,`rgba(${p.mid},0)`);mist.addColorStop(1,`rgba(${p.mid},.12)`);c.fillStyle=mist;c.fillRect(0,330,w,h-330);}
    }
    c.save();c.translate(-camera.x,-camera.y);
    if(state.menu||state.mode==='awakening'){
      this.campaignPlatform(c,{id:99,x:-1200,w:w+2600,y:552,type:'roof'},time,p,new Set());
      this.object(c,{kind:'home',x:298,y:552},time,state);this.pot(c,45,552);
    }else{
      for(const s of state.level.platforms){
        if(s.adventure||s.fragile||s.x+s.w<camera.x-90||s.x>camera.x+w+90)continue;
        this.campaignPlatform(c,s,time,p,state.switches);
      }
      for(const cp of state.level.checkpoints)if(cp.x>camera.x-100&&cp.x<camera.x+w+100)this.lantern(c,cp.x,cp.y,time,cp.x<=state.checkpoint.x);
      for(const m of state.level.memories)if(!state.collected.has(m.id)&&m.x>camera.x-50&&m.x<camera.x+w+50)this.memory(c,m,time);
      if(state.level.index===29)this.object(c,{kind:'home',...state.level.exit},time,state);
      else this.exitSign(c,state.level.exit,time,state.adventure?.isOpen(state.level.exit.requires));
    }
    for(const part of state.particles){c.globalAlpha=Math.max(0,part.life/part.max);c.fillStyle=part.color;c.beginPath();c.arc(part.x,part.y,part.size,0,Math.PI*2);c.fill();}c.globalAlpha=1;
    c.restore();
  }
  campaignPlatform(c,s,time,p,switches){
    const {x,y,w,type}=s,wood=type==='wood'||type==='bridge';
    c.save();
    if(s.requires&&!switches.has(s.requires)){
      c.strokeStyle='rgba(200,206,214,.16)';c.setLineDash([6,9]);c.beginPath();c.moveTo(x,y+3);c.lineTo(x+w,y+3);c.stroke();c.restore();return;
    }
    const bottom=wood?y+20:920;
    const fill=c.createLinearGradient(0,y,0,bottom);fill.addColorStop(0,mixColor(p.near,p.far,wood?.52:.18));fill.addColorStop(1,mixColor(p.near,[0,3,11],.6));
    c.fillStyle=fill;c.fillRect(x,y,w,bottom-y);
    this.materials.fill(c,wood?'wood':type==='roof'?'brick':type==='earth'?'earth':type==='rock'?'rock':'stone',x,y,w,bottom-y,.64);
    c.fillStyle=mixColor(p.far,p.bottom,.35);c.fillRect(x,y,w,2);
    if(wood){
      for(let q=x+12;q<x+w;q+=30){c.fillStyle='rgba(0,3,10,.65)';c.fillRect(q,y+2,1.5,17);c.fillStyle='rgba(199,180,146,.4)';c.fillRect(q+4,y+6,1.5,1.5);}
      c.strokeStyle=mixColor(p.near,p.far,.55);c.lineWidth=1.5;
      for(const q of [x+12,x+w-12]){c.beginPath();c.moveTo(q,y-74);c.lineTo(q,y+17);c.stroke();}
      if(type==='bridge'){c.beginPath();c.moveTo(x,y-26);c.quadraticCurveTo(x+w*.5,y-12,x+w,y-26);c.stroke();}
    }else if(type==='earth'){
      const rng=random(s.id*173+137);c.strokeStyle=mixColor(p.far,p.bottom,.25);c.lineWidth=1;
      for(let q=x+5;q<x+w-5;q+=9){const height=3+rng()*8;c.beginPath();c.moveTo(q,y);c.quadraticCurveTo(q-3,y-height,q+2,y-height-2);c.stroke();}
      c.strokeStyle=mixColor(p.near,p.far,.4);c.lineWidth=2;
      for(let q=x+45;q<x+w-20;q+=95){c.beginPath();c.moveTo(q,y+8);c.bezierCurveTo(q+12,y+27,q-18,y+42,q+5,y+68);c.stroke();}
    }else if(type==='roof'){
      this.materials.fill(c,'roof',x,y,w,13,.85);c.fillStyle=mixColor(p.near,p.far,.6);c.fillRect(x-2,y+12,w+4,4);
      const rng=random(s.id*139+59);
      for(let q=x+48;q<x+w-24;q+=91)for(let row=0;row<3;row++){
        if(rng()<.72)continue;const wy=y+72+row*75;
        c.fillStyle='rgba(222,175,106,.43)';c.fillRect(q,wy,13,22);c.fillStyle=mixColor(p.near,p.far,.25);c.fillRect(q+5,wy,2,22);c.fillRect(q,wy+12,13,2);
      }
    }else if(type==='rock'){
      c.strokeStyle=mixColor(p.far,p.bottom,.25);c.lineWidth=1;
      for(let q=x+22;q<x+w-20;q+=72){c.beginPath();c.moveTo(q,y+13);c.lineTo(q+17,y+40);c.lineTo(q+5,y+56);c.stroke();}
    }else{
      c.fillStyle=mixColor(p.near,p.far,.6);c.fillRect(x-3,y+3,w+6,9);this.materials.fill(c,'stone',x-3,y+3,w+6,9);
      c.strokeStyle=mixColor(p.near,p.far,.35);c.lineWidth=2;
      for(let q=x+70;q<x+w-35;q+=165){c.beginPath();c.moveTo(q,y+240);c.lineTo(q,y+108);c.bezierCurveTo(q,y+64,q+60,y+64,q+60,y+108);c.lineTo(q+60,y+240);c.stroke();}
    }
    c.restore();
  }
  exitSign(c,{x,y},time,ready){
    c.save();c.strokeStyle='#768180';c.lineWidth=3;c.beginPath();c.moveTo(x+15,y);c.lineTo(x+15,y-89);c.quadraticCurveTo(x+15,y-105,x-7,y-94);c.stroke();
    this.lantern(c,x-7,y-47,time,true);
    c.strokeStyle=ready?'#e4ce9d':'#9b9e96';c.lineWidth=1.5;c.beginPath();c.moveTo(x-3,y-29);c.lineTo(x+7,y-24);c.lineTo(x-3,y-19);c.stroke();c.restore();
  }
  foreground(c,view,state){
    const {w,h,time}=view;
    if(!state.menu){
      const foregroundView={...view,camera:{x:view.camera.x+state.level.index*683,y:view.camera.y}};
      this.environment.foreground(c,foregroundView,this.p,this.weights);
      if(state.level.region==='forest'){
        c.save();c.globalAlpha=.7;c.translate(-foregroundView.camera.x*1.14,-view.camera.y*1.14);
        this.treeLayer(c,foregroundView,5,this.p,true);c.restore();
      }
    }
    if(!this.reduced)for(const m of this.motes){const x=((m.x-view.camera.x*.76+Math.sin(time*.14+m.phase)*18)%w+w)%w;
      const y=((m.y-view.camera.y*.7-time*m.speed*.13)%h+h)%h;c.globalAlpha=.05+Math.sin(time+m.phase)*.02;c.fillStyle='#bad8e8';c.beginPath();c.arc(x,y,m.s*.55,0,Math.PI*2);c.fill();}
    c.globalAlpha=1;const edge=c.createRadialGradient(w*.5,h*.45,h*.4,w*.5,h*.45,w*.8);edge.addColorStop(0,'rgba(0,3,14,0)');edge.addColorStop(1,'rgba(0,3,14,.32)');c.fillStyle=edge;c.fillRect(0,0,w,h);
  }
}
