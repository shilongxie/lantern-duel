import {atlases as base} from './frames.js?v=2.0';
import {motionAtlases} from './motion-frames.js?v=3.4';
import {vaultAtlases} from './vault-frames.js?v=3.4';
import {directionAtlases} from './direction-frames.js?v=3.4';
import {frameFor, MOTION_START, MOTION_COUNT, VAULT_START, VAULT_COUNTS, DIRECTION_START, DIRECTION_COUNT} from './cels.js?v=3.4';

const atlases=base.concat(motionAtlases,vaultAtlases,directionAtlases);
const expected=[...base.map(()=>MOTION_START),...motionAtlases.map(()=>MOTION_COUNT),
  ...VAULT_COUNTS,...directionAtlases.map(()=>DIRECTION_COUNT)];
const starts=[0,MOTION_START,VAULT_START,DIRECTION_START];
const sheets=[], pending=[], palette=new Map();
function loadOne(id){
  if(sheets[id])return Promise.resolve();
  if(pending[id])return pending[id];
  const image=new Image();
  image.decoding='async';
  image.fetchPriority='high';
  pending[id]=new Promise((resolve,reject)=>{
    image.onload=async()=>{
      try {
        await image.decode?.();
        const cells=atlases[id].frames;
        if(cells.length!==expected[id]||cells.some(([x,y,w,h])=>
          w<=0||h<=0||x<0||y<0||x+w>image.naturalWidth||y+h>image.naturalHeight))
          throw new Error('Invalid frame bounds');
        sheets[id]=image;
        resolve();
      } catch(error) {reject(error);}
    };
    image.onerror=()=>reject(new Error('Cannot load fighter '+id));
    image.src=new URL(atlases[id].url,import.meta.url).href;
  }).finally(()=>{pending[id]=null;});
  return pending[id];
}

export async function prepareFighters(progress){
  let count=0;
  await Promise.all(atlases.map(async(_,id)=>{
    await loadOne(id);
    progress?.(++count,atlases.length);
  }));
}

// In mirror matches change just the costume dyes, keeping faces and hair intact.
// Cache only used frames from the current opponent, not three additional atlases.
let opponent=-1;
function alternate(id,key,rect,sheet){
  if(opponent!==id){palette.clear();opponent=id;}
  if(palette.has(key))return palette.get(key);
  const [x,y,w,h]=rect;
  const cel=document.createElement('canvas');
  cel.width=w;cel.height=h;
  const c=cel.getContext('2d',{willReadFrequently:true});
  c.drawImage(sheet,x,y,w,h,0,0,w,h);
  const image=c.getImageData(0,0,w,h),pixels=image.data;
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+3]<16)continue;
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
    if(id===0&&r>g*1.65&&r>b*1.7&&g-b<42){
      pixels[i+1]=g+(r-g)*.71;
    }else if(id===1&&g>r*1.12&&b>r*1.12&&g>40){
      pixels[i+1]=g*.69;
      pixels[i+2]=b*1.24+12;
    }else if(id===2&&b>g*1.13&&b>r*1.06){
      pixels[i]=b*1.05;pixels[i+1]=g*.67;pixels[i+2]=r*.76;
    }
  }
  c.putImageData(image,0,0);
  palette.set(key,cel);
  return cel;
}
export function drawFighter(ctx,f){
  const key=frameFor(f);
  const group=key>=DIRECTION_START?3:key>=VAULT_START?2:key>=MOTION_START?1:0;
  const index=f.id+group*base.length;
  const rect=atlases[index].frames[key-starts[group]];
  const [x,y,w,h,dx,dy]=rect;
  if(f.alt&&f.i===1)ctx.drawImage(alternate(f.id,key,rect,sheets[index]),dx,dy);
  else ctx.drawImage(sheets[index],x,y,w,h,dx,dy,w,h);
}
