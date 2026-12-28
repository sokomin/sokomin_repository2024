"use strict";
(()=>{
const $=s=>document.querySelector('#'+s), form=$('archiveForm'), list=$('sales'), state=$('notice');
const cache=new Map(), viewer=window.MarketItemDetail;
const servers={b:'Bridgehead',v:'Valutish',s:'Strasserad',g:'Gold Experience'};
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
const stamp=d=>d.replace(/^(....)(..)(..)$/, '$1/$2/$3');
let version=0, page=0, kind=0, matches=[], totals=[], dictionary;
function load(name){
  if(cache.has(name))return cache.get(name);
  const promise=fetch('archive-20261228/'+name+'.json').then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).catch(e=>{cache.delete(name);throw e});
  cache.set(name,promise);
  if(cache.size>128)cache.delete(cache.keys().next().value);
  return promise;
}
function offers(rows){
  for(const [date,server,item_key,id,name,amount,currency,quantity,item_id] of rows){
    const entry=document.createElement('details'), head=document.createElement('summary');
    for(const [tag,value] of [['small',stamp(date)+'　'+servers[server]],['strong',viewer.priceText({amount,currency})],['span',name+(quantity>1?' × '+quantity:'')]]){
      const node=document.createElement(tag); node.textContent=value; head.append(node);
    }
    const panel=document.createElement('div');
    entry.append(head,panel); list.append(entry);
    let ready=false;
    entry.ontoggle=async()=>{
      if(!entry.open||ready)return;
      ready=true;
      panel.textContent='明細を読み込んでいます';
      try{
        const group=await load(date.slice(0,6)+'/items-'+id.slice(0,2));
        const x=group[date+server+id];
        if(!viewer.verifyDetail(x,{item_key,id,item_id,price:{amount,currency},quantity},server,date))throw Error();
        panel.innerHTML=viewer.renderDetail(x);
      }catch{
        ready=false;panel.textContent='明細を取得できません。閉じて開き直してください。';
      }
    };
  }
}
const fmt=n=>n.toLocaleString('ja-JP'), memo=new Map();
function monthly(rows){
  for(const [name,[month,server,sell,ns,buy,nb,unit]] of rows){
    const row=document.createElement('div');
    row.className='monthly';
    for(const [tag,value] of [['small',Number(month.slice(-2))+'月　'+servers[server]],['b',name],
        ['div',ns?'売り '+sell+'（'+ns+'件）':''],['div',nb?'買い '+buy+'（'+nb+'件）':''],
        ['small',unit?'発言時の取引単位で表示しています。':'']]){
      if(value){const el=document.createElement(tag);el.textContent=value;row.append(el)}
    }
    list.append(row);
  }
}
function reset(){
  version++; page=0; matches=[]; totals=[0,0]; list.replaceChildren();
  $('sources').hidden=$('turn').hidden=true;state.textContent='';
}
function count(row,k,server){
  const i=3+k*3;
  return server?row[i+'bvs'.indexOf(server)]:row[i]+row[i+1]+row[i+2];
}
async function show(k,p){
  const ticket=++version, server=$('world').value;
  kind=k;page=p;
  list.replaceChildren();$('turn').hidden=true;
  $('sources').hidden=false;
  $('shops').textContent='露店明細 '+fmt(totals[0])+'件';
  $('shouts').textContent='月別の叫び '+fmt(totals[1])+'件';
  $('shops').setAttribute('aria-pressed',String(k===0));
  $('shouts').setAttribute('aria-pressed',String(k===1));
  if(!totals[k]){state.textContent=k?'該当する叫びはありません。':'該当する露店明細はありません。';return}
  state.textContent='検索中…';
  let skip=p*20, left=20;
  const jobs=[];
  for(const row of matches){
    const n=count(row,k,server);
    if(skip>=n){skip-=n;continue}
    const take=Math.min(left,n-skip);
    const [name,part,idx]=row, offset=skip;
    jobs.push(load('p'+part).then(pack=>{
      const selected=pack[idx][k].filter(r=>!server||r[1]===server);
      if(selected.length!==n)throw Error();
      return selected.slice(offset,offset+take).map(r=>k?[name,r]:r);
    }));
    skip=0;left-=take;
    if(!left)break;
  }
  try{
    const result=(await Promise.all(jobs)).flat();
    if(ticket!==version)return;
    if(k)monthly(result);else offers(result);
    state.textContent=(p*20+1)+'〜'+fmt(p*20+result.length)+'件目（品名別・新しい順）';
    $('turn').hidden=totals[k]<=20;
    $('older').disabled=(p+1)*20>=totals[k];$('newer').disabled=!p;
  }catch{
    if(ticket===version){list.replaceChildren();state.textContent='一覧を取得できません。もう一度検索してください。'}
  }
}
form.oninput=reset;
form.onsubmit=async e=>{
  e.preventDefault();reset();
  const ticket=version,term=normalize($('term').value),server=$('world').value;
  state.textContent='検索中…';
  try{
    if(!dictionary){
      const data=await load('names');
      if(ticket!==version)return;
      dictionary=data.map(r=>[normalize(r[0]),r]);
    }
    if(!memo.has(term)){
      const exact=[],partial=[];
      for(const [key,row] of dictionary){
        if(key===term)exact.push(row);else if(key.includes(term))partial.push(row);
      }
      memo.set(term,exact.concat(partial));
      if(memo.size>24)memo.delete(memo.keys().next().value);
    }
    matches=memo.get(term);
    for(const r of matches)for(let k=0;k<2;k++)totals[k]+=count(r,k,server);
    if(!totals[0]&&!totals[1]){state.textContent='該当する記録はありません。';return}
    const exact=matches.filter(r=>normalize(r[0])===term);
    const preferShout=exact.some(r=>count(r,1,server))&&!exact.some(r=>count(r,0,server));
    await show(totals[0]&&!preferShout?0:1,0);
  }catch{if(ticket===version)state.textContent='品名を取得できません。もう一度検索してください。'}
};
$('shops').onclick=()=>show(0,0);
$('shouts').onclick=()=>show(1,0);
$('older').onclick=()=>{show(kind,page+1);state.scrollIntoView()};
$('newer').onclick=()=>{show(kind,page-1);state.scrollIntoView()};
for(const button of document.querySelectorAll('#examples button'))button.onclick=()=>{
  $('term').value=button.value;form.requestSubmit();form.scrollIntoView();
};
})();