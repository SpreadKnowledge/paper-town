/* The library is only opened when the visitor requests a library action. */
(() => {
  "use strict";
  const databaseName = "paper-town-library";
  const types = new Set(["two","four","free"]);
  const moods = new Set(["original","round","lively","soft"]);
  function connect(create) {
    return new Promise((resolve,reject) => {
      if(!window.indexedDB){reject(new Error("このブラウザでは保存庫を開けません。"));return;}
      const request=indexedDB.open(databaseName,1);
      let absent=false;
      request.onupgradeneeded=()=>{
        if(!create){
          absent=true;
          request.transaction.abort();
          return;
        }
        const db=request.result;
        db.createObjectStore("cards",{keyPath:"id"});
        db.createObjectStore("cutouts",{keyPath:"id"});
      };
      request.onerror=()=>absent ? resolve(null) : reject(new Error("保存庫を開けませんでした。ブラウザの保存設定を確認してください。"));
      request.onsuccess=()=>{
        const db=request.result;db.onversionchange=()=>db.close();resolve(db);
      };
    });
  }
  // A card and all its pixel data are always committed, or deleted, together.
  function transact(db,stores,mode,issue){
    return new Promise((resolve,reject)=>{
      let result;
      const tx=db.transaction(stores,mode);
      tx.oncomplete=()=>{db.close();resolve(result());};
      tx.onabort=()=>{db.close();reject(new Error("保存庫の操作を完了できませんでした。ブラウザの保存容量や設定を確認してください。"));};
      try{result=issue(tx);}catch(error){db.close();tx.abort();reject(error);}
    });
  }
  async function list(){
    const db=await connect(false);if(!db)return [];
    return transact(db,["cards"],"readonly",tx=>{
      const query=tx.objectStore("cards").getAll();
      return ()=>query.result.sort((a,b)=>b.created-a.created);
    });
  }
  async function thumbnail(id){
    if(typeof id!=="string" || !id)return null;
    const db=await connect(false);if(!db)return null;
    return transact(db,["cutouts"],"readonly",tx=>{
      const request=tx.objectStore("cutouts").get(id);
      return ()=>request.result?.png??null;
    });
  }
  const shortText=(value,max)=>Array.from(String(value??"").replace(/[\u0000-\u001f\u007f-\u009f]/g," ").trim()).slice(0,max).join("");
  function newId(){
    if(crypto.randomUUID)return crypto.randomUUID();
    return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
  }
  async function save(model,options={},existingId=null){
    const {width,height,canvas,mask}=model;
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||
       width>1024||height>1024||width!==canvas?.width||height!==canvas.height||mask?.length!==width*height){
      throw new Error("絵を切り取り直してから保存してください。");
    }
    // Re-encoding just the extracted drawing also strips original file metadata.
    const clean=document.createElement("canvas");clean.width=width;clean.height=height;
    const g=clean.getContext("2d");g.drawImage(canvas,0,0);
    const image=g.getImageData(0,0,width,height), silhouette=new Uint8Array(width*height);
    for(let i=0;i<silhouette.length;i++){
      if(mask[i] && image.data[i*4+3])silhouette[i]=1;
      else image.data.fill(0,i*4,i*4+4);
    }
    g.putImageData(image,0,0);
    const png=await new Promise((resolve,reject)=>clean.toBlob(blob=>blob?resolve(blob):reject(new Error("絵を保存用に変換できませんでした。")),"image/png"));
    const id=existingId??newId(),suggested=types.has(model.suggested)?model.suggested:"free";
    function card(previous={}){
      return {id, nickname:shortText(options.nickname??previous.nickname,32),created:previous.created??Date.now(),
        type:types.has(options.type)?options.type:previous.type??suggested,
        mood:moods.has(options.mood)?options.mood:previous.mood??"original",
        time:shortText(options.time??previous.time,24),weather:shortText(options.weather??previous.weather,24)};
    }
    const asset={id,png,mask:silhouette,width,height,suggested,
      colors:(model.colors||[]).filter(c=>/^#[a-f0-9]{6}$/i.test(c)).slice(0,8)};
    const missing="このキャラはすでに削除されたため、上書きできません。";
    const db=await connect(existingId===null);
    if(!db)throw new Error(missing);
    const saved=await transact(db,["cards","cutouts"],"readwrite",tx=>{
      const cards=tx.objectStore("cards"),cutouts=tx.objectStore("cutouts");
      if(existingId===null){
        cards.add(card());cutouts.add(asset);
        return ()=>true;
      }
      // Read the existing entry inside the same write transaction. An older
      // tab cannot recreate a drawing someone has already removed.
      const lookup=cards.get(id);
      lookup.onsuccess=()=>{
        if(!lookup.result)return;
        cards.put(card(lookup.result));cutouts.put(asset);
      };
      return ()=>Boolean(lookup.result);
    });
    if(!saved)throw new Error(missing);
    return id;
  }
  async function restoreCanvas(asset){
    const canvas=document.createElement("canvas");canvas.width=asset.width;canvas.height=asset.height;
    const url=URL.createObjectURL(asset.png);
    try {
      const img=new Image();img.src=url;await img.decode();canvas.getContext("2d").drawImage(img,0,0);
    }finally{URL.revokeObjectURL(url);}
    return canvas;
  }
  async function open(id){
    const db=await connect(false);
    if(!db)throw new Error("この絵は保存庫に見つかりません。");
    const [card,asset]=await transact(db,["cards","cutouts"],"readonly",tx=>{
      const cardRequest=tx.objectStore("cards").get(id),assetRequest=tx.objectStore("cutouts").get(id);
      return ()=>[cardRequest.result,assetRequest.result];
    });
    if(!card || !asset)throw new Error("この絵は保存庫に見つかりません。");
    const {width,height,mask,suggested,colors}=asset;
    const model={canvas:await restoreCanvas(asset),width,height,mask,suggested,colors};
    return {id,nickname:card.nickname,time:card.time,weather:card.weather,model,
      options:{type:card.type,mood:card.mood}};
  }
  async function remove(id){
    const db=await connect(false);if(!db)return;
    await transact(db,["cards","cutouts"],"readwrite",tx=>{
      tx.objectStore("cards").delete(id);tx.objectStore("cutouts").delete(id);return ()=>undefined;
    });
  }
  window.PaperLibrary=Object.freeze({list,thumbnail,save,open,remove});
})();
