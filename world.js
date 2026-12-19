/* Paper Town's model scenery and the visitor's textured paper sculptures. */
(() => {
  'use strict';
  const T = window.THREE;
  const TAU = Math.PI * 2;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const sites = [
    {id:'bell',  label:'鐘を鳴らす',         x:-5.55,z:-3.58},
    {id:'cafe',  label:'テラスでひと休み',   x:-3.8, z:1.16},
    {id:'light', label:'灯台をともす',       x:6.0,  z:-2.35}
  ];
  const coast = [[-9.2,-3.6],[-8.2,-5.9],[-6.1,-6.9],[-1.1,-6.9],[0,-6.4],[4.8,-6.4],
    [7.5,-5.8],[8.7,-4.7],[8.8,-1.4],[8.35,.35],[7.75,.85],[7.75,3.4],[6.75,4.6],
    [4.8,4.9],[2.6,5.05],[1,5.05],[-.45,5.65],[-3.9,5.65],[-4.7,5.25],[-7.8,5.05],[-9,3.1]];
  const upperTerrace=[[-8.4,-5.6],[-6.1,-6.45],[-3.66,-6.38],[-3.1,-5.68],[-3.12,-3.45],[-4.02,-3.33],[-7.35,-3.32],[-8.48,-4]];
  const block = [];
  const geom = new Map(), materials = new Map();
  const V = (x,y,z) => new T.Vector3(x,y,z);
  const geo = (key,build) => {
    if (!geom.has(key)) geom.set(key,build());
    return geom.get(key);
  };
  const mat = color => {
    if (!materials.has(color)) materials.set(color,new T.MeshLambertMaterial({color,flatShading:true}));
    return materials.get(color);
  };
  const unitBox = () => geo('box',()=>new T.BoxGeometry(1,1,1));
  function mesh(parent,geometry,color,x=0,y=0,z=0) {
    const obj = new T.Mesh(geometry,typeof color==='string' || typeof color==='number' ? mat(color) : color);
    obj.position.set(x,y,z);obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);return obj;
  }
  function box(p,x,y,z,w,h,d,color) {const m=mesh(p,unitBox(),color,x,y,z);m.scale.set(w,h,d);return m;}
  function cylinder(p,x,y,z,top,bottom,height,sides,color) {
    const key=['c',top,bottom,height,sides].join(',');
    return mesh(p,geo(key,()=>new T.CylinderGeometry(top,bottom,height,sides)),color,x,y,z);
  }
  function ball(p,x,y,z,w,h,d,color) {
    const m=mesh(p,geo('crown',()=>new T.IcosahedronGeometry(1,0)),color,x,y,z);
    m.scale.set(w,h,d);return m;
  }
  function group(p,x=0,y=0,z=0,angle=0) {
    const g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;p.add(g);return g;
  }
  function beam(p,a,b,r,color,sides=6) {
    const va=V(...a),vb=V(...b),delta=vb.clone().sub(va);
    const m=mesh(p,geo('rod'+sides,()=>new T.CylinderGeometry(1,1,1,sides)),color);
    m.position.copy(va.add(vb).multiplyScalar(.5));m.scale.set(r,delta.length(),r);
    m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());return m;
  }
  function slab(p,points,y,h,color,bevel=.04) {
    const s=new T.Shape();points.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();
    const shape=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:bevel>0,bevelSegments:1,steps:1,bevelSize:bevel,bevelThickness:bevel});
    shape.rotateX(-Math.PI/2);return mesh(p,shape,color,0,y,0);
  }
  function inside(points,x,z) {
    let inside=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,b]=points[i],[c,d]=points[j];
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
    }
    return inside;
  }
  const inLand=(x,z)=>inside(coast,x,z);
  function heightAt(x,z){
    if(inside(upperTerrace,x,z))return 1.01;
    if(x>=-6.68 && x<=-4.58 && z< -1.09 && z> -3.50)return .117*clamp(Math.ceil((-z-1.09)/.29),1,8);
    return .03;
  }
  function nearLand(x,z){
    return inLand(x-.24,z)&&inLand(x+.24,z)&&inLand(x,z-.24)&&inLand(x,z+.24);
  }
  function walkable(x,z){
    const pier=x>=2.42 && x<=3.87 && z>=4.55 && z<7.9;
    if(!pier&&!nearLand(x,z))return false;
    return !block.some(([bx,bz,w,d])=>Math.abs(x-bx)<w+.23&&Math.abs(z-bz)<d+.23);
  }
  function roof(p,w,d,base,rise,color,trim='#594c48') {
    // A gable at each end, with the ridge running from left to right.
    const shape=new T.Shape();shape.moveTo(-d/2,0);shape.lineTo(d/2,0);shape.lineTo(0,rise);shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:w,bevelEnabled:false});
    g.translate(0,0,-w/2);g.rotateY(-Math.PI/2);mesh(p,g,color,0,base,0);
    box(p,0,base, d/2,w,.095,.11,trim);box(p,0,base,-d/2,w,.095,.11,trim);
    box(p,0,base+rise,0,w+.04,.1,.14,trim);
    for(let x=-w/2+.12;x<w/2;x+=.35){
      beam(p,[x,base+rise+.015,0],[x,base+.025,d/2],.019,trim,4);
      beam(p,[x,base+rise+.015,0],[x,base+.025,-d/2],.019,trim,4);
    }
  }
  function windowPane(p,x,y,z,w,h,color='#6b9696'){
    box(p,x,y,z,w+.11,h+.12,.07,'#f3e6cb');box(p,x,y,z+.055,w,h,.035,color);
    box(p,x,y,z+.083,.047,h,.03,'#e3ddc6');box(p,x,y-h/2,z+.075,w+.18,.09,.12,'#ad8f74');
  }
  function windowSide(p,x,y,z,w,h) {const f=group(p,x,y,z,Math.PI/2);windowPane(f,0,0,.015,w,h);}
  function shopSign(p,text,x,y,z,size=1) {
    // Painted lettering on a real hanging fascia. All type is rendered locally.
    const c=document.createElement('canvas');c.width=384;c.height=104;
    const g=c.getContext('2d');g.fillStyle='#355457';g.fillRect(0,0,c.width,c.height);
    g.strokeStyle='#decba2';g.lineWidth=4;g.strokeRect(7,7,370,90);
    g.fillStyle='#f8eed9';g.textAlign='center';g.textBaseline='middle';g.font='bold 54px serif';g.fillText(text,192,55);
    const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({map:tx});
    mesh(p,new T.PlaneGeometry(1.1*size,.3*size),material,x,y,z);
  }
  function store(p,o) {
    const {x,z,w,d,h,wall,top}=o;
    const base=heightAt(x,z);
    const g=group(p,x,base,z);
    box(g,0,.12,0,w+.14,.24,d+.12,'#a69a85');
    box(g,0,h/2+.17,0,w,h,d,wall);
    box(g,0,.33,0,w+.035,.3,d+.035,o.skirt||'#938f7b');
    for(const sign of [-1,1])box(g,sign*(w/2-.07),h/2+.17,d/2+.023,.105,h,.07,'#e9dfc8');
    const face=d/2,doorX=o.cafe?-.68:-w*.21;
    box(g,doorX,.74,face+.025,.65,1.28,.10,'#5a6259');box(g,doorX,.90,face+.092,.46,.75,.045,'#9ab4ab');
    box(g,doorX+.20,.62,face+.13,.047,.12,.04,'#edd8a3');
    windowPane(g,w*.22,.96,face+.045,w*.27,.68);
    if(h>2.25){
      box(g,0,1.74,0,w+.07,.10,d+.08,'#d5bd9b');
      for(const a of [-.26,.23])windowPane(g,w*a,2.13,face+.035,w*.22,.52);
    }
    windowSide(g,w/2+.03,1.02,-d*.20,.58,.62);
    if(h>2.25)windowSide(g,w/2+.03,2.12,d*.17,.52,.50);
    roof(g,w+.46,d+.42,h+.18,o.rise||.74,top,o.ridge||'#786455');
    if(o.awning){
      const aw=group(g,0,1.51,face+.31);aw.rotation.x=.16;
      const count=9,span=w-.16;
      for(let i=0;i<count;i++){
        const c=i%2?'#f7e9cf':o.awning;
        box(aw,-span/2+(i+.5)*span/count,0,0,span/count+.004,.06,.72,c);
        box(aw,-span/2+(i+.5)*span/count,-.075,.32,span/count+.004,.14,.09,c);
      }
    }
    if(o.sign)shopSign(g,o.sign,0,1.81,face+.095,1.02);
    if(o.chimney){
      box(g,w*.28,h+.79,-.19,.36,.82,.36,'#a37057');box(g,w*.28,h+1.23,-.19,.45,.10,.45,'#805c4c');
    }
    block.push([x,z,w/2,d/2]);return g;
  }
  function tree(p,x,z,h,color,seed=0,base=heightAt(x,z)){
    const g=group(p,x,base,z);
    cylinder(g,0,h*.31,0,.095,.15,h*.62,7,'#826b50');
    const c=ball(g,0,h*.76,0,h*.34,h*.41,h*.33,color);c.rotation.y=seed;
    ball(g,-h*.20,h*.70,.035,h*.20,h*.26,h*.23,color);
    ball(g,h*.20,h*.69,-.11,h*.24,h*.27,h*.24,color);
    block.push([x,z,.15,.15]);
  }
  function cypress(p,x,z,h,base=heightAt(x,z)){
    cylinder(p,x,base+.48,z,.08,.12,.96,7,'#816a50');
    for(let i=0;i<3;i++)cylinder(p,x,base+h*(.43+i*.17),z,0,h*(.24-i*.041),h*.47,7,['#547860','#627f64','#698a69'][i]);
    block.push([x,z,.14,.14]);
  }
  function planter(p,x,z,colors){
    box(p,x,.15,z,.71,.29,.43,'#ad735e');box(p,x,.29,z,.76,.07,.46,'#d59676');
    for(let j=0;j<5;j++){
      const dx=(j-2)*.12,dz=(j%2-.5)*.14;
      ball(p,x+dx,.4,z+dz,.15,.15,.14,'#728b62');
      ball(p,x+dx,.51+(j%2)*.04,z+dz,.088,.073,.083,colors[j%colors.length]);
    }
  }
  function bench(p,x,z,angle=0,base=0,wood='#bd875a'){
    const g=group(p,x,base,z,angle);
    for(const k of [-1,1])box(g,k*.39,.18,0,.10,.37,.4,'#627475');
    for(const zz of [-.11,.04,.19])box(g,0,.37,zz,1.08,.08,.12,wood);
    for(const yy of [.58,.75])box(g,0,yy,-.16,1.08,.12,.07,wood);
    for(const k of [-1,1])box(g,k*.40,.54,-.16,.06,.48,.065,'#577071');
  }
  function parasol(p,x,z,color){
    cylinder(p,x,.95,z,.029,.031,1.85,8,'#a38c6c');
    const cover=new T.ConeGeometry(.77,.29,10).toNonIndexed();
    const paint=[];const cols=[new T.Color(color),new T.Color('#f5e5c9')];
    for(let i=0;i<cover.attributes.position.count;i++){const c=cols[Math.floor(i/3)%2];paint.push(c.r,c.g,c.b);}
    cover.setAttribute('color',new T.Float32BufferAttribute(paint,3));
    mesh(p,cover,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}),x,1.83,z);
    cylinder(p,x,1.99,z,.035,.055,.09,8,'#775f4e');
    cylinder(p,x,.60,z,.44,.43,.07,14,'#b88862');cylinder(p,x,.31,z,.08,.12,.56,8,'#776951');
    cylinder(p,x+.22,.65,z+.11,.115,.12,.025,12,'#eae0c5');
    cylinder(p,x+.22,.72,z+.11,.080,.062,.12,12,'#f1e6d0');
    cylinder(p,x+.22,.786,z+.11,.063,.063,.005,10,'#7b5a46');
    for(const sign of [-1,1]){const sx=x+sign*.56;cylinder(p,sx,.31,z,.17,.17,.06,12,color);cylinder(p,sx,.16,z,.045,.09,.26,8,'#8b8171');}
  }
  function decoration(parent,{kind,x,z,color},index,count) {
    // Identical sites become small clusters with their own aisles.
    const row=Math.floor(index/3),column=index%3,columns=Math.min(3,count-row*3);
    const scale=count===1?1:count===2?.82:count<=4?.63:.50;
    const gap=count<3?1.43:count<=4?1.03:.84;
    const g=group(parent,x+(column-(columns-1)/2)*gap,.081,z+(row-(Math.ceil(count/3)-1)/2)*gap);
    g.scale.setScalar(scale);
    if(kind==='arch') {
      for(const side of [-1,1]){
        box(g,side*.72,.11,0,.34,.22,.36,'#b7a68b');box(g,side*.72,.76,0,.17,1.27,.20,color);
        box(g,side*.72,1.33,0,.27,.12,.25,'#eadaba');
      }
      mesh(g,geo('garden-arch',()=>new T.TorusGeometry(.72,.103,8,26,Math.PI)),color,0,1.39,0);
      box(g,0,2.11,0,.20,.20,.24,'#f0ddae');
      for(let i=0;i<5;i++) {
        const xx=(i-2)*.22,yy=1.50+Math.abs(i-2)*.047;
        const flag=cylinder(g,xx,yy,0,.066,0,.19,3,i%2?'#e8c58b':color);flag.rotation.y=.37;
      }
      beam(g,[-.69,1.73,0],[0,1.60,0],.017,'#957e5e');beam(g,[0,1.60,0],[.69,1.73,0],.017,'#957e5e');
    }else if(kind==='bench')bench(g,0,0,Math.PI,0,color);
    else if(kind==='flowerbed') {
      cylinder(g,0,.12,0,.64,.66,.24,12,'#bba183');cylinder(g,0,.24,0,.57,.60,.05,12,'#776a4e');
      for(let i=0;i<10;i++){
        const a=i*2.39996,r=.43*Math.sqrt(i/10),xx=r*Math.sin(a),zz=r*Math.cos(a),yy=.36+.05*(i%3);
        ball(g,xx,yy,zz,.135,.16,.13,'#739367');ball(g,xx,yy+.12,zz,.1,.085,.1,color);
        ball(g,xx,yy+.17,zz,.046,.036,.046,'#efce79');
      }
    }else if(kind==='lantern'){
      cylinder(g,0,.09,0,.26,.33,.18,8,'#ac987a');cylinder(g,0,.78,0,.072,.11,1.38,8,color);
      cylinder(g,0,1.48,0,.28,.14,.18,6,color);
      cylinder(g,0,1.76,0,.225,.22,.43,6,'#ffe1a0');
      for(let i=0;i<6;i++){const a=i*TAU/6;beam(g,[.221*Math.cos(a),1.51,.221*Math.sin(a)],[.221*Math.cos(a),2,.221*Math.sin(a)],.019,color);}
      cylinder(g,0,2.09,0,.045,.31,.22,6,color);ball(g,0,2.23,0,.055,.066,.055,color);
    }
  }
  function pole(p,x,z){
    cylinder(p,x,1.15,z,.059,.085,2.30,9,'#435e61');
    box(p,x,2.32,z,.40,.08,.40,'#426065');box(p,x,2.60,z,.26,.44,.26,'#fff0bc');
    cylinder(p,x,2.92,z,0,.33,.25,4,'#476467').rotation.y=Math.PI/4;
    for(const dx of [-.14,.14])for(const dz of [-.14,.14])box(p,x+dx,2.60,z+dz,.029,.45,.029,'#546a67');
  }
  function ground(p) {
    slab(p,coast,-1.08,.86,'#9a8267',.07);
    slab(p,coast,-.23,.16,'#cbbb92',.06);
    slab(p,coast,-.095,.10,'#9eae86',.04);
    const paving='#d9c9aa',curb='#d5bc94';
    box(p,0,.026,1.85,16,.055,2.16,paving);
    box(p,2.04,.028,-.42,2.97,.061,8.65,paving);
    box(p,-3.7,.029,-.2,3.9,.06,3.32,paving);
    box(p,1.7,.03,4.05,9.38,.06,1.36,'#d9c5a2');
    box(p,5.74,.03,-1.43,4.8,.06,1.80,paving);
    for(const z of [.74,2.96])box(p,-.03,.061,z,15.93,.033,.09,curb);
    for(let i=0;i<26;i++){
      const x=-7.5+(i*2.77)%15.2,z=1.02+(i*.77)%1.57;
      box(p,x,.059,z,i%2?.31:.48,.015,.035,'#c7b89e');
    }
    for(let i=0;i<6;i++)box(p,2.06+(i-2.5)*.31,.072,3.05,.18,.025,.7,'#eddfbe');
    // Grass above the slope and visible steps from the quay to the lookout.
    slab(p,upperTerrace,.01,.89,'#a6997c',.055);
    slab(p,upperTerrace,.90,.09,'#a6b28a',.035);
    for(let i=0;i<8;i++){const top=(i+1)*.117;box(p,-5.63,top/2,-1.24-i*.29,2.1,top,.31,'#c1b396');}
    for(const x of [-6.72,-4.54]){
      beam(p,[x,.63,-1.23],[x,1.61,-3.49],.038,'#9b8768');
      for(let i=0;i<4;i++)cylinder(p,x,.31+i*.326,-1.24-i*.75,.035,.045,.65,7,'#89785e');
    }
    for(const x of [-8.14,-7.64,-3.85])cypress(p,x,-5.82,2.5+(x+8)*.13,1.01);
    tree(p,-7.34,-3.93,2.37,'#759871',.9,1.01);
    tree(p,7.05,-5.04,2.9,'#688b68',.8);cypress(p,7.9,-3.39,1.95);
    tree(p,-7.89,2.45,2.44,'#83a47d',2);
    tree(p,-.52,3.92,1.98,'#799b71',.3);
    for(const x of [-2.42,1.63,5.38])pole(p,x,2.96);
    bench(p,-1.94,3.55,Math.PI);bench(p,5.94,.21,-Math.PI/2);
    planter(p,-2.66,.52,['#e7bd77','#df9075']);planter(p,.30,-.46,['#c8a7bb','#f0c277']);
  }
  function lighthouse(p) {
    const x=6.17,z=-4.15;
    cylinder(p,x,.13,z,1.24,1.34,.26,12,'#ae9f88');
    const bands=[
      [.27,.56,.88,.94,'#c48b74'],[.55,1.52,.78,.88,'#eee4c9'],
      [1.50,2.18,.70,.78,'#cb6351'],[2.17,3.21,.60,.70,'#f1e6d1'],
      [3.2,3.8,.54,.60,'#c65b4c']
    ];
    for(const [lo,hi,rt,rb,c] of bands)cylinder(p,x,(lo+hi)/2,z,rt,rb,hi-lo,16,c);
    box(p,x,.90,z+.81,.40,.81,.12,'#507378');box(p,x,2.78,z+.63,.19,.32,.06,'#5e7678');
    cylinder(p,x,3.86,z,.77,.71,.16,16,'#455e61');
    for(let i=0;i<12;i++){
      const a=i*TAU/12,b=(i+1)*TAU/12;
      const xx=x+.70*Math.sin(a),zz=z+.70*Math.cos(a);
      beam(p,[xx,3.9,zz],[xx,4.2,zz],.025,'#52686a');
      beam(p,[xx,4.17,zz],[x+.70*Math.sin(b),4.17,z+.70*Math.cos(b)],.027,'#566c6f');
    }
    cylinder(p,x,4.28,z,.41,.45,.65,10,'#c9d8bc');
    for(let i=0;i<8;i++){const a=i*TAU/8;box(p,x+.41*Math.sin(a),4.27,z+.41*Math.cos(a),.046,.70,.046,'#536f6d');}
    cylinder(p,x,4.63,z,.60,.60,.09,12,'#496366');cylinder(p,x,4.87,z,0,.67,.46,12,'#be6656');
    cylinder(p,x,5.15,z,.025,.05,.26,8,'#526668');
    block.push([x,z,.79,.84]);
    return {x,z};
  }
  function gazebo(p){
    const x=-5.60,z=-4.72,base=1.02;
    cylinder(p,x,base+.04,z,1.20,1.26,.13,6,'#b2a388');
    for(const dx of [-.82,.82])for(const dz of [-.48,.48]){
      box(p,x+dx,base+.79,z+dz,.12,1.52,.12,'#887257');block.push([x+dx,z+dz,.055,.055]);
    }
    cylinder(p,x,base+1.81,z,0,1.37,.68,6,'#7a9990');
    cylinder(p,x,base+1.52,z,1.31,1.31,.11,6,'#687f76');
    box(p,x,base+1.48,z,1.84,.16,.15,'#906f4c');
    return {x,z,y:base+1.41};
  }
  function quay(p){
    for(let i=0;i<19;i++){
      const x=-7.60+i*.76,z=x< -4.2?4.73:x<-.5?5.28:4.62;
      if(x>2.17&&x<4.05)continue;
      cylinder(p,x,.31,z,.072,.089,.60,8,'#8d7d66');
      const nextX=x+.76,nextZ=nextX< -4.2?4.73:nextX<-.5?5.28:4.62;
      if(i<18 && !(nextX>2.17&&nextX<4.05)){
        const mid=[(x+nextX)/2,.39,(z+nextZ)/2];
        beam(p,[x,.54,z],mid,.022,'#cfbfa2');beam(p,mid,[nextX,.54,nextZ],.022,'#cfbfa2');
      }
    }
    for(let i=0;i<15;i++)box(p,3.15,.038,4.6+i*.235,1.68,.11,.221,i%3===0?'#b29673':'#c4a883');
    for(const xx of [2.44,3.86])for(const zz of [5.06,6.55,7.82]){
      cylinder(p,xx,-.31,zz,.085,.11,1.15,8,'#866c53');cylinder(p,xx,.32,zz,.10,.10,.09,8,'#dfccaa');
    }
    for(const x of [-1.46,-.03,1.4]){box(p,x,-.50,5.07,.13,.75,.14,'#8a755c');}
    for(const s of [-1,1])beam(p,[3.16+s*.15,.23,7.92],[3.16+s*.15,-.7,8.03],.028,'#647b79');
    for(const yy of [-.56,-.28,.01])beam(p,[3.02,yy,8.01],[3.32,yy,8.01],.026,'#7e8a7f');
  }
  function boat(parent,x,z,angle,sail){
    const g=group(parent,x,-.76,z,angle);
    const outline=[[-.52,-.70],[-.30,-1.10],[0,-1.36],[.34,-1.03],[.54,-.55],[.50,.77],[.33,1],[-.36,1],[-.48,.74]];
    slab(g,outline,.035,.20,sail?'#b46552':'#3d837f',.075);
    slab(g,outline,.22,.065,'#e8d8ad',.018);
    slab(g,outline.map(([xx,zz])=>[xx*.76,zz*.85]),.275,.04,'#a98460',.005);
    for(const zz of [-.44,.47])box(g,0,.37,zz,.75,.075,.14,'#cfb791');
    if(sail){
      cylinder(g,0,1.28,-.15,.026,.038,1.86,7,'#9a7b56');beam(g,[0,.61,-.17],[0,.68,.87],.027,'#9d7953');
      function cloth(points,color){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));geo.computeVertexNormals();mesh(g,geo,new T.MeshLambertMaterial({color,side:T.DoubleSide}));}
      cloth([[0,2.15,-.12],[0,.68,.83],[-.10,.68,-.11]],'#f4e5c6');
      cloth([[0,1.88,-.19],[0,.65,-.99],[.06,.65,-.19]],'#cc825d');
    }else{
      box(g,0,.61,-.23,.64,.49,.68,'#eee2be');box(g,0,.91,-.23,.77,.12,.83,'#638481');
      box(g,0,.65,.119,.48,.21,.02,'#628383');box(g,.324,.65,-.29,.02,.22,.41,'#6c9494');
      cylinder(g,.15,1.07,-.40,.04,.057,.26,8,'#776751');
      beam(g,[-.40,.52,.68],[.38,.52,.68],.025,'#d8caac');
    }
    return g;
  }
  function pennants(p){
    const a=[-3.15,2.97,.69],b=[.78,3.28,-.14],colors=['#d17459','#e3b76d','#71928a','#d99a81'];
    for(const [x,y,z] of [a,b])cylinder(p,x,y/2,z,.037,.061,y,7,'#8f7b5f');
    const line=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-1.35*t*(1-t),a[2]+(b[2]-a[2])*t];
    for(let n=0;n<8;n++){
      const p1=line(n/8),p2=line((n+1)/8);beam(p,p1,p2,.012,'#87765f',4);
      const t=(n+.40)/8,[x,y,z]=line(t);const f=new T.BufferGeometry();
      f.setAttribute('position',new T.Float32BufferAttribute([x-.105,y,z,x+.105,y+.013,z-.03,x+.048,y-.29,z+.035],3));
      f.computeVertexNormals();mesh(p,f,new T.MeshLambertMaterial({color:colors[n%4],side:T.DoubleSide}));
    }
  }
  function village(p){
    ground(p);
    store(p,{x:-3.75,z:-.41,w:2.35,d:1.68,h:2.39,wall:'#d4ad85',top:'#bd6b54',ridge:'#945343',skirt:'#a6a487',awning:'#749b8c',sign:'喫茶',cafe:true,chimney:true});
    store(p,{x:-.66,z:-1.81,w:2.54,d:1.64,h:2.04,wall:'#eee0c0',top:'#869998',ridge:'#5c767a',awning:'#c47d63',sign:'絵具店'});
    store(p,{x:-1.97,z:-4.62,w:2.2,d:1.98,h:2.70,wall:'#b8c2ac',top:'#b96f58',ridge:'#955e50',chimney:true});
    store(p,{x:.69,z:-4.75,w:2.07,d:1.74,h:2.46,wall:'#dec3a3',top:'#647f83',ridge:'#4e686e'});
    store(p,{x:3.59,z:-4.64,w:1.81,d:1.53,h:1.71,wall:'#e8d2af',top:'#b5765f',ridge:'#925e50'});
    store(p,{x:-7.38,z:-.15,w:1.78,d:1.72,h:1.75,wall:'#e1caaa',top:'#75908a',ridge:'#5a706c'});
    parasol(p,-2.04,.43,'#bd7559');pennants(p);
    for(const [x,z] of [[-7.1,3.58],[5.85,3.55]])bench(p,x,z,Math.PI);
    quay(p);return {beacon:lighthouse(p),tower:gazebo(p)};
  }

  // Merge the matte pieces into a few draw calls. Keep the typeset signs and
  // animated objects separate so the scene also runs smoothly on integrated GPUs.
  function batchStatic(root) {
    root.updateWorldMatrix(true,true);
    const sets=new Map(),remove=[];
    const inv=root.matrixWorld.clone().invert(),matrix=new T.Matrix4(),normal=new T.Matrix3(),v=new T.Vector3();
    root.traverse(obj=>{
      if(!obj.isMesh||!obj.material.isMeshLambertMaterial||obj.material.map||obj.material.transparent)return;
      const side=obj.material.side;
      if(!sets.has(side))sets.set(side,{p:[],n:[],c:[]});
      const set=sets.get(side),g=obj.geometry,attrs=g.attributes,idx=g.index,count=idx?idx.count:attrs.position.count;
      matrix.multiplyMatrices(inv,obj.matrixWorld);normal.getNormalMatrix(matrix);
      for(let i=0;i<count;i++){
        const k=idx?idx.getX(i):i;v.fromBufferAttribute(attrs.position,k).applyMatrix4(matrix);set.p.push(v.x,v.y,v.z);
        v.fromBufferAttribute(attrs.normal,k).applyMatrix3(normal).normalize();set.n.push(v.x,v.y,v.z);
        const c=obj.material.color;
        if(obj.material.vertexColors&&attrs.color)set.c.push(c.r*attrs.color.getX(k),c.g*attrs.color.getY(k),c.b*attrs.color.getZ(k));
        else set.c.push(c.r,c.g,c.b);
      }
      remove.push(obj);
    });
    remove.forEach(o=>o.removeFromParent());
    for(const [side,s] of sets){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(s.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(s.n,3));
      g.setAttribute('color',new T.Float32BufferAttribute(s.c,3));
      mesh(root,g,new T.MeshLambertMaterial({vertexColors:true,side}));
    }
  }
  function sea(scene){
    const horizon=new T.Color('#73a1a8'), deep=new T.Color('#326a83');
    const g=new T.PlaneGeometry(160,160,1,14);g.rotateX(-Math.PI/2);
    const colors=[],v=new T.Color();
    for(let i=0;i<g.attributes.position.count;i++){
      const z=g.attributes.position.getZ(i);v.copy(horizon).lerp(deep,clamp((z+27)/39,0,1));colors.push(v.r,v.g,v.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const water=mesh(scene,g,new T.MeshLambertMaterial({vertexColors:true}),0,-.86,0);water.castShadow=false;
    const ripples=group(scene);
    let seed=6121;const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    for(let i=0;i<270;i++){
      const x=random()*58-29,z=random()*44-21;
      if(inLand(x,z))continue;
      const m=box(ripples,x,-.845,z,.16+random()*.7,.009,.019+random()*.024,i%6===0?'#c8d3bd':'#95b5ac');
      m.receiveShadow=m.castShadow=false;
    }
    batchStatic(ripples);return {water,ripples};
  }
  function avatar(model,options={},walkingScene=false) {
    const root=new T.Group(), body=group(root);
    const {width:w,height:h,mask}=model;
    const size=Math.min(1.76/h,2.17/w),width=w*size,height=h*size;
    const rounded=options.mood==='round',thickness=rounded?.17:.061;
    const depth=(u,v)=>thickness+(rounded?.115:.012)*Math.max(0,1-(2*u-1)**2)*Math.max(0,1-(2*v-1)**2);
    const paper=document.createElement('canvas');paper.width=w;paper.height=h;
    const ctx=paper.getContext('2d',{willReadFrequently:true});ctx.drawImage(model.canvas,0,0,w,h);
    if(options.mood==='soft'){
      ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(255,232,208,.30)';ctx.fillRect(0,0,w,h);
    }
    const pixels=ctx.getImageData(0,0,w,h).data;
    const tx=new T.CanvasTexture(paper);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4;
    const facing=new T.MeshBasicMaterial({map:tx,alphaTest:.40,side:T.DoubleSide,toneMapped:false});
    for(const sign of [-1,1]){
      const face=new T.PlaneGeometry(width,height,14,14),positions=face.attributes.position,uv=face.attributes.uv;
      for(let i=0;i<positions.count;i++)positions.setZ(i,sign*depth(uv.getX(i),1-uv.getY(i)));
      positions.needsUpdate=true;face.computeBoundingSphere();
      mesh(body,face,facing,0,height/2,0);
      if(walkingScene && sign===1) {
        // Keep the drawing readable behind a streetlamp or tree while its
        // visible parts retain normal depth against the scenery.
        const overlay=new T.MeshBasicMaterial({map:tx,transparent:true,opacity:.46,alphaTest:.18,
          depthFunc:T.GreaterDepth,depthWrite:false,toneMapped:false});
        const hint=mesh(body,face,overlay,0,height/2,0);hint.renderOrder=3;
      }
    }
    // Trace every exposed source pixel edge. Interior holes create walls too.
    const positions=[],colors=[],normals=[],tone=new T.Color();
    function edge(ax,ay,bx,by,index){
      const a=(ax/w-.5)*width,b=(bx/w-.5)*width,c=(1-ay/h)*height,d=(1-by/h)*height;
      const za=depth(ax/w,ay/h),zb=depth(bx/w,by/h);
      positions.push(a,c,za,b,d,zb,b,d,-zb,a,c,za,b,d,-zb,a,c,-za);
      const n=index*4;
      tone.setRGB(pixels[n]/255,pixels[n+1]/255,pixels[n+2]/255,T.SRGBColorSpace);
      tone.lerp(edgePaper,.32);
      // Estimate the local paper edge across several source pixels. A diagonal
      // pencil stroke then catches one continuous highlight when turned.
      const px=index%w,py=Math.floor(index/w);
      let nx=0,ny=0;
      for(let oy=-2;oy<=2;oy++)for(let ox=-2;ox<=2;ox++) {
        const sx=px+ox,sy=py+oy;
        if(sx>=0&&sx<w&&sy>=0&&sy<h&&mask[sy*w+sx]){nx-=ox;ny+=oy;}
      }
      if(!nx&&!ny){nx=ay-by;ny=ax-bx;}
      const length=Math.hypot(nx,ny)||1;
      for(let i=0;i<6;i++){colors.push(tone.r,tone.g,tone.b);normals.push(nx/length,ny/length,0);}
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;if(!mask[i])continue;
      if(x===0||!mask[i-1])edge(x,y+1,x,y,i);
      if(x===w-1||!mask[i+1])edge(x+1,y,x+1,y+1,i);
      if(y===0||!mask[i-w])edge(x,y,x+1,y,i);
      if(y===h-1||!mask[i+w])edge(x+1,y+1,x,y+1,i);
    }
    const sides=new T.BufferGeometry();sides.setAttribute('position',new T.Float32BufferAttribute(positions,3));sides.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    sides.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    mesh(body,sides,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    body.children.forEach(m=>m.castShadow=false);
    return {root,body,width,height,type:options.type||model.suggested||'free',mood:options.mood||'original',
      dispose(){root.removeFromParent();const seen=new Set();body.traverse(o=>{if(!o.isMesh)return;for(const resource of [o.geometry,o.material])if(!seen.has(resource)){resource.dispose();seen.add(resource);}});tx.dispose();}};
  }
  const edgePaper=new T.Color('#ccb88a');
  const cadence=hero=>(hero.type==='four'?11:8)*(hero.mood==='lively'?1.43:1);
  function poseDrawing(hero,moving,pace,clock,yaw){
    const air=hero.type==='free',four=hero.type==='four',lively=hero.mood==='lively';
    hero.body.position.y=air?.18+Math.sin(clock*2.8)*.068:moving?Math.abs(Math.sin(pace))*(lively?.19:four?.065:.10):0;
    hero.body.rotation.set(moving&&four?Math.sin(pace)*.055:0,yaw,
      (moving?Math.sin(pace)*(four?.043:.075):0)+(air?Math.sin(clock*2.1)*.029:0));
  }
  function makeShadow(p,radius){
    const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(32,32,1,32,32,32);
    grad.addColorStop(0,'rgba(30,44,48,.53)');grad.addColorStop(.5,'rgba(38,49,47,.31)');grad.addColorStop(1,'rgba(50,58,53,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
    const m=mesh(p,new T.PlaneGeometry(radius*2,radius*1.05),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));
    m.castShadow=false;m.rotation.x=-Math.PI/2;return m;
  }
  function lightScene(s,night=false) {
    const sky=new T.HemisphereLight('#ffefcf','#90a49d',1.72);s.add(sky);
    const sun=new T.DirectionalLight('#ffdbc3',2.38);sun.position.set(-9,16,9);
    const fill=new T.DirectionalLight('#d9f2f3',.45);fill.position.set(7,8,-10);
    sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
    Object.assign(sun.shadow.camera,{left:-15,right:15,bottom:-15,top:15,near:.1,far:50});
    sun.shadow.bias=-.00035;sun.shadow.normalBias=.022;
    s.add(sun,fill);return {sky,sun,fill};
  }
  function makeRenderer(canvas,shadows){
    const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.shadowMap.enabled=shadows;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=shadows;
    return renderer;
  }
  function frame(renderer,camera,width,height,vertical){
    const dpr=renderer.getPixelRatio();
    if(renderer.domElement.width!==Math.floor(width*dpr)||renderer.domElement.height!==Math.floor(height*dpr))renderer.setSize(width,height,false);
    const ratio=width/height;
    camera.left=-vertical*ratio/2;camera.right=vertical*ratio/2;camera.top=vertical/2;camera.bottom=-vertical/2;
    camera.updateProjectionMatrix();
  }
  function dimensions(c) {return [Math.max(2,c.clientWidth||c.width||320),Math.max(2,c.clientHeight||c.height||220)];}
  function releaseScene(scene) {
    const sharedGeometry=new Set(geom.values()),sharedMaterials=new Set(materials.values()),seen=new Set();
    scene.traverse(o=>{
      if(o.geometry&&!sharedGeometry.has(o.geometry)&&!seen.has(o.geometry)){o.geometry.dispose();seen.add(o.geometry);}
      if(o.material&&!sharedMaterials.has(o.material)&&!seen.has(o.material)){
        o.material.map?.dispose();o.material.dispose();seen.add(o.material);
      }
    });
  }
  function preview(canvas,model,options={}) {
    const renderer=makeRenderer(canvas,false),scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.1,30);
    scene.background=new T.Color('#e8e8da');lightScene(scene);
    const hero=avatar(model,options);scene.add(hero.root);
    const floor=mesh(scene,geo('studio-floor',()=>new T.CylinderGeometry(1.50,1.58,.13,52)),'#c3c4ae',0,-.076,0);
    const shadow=makeShadow(scene,.83);shadow.position.y=.004;
    const center=hero.height*.45;camera.position.set(0,center+1.04,5);camera.lookAt(0,center,0);
    let id=0,disposed=false,w=0,h=0,yaw=.27,observed=false,motionStart=null;
    function draw(now){
      if(disposed)return;
      const [ww,hh]=dimensions(canvas);
      if(w!==ww||h!==hh){w=ww;h=hh;frame(renderer,camera,w,h,Math.max(2.48,3.10*h/w));}
      const elapsed=motionStart===null?0:Math.max(0,(now-motionStart)/1000);
      if(motionStart!==null&&elapsed<1.86){
        poseDrawing(hero,true,cadence(hero)*elapsed,elapsed,yaw);
        id=requestAnimationFrame(draw);
      }else{
        motionStart=null;hero.body.position.y=0;hero.body.rotation.set(0,yaw,0);
      }
      renderer.render(scene,camera);
    }
    function request(){if(!disposed){cancelAnimationFrame(id);id=requestAnimationFrame(draw);}}
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(request):null;
    if(observer){observer.observe(canvas);observed=true;}
    request();
    return {setRotation(angle){if(Number.isFinite(angle)){yaw=angle;request();}},
      playMotion(){if(!disposed){motionStart=performance.now();request();}},
      dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(id);if(observed)observer.disconnect();hero.dispose();floor.removeFromParent();releaseScene(scene);renderer.dispose();}};
  }

  function snowCloud(scene) {
    const count=530,positions=new Float32Array(count*3);
    for(let i=0;i<count;i++){positions[i*3]=Math.random()*28-14;positions[i*3+1]=Math.random()*14;positions[i*3+2]=Math.random()*24-12;}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));
    const c=document.createElement('canvas');c.width=c.height=24;const p=c.getContext('2d');
    p.fillStyle='white';p.beginPath();p.arc(12,12,9,0,TAU);p.fill();
    const m=new T.PointsMaterial({color:'#ffffff',map:new T.CanvasTexture(c),transparent:true,opacity:.91,depthWrite:false,size:3.2,sizeAttenuation:false});
    const cloud=new T.Points(g,m);cloud.visible=false;scene.add(cloud);
    return {cloud,update(dt,t){if(!cloud.visible)return;for(let i=0;i<count;i++){
      const n=i*3;positions[n+1]-=dt*(.74+(i%6)*.15);positions[n]+=(.15+Math.sin(i+t)*.22)*dt;
      if(positions[n+1]<-.85){positions[n+1]=12;positions[n]=((i*.754877+t*.021)%1)*26-13;positions[n+2]=((i*.56984+t*.017)%1)*22-11;}
    }g.attributes.position.needsUpdate=true;}};
  }
  function nightWindows(scene) {
    const lights=group(scene);const material=new T.MeshBasicMaterial({color:'#ffda86'});
    for(const [x,y,z,w,h] of [[-3.23,.99,.555,.52,.52],[-4.36,2.17,.555,.42,.37],[-3.23,2.17,.555,.45,.37],[-.10,.99,-.854,.59,.47],
      [-2.54,2.15,-3.49,.38,.37],[-1.46,2.15,-3.49,.36,.37],[1.16,2.15,-3.75,.36,.34],[4.00,1,-3.72,.35,.44],
      [-6.98,.97,.79,.33,.43],[6.17,2.79,-3.47,.14,.24]]){
      for(const side of [-1,1])mesh(lights,new T.PlaneGeometry(w*.42,h),material,x+side*w*.26,y,z);
    }
    lights.visible=false;return lights;
  }
  function create(canvas,{onVisit=()=>{},onNear=()=>{}}={}) {
    const renderer=makeRenderer(canvas,true),scene=new T.Scene(),camera=new T.OrthographicCamera(-16,16,9,-9,.1,160);
    const lights=lightScene(scene),ocean=sea(scene),town=group(scene);block.length=0;
    const {beacon,tower}=village(town);batchStatic(town);
    const boats=[boat(scene,5.07,6.42,-.60,false),boat(scene,-4.73,7.6,.76,true)];
    boats.forEach(batchStatic);
    const bell=group(scene,tower.x,tower.y,tower.z);
    cylinder(bell,0,-.27,0,.11,.24,.36,12,'#ad8653');cylinder(bell,0,-.47,0,.27,.31,.11,12,'#c0995b');ball(bell,0,-.55,0,.071,.086,.071,'#785d45');
    const lamp=group(scene,beacon.x,4.30,beacon.z);
    const orb=mesh(lamp,new T.SphereGeometry(.28,12,8),new T.MeshBasicMaterial({color:'#fff0a5'}),0,0,.34);
    const coneMat=new T.MeshBasicMaterial({color:'#ffdf94',transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide});
    const cone=mesh(lamp,new T.ConeGeometry(.48,3.65,14,1,true),coneMat,0,-.02,2.18);cone.rotation.x=-Math.PI/2;
    lamp.visible=false;orb.castShadow=cone.castShadow=false;
    const steam=group(scene,-1.82,.79,.54);
    for(let i=0;i<6;i++){const s=ball(steam,0,0,0,.067,.09,.067,'#fff3d5');s.castShadow=false;}steam.visible=false;
    const gulls=group(scene),foregroundBirds=[];
    for(let i=0;i<4;i++){
      const g=group(gulls);for(const sign of [-1,1])beam(g,[0,0,0],[sign*.20,.085,.035],.031,'#fff5d6');
      foregroundBirds.push(g);
    }
    const snow=snowCloud(scene),lit=nightWindows(scene),shadow=makeShadow(scene,.76);shadow.visible=false;
    let additions=[],garden=null,chime=null;
    const poseTarget=V(0,0,0),look=V(0,0,0),desired=V(0,0,0);
    let hero=null,x=0,z=1.86,yaw=0,zoom=1,active=true,disposed=false,near='',visited=new Set(),clock=0,bellTime=-20,steamTime=-20;
    let time='day',weather='clear',lastFrame=0,request=0,input={x:0,y:0,turn:0,zoom:0},lastWidth=0,lastHeight=0,lastSpan=0,pace=0,lean=0,lookUp=0;
    function setEnvironment(opts={}) {
      if(opts.time==='day'||opts.time==='night')time=opts.time;
      if(opts.weather==='clear'||opts.weather==='snow')weather=opts.weather;
      const night=time==='night',snowy=weather==='snow';
      scene.background=new T.Color(night?'#293c55':snowy?'#bbc9c7':'#bdd1c9');
      scene.fog=new T.FogExp2(night?'#394b62':snowy?'#c3d2d0':'#bacdc6',snowy?.028:.013);
      lights.sky.color.set(night?'#c2d5f3':'#fff1d5');lights.sky.groundColor.set(night?'#71839c':'#93a39b');
      lights.sky.intensity=night?.85:1.62;lights.sun.color.set(night?'#bdd0ff':snowy?'#edf3f1':'#ffddbb');
      lights.sun.intensity=night?.82:snowy?1.75:2.35;lights.fill.intensity=night?.30:.44;
      ocean.water.material.color.set(night?'#637f9e':snowy?'#dfe7e4':'#ffffff');
      lit.visible=night;lamp.visible=night||visited.has('light');snow.cloud.visible=snowy;
      gulls.visible=!night;
    }
    function proximity(){
      const next=hero?sites.filter(s=>Math.hypot(x-s.x,z-s.z)<1.55).sort((a,b)=>Math.hypot(x-a.x,z-a.z)-Math.hypot(x-b.x,z-b.z))[0]:null;
      if((next?.id||'')!==near){near=next?.id||'';onNear(next?.label||'',near);}
    }
    function setAdditions(items) {
      if(!Array.isArray(items))throw new TypeError('追加する小物は配列で指定してください。');
      const next=items.length?window.TownEdits.parse(JSON.stringify({version:1,objects:items})).objects:[];
      const candidate=new T.Group(),clusters=new Map();
      try {
        for(const o of next){const key=o.x+','+o.z;if(!clusters.has(key))clusters.set(key,[]);clusters.get(key).push(o);}
        for(const cluster of clusters.values())cluster.forEach((o,i)=>decoration(candidate,o,i,cluster.length));
        batchStatic(candidate);
      }catch(e){releaseScene(candidate);throw e;}
      if(garden){garden.removeFromParent();releaseScene(garden);}
      additions=next;garden=candidate;scene.add(garden);renderer.shadowMap.needsUpdate=true;
    }
    function strikeBell(){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      try{
        if(!chime)chime=new Audio();if(chime.state!=='running')chime.resume().catch(()=>{});
        const at=chime.currentTime;
        for(const [frequency,level,duration] of [[440,.068,1.6],[1173,.025,1.15],[1789,.013,.57]]){
          const osc=chime.createOscillator(),volume=chime.createGain();osc.frequency.value=frequency;
          volume.gain.setValueAtTime(.0001,at);volume.gain.exponentialRampToValueAtTime(level,at+.009);
          volume.gain.exponentialRampToValueAtTime(.0001,at+duration);
          osc.connect(volume);volume.connect(chime.destination);osc.onended=()=>{osc.disconnect();volume.disconnect();};osc.start(at);osc.stop(at+duration+.02);
        }
      }catch{/* The swinging bell is visible when the device's audio is unavailable. */}
    }
    function interact(){
      if(!active||!hero||!near)return false;
      const site=sites.find(s=>s.id===near);visited.add(site.id);
      if(near==='bell'){if(clock-bellTime>.35)strikeBell();bellTime=clock;}
      if(near==='cafe')steamTime=clock;
      if(near==='light')lamp.visible=true;
      onVisit(site.id,site.label);return true;
    }
    function reset(){
      if(hero){hero.dispose();hero=null;}shadow.visible=false;x=0;z=1.86;yaw=0;zoom=1;lean=0;pace=0;lookUp=0;
      if(chime){chime.close().catch(()=>{});chime=null;}
      input={x:0,y:0,turn:0,zoom:0};visited=new Set();bellTime=steamTime=-20;clock=0;steam.visible=false;bell.rotation.z=0;
      near='';onNear('','');lastSpan=0;setEnvironment({time:'day',weather:'clear'});setAdditions([]);
    }
    function setCharacter(model,opts={}){
      const starting=!hero;
      if(hero)hero.dispose();hero=avatar(model,opts,true);scene.add(hero.root);shadow.visible=true;
      if(starting){x=0;z=1.86;yaw=0;zoom=1;look.set(x,.80,z);}
      proximity();lastSpan=0;
    }
    function setInput(value={}){
      input={};
      for(const key of ['x','y','turn','zoom'])input[key]=clamp(Number(value[key])||0,-1,1);
    }
    function move(dt){
      if(!hero)return;
      yaw=(yaw+input.turn*dt*1.95+TAU)%TAU;zoom=clamp(zoom+input.zoom*dt*.86,.70,1.55);
      const length=Math.hypot(input.x,input.y),moving=length>.02;
      const strafe=input.x/Math.max(1,length),forward=input.y/Math.max(1,length),c=Math.cos(yaw),s=Math.sin(yaw);
      const step=3.12*dt;
      const dx=(strafe*c-forward*s)*step,dz=(-strafe*s-forward*c)*step;
      if(walkable(x+dx,z)&&Math.abs(heightAt(x+dx,z)-heightAt(x,z))<.23)x+=dx;
      if(walkable(x,z+dz)&&Math.abs(heightAt(x,z+dz)-heightAt(x,z))<.23)z+=dz;
      const air=hero.type==='free';
      pace+=dt*cadence(hero)*(moving?1:0);
      lean+=(strafe*.55-lean)*Math.min(1,dt*7);
      const y=heightAt(x,z);hero.root.position.set(x,y+.025,z);
      poseDrawing(hero,moving,pace,clock,yaw+lean);
      shadow.position.set(x,y+.07,z);shadow.scale.setScalar(air?.88:1);proximity();
    }
    function animateScene(dt){
      boats.forEach((b,i)=>{b.position.y=-.76+.031*Math.sin(clock*1.6+i*2.3);b.rotation.z=.026*Math.sin(clock*1.04+i);});
      foregroundBirds.forEach((bird,i)=>{
        const t=clock*.17+i*.66;bird.position.set(-6.6+i*1.2+Math.sin(t)*1.45,3.9+i*.30+Math.cos(t*2)*.17,3.3+Math.cos(t)*.75);
        bird.rotation.y=t;
      });
      const since=clock-bellTime;bell.rotation.z=since<4?Math.sin(since*12)*Math.exp(-since*1.35)*.67:0;
      steam.visible=clock-steamTime<5;
      if(steam.visible)steam.children.forEach((p,i)=>{const a=(clock*.67+i/6)%1;p.position.set(Math.sin(a*4+i)*.09,.15+a*1.43,Math.cos(a*3)*.06);p.scale.setScalar(.09*(1-a)+.018);});
      lamp.rotation.y=clock*(time==='night'?.63:.96);snow.update(dt,clock);
    }
    function paint(now){
      if(disposed||!active)return;
      const dt=lastFrame?Math.min(.064,(now-lastFrame)/1000):0;lastFrame=now;clock+=dt;move(dt);animateScene(dt);
      const [w,h]=dimensions(canvas),ratio=w/h;
      lookUp+=((near==='light'?1:0)-lookUp)*(1-Math.exp(-dt*3.5));
      const span=hero?(Math.max(7.85,10.2/ratio)+lookUp*1.46)/zoom:Math.max(12.7,23.9/ratio);
      if(lastWidth!==w||lastHeight!==h||Math.abs(lastSpan-span)>.002){
        frame(renderer,camera,w,h,span);lastWidth=w;lastHeight=h;lastSpan=span;
      }
      if(hero){
        desired.set(x,.69+heightAt(x,z)+lookUp*1.20,z-lookUp*.58);look.lerp(desired,1-Math.exp(-dt*9));
        camera.position.copy(look).add(V(Math.sin(yaw)*14.4,12.8,Math.cos(yaw)*14.4));camera.lookAt(look);
      }else{
        const offset=clamp((ratio-1.1)*1.7,0,2.45);
        poseTarget.set(-.18-offset,1.0,.16+offset*.52);
        camera.position.copy(poseTarget).add(V(10.65,14.5,19.25));camera.lookAt(poseTarget);
      }
      renderer.render(scene,camera);request=requestAnimationFrame(paint);
    }
    function setActive(enabled){
      active=!!enabled;cancelAnimationFrame(request);lastFrame=0;
      if(active&&!disposed)request=requestAnimationFrame(paint);else setInput({});
    }
    function dispose(){disposed=true;cancelAnimationFrame(request);if(chime)chime.close().catch(()=>{});hero?.dispose();releaseScene(scene);renderer.dispose();}
    setEnvironment();setActive(true);
    return {setCharacter,setInput,interact,reset,setActive,setEnvironment,setAdditions,dispose,
      getState:()=>({x,z,yaw,zoom,time,weather,visited:Array.from(visited),near,character:!!hero,additions:additions.map(o=>({...o}))})};
  }
  window.PaperWorld=Object.freeze({create,preview});
})();
