(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=q=>Array.from(document.querySelectorAll(q));
  const sheet=$('sheet');
  const limits=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
  const types={two:'左右交互に弾む',four:'前後に揺れて進む',free:'ふわりと移動する'};
  const moods={original:'描いた色と輪郭のまま。',round:'輪郭にふくらみと厚みを足します。',lively:'歩くときの弾みを大きくします。',soft:'描いた色を淡くします。'};
  const titles={source:'キャラを追加',camera:'紙にカメラを向ける',crop:'紙を切り取る',preview:'この子でいい？',reset:'次の人に交代しますか？',help:'遊び方',library:'保存したキャラ',save:'このキャラをこのPCに保存',delete:'保存したキャラを削除',request:'当日のお願い'};
  let world,stage='home',playing=false,epoch=0,stream=null,source=null,crop={x:0,y:0,w:1,h:1};
  let model=null,draft=null,options={type:'free',mood:'original'},chosen={...options},preview=null,angle=0;
  let environment={time:'day',weather:'clear'},currentId=null,currentNickname='',toDelete=null,toastTimer=0;
  const pressed=new Set(),touch=new Map();
  function stopCamera(){
    if(stream)for(const track of stream.getTracks())track.stop();
    stream=null;$('live').srcObject=null;$('takePhoto').disabled=true;
  }
  function stopPreview(){preview?.dispose?.();preview=null;}
  function releaseInput(){pressed.clear();touch.clear();world?.setInput({x:0,y:0,turn:0,zoom:0});}
  function resetDraft(){source=null;draft=null;$('fileInput').value='';$('inspiration').value='';$('suggestion').textContent='';$('styleDetails').open=false;$('cropDetails').open=false;$('cropCanvas').width=1;$('cropCanvas').height=1;}
  function setStage(next){stage=next;document.body.dataset.stage=next;}
  function notify(message){const toast=$('toast');clearTimeout(toastTimer);toast.textContent=message;toast.hidden=!message;if(message)toastTimer=setTimeout(()=>{toast.hidden=true;},3500);}
  function warning(message=''){$('message').textContent=message;$('message').hidden=!message;}
  function pane(next){
    epoch++;stopCamera();stopPreview();releaseInput();world?.setActive(false);
    setStage(next);warning();all('[data-pane]').forEach(n=>{n.hidden=n.dataset.pane!==next;});
    $('sheetTitle').textContent=titles[next];$('stepLabel').textContent=({source:'絵を取り込む',camera:'絵を取り込む',crop:'取り込む範囲',preview:'立体プレビュー'})[next]||'';
    if(!sheet.open)sheet.showModal();
    sheet.scrollTop=0;$('sheetTitle').tabIndex=-1;$('sheetTitle').focus({preventScroll:true});
    return epoch;
  }
  function leave(){
    epoch++;stopCamera();stopPreview();resetDraft();releaseInput();warning();if(sheet.open)sheet.close();
    $('nickname').value='';$('savedList').replaceChildren();toDelete=null;setStage(playing?'play':'home');world?.setActive(true);
    $('homeHero').hidden=playing;$('homeSide').hidden=playing;$('homeFoot').hidden=playing;
    $('playHud').hidden=!playing;$('playSide').hidden=!playing;$('controls').hidden=!playing;
    if(playing)$('townCanvas').focus({preventScroll:true});
  }
  function sourcePane(message=''){resetDraft();pane('source');warning(message);}
  async function ingest(getter,isSample=false){
    resetDraft();
    const id=pane('source');$('message').hidden=false;$('message').textContent='絵を開いています…';
    try{
      const img=await getter();if(id!==epoch)return;
      source=img;crop=isSample?{x:0,y:0,w:1,h:1}:{x:.025,y:.025,w:.95,h:.95};showCrop();
    }catch(e){if(id===epoch)sourcePane((e.message||'画像を開けませんでした。')+'　別の画像かサンプルを選んでください。');}
  }
  const openSample=id=>ingest(()=>PaperInput.sample(id),true);
  all('[data-sample]').forEach(b=>b.onclick=()=>openSample(b.dataset.sample));
  $('sampleStart').onclick=()=>$('sampleBird').focus();
  $('add').onclick=()=>sourcePane();$('pickFile').onclick=()=>$('fileInput').click();
  $('fileInput').onchange=()=>{const file=$('fileInput').files?.[0];if(file)ingest(()=>PaperInput.loadFile(file));};
  async function camera(){
    const id=pane('camera');$('camNote').textContent='カメラの使用を許可してください。';
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('unavailable');
      const result=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}}});
      if(id!==epoch){result.getTracks().forEach(t=>t.stop());return;}
      stream=result;const live=$('live');live.srcObject=result;await live.play();
      if(id!==epoch)return;$('takePhoto').disabled=!live.videoWidth;$('camNote').textContent='紙の外が映るときは、紙かカメラを少し近づけてください。';
    }catch(e){if(id===epoch)sourcePane(e.name==='NotAllowedError'?'カメラの許可がありません。画像を選ぶかサンプルで続けられます。':'カメラを開けません。画像を選ぶかサンプルで続けられます。');}
  }
  $('cameraStart').onclick=camera;
  $('live').onloadeddata=()=>{if(stage==='camera'&&stream&&$('live').videoWidth)$('takePhoto').disabled=false;};
  $('takePhoto').onclick=()=>{
    const v=$('live');if(!v.videoWidth||!stream)return;
    try{const snap=document.createElement('canvas');
      const sx=Math.round(v.videoWidth*.10),sy=Math.round(v.videoHeight*.10);
      snap.width=v.videoWidth-2*sx;snap.height=v.videoHeight-2*sy;
      snap.getContext('2d').drawImage(v,sx,sy,snap.width,snap.height,0,0,snap.width,snap.height);
      stopCamera();source=snap;crop={x:0,y:0,w:1,h:1};showCrop();
    }catch{sourcePane('撮影できませんでした。画像かサンプルを選んでください。');}
  };
  const cropCanvas=$('cropCanvas');let drag=null;
  const edges=()=>({left:crop.x,right:crop.x+crop.w,top:crop.y,bottom:crop.y+crop.h});
  function setEdges(left,top,right,bottom){crop={x:left,y:top,w:right-left,h:bottom-top};}
  const labels={left:'左',right:'右',top:'上',bottom:'下'};
  for(const [edge,name] of Object.entries(labels)){
    const label=document.createElement('label'),slider=document.createElement('input');label.append(name);
    slider.type='range';slider.min=0;slider.max=1000;slider.dataset.edge=edge;slider.setAttribute('aria-label',name+'端');label.append(slider);$('sliders').append(label);
    slider.oninput=()=>{const e=edges(),v=Number(slider.value)/1000;
      if(edge==='left')e.left=Math.min(e.right-.035,v);
      if(edge==='top')e.top=Math.min(e.bottom-.035,v);
      if(edge==='right')e.right=Math.max(e.left+.035,v);
      if(edge==='bottom')e.bottom=Math.max(e.top+.035,v);
      setEdges(e.left,e.top,e.right,e.bottom);paintCrop();};
  }
  function showCrop(){pane('crop');$('cropNext').disabled=false;paintCrop();}
  function paintCrop(){
    if(!source)return;
    const sw=source.naturalWidth||source.width,sh=source.naturalHeight||source.height;
    const box=$('cropBox'),factor=Math.min(1.8,(box.clientWidth||520)/sw,(box.clientHeight||276)/sh);
    const w=Math.max(1,Math.round(sw*factor)),h=Math.max(1,Math.round(sh*factor));
    cropCanvas.width=w;cropCanvas.height=h;
    const g=cropCanvas.getContext('2d');g.drawImage(source,0,0,w,h);
    const x=crop.x*w,y=crop.y*h,cw=crop.w*w,ch=crop.h*h;
    g.fillStyle='#162e28a1';g.beginPath();g.rect(0,0,w,h);g.rect(x,y,cw,ch);g.fill('evenodd');
    g.strokeStyle='#204433';g.lineWidth=3;g.strokeRect(x+1,y+1,Math.max(0,cw-2),Math.max(0,ch-2));
    g.strokeStyle='#f7d351';g.lineWidth=1.6;g.strokeRect(x+1,y+1,Math.max(0,cw-2),Math.max(0,ch-2));
    for(const cx of [x,x+cw])for(const cy of [y,y+ch]){
      const ax=limits(cx,5,w-5),ay=limits(cy,5,h-5);g.fillStyle='#ffdb65';g.fillRect(ax-5,ay-5,10,10);g.strokeStyle='#415347';g.strokeRect(ax-5,ay-5,10,10);}
    const e=edges();for(const el of all('[data-edge]'))el.value=Math.round(e[el.dataset.edge]*1000);
  }
  const pos=(ev,c)=>{const r=c.getBoundingClientRect();return {x:limits((ev.clientX-r.left)/r.width,0,1),y:limits((ev.clientY-r.top)/r.height,0,1)};};
  cropCanvas.onpointerdown=ev=>{
    const p=pos(ev,cropCanvas),r=cropCanvas.getBoundingClientRect(),e=edges();
    const dx=Math.min(Math.abs(p.x-e.left),Math.abs(p.x-e.right))*r.width,dy=Math.min(Math.abs(p.y-e.top),Math.abs(p.y-e.bottom))*r.height;
    let h=dx<22?(Math.abs(p.x-e.left)<Math.abs(p.x-e.right)?'left':'right'):'',v=dy<22?(Math.abs(p.y-e.top)<Math.abs(p.y-e.bottom)?'top':'bottom'):'';
    if(!h&&!v&&(p.x<e.left||p.x>e.right||p.y<e.top||p.y>e.bottom))return;
    drag={p,e,h,v,pointer:ev.pointerId};cropCanvas.setPointerCapture(ev.pointerId);
  };
  cropCanvas.onpointermove=ev=>{
    if(!drag||drag.pointer!==ev.pointerId)return;
    const {e,h,v}=drag,p=pos(ev,cropCanvas),dx=p.x-drag.p.x,dy=p.y-drag.p.y;
    let {left,top,right,bottom}=e;
    if(!h&&!v){const a=limits(dx,-left,1-right),b=limits(dy,-top,1-bottom);left+=a;right+=a;top+=b;bottom+=b;}
    if(h==='left')left=limits(left+dx,0,right-.035);if(h==='right')right=limits(right+dx,left+.035,1);
    if(v==='top')top=limits(top+dy,0,bottom-.035);if(v==='bottom')bottom=limits(bottom+dy,top+.035,1);
    setEdges(left,top,right,bottom);paintCrop();
  };
  cropCanvas.onpointerup=cropCanvas.onpointercancel=cropCanvas.onlostpointercapture=()=>{drag=null;};
  $('allPaper').onclick=()=>{crop={x:0,y:0,w:1,h:1};paintCrop();};new ResizeObserver(()=>{if(stage==='crop')paintCrop();}).observe($('cropBox'));
  $('cropNext').onclick=async()=>{
    if(!source)return;const id=epoch;$('cropNext').disabled=true;
    try{await new Promise(r=>requestAnimationFrame(r));if(id!==epoch)return;
      const next=await PaperInput.createModel(source,{...crop});if(id!==epoch)return;
      draft=next;chosen={type:next.suggested,mood:'original'};showPreview();
    }catch(e){if(id===epoch)sourcePane((e.message||'輪郭を取り込めませんでした。')+'　別の絵かサンプルで続けられます。');}
    finally{$('cropNext').disabled=false;}
  };
  function refreshPreview(){
    for(const el of all('[data-type]'))el.setAttribute('aria-pressed',String(el.dataset.type===chosen.type));
    for(const el of all('[data-mood]'))el.setAttribute('aria-pressed',String(el.dataset.mood===chosen.mood));
    const names={two:'二足',four:'四足',free:'自由'};
    $('typeHint').textContent='輪郭からの候補は「'+names[draft.suggested]+'」。'+types[chosen.type]+'動きです。';
    $('moodHint').textContent=moods[chosen.mood];stopPreview();
    try{preview=PaperWorld.preview($('previewCanvas'),draft,{...chosen});preview?.setRotation?.(angle);}
    catch{warning('立体を表示できません。ブラウザの3D描画を確認してください。');}
  }
  function showPreview(){
    pane('preview');angle=.28;$('previewBack').textContent=source?'切り取りに戻る':'街に戻る';
    $('styleDetails').open=false;$('inspiration').value='';$('suggestion').textContent='';refreshPreview();
  }
  for(const el of all('[data-type],[data-mood]'))el.onclick=()=>{
    if(el.dataset.type)chosen.type=el.dataset.type;else chosen.mood=el.dataset.mood;
    $('suggestion').textContent='';refreshPreview();
  };
  const rotateBy=by=>{angle+=by;preview?.setRotation?.(angle);};
  $('spinL').onclick=()=>rotateBy(-.55);$('spinR').onclick=()=>rotateBy(.55);
  $('tryMotion').onclick=()=>preview?.playMotion?.();
  let lastDrag=null;const pc=$('previewCanvas');
  pc.onpointerdown=e=>{lastDrag=e.clientX;pc.setPointerCapture(e.pointerId);};
  pc.onpointermove=e=>{if(lastDrag!==null){rotateBy((e.clientX-lastDrag)*.018);lastDrag=e.clientX;}};
  pc.onpointercancel=pc.onpointerup=pc.onlostpointercapture=()=>{lastDrag=null;};
  $('suggestStyle').onclick=()=>{
    const s=$('inspiration').value.trim();
    const ideas=[[/丸|ふわ|トトロ|カービィ|ころん/i,'round','丸いシルエット'],[/元気|ポケモン|マリオ|ソニック|速い/i,'lively','弾む動き'],[/淡い|やさし|柔らか|パステル|優しい|やわらか/i,'soft','淡い色合い']];
    const hit=ideas.find(([pattern])=>pattern.test(s));
    if(hit){chosen.mood=hit[1];refreshPreview();$('suggestion').textContent='この絵に「'+hit[2]+'」を試しました。ボタンで変更できます。';}
    else $('suggestion').textContent='どんなところが好き？「丸く」「元気に」「やわらかい色」から選んでください。';
  };
  $('previewBack').onclick=()=>{if(source)showCrop();else leave();};
  $('restyle').onclick=()=>{draft=model;chosen={...options};source=null;showPreview();};
  function enter(next,opts,env,fromSave=null){
    if(!world||!next){warning('街の3D表示を開始できません。');return;}
    try{world.setCharacter(next,opts);world.setEnvironment(env);}
    catch{warning('このブラウザで街の3D表示を開始できませんでした。');return;}
    model=next;options={...opts};environment={...env};currentId=fromSave;
    playing=true;leave();syncWeather();syncStops();
  }
  $('enterTown').onclick=()=>enter(draft,chosen,environment,source?null:currentId);
  $('reset').onclick=()=>pane('reset');$('keepPlaying').onclick=leave;
  function endVisit(){
    playing=false;currentId=null;currentNickname='';model=null;options={type:'free',mood:'original'};chosen={...options};
    environment={time:'day',weather:'clear'};world?.reset();resetIdeas();$('action').hidden=true;notify('');syncStops();syncWeather();$('worldWish').value='';
    $('wishResult').textContent='対応する言葉は昼・夜・晴れ・雪です。';$('savedList').replaceChildren();leave();$('add').focus();
  }
  $('confirmReset').onclick=endVisit;
  function syncWeather(){
    for(const [id,test] of Object.entries({day:environment.time==='day',night:environment.time==='night',clear:environment.weather==='clear',snow:environment.weather==='snow'}))$(id).setAttribute('aria-pressed',String(test));
  }
  function applyEnvironment(change){
    environment={...environment,...change};world.setEnvironment(environment);syncWeather();
    $('wishResult').textContent=(environment.time==='night'?'夜':'昼')+'の港町・'+(environment.weather==='snow'?'雪':'晴れ');
  }
  for(const id of ['day','night','clear','snow'])$(id).onclick=()=>applyEnvironment(id==='day'||id==='night'?{time:id}:{weather:id});
  const want=[
    [/^(?:昼|ひる|朝|あさ)(?:に(?:して(?:ほしい)?|したい|する|戻して|戻したい))?$/, {time:'day'}],
    [/^(?:夜|よる)(?:に(?:して(?:ほしい)?|したい|する|変えて))?$/, {time:'night'}],
    [/^(?:雪|ゆき)(?:[をがに]?(?:降らせ(?:たい|て(?:ほしい)?)|ふらせ(?:たい|て)|降ってほしい|して|したい))?$/, {weather:'snow'}],
    [/^(?:晴れ|はれ)(?:に(?:して(?:ほしい)?|したい|する))?$|^(?:雪|ゆき)を(?:やめて|止めて|とめて)$/, {weather:'clear'}]
  ];
  $('wishForm').onsubmit=e=>{
    e.preventDefault();const phrase=$('worldWish').value.normalize('NFKC').replace(/[！!。、．.\s]/g,'');
    const match=want.find(([p])=>p.test(phrase));if(match)applyEnvironment(match[1]);else $('wishResult').textContent='その希望にはまだ対応していません。「夜にして」「雪を降らせたい」などを試してください。';
  };
  let additions=[],history=[],reviewed=null;
  const kindNames={arch:'アーチ',flowerbed:'花壇',lantern:'ランタン',bench:'ベンチ'};
  function cancelPlan(){
    reviewed=null;$('applyPlan').hidden=true;$('planResult').replaceChildren();
  }
  function resetIdeas(){
    additions=[];history=[];cancelPlan();
    for(const id of ['townIdea','handText','proposal'])$(id).value='';
    $('handoff').hidden=true;$('copyResult').textContent='';$('undoPlan').disabled=true;
  }
  $('requestTown').onclick=()=>{pane('request');cancelPlan();$('undoPlan').disabled=!history.length;};
  $('townIdea').oninput=()=>{$('handoff').hidden=true;$('handText').value='';$('copyResult').textContent='';};
  $('reviewIdea').onclick=()=>{
    warning();const idea=$('townIdea').value.trim();if(!idea){warning('街に足したいものを一文で書いてください。');return;}
    try{$('handText').value=TownEdits.prompt(idea);$('handoff').hidden=false;$('copyResult').textContent='司会が内容を確認し、この文章をCodexチャットに貼り付けます。';}
    catch(e){warning(e.message||'文面を確認してください。');}
  };
  $('copyIdea').onclick=async()=>{
    const text=$('handText').value;if(!text)return;
    try{await navigator.clipboard.writeText(text);$('copyResult').textContent='コピーしました。司会が既存のCodexチャットに貼り付けてください。';}
    catch{$('handText').focus();$('handText').select();$('copyResult').textContent='文面を選択しました。Ctrl+Cでコピーできます。';}
  };
  $('proposal').oninput=cancelPlan;
  $('reviewPlan').onclick=()=>{
    cancelPlan();warning();
    try{
      const plan=TownEdits.parse($('proposal').value),list=document.createElement('ul');
      for(const o of plan.objects){
        const spot=TownEdits.spots.find(s=>s.x===o.x&&s.z===o.z);
        const row=document.createElement('li'),swatch=document.createElement('i');swatch.style.backgroundColor=o.color;
        row.append(swatch,document.createTextNode((spot?.label||'街')+'　'+kindNames[o.kind]+'　'+o.color));list.append(row);
      }
      $('planResult').append('今回の配置（'+plan.objects.length+'個）。前回追加した小物があれば入れ替えます。',list);
      reviewed=plan;$('applyPlan').hidden=false;
    }catch(e){warning(e.message||'配置案を読み取れませんでした。');}
  };
  $('applyPlan').onclick=()=>{
    if(!reviewed)return;
    try{world.setAdditions(reviewed.objects);history.push(additions);if(history.length>8)history.shift();additions=reviewed.objects;cancelPlan();leave();notify('確認した配置を反映しました');}
    catch{warning('配置を反映できませんでした。');}
  };
  $('undoPlan').onclick=()=>{
    if(!history.length)return;
    const previous=history.at(-1);
    try{world.setAdditions(previous);history.pop();additions=previous;cancelPlan();leave();notify('前の配置に戻しました');}
    catch{warning('配置を戻せませんでした。');}
  };
  function syncStops(){const visited=world?.getState().visited||[];for(const n of all('[data-stop]'))n.classList.toggle('done',visited.includes(n.dataset.stop));}
  $('action').onclick=()=>{if(playing&&!sheet.open)world?.interact();};
  function afterVisit(id,label){syncStops();notify(({bell:'港の鐘を鳴らしました',cafe:'テラスでひと休み',light:'岬の灯台がともりました'})[id]||label);}
  function near(label){$('action').textContent=label||'';$('action').hidden=!label;}
  $('help').onclick=()=>pane('help');$('helpDone').onclick=leave;$('close').onclick=leave;
  for(const b of all('[data-back]'))b.onclick=()=>sourcePane();for(const b of all('[data-dismiss]'))b.onclick=leave;
  sheet.oncancel=e=>{e.preventDefault();leave();};
  $('saveCharacter').onclick=()=>{if(!model)return;pane('save');$('nickname').value=currentNickname;$('saveConfirm').textContent=currentId?'このキャラの保存内容を更新':'このPCに保存する';$('saveConfirm').disabled=false;};
  $('saveConfirm').onclick=async()=>{
    const id=epoch;$('saveConfirm').disabled=true;
    try{const nickname=$('nickname').value.trim(),saved=await PaperLibrary.save(model,{...options,...environment,nickname},currentId);if(id===epoch){currentId=saved;currentNickname=nickname;leave();notify('このPCに保存しました');}}
    catch{if(id===epoch)warning('保存できませんでした。このまま街で遊べます。');}
    finally{$('saveConfirm').disabled=false;}
  };
  const dateLabel=n=>{const d=new Date(n);return Number.isNaN(+d)?'':(d.getMonth()+1)+'月'+d.getDate()+'日';};
  async function thumbnail(img,id){
    try{const file=await PaperLibrary.thumbnail(id);if(!file||!img.isConnected)return;
      const url=URL.createObjectURL(file);img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;
    }catch{/* The name and resume controls remain available. */}
  }
  async function library(){
    const token=pane('library'),list=$('savedList');list.textContent='読み込み中…';
    try{const records=await PaperLibrary.list();if(token!==epoch)return;list.replaceChildren();if(!records.length){list.textContent='まだ保存したキャラはいません。';return;}
      for(const record of records){
        const row=document.createElement('div');row.className='saved-row';
        const title=document.createElement('strong');title.textContent=record.nickname||('キャラ '+record.id.slice(0,6));
        const info=document.createElement('small');info.textContent=dateLabel(record.created);
        const name=document.createElement('div');name.append(title,info);
        const img=document.createElement('img');img.className='saved-thumb';img.alt='';
        const load=document.createElement('button');load.className='secondary';load.dataset.load=record.id;load.textContent='再開';
        load.onclick=async()=>{if(token!==epoch)return;try{const data=await PaperLibrary.open(record.id);if(token!==epoch)return;
          world?.reset();resetIdeas();near('');notify('');currentNickname=data.nickname||'';enter(data.model,data.options,{time:data.time||'day',weather:data.weather||'clear'},record.id);
        }catch{if(token===epoch)warning('このキャラを読み込めませんでした。');}};
        const del=document.createElement('button');del.className='quiet';del.dataset.delete=record.id;del.textContent='削除';del.onclick=()=>{toDelete=record.id;pane('delete');$('deleteText').textContent='「'+title.textContent+'」をこのPCから消しますか？';};
        row.append(img,name,load,del);list.append(row);thumbnail(img,record.id);
      }
    }catch{if(token===epoch){list.textContent='';warning('このブラウザで保存一覧を開けませんでした。');}}
  }
  $('library').onclick=library;$('keepSaved').onclick=library;
  $('deleteConfirm').onclick=async()=>{
    if(!toDelete)return;const id=toDelete,token=epoch;$('deleteConfirm').disabled=true;
    try{await PaperLibrary.remove(id);const stillOpen=token===epoch;
      if(currentId===id)endVisit();
      if(stillOpen){toDelete=null;await library();}
    }
    catch{if(token===epoch)warning('削除できませんでした。もう一度試してください。');}
    finally{$('deleteConfirm').disabled=false;}
  };
  function isTyping(){const t=document.activeElement;return t?.matches('input,textarea,[contenteditable=true]');}
  const keyDirs={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',KeyQ:'turnLeft',KeyE:'turnRight'};
  window.addEventListener('keydown',e=>{
    if(stage!=='play'||isTyping()||e.ctrlKey||e.metaKey||e.altKey)return;
    if(keyDirs[e.code]){e.preventDefault();pressed.add(e.code);}
    else if(e.code==='Space'&&!document.activeElement?.matches('button')){e.preventDefault();if(!e.repeat)world?.interact();}
  });
  window.addEventListener('keyup',e=>{pressed.delete(e.code);});window.addEventListener('blur',releaseInput);
  for(const b of all('[data-control]')){
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touch.set(e.pointerId,b.dataset.control);};
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>touch.delete(e.pointerId);
  }
  let lastPad=false,livePad=false;
  const dead=v=>Math.abs(v||0)<.19?0:v;
  function poll(){
    const input={x:0,y:0,turn:0,zoom:0};let pad;
    try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);}catch{}
    if(!!pad!==livePad){livePad=!!pad;$('padStatus').textContent=pad?'ゲームパッド接続中':'ゲームパッド対応';}
    const button=n=>!!pad?.buttons[n]?.pressed,act=button(0);
    if(stage==='play' && !document.hidden && document.hasFocus()){
      const dirs=new Set([...Array.from(pressed,k=>keyDirs[k]),...touch.values()]);
      const val=d=>dirs.has(d)?1:0, b=n=>Number(button(n));
      input.x=limits(val('right')-val('left')+b(15)-b(14)+dead(pad?.axes[0]),-1,1);
      input.y=limits(val('up')-val('down')+b(12)-b(13)-dead(pad?.axes[1]),-1,1);
      input.turn=limits(val('turnRight')-val('turnLeft')+b(5)-b(4)+dead(pad?.axes[2]),-1,1);
      if(act&&!lastPad)world?.interact();
      world?.setInput(input);
    }
    lastPad=act;requestAnimationFrame(poll);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseInput();if(stage==='camera')sourcePane('画面を離れたためカメラを停止しました。');}});
  window.addEventListener('pagehide',()=>{epoch++;stopCamera();releaseInput();});
  function thumbs(){for(const id of ['bird','cat'])PaperInput.sample(id).then(img=>{
    for(const c of all('[data-art="'+id+'"]')){const ctx=c.getContext('2d'),iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
      const scale=Math.min(c.width/iw,c.height/ih),cw=iw*scale,ch=ih*scale;ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(img,(c.width-cw)/2,(c.height-ch)/2,cw,ch);}
  }).catch(()=>{});}
  try{world=PaperWorld.create($('townCanvas'),{onVisit:afterVisit,onNear:near});world.setActive(true);}
  catch(e){$('renderError').hidden=false;$('renderError').textContent='3D表示を開始できません。ChromeまたはEdgeで開き直してください。';console.error(e);}
  if(window.PaperInput)thumbs();requestAnimationFrame(poll);
  window.PaperTown=Object.freeze({state:()=>({stage,world:world?.getState()||null,appearance:{...options},character:model?{width:model.width,height:model.height,colors:[...model.colors]}:null})});
})();
