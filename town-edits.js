/* Text and data only. Opening this module reads no browser or visitor data. */
(() => {
  "use strict";
  const spots = Object.freeze([
    {x:4.7, z:3.65, label:"港の水辺"},
    {x:.9, z:4.08, label:"船着き場の西"},
    {x:4.1, z:-1.27, label:"灯台の小径"},
    {x:-6.8, z:1.63, label:"広場の西"}
  ].map(spot=>Object.freeze(spot)));
  const kinds = ["arch", "flowerbed", "lantern", "bench"];
  const maxText = 4096;
  function exactKeys(record, names) {
    return record !== null && typeof record === "object" && !Array.isArray(record) &&
      Object.keys(record).length === names.length && names.every(key=>Object.hasOwn(record,key));
  }
  function parse(text) {
    if (typeof text !== "string" || text.length > maxText) {
      throw new Error("変更データは4,096文字以内のJSONで貼り付けてください。");
    }
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { throw new Error("JSONを読み取れません。最初の { から最後の } までを貼り付けてください。"); }
    if (!exactKeys(parsed,["version","objects"]) || parsed.version !== 1) {
      throw new Error("version が 1 の街の変更データを使用してください。");
    }
    if (!Array.isArray(parsed.objects) || parsed.objects.length < 1 || parsed.objects.length > 8) {
      throw new Error("一度に置ける小物は1〜8個です。");
    }
    const objects=parsed.objects.map((piece,index)=>{
      const label=(index+1)+"個目";
      if (!exactKeys(piece,["kind","x","z","color"])) {
        throw new Error(label+"の項目は kind・x・z・color の四つです。");
      }
      if (!kinds.includes(piece.kind)) throw new Error(label+"の種類をアーチ、花壇、灯り、ベンチから選んでください。");
      if (!Number.isFinite(piece.x) || !Number.isFinite(piece.z) ||
          !spots.some(spot=>spot.x===piece.x && spot.z===piece.z)) {
        throw new Error(label+"には、候補にある場所の座標をそのまま指定してください。");
      }
      if (typeof piece.color!=="string" || piece.color.length!==7 || !/^#[0-9a-fA-F]{6}$/.test(piece.color)) {
        throw new Error(label+"の色は # と6桁の16進数で指定してください。");
      }
      return {kind:piece.kind,x:piece.x,z:piece.z,color:piece.color.toUpperCase()};
    });
    // JSON.parse keeps only the last value of a repeated key. Count property
    // tokens in the valid source to reject ambiguous replies as well.
    const strings = /"(?:\\.|[^"\\])*"(\s*:)?/g;
    let count = 0;
    for (const match of text.matchAll(strings)) if (match[1]) count++;
    if (count !== 2 + 4*objects.length) throw new Error("同じ項目が重複しています。変更データを作り直してください。");
    return {version:1,objects};
  }
  function prompt(request) {
    if (typeof request !== "string") throw new Error("街に置きたいものを一言で入力してください。");
    const wish=request.trim();
    if (!wish || Array.from(wish).length>120 || /[\u0000-\u001f\u007f\u2028\u2029]/.test(wish)) {
      throw new Error("街へのお願いを120文字以内の一行で書いてください。");
    }
    const safeCheck=wish.normalize("NFKC");
    if (/[<>\\{}`@]/.test(safeCheck) || /(?:https?|ftp|file|data|javascript):|www\.|(?:^|[\s「(])(?:[a-z]:\/|\.{1,2}\/|~?\/)[^\s]+/i.test(safeCheck) ||
        /[\w.-]+\.(?:json|html?|js|exe|png|jpe?g|webp|heic|pdf)\b/i.test(safeCheck) ||
        /(?:氏名|本名|名前|住所|電話番号|メールアドレス)\s*[:=]/.test(safeCheck)) {
      throw new Error("お願いの欄には、個人情報・リンク・ファイルの代わりに、街に置きたいものを書いてください。");
    }
    return [
      "えのまちの港町に、次のお願いを小物の組み合わせで表現してください。",
      "司会が確認したお願い "+JSON.stringify(wish),
      "返答はJSONだけ。最上位のキーは version（数値1）と objects（1〜8個の配列）。",
      "各小物のキーは kind、x、z、color の四つ。kind は arch（アーチ）、flowerbed（花壇）、lantern（灯り）、bench（ベンチ）のいずれか。color は # と6桁の16進数。",
      "x と z は同じ候補の組を数値で使ってください。",
      ...spots.map(s=>s.label+"　x="+s.x+"　z="+s.z)
    ].join("\n");
  }
  const api=Object.freeze({parse,prompt,spots});
  if(typeof module==="object" && module.exports)module.exports=api;
  if(typeof window!=="undefined")window.TownEdits=api;
})();
