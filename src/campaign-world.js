import {WorldRenderer} from './world.js?v=0.7.0';
import {random,mixColor,smooth} from './math.js';
import {drawForestLayer, drawSky, forestClearing} from './campaign-scenery.js?v=0.6.9';
import {locationPalette} from './scenery-palette.js?v=0.7.0';
import {drawAddedLocationLayer} from './campaign-additions-art.js?v=0.7.0';

const LOOK_TARGETS=new Set(['bell','lantern','guardian','kitten','basket','boat','mouse','valve','chime']);
const ADDED_REGIONS=new Set(['mills','lanternworks','saltworks','belfry']);

export class CampaignRenderer extends WorldRenderer{
  attention(state) {
    const {level, player, adventure}=state;
    const forest=level.region==='forest';
    const clearing=forest?forestClearing(level)+205:0;
    let gaze=forest&&(clearing-player.x)*player.dir>=-20
      ? smooth(440,105,Math.abs(clearing-player.x))*.9:0;
    let distance=330;
    for (const entity of adventure.entities) {
      if (!LOOK_TARGETS.has(entity.type)) continue;
      const dx=entity.x-player.x, dy=entity.y-player.y;
      if (dx*player.dir<-20||Math.abs(dy)>160) continue;
      const gap=Math.hypot(dx,dy);
      if(entity.type==='mouse'&&(entity.active||gap>118||Math.abs(dy)>24))continue;
      if (gap>=distance) continue;
      distance=gap;
      gaze=entity.type==='mouse' ? smooth(118,32,gap)*-.65 : smooth(330,45,gap)*(dy>40?-.43:.62);
    }
    return gaze;
  }

