/* Local paper processing. All pixel buffers belong to this tab. */
(() => {
  "use strict";
  const limit = 304;
  const fail = message => { throw new Error(message); };
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  function surface(w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  const light = (r, g, b) => .24*r + .61*g + .15*b;
  function decode(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("画像を開けませんでした。JPEGかPNG、または見本の絵を選んでください。"));
      img.src = url;
    });
  }
  async function loadFile(file) {
    if (!file || !file.size) fail("絵の画像を選んでください。");
    if (file.size > 24*1024*1024) fail("画像が大きすぎます。24MB以内の画像を選んでください。");
    const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer());
    const head = String.fromCharCode(...bytes);
    const isRaster = bytes[0] === 255 && bytes[1] === 216
      || head.startsWith("\x89PNG\r\n\x1a\n") || /^GIF8[79]a/.test(head)
      || head.startsWith("RIFF") && head.slice(8,12) === "WEBP"
      || head.startsWith("BM") || head.slice(4,8) === "ftyp" && /avif|avis/.test(head.slice(8));
    if (!isRaster) fail("JPEG・PNG・WebPなどの画像を選んでください。スマホの写真はJPEGに書き出して使えます。");
    const url = URL.createObjectURL(file);
    try {
      const img = await decode(url);
      if (img.naturalWidth*img.naturalHeight > 64_000_000) fail("画像が大きすぎます。少し小さく書き出してみてください。");
      const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
      const out = surface(Math.max(1, Math.round(img.naturalWidth*scale)), Math.max(1, Math.round(img.naturalHeight*scale)));
      out.getContext("2d").drawImage(img, 0, 0, out.width, out.height);
      return out;
    } finally { URL.revokeObjectURL(url); }
  }
  function sample(id) {
    if (id !== "bird" && id !== "cat") return Promise.reject(new Error("見本の絵を選んでください。"));
    return decode("samples/"+id+".png");
  }

  // Estimate the colour of the page under a desk lamp. Bright neutral pixels on
  // each small patch refine the gradient from the four corners. A solid area of
  // coloured pencil therefore cannot become the local background estimate.
  function paperField(p, w, h) {
    const pixel = index => [p[index*4], p[index*4+1], p[index*4+2]];
    const brightSample = (items, q) => {
      if (!items.length) return null;
      items.sort((a,b) => light(...a)-light(...b));
      return items[Math.floor((items.length-1)*q)];
    };
    const border = [];
    for (let y=0;y<h;y+=2) for (let x=0;x<w;x+=2) {
      if (x>3 && y>3 && x<w-4 && y<h-4) continue;
      const i=y*w+x;
      if (p[i*4+3]>210) border.push(pixel(i));
    }
    const base = brightSample(border,.72) || [249,248,244];
    function onPaper(c) {
      const l=light(...c), original=light(...base);
      if (l < Math.max(48, original*.49)) return false;
      const factor=l/Math.max(1,original);
      return Math.max(...c.map((v,k)=>Math.abs(v-base[k]*factor))) < 17;
    }
    function patch(cx, cy, halfW, halfH, pred, local) {
      const list=[];
      for (let y=Math.max(0,Math.floor(cy-halfH));y<Math.min(h,cy+halfH+1);y+=2) {
        for (let x=Math.max(0,Math.floor(cx-halfW));x<Math.min(w,cx+halfW+1);x+=2) {
          const i=y*w+x;
          if (p[i*4+3]<220) continue;
          const c=pixel(i);
          if (onPaper(c) && (!local || light(...c)>light(...pred)-29)) list.push(c);
        }
      }
      return list.length >= 3 ? brightSample(list,.69) : pred;
    }
    const corners=[[0,0],[w-1,0],[0,h-1],[w-1,h-1]].map(([x,y])=>patch(x,y,w*.105,h*.105,base,false));
    const lerp=(a,b,t)=>a+(b-a)*t;
    const interpolate=(a,b,c,d,x,y,k)=>lerp(lerp(a[k],b[k],x),lerp(c[k],d[k],x),y);
    const n=7, grid=[];
    for(let j=0;j<n;j++) for(let i=0;i<n;i++){
      const x=i/(n-1), y=j/(n-1), guess=[0,1,2].map(k=>interpolate(...corners,x,y,k));
      grid.push(patch(x*(w-1),y*(h-1),w*.095,h*.095,guess,true));
    }
    return (x,y,ch) => {
      const gx=x*(n-1)/Math.max(1,w-1),gy=y*(n-1)/Math.max(1,h-1);
      const i=Math.min(n-2,Math.floor(gx)),j=Math.min(n-2,Math.floor(gy)),k=j*n+i;
      return interpolate(grid[k],grid[k+1],grid[k+n],grid[k+n+1],gx-i,gy-j,ch);
    };
  }

  function components(weak, strong, w, h) {
    const size=w*h, labels=new Int32Array(size), queue=new Int32Array(size), counts=[0];
    let id=0,largest=0;
    for(let start=0;start<size;start++){
      if(!weak[start] || labels[start])continue;
      id++; labels[start]=id; queue[0]=start;
      let end=1, seeds=0;
      for(let q=0;q<end;q++){
        const pos=queue[q], x=pos%w, y=Math.floor(pos/w);
        seeds+=strong[pos];
        for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
          const k=yy*w+xx;
          if(weak[k]&&!labels[k]){labels[k]=id;queue[end++]=k;}
        }
      }
      counts[id]=seeds?end:0; largest=Math.max(largest,counts[id]);
    }
    const min=Math.max(3,Math.ceil(largest*.00075));
    return Uint8Array.from(labels,l=>counts[l]>=min?1:0);
  }

  function encloseSketch(mask,w,h){
    const outside=new Uint8Array(w*h),queue=new Int32Array(w*h);
    let end=0;
    const enter=k=>{if(!mask[k]&&!outside[k]){outside[k]=1;queue[end++]=k;}};
    for(let x=0;x<w;x++){enter(x);enter((h-1)*w+x);}
    for(let y=1;y<h-1;y++){enter(y*w);enter(y*w+w-1);}
    for(let i=0;i<end;i++){
      const k=queue[i],x=k%w;
      if(x>0)enter(k-1);if(x<w-1)enter(k+1);
      if(k>=w)enter(k-w);if(k+w<w*h)enter(k+w);
    }
    for(let i=0;i<mask.length;i++)if(!outside[i])mask[i]=1;
  }

  function movement(mask,w,h){
    const votes={2:0,4:0}, low={2:0,4:0};
    for(let step=0;step<19;step++){
      const depth=.74+step*.012;
      const y=Math.min(h-1,Math.round(depth*(h-1)));
      const runs=[];let left=-1;
      for(let x=0;x<=w;x++){
        if(x<w && mask[y*w+x]){if(left<0)left=x;}
        else if(left>=0){if(x-left>=Math.max(1,w*.009))runs.push([left,x]);left=-1;}
      }
      if(votes[runs.length]!==undefined && runs.every(([a,b])=>b-a<w*(runs.length===4?.28:.40))){
        votes[runs.length]++;
        if(depth>=.89)low[runs.length]++;
      }
    }
    if(votes[4]>=4 && low[4]>=2 && votes[4]>=votes[2]*.60)return "four";
    if(votes[2]>=6 && low[2]>=2 && w/h<1.75)return "two";
    return "free";
  }
  function palette(data,mask) {
    const bins=new Map();
    for(let i=0;i<mask.length;i++){
      if(!mask[i] || data[4*i+3]<150)continue;
      const [r,g,b]=data.subarray(4*i,4*i+3);
      const key=(r>>5)*64+(g>>5)*8+(b>>5), rec=bins.get(key)||[0,0,0,0];
      rec[0]++;rec[1]+=r;rec[2]+=g;rec[3]+=b;bins.set(key,rec);
    }
    const chosen=[];
    for(const b of Array.from(bins.values()).sort((a,b)=>b[0]-a[0])){
      const c=b.slice(1).map(v=>Math.round(v/b[0]));
      if(chosen.every(other=>Math.hypot(...c.map((v,k)=>v-other[k]))>=48))chosen.push(c);
      if(chosen.length===4)break;
    }
    return chosen.map(c=>"#"+c.map(n=>n.toString(16).padStart(2,"0")).join(""));
  }

  function createModel(source, crop = {x:0,y:0,w:1,h:1}) {
    const sw=source?.naturalWidth || source?.videoWidth || source?.width || 0;
    const sh=source?.naturalHeight || source?.videoHeight || source?.height || 0;
    if(!sw || !sh || !crop || ![crop.x,crop.y,crop.w,crop.h].every(Number.isFinite))fail("紙の範囲を選び直してください。");
    const left=clamp(crop.x,0,1),top=clamp(crop.y,0,1);
    const width=(clamp(crop.x+crop.w,0,1)-left)*sw,height=(clamp(crop.y+crop.h,0,1)-top)*sh;
    if(width<3 || height<3)fail("切り取り範囲が小さすぎます。絵の全体を囲んでください。");
    const ratio=Math.min(1,limit/Math.max(width,height)),w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    const work=surface(w,h), ctx=work.getContext("2d",{willReadFrequently:true});
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(source,left*sw,top*sh,width,height,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h),data=pixels.data,size=w*h;
    let clearBorder=0,edge=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(x && y && x!==w-1 && y!==h-1)continue;
      edge++;if(data[4*(y*w+x)+3]<35)clearBorder++;
    }
    const cutout=clearBorder>edge*.60;
    const field=cutout?null:paperField(data,w,h);
    const weak=new Uint8Array(size),strong=new Uint8Array(size);
    let tint=0,ink=0;
    for(let i=0;i<size;i++){
      const k=i*4,a=data[k+3];if(a<22)continue;
      if(cutout){weak[i]=1;strong[i]=a>=95?1:0;continue;}
      const x=i%w,y=Math.floor(i/w),r=data[k],g=data[k+1],b=data[k+2];
      const dr=field(x,y,0)-r,dg=field(x,y,1)-g,db=field(x,y,2)-b;
      const chroma=Math.max(dr,dg,db)-Math.min(dr,dg,db);
      const strength=Math.max(light(dr,dg,db),chroma*.93);
      if(strength<12)continue;
      weak[i]=1;
      if(strength>=25){strong[i]=1;ink++;if(chroma>29)tint++;}
    }
    const mask=components(weak,strong,w,h);
    if(!cutout && ink && tint/ink<.105)encloseSketch(mask,w,h);
    let x0=w,y0=h,x1=-1,y1=-1,count=0,borderInk=0;
    for(let i=0;i<size;i++){
      if(!mask[i]){data[4*i+3]=0;continue;}
      const x=i%w,y=Math.floor(i/w);count++;
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      if(!x || !y || x===w-1 || y===h-1)borderInk++;
    }
    if(count<Math.max(12,size*.0006) || x1-x0<3 || y1-y0<3)fail("絵の線を見つけられませんでした。絵の近くを囲むか、見本で試せます。");
    if(!cutout && count>size*.87 && borderInk>edge*.75)fail("紙の輪郭がうまく分かれません。紙の内側だけを囲んでください。");
    const outW=x1-x0+1,outH=y1-y0+1,result=surface(outW,outH),trimmed=new Uint8Array(outW*outH);
    result.getContext("2d").putImageData(pixels,-x0,-y0);
    for(let y=0;y<outH;y++)trimmed.set(mask.subarray((y0+y)*w+x0,(y0+y)*w+x1+1),y*outW);
    return {canvas:result,mask:trimmed,width:outW,height:outH,suggested:movement(trimmed,outW,outH),colors:palette(data,mask)};
  }
  window.PaperInput=Object.freeze({loadFile,sample,createModel});
})();