  draw(c,view,state){
    const region=state.menu?'city':state.level.region;
    const variation=state.menu?0:((state.level.seed%7)-3)*1.25;
    this.p=locationPalette(region,variation);
    this.forest=region==='forest'?1:0;
    const p=this.p,{w,camera,time}=view;
    this.catLight=p.light;
    const weights=this.scenes[region]?.weights??{[region]:1};
    this.weights=weights;this.playerScreenX=state.player.x-camera.x;
    const seed=state.menu?0:state.level.seed;
    const background={...view,camera:{x:camera.x+(state.menu?0:state.level.id*683),y:camera.y}};
    drawSky(c,view,p,region,this.environment.stars,this.reduced);
    this.scenery(c,view,state,region,{p,weights,background,seed,
      clearing:region==='forest'?forestClearing(state.level):undefined,phase:state.level.id*.47,lettering:true,
      drawRegion:ADDED_REGIONS.has(region)?drawAddedLocationLayer:undefined});
    c.save();c.translate(-camera.x,-camera.y);
    if(state.menu||state.mode==='awakening'){
      this.campaignPlatform(c,{id:99,x:-1200,w:w+2600,y:552,type:'roof'},time,p,new Set());
      this.object(c,{kind:'home',x:298,y:552},time,state);this.pot(c,45,552);
    }else{
      for(const s of state.level.platforms){
        if(s.adventure||s.fragile||s.x+s.w<camera.x-90||s.x>camera.x+w+90)continue;
        this.campaignPlatform(c,s,time,p,state.switches);
      }
      for(const cp of state.level.checkpoints)if(cp.x>camera.x-100&&cp.x<camera.x+w+100)this.lantern(c,cp.x,cp.y,time,cp.x===state.checkpoint.x);
      for(const m of state.level.memories)if(!state.collected.has(m.id)&&m.x>camera.x-50&&m.x<camera.x+w+50)this.memory(c,m,this.reduced?0:time);
      if(state.level.interactions.some(({kind})=>kind==='home'))this.object(c,{kind:'home',...state.level.exit},time,state);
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
    if(type==='earth'||(this.forest&&wood)) {
      this.earthPlatform(c,s,p,time);
      c.restore();
      return;
    }
    if(this.weights.bridge&&type==='stone') {
      this.bridgePlatform(c,s,p);
      c.restore();
      return;
    }
    if(wood){
      const deck=c.createLinearGradient(0,y,0,y+18);
      deck.addColorStop(0,mixColor(p.near,p.far,.45));
      deck.addColorStop(1,mixColor(p.near,[0,3,11],.5));
      c.fillStyle=deck;c.fillRect(x,y,w,18);
      c.fillStyle=mixColor(p.near,p.air,.29);c.fillRect(x,y,w,1.5);
      c.fillStyle=mixColor(p.near,p.far,.13);
      for(let q=x+14;q<x+w-4;q+=31)c.fillRect(q,y+3,1,13);
      c.strokeStyle=mixColor(p.near,p.far,.47);c.lineWidth=1.3;
      for(const q of [x+12,x+w-12]){c.beginPath();c.moveTo(q,y-74);c.lineTo(q,y+17);c.stroke();}
      if(type==='bridge'){c.beginPath();c.moveTo(x,y-26);c.quadraticCurveTo(x+w*.5,y-12,x+w,y-26);c.stroke();}
    }else{
      this.solidPlatform(c,s,p);
    }
    c.restore();
  }
  solidPlatform(c,{id,x,y,w,type},p) {
    const right=x+w, bottom=990;
    const roof=type==='roof', rock=type==='rock';
    const r=random(id*139+59);
    const fill=c.createLinearGradient(0,y,0,Math.max(y+110,bottom));
    fill.addColorStop(0,mixColor(p.near,p.far,.23));
    fill.addColorStop(.52,mixColor(p.near,p.far,.08));
    fill.addColorStop(1,mixColor(p.near,[0,2,10],.51));
    c.beginPath();
    c.moveTo(x,y);c.lineTo(right,y);
    if(rock) {
      c.lineTo(right+5,y+17);
      c.lineTo(right-10-r()*17,y+57);
      c.lineTo(right-r()*23,y+99);
      c.lineTo(right-25,bottom);
      c.lineTo(x+18,bottom);
      c.lineTo(x+6,y+95);c.lineTo(x-7,y+49);
    } else {
      c.lineTo(right-3,y+18);
      c.lineTo(right-9,bottom);
      c.lineTo(x+9,bottom);
      c.lineTo(x+3,y+18);
    }
    c.closePath();
    c.fillStyle=fill;c.fill();
    c.save();c.clip();
    this.materials.fill(c,roof?'brick':rock?'rock':'stone',x-8,y,w+16,Math.max(1,bottom-y),.14);
    if(roof){
      for(let q=x+44;q<right-23;q+=69+r()*43) {
        const wy=y+61+r()*37;
        if(r()<.64)continue;
        c.fillStyle=this.weights.home?'#79442e':'#534737';
        c.fillRect(q,wy,10,19);
        c.fillStyle=mixColor(p.near,p.far,.1);
        c.fillRect(q+4,wy,1.5,19);
      }
    }else if(rock) {
      c.strokeStyle=mixColor(p.near,p.far,.28);
      c.lineWidth=1.5;
      for(let q=x+29;q<right-16;q+=53+r()*48){
        const lean=8+r()*18;
        c.beginPath();c.moveTo(q,y+7);
        c.lineTo(q+lean,y+23+r()*17);c.lineTo(q+lean*.2,y+47+r()*38);c.stroke();
      }
    }else{
      c.fillStyle=mixColor(p.near,p.far,.21);
      c.fillRect(x,y+7,w,4);
    }
    c.restore();
    c.fillStyle=mixColor(p.near,p.air,.28);
    c.fillRect(x,y,w,1.6);
  }
  earthPlatform(c,{id,x,y,w,type},p,time) {
    const soil=type==='earth', right=x+w;
    const r=random(id*173+137);
    const bottom=soil?960:y+25+r()*9;
    const face=c.createLinearGradient(0,y,0,soil?y+250:y+39);
    face.addColorStop(0,mixColor(p.near,p.far,soil?.135:.26));
    face.addColorStop(1,mixColor(p.near,[0,2,14],.55));
    c.fillStyle=face;
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(right,y);
    if (soil) {
      c.lineTo(right+7,y+16);
      c.lineTo(right-12,y+48);
      c.bezierCurveTo(right-36,y+91,right-8,y+164,right-29,bottom);
      c.lineTo(x+31,bottom);
      c.bezierCurveTo(x+26,y+158,x+2,y+81,x+13,y+54);
      c.lineTo(x-7,y+16);
    } else {
      c.quadraticCurveTo(right+9,y+8,right-10,y+12);
      c.bezierCurveTo(right-w*.3,bottom,x+w*.17,y+10,x-14,bottom);
      c.quadraticCurveTo(x-5,y+16,x,y);
    }
    c.closePath();
    c.fill();
    c.fillStyle=mixColor(p.near,p.air,soil?.28:.34);
    c.fillRect(x,y,w,1.5);
    if(soil) {
      c.strokeStyle=mixColor(p.near,p.far,.26);
      for(let q=x+6;q<right-4;q+=3+r()*8) {
        const tall=2+r()*13;
        const lean=(r()-.5)*8+(this.reduced?0:Math.sin(time*1.1+q*.18)*tall*.17);
        c.lineWidth=.85;
        c.beginPath();c.moveTo(q,y);
        c.quadraticCurveTo(q+lean*.3,y-tall*.7,q+lean,y-tall);c.stroke();
      }
      for(let q=x+26;q<right-20;q+=40+r()*53) {
        const length=22+r()*93, turn=(r()-.5)*40;
        c.strokeStyle=mixColor(p.near,p.far,.11+r()*.08);
        c.lineWidth=1+r()*3;
        c.beginPath();c.moveTo(q,y+4);
        c.bezierCurveTo(q+turn,y+12,q-turn,y+length*.71,q+turn,y+length);c.stroke();
      }
    }
  }
  bridgePlatform(c,{x,y,w},p) {
    const right=x+w;
    const inset=Math.min(56,w*.24), shoulder=y+Math.min(112,w*.42);
    const face=c.createLinearGradient(0,y,0,y+280);
    face.addColorStop(0,mixColor(p.near,p.far,.15));
    face.addColorStop(1,mixColor(p.near,[7,3,10],.58));
    c.fillStyle=face;
    c.beginPath();
    c.moveTo(x,y);c.lineTo(right,y);
    c.lineTo(right-5,1060);c.lineTo(right-inset,1060);
    c.lineTo(right-inset,shoulder);
    c.bezierCurveTo(right-inset,y+31,x+inset,y+31,x+inset,shoulder);
    c.lineTo(x+inset,1060);c.lineTo(x+6,1060);c.closePath();
    c.fill();
    c.fillStyle=mixColor(p.near,p.air,.33);
    c.fillRect(x,y,w,2);
    c.fillStyle=mixColor(p.near,p.far,.21);
    c.fillRect(x,y+3,w,6);
  }
  exitSign(c,{x,y},time,ready){
    c.save();c.strokeStyle='#768180';c.lineWidth=3;c.beginPath();c.moveTo(x+15,y);c.lineTo(x+15,y-89);c.quadraticCurveTo(x+15,y-105,x-7,y-94);c.stroke();
    this.lantern(c,x-7,y-47,time,ready);
    c.strokeStyle=ready?'#edc78d':'#939fa9';c.lineWidth=1.5;c.beginPath();
    if(ready){c.moveTo(x-3,y-29);c.lineTo(x+7,y-24);c.lineTo(x-3,y-19);}
    else {c.moveTo(x-1,y-27);c.lineTo(x+5,y-21);c.moveTo(x+5,y-27);c.lineTo(x-1,y-21);}
    c.stroke();c.restore();
  }
  foreground(c,view,state){
    const {w,h,time}=view;
    if(!state.menu){
      const {id,region,seed}=state.level;
      if(ADDED_REGIONS.has(region)) {
        drawAddedLocationLayer(c,view,this.p,region,5,seed,this.reduced);
      } else {
        const foregroundView={...view,camera:{x:view.camera.x+id*683,y:view.camera.y}};
        this.environment.foreground(c,foregroundView,this.p,this.weights);
      }
      if(state.level.region==='forest')
        drawForestLayer(c,view,this.p,this.trees[5],5,state.level.seed,this.playerScreenX,this.reduced);
    }
    if(!this.reduced)for(const m of this.motes){const x=((m.x-view.camera.x*.76+Math.sin(time*.14+m.phase)*18)%w+w)%w;
      const y=((m.y-view.camera.y*.7-time*m.speed*.13)%h+h)%h;
      const near=smooth(310,44,Math.hypot(x-this.playerScreenX,y-(state.player.y-view.camera.y-35)));
      c.globalAlpha=.038+near*.17+Math.sin(time+m.phase)*.022;
      c.fillStyle=`rgb(${this.catLight})`;c.beginPath();c.arc(x,y,m.s*.65,0,Math.PI*2);c.fill();}
    c.globalAlpha=1;const edge=c.createRadialGradient(w*.52,h*.46,h*.36,w*.52,h*.46,Math.max(h*.7,w*.66));edge.addColorStop(0,'rgba(0,3,14,0)');edge.addColorStop(1,'rgba(0,3,14,.23)');c.fillStyle=edge;c.fillRect(0,0,w,h);
  }
}
