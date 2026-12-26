/* האפליקציה לא נפתחת בתוך מסגרת של אתר אחר (הגנה מפני הטעיית לחיצות) */
if(window.top!==window.self){document.documentElement.innerHTML='<body style="font:16px sans-serif;padding:20px" dir="rtl"><a href="'+location.href.replace(/["<>]/g,'')+'" target="_blank" rel="noopener">פתיחת האפליקציה בחלון נפרד</a></body>';throw new Error('framed')}
/* הקטגוריות ושמות בני הבית נשמרים במסד הנתונים (מוגן בהרשאות), לא בקוד */
let BASE_CATS=[],BASE_ICATS=[],MEMBERS=[];
/* הרשימות בפועל: הקבועות ואחריהן הקטגוריות שנוספו מההגדרות (משותפות לשני המכשירים) */
const CATS=BASE_CATS.slice(),ICATS=BASE_ICATS.slice();
let customCats={e:[],i:[]};
/* חשבונות דו-חודשיים: הסכום מתחלק אוטומטית בין החודש שבו הוזן לחודש שלפניו */
const SPLIT_CATS=['מים','חשמל','ארנונה','גז'];
const IMPORT_BY='טבלת אקסל'; /* תנועות שנוספו מייבוא פירוט: נרשמות בשם הזה ולא בשם מי שייבא */
const DON='תרומה'; /* הוצאה בקטגוריה הזו נרשמת גם בתיק המסמכים, בלשונית התרומות */
/* הוצאות עבור אנשים: לא נספרות בהוצאות ובהכנסות של המשק, ומוצגות בקוביה נפרדת */
const P_OUT='עבור אחרים',P_IN='החזר מאחרים',isPpl=x=>x.c===P_OUT||x.c===P_IN;
/* הוצאות והחזרים של העמותה: לא חלק מהכסף של הבית */
const isOrg=x=>/עמותה/.test(String(x.c||'')),isOff=x=>isPpl(x)||isOrg(x);
let allTx=[],pplTx=[],pdir='out',pmeth='ביט';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* שתי קטגוריות הדלק (13, 14) בגווני אפור: בגלגל הצבעים הרגיל הן קרובות מדי לאדום של שכר דירה ולירוק של מים/גז */
const color=i=>i===13?'hsl(215 14% 42%)':i===14?'hsl(32 30% 38%)':i===15?'hsl(175 80% 27%)':`hsl(${Math.round((i*137.5)%360)} 62% ${i%2?46:56}%)`;
const money=n=>'₪'+n.toLocaleString('he-IL',{maximumFractionDigits:2});
const money2=n=>'₪'+n.toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
const lget=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}};
const lset=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const nm=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
const pad=n=>String(n).padStart(2,'0');
const keyOf=(y,m)=>y+'-'+pad(m+1);
const curKey=()=>{const d=new Date();return keyOf(d.getFullYear(),d.getMonth())};
const monthName=(y,m)=>new Intl.DateTimeFormat('he-IL',{month:'long',year:'numeric',calendar:'gregory'}).format(new Date(y,m,1));
const clean=el=>{
  let v=el.value.replace(/,/g,'.').replace(/[^\d.]/g,'');
  const i=v.indexOf('.');
  if(i>=0) v=v.slice(0,i+1)+v.slice(i+1).replace(/\./g,'').slice(0,2);
  el.value=v;
};

let tx=[],target=0,catT={},recs=[],rules={},recDone=new Set();
let mode='e',last=null,timer,user=lget('budget-user',''),logN=20,busy=false,logHidden=lget('budget-log-hidden',false)===true,logCnt=[0,0];
const T0=new Date();
let viewY=T0.getFullYear(),viewM=T0.getMonth(),ck=curKey();
const isCur=()=>{const d=new Date();return viewY===d.getFullYear()&&viewM===d.getMonth()};
/* אפשר לדפדף עד חודש אחד קדימה, כדי לראות הכנסות שכבר נרשמו לחודש הבא */
const isNext=()=>{const d=new Date(),n=new Date(d.getFullYear(),d.getMonth()+1,1);return viewY*12+viewM>=n.getFullYear()*12+n.getMonth()};
function goCur(){const n=new Date();viewY=n.getFullYear();viewM=n.getMonth()}

/* ---------- toast ---------- */
function flash(t,undo){
  $('msg').textContent=t; $('undo').hidden=!undo; $('toast').classList.add('show');
  clearTimeout(timer); timer=setTimeout(()=>$('toast').classList.remove('show'),5000);
}

/* ---------- clock ---------- */
function tick(){
  const d=new Date();
  $('date').textContent=new Intl.DateTimeFormat('he-IL',{weekday:'long',day:'numeric',month:'long',year:'numeric',calendar:'gregory'}).format(d);
  $('time').textContent=d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});
  const h=d.getHours();
  $('greet').textContent=(h<11?'בוקר טוב':h<17?'צהריים טובים':'ערב טוב')+(meName?' '+meName:'');
  const k=curKey();
  if(k!==ck){const was=keyOf(viewY,viewM)===ck;ck=k;if(was)goCur();load();render()}
}

/* ---------- data layer (Supabase) ---------- */
const SUPABASE_URL='https://gwikwesoddwwzzqozgyw.supabase.co';
const SUPABASE_KEY='sb_publishable_PaRvJ6cEF-qKGq-PJwh7Pg_xxADIYV7';
const sb=(window.supabase&&SUPABASE_URL.startsWith('https://'))?supabase.createClient(SUPABASE_URL,SUPABASE_KEY):null;
let mfaNeed=false;
let authed=false,ch=null,loading=false,again=false,catching=false;
const fromRow=r=>({id:r.id,type:r.type,a:Number(r.a),c:r.c,t:Number(r.t),by:r.by_name,note:r.note,del:!!r.del,delBy:r.del_by,editedBy:r.edited_by,prev:r.prev||null,recId:r.rec_id||null,receipt:r.receipt||null,grp:r.grp||null,person:r.person||null,method:r.method||null});
async function load(){
  if(!sb||!authed) return;
  if(loading){again=true;return}
  loading=true;
  try{
    const s=new Date(viewY,viewM,1).getTime(),e=new Date(viewY,viewM+1,1).getTime();
    const [a,b,c,d,f,g,hist,fq]=await Promise.all([
      sb.from('tx').select('*').gte('t',s).lt('t',e),
      sb.from('settings').select('target,cat_targets,custom_cats,cats,members,sub_hide').eq('id','main').maybeSingle(),
      sb.from('recurring').select('*'),
      sb.from('merchant_rules').select('*'),
      sb.from('tx').select('rec_id').eq('rec_month',curKey()),
      sb.from('tx').select('*').in('c',[P_OUT,P_IN]).eq('del',false).order('t',{ascending:false}).limit(1000),
      sb.from('tx').select('type,a,t,c').eq('del',false).order('t',{ascending:true}).limit(20000),
      sb.from('funds').select('*').eq('del',false).order('due')
    ]);
    if(a.error){flash('אין גישה לנתונים. בדקו חיבור והרשאות');return}
    tx=a.data.map(fromRow);
    if(fq&&fq.data) funds=fq.data;
    if(b.data){subHide=Array.isArray(b.data.sub_hide)?b.data.sub_hide:[];target=Number(b.data.target)||0;catT=b.data.cat_targets||{};setBase(b.data.cats,b.data.members);setCustom(b.data.custom_cats,true)}
    recs=(c.data||[]).map(r=>({id:r.id,type:r.type,c:r.c,a:Number(r.a),day:r.day,auto:!!r.auto,active:!!r.active}));
    rules={}; (d.data||[]).forEach(r=>{rules[r.merchant]=r.category});
    recDone=new Set((f.data||[]).map(r=>r.rec_id));
    pplTx=(g&&g.data||[]).map(fromRow);
    allTx=(hist&&hist.data||[]).map(r=>({type:r.type,a:Number(r.a),t:Number(r.t),c:r.c}));
    busy=false;
    if(!$('ap').hidden) apSuggest(); /* החלונית נפתחת לפני שהכללים נטענו */
    if(document.activeElement!==$('tgt')) $('tgt').value=target||'';
    render(); renderSettings();
    if(!$('v-rc').hidden) loadReceipts();
    await catchUp();
    if(!subScanned){subScanned=true;subScan()}
  }finally{loading=false;if(again){again=false;load()}}
}
const loadSoon=(()=>{let t;return()=>{clearTimeout(t);t=setTimeout(load,250)}})();
function live(){
  if(ch||!sb) return;
  ch=sb.channel('live');
  ['tx','settings','recurring','merchant_rules'].forEach(t=>{ch=ch.on('postgres_changes',{event:'*',schema:'public',table:t},loadSoon)});
  ch.subscribe();
}
/* הוראות קבע אוטומטיות שעדיין לא נוספו (בנוסף לעבודה היומית בשרת). המפתח הייחודי מונע כפילויות */
async function catchUp(){
  if(catching) return;
  const d=new Date();
  const due=recs.filter(r=>r.active&&r.auto&&r.day<=d.getDate()&&!recDone.has(r.id));
  if(!due.length) return;
  catching=true;
  try{
    const rows=due.map(r=>({type:r.type,a:r.a,c:r.c,t:new Date(d.getFullYear(),d.getMonth(),r.day,12).getTime(),by_name:'הוראת קבע',rec_id:r.id,rec_month:curKey()}));
    const {error}=await sb.from('tx').upsert(rows,{onConflict:'rec_id,rec_month',ignoreDuplicates:true});
    if(!error) setTimeout(load,0);
  }finally{catching=false}
}
async function addTx(o){
  if(!user){flash('בחרו קודם מי מתעד');return false}
  const row=r=>({type:r.type,a:r.a,c:r.c,t:r.t,by_name:o.by||user,note:r.note||null,rec_id:r.rec_id||null,rec_month:r.rec_month||null,receipt:r.receipt||null,grp:r.grp||null,person:r.person||null,method:r.method||null});
  const many=Array.isArray(o.parts);
  const q=many?sb.from('tx').insert(o.parts.map(row)).select('id'):sb.from('tx').insert(row(o)).select('id').single();
  const {data,error}=await q;
  if(error){flash(error.code==='23505'?'כבר נוסף החודש':'לא ניתן לשמור. בדקו חיבור לאינטרנט');await load();return false}
  last=many?data[0].id:data.id;
  /* תרומה: נרשמת גם בתיק המסמכים (לשונית התרומות), מקושרת להוצאה */
  if(!o.noDoc){const rows=many?o.parts.map((p,i)=>({...p,id:data[i].id})):[{...o,id:data.id}];
    const dn=rows.filter(r=>r.type==='e'&&r.c===DON);
    if(dn.length){const {error:de}=await sb.from('docs').insert(dn.map(r=>({kind:'donation',title:donTitle(r.note),amount:r.a,d:ymdOf(r.t),tx_id:r.id,path:r.receipt||null,by_name:user})));if(de)flash('התרומה נשמרה בהוצאות, אבל לא נוספה לתיק התרומות')}}
  goCur(); await load(); return true;
}
const ymdOf=t=>{const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const donTitle=n=>String(n||'').split(/\s·\s/)[0].trim().slice(0,80)||'תרומה';
const uuid=()=>(crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16)));
/* חלוקה לשני חודשים: חצי בתאריך של היום, וחצי באותו יום בחודש הקודם (או ביום האחרון שלו) */
function splitParts(o){
  const d=new Date(o.t),pm=new Date(d.getFullYear(),d.getMonth()-1,1);
  const day=Math.min(d.getDate(),new Date(pm.getFullYear(),pm.getMonth()+1,0).getDate());
  const t2=new Date(pm.getFullYear(),pm.getMonth(),day,d.getHours(),d.getMinutes()).getTime();
  const a1=Math.round(o.a*50)/100,a2=Math.round((o.a-a1)*100)/100,grp=uuid();
  const tag=`חצי מחשבון של ${money2(o.a)}`;
  const n=s=>o.note?o.note+' · '+s:s;
  return {grp,parts:[{...o,a:a1,grp,note:n(tag)},{...o,a:a2,t:t2,grp,note:n(tag)}],a1,a2,m1:monthName(d.getFullYear(),d.getMonth()),m2:monthName(pm.getFullYear(),pm.getMonth())};
}
async function setDel(id,on){
  if(!user){flash('בחרו קודם מי מתעד');return false}
  const p=on?{del:true,del_by:user,del_t:Date.now()}:{del:false,del_by:null,del_t:null};
  const x=tx.find(t=>t.id===id)||pplTx.find(t=>t.id===id)||srTx.find(t=>t.id===id);
  /* חשבון שחולק לשני חודשים: שני החצאים נמחקים ומשוחזרים יחד */
  const {error}=x&&x.grp?await sb.from('tx').update(p).eq('grp',x.grp):await sb.from('tx').update(p).eq('id',id);
  if(error){flash('לא ניתן לעדכן. בדקו חיבור לאינטרנט');return false}
  sb.from('receipt_items').update({del:!!on}).eq('tx_id',id).then(()=>{itemsDirty=true});
  if(x&&x.c===DON) sb.from('docs').update({del:!!on}).eq('tx_id',id).eq('kind','donation').then(()=>{}); /* הוצאה שנמחקה לא נספרת בהשוואת המחירים */
  await load(); return true;
}
async function saveRule(merchant,cat){
  const k=nm(merchant); if(!k||!sb) return;
  const {error}=await sb.from('merchant_rules').upsert({merchant:k,category:cat,updated_by:user,updated_t:Date.now()});
  if(!error){rules[k]=cat;if(catModel)catModelAdd(catModel,merchant,cat,3)}
}

/* ---------- render ---------- */
function arc(a,b){
  const x0=Math.cos(a),y0=Math.sin(a),x1=Math.cos(b),y1=Math.sin(b);
  return `M0 0L${x0} ${y0}A1 1 0 ${b-a>Math.PI?1:0} 1 ${x1} ${y1}Z`;
}
function render(){
  const cur=isCur(),now=new Date();
  const m=tx.filter(x=>!x.del);
  const sums=CATS.map(()=>0); let exp=0,inc=0;
  m.forEach(x=>{
    if(isOff(x)) return;
    if(x.type==='i') inc+=x.a;
    else{exp+=x.a;const i=CATS.indexOf(x.c);if(i>=0)sums[i]+=x.a}
  });
  $('mon').textContent=monthName(viewY,viewM);
  const nx=isNext();$('mnext').disabled=nx; $('mback').hidden=cur;
  $('tl').textContent=cur?'סך הוצאות החודש':'סך הוצאות'; $('il').textContent=cur?'הכנסות החודש':'הכנסות';
  $('total').textContent=money(exp); $('inc').textContent=money(inc);
  $('bal').textContent=money(inc-exp); $('bal').classList.toggle('neg',inc-exp<0);
  $('logt').textContent=cur?'יומן תנועות החודש':'יומן תנועות '+monthName(viewY,viewM);

  const bar=$('bar');
  if(target>0){
    const p=exp/target;
    bar.style.width=Math.min(100,p*100)+'%'; bar.classList.toggle('over',exp>target);
    {const days=new Date(now.getFullYear(),now.getMonth()+1,0).getDate()-now.getDate()+1,left=target-exp;
     $('mring').hidden=false;$('barw').hidden=true;$('tinfo').hidden=true;
     $('ringa').style.strokeDashoffset=String(314.16*(1-Math.min(1,p)));$('ringa').classList.toggle('over',exp>target);
     $('ringp').textContent=Math.round(p*100)+'%';$('ringl').setAttribute('aria-label',`נוצלו ${Math.round(p*100)}% מהתקציב`);
     $('ringl2').textContent=(left<0?'−':'')+money(Math.abs(left));$('ringl2').classList.toggle('neg',left<0);
     $('ringd').textContent=left<0?`חריגה מתקציב של ${money(target)}`:cur?`מתוך ${money(target)} · ${money(Math.floor(left/days))} ליום`:`מתוך ${money(target)}`}
    let t=exp<=target?`יעד ההוצאות ${money(target)}: נשארו ${money(target-exp)} (${Math.round(p*100)}% נוצלו)`:`חריגה של ${money(exp-target)} מעל יעד של ${money(target)}`;
    if(cur&&exp<target){const left=new Date(now.getFullYear(),now.getMonth()+1,0).getDate()-now.getDate()+1;t+=`. אפשר להוציא עד ${money((target-exp)/left)} ביום עד סוף החודש.`}
    $('tinfo').textContent=t;
  }else{
    bar.style.width='0'; bar.classList.remove('over');
    $('mring').hidden=true;$('barw').hidden=false;$('tinfo').hidden=false;
    $('tinfo').textContent='עוד לא הוגדר יעד הוצאות. אפשר להגדיר אותו במסך ההגדרות.';
  }

  /* יעדים לפי קטגוריה */
  /* כל קטגוריה בצבע שלה (כמו בעוגה). עם יעד: מול היעד, אדום מ-90%. בלי יעד: יחסית לקטגוריה הגדולה */
  const all=CATS.map((c,i)=>({c,i,v:sums[i],t:Number(catT[c])||0})).filter(x=>x.t>0||x.v>0);
  const mx=Math.max(1,...all.map(x=>x.v));
  const items=[...all.filter(x=>x.t>0).map(x=>({...x,p:x.v/x.t})).sort((a,b)=>b.p-a.p),...all.filter(x=>!x.t).map(x=>({...x,p:x.v/mx})).sort((a,b)=>b.v-a.v)];
  $('ctcard').hidden=!items.length;
  $('ct').innerHTML=items.map(x=>{const hot=x.t&&x.p>=0.9,bg=hot?'var(--bad)':color(x.i);
    return `<div class="tg" data-cat="${esc(x.c)}" role="button" tabindex="0"><div class="tt"><span><i class="cd" style="background:${color(x.i)}"></i>${esc(x.c)}</span><span>${x.t?`${money(x.v)} מתוך ${money(x.t)}`:money(x.v)}</span></div><div class="bar sm"><i style="width:${Math.min(100,x.p*100)}%;background:${bg}"></i></div>${x.t?`<small class="${x.v>x.t?'neg':''}">${x.v>x.t?'חריגה של '+money(x.v-x.t):'נשארו '+money(x.t-x.v)}</small>`:''}</div>`}).join('');

  renderRem(); renderLog(tx); renderCat(); renderPpl(); renderSav(exp,inc); loadPending(); loadDocSoon();

  const used=CATS.map((c,i)=>({c,i,v:sums[i]})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  const pie=$('pie'),lg=$('legend');
  if(!used.length){
    pie.innerHTML='<circle r="1" fill="var(--chip)" stroke="var(--line)" stroke-width=".02"/>';
    lg.innerHTML=`<p class="empty">${busy?'טוען...':cur?'עוד אין הוצאות החודש. הקלידו סכום למעלה כדי להתחיל.':'אין הוצאות בחודש הזה.'}</p>`;
    return;
  }
  let ang=-Math.PI/2,h='';
  if(used.length===1) h=`<circle r="1" fill="${color(used[0].i)}" data-cat="${esc(used[0].c)}"/>`;
  else used.forEach(x=>{
    const end=ang+x.v/exp*2*Math.PI;
    h+=`<path d="${arc(ang,end)}" fill="${color(x.i)}" stroke="var(--card)" stroke-width=".02" data-cat="${esc(x.c)}"/>`;
    ang=end;
  });
  pie.innerHTML=h;
  lg.innerHTML=used.map(x=>`<button type="button" class="row rb" data-cat="${esc(x.c)}" aria-label="החיובים בקטגוריה ${esc(x.c)}"><i style="background:${color(x.i)}"></i><span class="n">${esc(x.c)}</span><span class="p">${Math.round(x.v/exp*100)}%</span><span class="v">${money(x.v)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('');
}

/* תזכורות להוראות קבע שלא נוספות אוטומטית */
function renderRem(){
  const d=new Date();
  const due=recs.filter(r=>r.active&&!r.auto&&r.day<=d.getDate()&&!recDone.has(r.id));
  const ws=docSoon||[],fs=isCur()?fundsSoon():[],sa=isCur()?subAlerts.filter(s=>lget('budget-subseen',{})[s.key]!==s.last):[];
  $('remcard').hidden=!(isCur()&&(due.length||ws.length||fs.length||sa.length));
  clNudge();
  if(document.activeElement&&$('rem').contains(document.activeElement)) return;
  $('rem').innerHTML=sa.map(s=>`<div class="rem" data-sk="${esc(s.key)}"><div class="rt"><b>המחיר של ${esc(s.name)} עלה</b><small>מ-${money(s.prev)} ל-${money(s.last)} בחודש (${money(Math.round((s.last-s.prev)*12))} בשנה)</small></div><button class="btn" data-act="subs">למנויים</button><button class="lb" data-act="subok">ראיתי</button></div>`).join('')+fs.map(f=>`<div class="rem"><div class="rt"><b>קופה: ${esc(f.name)}</b><small>התשלום (${money(Number(f.amount))}) מגיע ב-${dTxt(f.next)}, עוד ${daysTo(f.next)} ימים</small></div><button class="btn" data-act="funds">לקופות</button></div>`).join('')+ws.map(w=>`<div class="rem"><div class="rt"><b>אחריות: ${esc(w.title)}</b><small>נגמרת ב-${dTxt(w.until)}, עוד ${daysTo(w.until)} ימים</small></div><button class="btn" data-act="doc">לתיק</button></div>`).join('')+due.map(r=>`<div class="rem" data-id="${esc(r.id)}"><div class="rt"><b>${esc(r.c)}</b><small>${r.type==='i'?'הכנסה':'הוצאה'} קבועה, יום ${r.day} בחודש</small></div><div class="amt sm"><span>₪</span><input type="text" inputmode="decimal" value="${r.a}" aria-label="סכום ${esc(r.c)}"></div><button class="btn" data-act="add">הוספה</button></div>`).join('');
}
$('rem').addEventListener('input',e=>{if(e.target.matches('input'))clean(e.target)});
$('rem').addEventListener('click',async e=>{
  if(e.target.closest('[data-act="doc"]')){dcKind='warranty';location.hash='docs';return}
  if(e.target.closest('[data-act="subs"]')){location.hash='subs';return}
  if(e.target.closest('[data-act="funds"]')){location.hash='funds';return}
  const so=e.target.closest('[data-act="subok"]');
  if(so){const k=so.closest('.rem').dataset.sk,s=subAlerts.find(x=>x.key===k),m=lget('budget-subseen',{});if(s){m[k]=s.last;lset('budget-subseen',m)}renderRem();return}
  const b=e.target.closest('[data-act="add"]'); if(!b) return;
  const row=b.closest('.rem'),r=recs.find(x=>x.id===row.dataset.id);
  const a=parseFloat(row.querySelector('input').value);
  if(!r||!(a>0)){flash('הקלידו סכום');return}
  const d=new Date();
  if(await addTx({type:r.type,a,c:r.c,t:new Date(d.getFullYear(),d.getMonth(),r.day,12).getTime(),rec_id:r.id,rec_month:curKey()}))
    flash(`${r.type==='i'?'נשמרה הכנסה':'נשמרה הוצאה'}: ${r.c} ${money(a)}`,true);
});

/* ---------- month navigation ---------- */
function gotoMonth(y,m){viewY=y;viewM=m;logN=20;tx=[];busy=true;render();load()}
$('mprev').onclick=()=>{const d=new Date(viewY,viewM-1,1);gotoMonth(d.getFullYear(),d.getMonth())};
$('mnext').onclick=()=>{if(isNext())return;const d=new Date(viewY,viewM+1,1);gotoMonth(d.getFullYear(),d.getMonth())};
$('mback').onclick=()=>{const n=new Date();gotoMonth(n.getFullYear(),n.getMonth())};

/* ---------- entry ---------- */
const amt=$('amt');
function syncEntry(){
  const ok=parseFloat(amt.value)>0;
  $('cats').classList.toggle('open',ok&&mode==='e');
  $('incats').classList.toggle('open',ok&&mode==='i');
}
amt.addEventListener('input',()=>{clean(amt);syncEntry()});
function setMode(m){
  mode=m; $('te').setAttribute('aria-pressed',m==='e'); $('ti').setAttribute('aria-pressed',m==='i');
  syncEntry();
}
$('te').onclick=()=>setMode('e'); $('ti').onclick=()=>setMode('i');
async function commit(o,text){
  const note=$('note').value.trim(); if(note) o.note=note;
  if(o.type==='e'&&SPLIT_CATS.includes(o.c)){
    const s=splitParts(o);
    if(await addTx({parts:s.parts})){amt.value='';$('note').value=''; syncEntry(); flash(`${text}. חולק: ${money2(s.a1)} ב${s.m1} ו-${money2(s.a2)} ב${s.m2}`,true)}
    return;
  }
  if(await addTx(o)){amt.value='';$('note').value=''; syncEntry(); flash(text,true)}
}
$('grid').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  const a=parseFloat(amt.value); if(!(a>0)) return;
  const c=CATS[+b.dataset.i];
  commit({type:'e',a,c,t:Date.now()},`נשמרו ${money(a)} ב${c}`);
});
$('igrid').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  const a=parseFloat(amt.value); if(!(a>0)) return;
  const c=ICATS[+b.dataset.i];
  commit({type:'i',a,c,t:Date.now()},`נשמרה הכנסה של ${money(a)} (${c})`);
});

$('undo').onclick=()=>{if(last){setDel(last,true);last=null}$('toast').classList.remove('show')};
function setUser(u){
  user=u; lset('budget-user',u);
  document.querySelectorAll('#usr button,#apusr button,#rcusr button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.u===u));
}
$('usr').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setUser(b.dataset.u)});

/* ---------- log: edit / delete / restore ---------- */
/* שורה ביומן: משמשת גם ביומן החודש וגם ברשימת החיובים של קטגוריה */
function logRow(x){
    const d=new Date(x.t),inc=x.type==='i',id=esc(x.id);
    const when=d.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
    const rcb=x.receipt?`<button class="lb" data-act="rcp" data-p="${esc(x.receipt)}" data-id="${id}">קבלה</button>`:'';
    const btns=x.del?`<button class="lb" data-act="restore" data-id="${id}">שחזור</button>`:`<button class="lb" data-act="edit" data-id="${id}">עריכה</button>${rcb}<button class="lb" data-act="del" data-id="${id}">מחיקה</button>`;
    return `<div class="lg${x.del?' del':''}"><div class="lt"><b>${esc(x.c)}</b><span class="${inc?'pos':''}">${inc?'+':''}${money(x.a)}</span></div>${x.note?`<small>${esc(x.note)}</small>`:''}<small>${when}${x.by?(x.by===IMPORT_BY?', נרשם ממידע בטבלת אקסל':', נרשם על ידי '+esc(x.by)):''}</small>${x.editedBy?`<small>נערך על ידי ${esc(x.editedBy)}${x.prev?`, במקור ${money(x.prev.a)} ב${esc(x.prev.c)}`:''}</small>`:''}${x.del?`<small>נמחק על ידי ${esc(x.delBy)||'לא ידוע'}</small>`:''}<div class="acts">${btns}</div></div>`;
  }
/* חיפוש בכל התנועות, בכל החודשים: בית עסק או הערה, קטגוריה, שם, מי רשם, או סכום */
let srTx=[],srQ='',srTimer=0,srSeq=0;
async function runSearch(){
  const q=$('logq').value.trim();srQ=q;
  if(!q){srTx=[];$('logsr').hidden=true;renderLog(tx,true);return}
  const my=++srSeq,clean=q.replace(/[,()%*\\"'.:]/g,' ').trim(),n=parseFloat(q.replace(/[₪,\s]/g,''));
  const or=[];
  if(clean.length>=2) ['note','c','person','by_name'].forEach(k=>or.push(`${k}.ilike.*${clean}*`));
  if(n>0&&/^[₪\s\d.,]+$/.test(q)) or.push(`a.eq.${n}`);
  if(!or.length){$('logsr').hidden=false;$('logsr').textContent='כתבו לפחות שתי אותיות או סכום';$('log').innerHTML='';return}
  $('logsr').hidden=false;$('logsr').textContent='מחפש...';
  const {data,error}=await sb.from('tx').select('*').eq('del',false).or(or.join(',')).order('t',{ascending:false}).limit(150);
  if(my!==srSeq) return;
  if(error){$('logsr').textContent='החיפוש נכשל. בדקו חיבור לאינטרנט';return}
  srTx=(data||[]).map(fromRow);
  const sum=srTx.reduce((s,x)=>s+(x.type==='e'?x.a:0),0),si=srTx.reduce((s,x)=>s+(x.type==='i'?x.a:0),0);
  $('logsr').textContent=srTx.length?`נמצאו ${srTx.length}${srTx.length===150?'+':''} תנועות`+(sum?` · הוצאות ${money(sum)}`:'')+(si?` · הכנסות ${money(si)}`:''):'לא נמצאו תנועות';
  $('log').hidden=false;$('more').hidden=true;$('loghid').hidden=true;
  let lastM='';
  $('log').innerHTML=srTx.map(x=>{const d=new Date(x.t),m=monthName(d.getFullYear(),d.getMonth()),h=m!==lastM?`<h3 class="srm">${esc(m)}</h3>`:'';lastM=m;return h+logRow(x)}).join('');
}
$('logq').addEventListener('input',()=>{clearTimeout(srTimer);srTimer=setTimeout(runSearch,300)});
$('logq').addEventListener('search',runSearch);
function renderLog(list,force){
  if(srQ&&!force){runSearch();return} /* אחרי עריכה או מחיקה: תוצאות החיפוש מתעדכנות */
  const rows=[...list].sort((a,b)=>b.t-a.t);
  $('log').innerHTML=rows.length?rows.slice(0,logN).map(logRow).join(''):`<p class="empty">${busy?'טוען...':'אין תנועות בחודש הזה.'}</p>`;
  logVis(rows.length,rows.filter(x=>!x.del).length);
}
/* hide / show the month log; the choice is remembered on this device */
function logVis(total,live){
  if(total!=null) logCnt=[total,live];
  const [t,l]=logCnt;
  $('log').hidden=logHidden;
  $('loghid').hidden=!logHidden;
  $('more').hidden=logHidden||t<=logN;
  if(logHidden) $('loghid').textContent=busy?'היומן מוסתר.':l?`היומן מוסתר (${l} ${l===1?'תנועה':'תנועות'})`:'היומן מוסתר.';
  const b=$('logtog'); b.textContent=logHidden?'הצגה':'הסתרה'; b.setAttribute('aria-expanded',String(!logHidden));
}
$('logtog').onclick=()=>{logHidden=!logHidden;lset('budget-log-hidden',logHidden);logVis()};
let editing=null;
function openEdit(id){
  const x=tx.find(t=>t.id===id)||pplTx.find(t=>t.id===id)||srTx.find(t=>t.id===id); if(!x) return;
  editing=x;
  $('edamt').value=x.a;
  /* הוצאה אפשר להעביר ל"קנייה עבור מישהו", והכנסה ל"החזר ממישהו": הן נכנסות לחובות של אותו אדם */
  const list=x.type==='i'?[...ICATS,P_IN]:[...CATS,P_OUT];
  $('edc').innerHTML=(list.includes(x.c)?list:[x.c,...list]).map(c=>`<option value="${esc(c)}"${c===x.c?' selected':''}>${esc(c===P_OUT?'קנייה עבור מישהו (יחזיר לנו)':c===P_IN?'החזר ממישהו':c)}</option>`).join('');
  $('edp').value=x.person||'';edPpl();
  const d=new Date(x.t);
  $('edd').value=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const n=new Date(),mx=x.type==='i'?new Date(n.getFullYear(),n.getMonth()+2,0):n; $('edd').max=mx.getFullYear()+'-'+pad(mx.getMonth()+1)+'-'+pad(mx.getDate());
  $('edn').value=x.note||'';
  $('edinfo').textContent=(x.type==='i'?'הכנסה':'הוצאה')+(x.by?(x.by===IMPORT_BY?' שנרשמה ממידע בטבלת אקסל':' שנרשמה על ידי '+x.by):'')+'. בשמירה יירשם שערכתם אותה, והערכים המקוריים יישמרו ביומן.';
  $('ed').hidden=false; $('edamt').focus();
}
function edPpl(){const c=$('edc').value;$('edpw').hidden=!(c===P_OUT||c===P_IN);$('edpl').textContent=c===P_IN?'ממי':'עבור מי'}
$('edc').addEventListener('change',edPpl);
function closeEdit(){$('ed').hidden=true;editing=null}
$('edamt').addEventListener('input',()=>clean($('edamt')));
$('edx').onclick=closeEdit;
$('edsave').onclick=async()=>{
  const x=editing; if(!x) return;
  if(!user){flash('בחרו קודם מי מתעד');return}
  const a=parseFloat($('edamt').value); if(!(a>0)){flash('הקלידו סכום');return}
  const c=$('edc').value,note=$('edn').value.trim(),ppl=c===P_OUT||c===P_IN,person=ppl?$('edp').value.trim().slice(0,40):null;
  if(ppl&&!person){flash(c===P_IN?'כתבו ממי חזר הכסף':'כתבו עבור מי הקנייה');$('edp').focus();return}
  const [Y,M,D]=$('edd').value.split('-').map(Number); if(!Y){flash('בחרו תאריך');return}
  const od=new Date(x.t),nt=new Date(Y,M-1,D,od.getHours(),od.getMinutes()).getTime();
  if(a===x.a&&c===x.c&&nt===x.t&&note===(x.note||'')&&(person||null)===(x.person||null)){closeEdit();return}
  const prev=x.prev||{a:x.a,c:x.c,t:x.t,note:x.note||null};
  const {error}=await sb.from('tx').update({a,c,t:nt,note:note||null,person,edited_by:user,edited_t:Date.now(),prev}).eq('id',x.id);
  if(error){flash('לא ניתן לשמור את השינוי. בדקו חיבור לאינטרנט');return}
  if(x.c===DON||c===DON){
    if(c===DON&&x.c===DON) await sb.from('docs').update({amount:a,d:ymdOf(nt),title:donTitle(note)}).eq('tx_id',x.id).eq('kind','donation');
    else if(x.c===DON) await sb.from('docs').update({del:true}).eq('tx_id',x.id).eq('kind','donation');
    else if(x.type==='e'){const {data:ex}=await sb.from('docs').select('id').eq('tx_id',x.id).eq('kind','donation').limit(1);
      if(ex&&ex.length) await sb.from('docs').update({del:false,amount:a,d:ymdOf(nt),title:donTitle(note)}).eq('id',ex[0].id);
      else await sb.from('docs').insert({kind:'donation',title:donTitle(note),amount:a,d:ymdOf(nt),tx_id:x.id,by_name:user})}
  }
  if(x.receipt&&(c!==x.c||nt!==x.t)){await sb.from('receipt_items').update({cat:c,t:nt}).eq('tx_id',x.id);itemsDirty=true} /* הפירוט עוקב אחרי הקטגוריה והתאריך של ההוצאה */
  /* תיקון קטגוריה של הוצאה עם בית עסק מלמד את הזיהוי להבא */
  const mer=(note||'').split(/\s·\s/)[0].trim();
  if(c!==x.c&&x.type==='e'&&CATS.includes(c)&&mer.length>=2) saveRule(mer,c);
  closeEdit(); flash(c!==x.c&&CATS.includes(c)&&mer.length>=2?`התנועה עודכנה. מעכשיו "${mer}" יזוהה כ${c}`:'התנועה עודכנה'); await load();
};
async function logClick(e){
  const b=e.target.closest('.lb'); if(!b) return;
  const act=b.dataset.act;
  if(act==='edit') return openEdit(b.dataset.id);
  if(act==='rcp'){const x=tx.find(t=>t.id===b.dataset.id);return openReceipt(b.dataset.p,x?`${x.c}, ${money(x.a)}${x.note?', '+x.note:''}`:'',b.dataset.id,x?{a:x.a,c:x.c,n:x.note||'',t:x.t}:null)}
  const del=act==='del';
  if(await setDel(b.dataset.id,del)) flash(del?'התנועה נמחקה ונשארה ביומן. אפשר לשחזר אותה':'התנועה שוחזרה');
}
$('log').addEventListener('click',logClick);
$('cvl').addEventListener('click',logClick);

/* ---------- גרסה חדשה של האתר ----------
   אפליקציה שנשמרה במסך הבית של הטלפון יכולה להמשיך להציג גרסה ישנה. כשחוזרים לאפליקציה בודקים אם הדף השתנה, ואם כן טוענים אותו מחדש */
let pageSig=null;
const sigOf=async()=>{try{const rs=await Promise.all([location.pathname,'app.js'].map(u=>fetch(u,{cache:'no-store'})));if(rs.some(r=>!r.ok))return null;const t=(await Promise.all(rs.map(r=>r.text()))).join('');let x=0;for(let i=0;i<t.length;i++)x=(x*31+t.charCodeAt(i))|0;return t.length+':'+x}catch(e){return null}};
sigOf().then(s=>{pageSig=s});
document.addEventListener('visibilitychange',async()=>{
  if(document.visibilityState!=='visible'||!pageSig) return;
  const s=await sigOf();
  /* לא מרעננים באמצע הקלדה או כשחלון פתוח */
  const busyUI=$('amt').value||$('note').value||$('pamt').value||!$('ed').hidden||!$('sc').hidden||!$('rcform').hidden;
  if(s&&s!==pageSig){if(busyUI)flash('יש גרסה חדשה של האפליקציה. היא תיטען בפעם הבאה');else location.reload()}
});

/* ---------- תשלומים מ-SMS שממתינים לקטגוריה ---------- */
/* פענוח הודעת עסקה של חברת אשראי או בנק: סכום ובית עסק */
function parseSms(raw){
  const t=String(raw||'').replace(/[‎‏‪-‮]/g,'').replace(/[״”“]/g,'"').replace(/\s+/g,' ');
  const num=s=>parseFloat(String(s).replace(/,/g,''));
  let a=null,m;
  const pats=[/(?:בסך|סך|על סך|בסכום|סכום|סכום העסקה|amount)\s*:?\s*(?:של\s*)?(?:₪|ש"ח|ILS|NIS)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:₪|ש"ח|שח|ILS|NIS)/i,/(?:₪|ILS|NIS)\s*([\d,]+(?:\.\d{1,2})?)/i];
  for(const p of pats){m=p.exec(t);if(m&&num(m[1])>0){a=num(m[1]);break}}
  let mer='';
  m=/(?:בבית העסק|בבית עסק|בעסק|אצל|ב-|at)\s*:?\s*([^\d,.\n]{2,40}?)(?=\s*(?:בסך|על סך|בסכום|בתאריך|ב-?\d|ביום|ILS|NIS|₪|ש"ח|\d|[,.\n]|:\s|:$|$))/i.exec(t);
  if(m) mer=m[1].trim();
  if(!mer){m=/(?:ש"ח|₪|שח)\s*(?:ב|ב-)\s*([^\d,.\n]{2,40})/.exec(t);if(m)mer=m[1].trim()}
  mer=mer.replace(/^(?:ה)?כרטיס.*$/,'').replace(/\s+(?:בכרטיס|כרטיס).*$/,'').trim();
  return {a,mer};
}
let pending=[],pdLoading=false,pdRecent=[];const pdGone=new Set(); /* טופלו כאן: לא חוזרים גם אם טעינה ישנה עוד בדרך */
async function loadPending(){
  if(!sb||!authed||pdLoading) return;pdLoading=true;
  try{const {data,error}=await sb.from('pending_tx').select('*').eq('done',false).order('t',{ascending:false}).limit(30);
    if(!error){pending=(data||[]).filter(p=>!pdGone.has(p.id));
      /* הוצאות מהימים האחרונים לבדיקת כפילות, גם כשהן בחודש הקודם (למשל ב-1 לחודש) */
      if(pending.length){const t0=Math.min(...pending.map(p=>Number(p.t)))-3*864e5;const r=await sb.from('tx').select('a,t,type,del').eq('type','e').eq('del',false).gte('t',t0).limit(500);pdRecent=r.error?[]:(r.data||[]).map(x=>({a:Number(x.a),t:Number(x.t)}))}
      renderPending()}}
  finally{pdLoading=false}
}
function renderPending(){
  $('pdcard').hidden=!pending.length;
  $('pdlist').innerHTML=pending.map(p=>{
    const s=parseSms(p.raw),sug=s.mer?catGuessFor(s.mer):'';
    const d=new Date(Number(p.t)),dup=s.a&&[...pdRecent,...tx.filter(x=>!x.del&&x.type==='e')].some(x=>Math.abs(x.a-s.a)<0.005&&Math.abs(x.t-p.t)<2*864e5);
    const cats=[...new Set([sug,...topCats()].filter(Boolean))];
    return `<div class="pd" data-p="${esc(p.id)}"><div class="pt"><b>${s.a?money2(s.a):'סכום לא זוהה'}</b><span>${esc(s.mer||'בית עסק לא זוהה')}</span></div>
      <div class="raw">${esc(p.raw.slice(0,160))} · ${d.toLocaleDateString('he-IL')} ${pad(d.getHours())}:${pad(d.getMinutes())}${p.by_name?' · '+esc(p.by_name):''}</div>
      ${dup?'<div class="warn">ייתכן שכבר נרשם: יש הוצאה באותו סכום ביומיים האחרונים</div>':''}
      <div class="pc">${s.a?cats.slice(0,sug?7:6).map(c=>`<button type="button" data-pc="${esc(c)}"${c===sug?' class="sug"':''}>${esc(c)}</button>`).join('')+'<button type="button" data-pmore>עוד…</button>':'<button type="button" data-pedit>תיעוד ידני</button>'}<button type="button" data-pskip>התעלמות</button></div></div>`;
  }).join('');
}
/* הקטגוריות שהכי הרבה משתמשים בהן בשלושת החודשים האחרונים, ואחריהן השאר */
function topCats(){const since=Date.now()-90*864e5,n={};tx.forEach(x=>{if(!x.del&&x.type==='e'&&x.t>=since)n[x.c]=(n[x.c]||0)+1});return CATS.slice().sort((a,b)=>(n[b]||0)-(n[a]||0))}
function catGuessFor(mer){if(!catModel)loadCatModel();const g=guessCat(mer,'e');return g&&CATS.includes(g.c)?g.c:''}
$('pdlist').addEventListener('click',async e=>{
  const row=e.target.closest('.pd');if(!row) return;const p=pending.find(x=>x.id===row.dataset.p);if(!p) return;
  const b=e.target.closest('button');if(!b) return;const s=parseSms(p.raw);
  const done=async()=>{pdGone.add(p.id);pending=pending.filter(x=>x.id!==p.id);renderPending();const {error}=await sb.from('pending_tx').update({done:true}).eq('id',p.id);if(error){pdGone.delete(p.id);loadPending()}};
  if(b.hasAttribute('data-pskip')){await done();flash('הוסר מהרשימה');return}
  if(b.hasAttribute('data-pmore')||b.hasAttribute('data-pedit')){
    if(s.a)$('amt').value=String(s.a);$('note').value=s.mer||'';syncEntry();await done();
    $('amt').closest('section').scrollIntoView({behavior:'smooth',block:'start'});flash('הסכום הועבר לתיעוד. בחרו קטגוריה');return;
  }
  const c=b.dataset.pc;if(!c||!s.a) return;
  if(!user){flash('בחרו קודם מי מתעד');return}
  const o={type:'e',a:s.a,c,t:Number(p.t),note:s.mer||null};
  if(await addTx(SPLIT_CATS.includes(c)?{parts:splitParts(o).parts}:o)){if(s.mer)saveRule(s.mer,c);await done();flash(`נרשם: ${money(s.a)} ב${c}`,true)}
});
if(sb) sb.channel('pending').on('postgres_changes',{event:'*',schema:'public',table:'pending_tx'},()=>loadPending()).subscribe();

/* ---------- מפתחות לקיצורים באייפון ---------- */
async function loadKeys(){
  const {data,error}=await sb.from('shortcut_keys').select('id,name,created_at,last_used').order('created_at');
  if(error){$('scklist').innerHTML='';return}
  $('scklist').innerHTML=(data||[]).map(k=>`<div class="li"><div><b>${esc(k.name)}</b><br><small>נוצר ${new Date(k.created_at).toLocaleDateString('he-IL')}${k.last_used?' · שימוש אחרון '+new Date(k.last_used).toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'}):' · עוד לא בשימוש'}</small></div><button class="lb" data-kdel="${esc(k.id)}">ביטול</button></div>`).join('');
  scGuide();
}
let scLastKey='';
function scGuide(k){
  if(k) scLastKey=k;
  const url=SUPABASE_URL+'/rest/v1/rpc/',key=scLastKey||'<המפתח שלך>';
  const hdr=`<li>בפעולה <b>קבלת תוכן של URL</b> (Get Contents of URL): שיטה <code>POST</code>, ובכותרות (Headers) מוסיפים <code>apikey</code> עם הערך <code>${esc(SUPABASE_KEY)}</code> ו-<code>Content-Type</code> עם <code>application/json</code>. גוף הבקשה (Request Body): JSON.</li>`;
  $('scguide').innerHTML=`<h4>1. קליטת SMS מחברת האשראי</h4><ol>
    <li>בקיצורים: <b>אוטומציה</b> ← <b>+</b> ← <b>הודעה</b>. בשדה "שולח" בוחרים את חברת האשראי (או "ההודעה מכילה" עם מילה כמו <code>עסקה</code>). בוחרים <b>הפעלה מיידית</b>.</li>
    <li>פעולה: <b>קבלת תוכן של URL</b> עם הכתובת <code>${esc(url)}sc_capture</code>.</li>${hdr}
    <li>בגוף: שדה <code>key</code> עם <code>${esc(key)}</code>, ושדה <code>sms</code> שמקבל את המשתנה <b>הודעה</b> (Shortcut Input ← Content).</li>
    <li>פעולה נוספת: <b>הצגת התראה</b> עם הטקסט "נקלט תשלום, פתחו את האפליקציה לבחור קטגוריה".</li></ol>
    <h4>2. תזכורת בערב</h4><ol>
    <li>אוטומציה ← <b>שעה ביום</b> ← 21:00, כל יום, הפעלה מיידית.</li>
    <li><b>קבלת תוכן של URL</b> עם <code>${esc(url)}sc_today</code>, אותן כותרות, ובגוף שדה <code>key</code>.</li>
    <li><b>אם</b> התוצאה <b>שווה ל-</b> 0 ← <b>הצגת התראה</b>: "שילמתם היום משהו? זה הזמן לתעד".</li></ol>
    <h4>3. רישום מהיר מ-Siri או מווידג'ט</h4><ol>
    <li>קיצור חדש בשם "רשום הוצאה". <b>קבלת תוכן של URL</b> עם <code>${esc(url)}sc_cats</code> ובגוף <code>key</code>: מתקבלת רשימת הקטגוריות.</li>
    <li><b>בחירה מרשימה</b> מתוצאת הפעולה הקודמת, ואחריה <b>בקשת קלט</b> מסוג מספר: "כמה?".</li>
    <li><b>קבלת תוכן של URL</b> עם <code>${esc(url)}sc_add</code>, ובגוף: <code>key</code>, <code>a</code> (המספר), <code>c</code> (הקטגוריה שנבחרה). לא חובה: <code>note</code>.</li>
    <li><b>הצגת התוצאה</b>. כדי להפעיל: "היי Siri, רשום הוצאה", או מוסיפים את הקיצור כווידג'ט למסך הבית או למסך הנעילה.</li></ol>`;
}
$('sckadd').onclick=async()=>{
  const {data,error}=await sb.rpc('sc_new_key',{kname:$('sckname').value.trim()});
  if(error){flash(/too many/.test(error.message)?'אפשר עד 5 מפתחות. בטלו אחד קודם':'לא ניתן ליצור מפתח');return}
  $('sckval').textContent=data;$('sckshow').hidden=false;$('sckname').value='';scGuide(data);loadKeys();
  $('scguide').closest('details').open=true;
};
$('sckcopy').onclick=async()=>{try{await navigator.clipboard.writeText($('sckval').textContent);flash('המפתח הועתק')}catch(e){flash('סמנו את המפתח והעתיקו ידנית')}};
$('scklist').addEventListener('click',async e=>{
  const b=e.target.closest('[data-kdel]');if(!b) return;
  if(!confirmTwice(b,'לבטל?')) return;
  const {error}=await sb.from('shortcut_keys').delete().eq('id',b.dataset.kdel);
  flash(error?'לא ניתן לבטל':'המפתח בוטל. קיצורים שמשתמשים בו יפסיקו לעבוד');$('sckshow').hidden=true;scLastKey='';loadKeys();
});

/* ---------- זיהוי קטגוריה שלומד מכל מה שכבר נרשם ----------
   כל הוצאה עם בית עסק מלמדת: "שופרסל דיל רחובות" במזון מלמד שגם "שופרסל דיל נס ציונה" ו"שופרסל אונליין" כנראה מזון.
   השם מנורמל (בלי מספרים, עיר, בע"מ ותוספות של חברת האשראי), ואז כל מילה בו מצביעה על הקטגוריות שהופיעה בהן.
   מילה שמופיעה בהרבה קטגוריות שונות שווה מעט. בחירה מפורשת שלכם (כלל של בית עסק) שווה פי 3 */
const MERCH_CITIES=['תל אביב','תל-אביב','ת"א','ירושלים','חיפה','ראשון לציון','ראשל"צ','נס ציונה','רחובות','פתח תקווה','פ"ת','הרצליה','רמת גן','גבעתיים','חולון','בת ים','אשדוד','אשקלון','באר שבע','ב"ש','נתניה','כפר סבא','רעננה','רמת השרון','הוד השרון','מודיעין','יבנה','גדרה','לוד','רמלה','ראש העין','קרית','קריית','אילת','טבריה','עפולה','נהריה','כרמיאל','אור יהודה','יהוד','גבעת שמואל','בני ברק','רמת ישי','זכרון','חדרה','קיסריה','מזכרת בתיה','גן יבנה','קרית עקרון','באר יעקב','שוהם','אלעד','בית שמש','מעלה אדומים'];
const MERCH_NOISE=new Set(['בעמ','בע','מ','ltd','inc','co','com','il','www','סניף','אונליין','online','ישראל','israel','קניון','מרכז','מסוף','קופה','תחנה','שלי','the','store','shop','חנות','סופר','בית','העסק','הוראת','קבע','תשלום','מתוך','חיוב','עסקה','רגילה','קרדיט','זיכוי']);
function merchKey(s){
  let t=String(s||'').split(/\s·\s/)[0].toLowerCase();
  t=t.replace(/paypal\s*\*|pp\s*\*|sq\s*\*|paybox\s*\*?|\*/g,' ');
  MERCH_CITIES.forEach(c=>{t=t.split(c.toLowerCase()).join(' ')});
  t=t.replace(/[\d"'״׳.,\-_/\\#()|:+&!?%₪]/g,' ');
  return t.split(/\s+/).map(w=>w.replace(/[ךםןףץ]$/,c=>({'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'})[c])).filter(w=>w.length>=2&&!MERCH_NOISE.has(w)).slice(0,6);
}
let catModel=null,catModelAt=0,catModelLoading=null;
function catModelAdd(m,text,c,w){
  const ks=merchKey(text);if(!ks.length||!c) return;
  const fk=ks.join(' ');(m.full[fk]=m.full[fk]||{})[c]=(m.full[fk][c]||0)+w;
  new Set(ks).forEach(k=>{const d=m.tok[k]||(m.tok[k]={});d[c]=(d[c]||0)+w;m.tot[k]=(m.tot[k]||0)+w;if(!m.ex[k+'|'+c])m.ex[k+'|'+c]=String(text).split(/\s·\s/)[0].slice(0,40)});
}
async function loadCatModel(force){
  if(!sb||!authed) return catModel;
  if(!force&&catModel&&Date.now()-catModelAt<6e5) return catModel;
  if(catModelLoading) return catModelLoading;
  catModelLoading=(async()=>{
    const {data,error}=await sb.from('tx').select('note,c,type').eq('del',false).not('note','is',null).order('t',{ascending:false}).limit(6000);
    const m={full:{},tok:{},tot:{},ex:{}};
    if(!error) (data||[]).forEach(r=>catModelAdd(m,r.note,r.c,1));
    Object.entries(rules).forEach(([k,c])=>catModelAdd(m,k,c,3));
    catModel=m;catModelAt=Date.now();catModelLoading=null;return m;
  })();
  return catModelLoading;
}
/* מחזיר {c, why} או null. type: 'e' להוצאה, 'i' להכנסה */
function guessCat(text,type){
  const ok=type==='i'?c=>ICATS.includes(c)||c===P_IN:c=>CATS.includes(c)||c===P_OUT;
  const k0=nm(text);if(rules[k0]&&ok(rules[k0])) return {c:rules[k0],why:'כמו שבחרתם בעבר לבית העסק הזה'};
  const m=catModel;
  if(m){
    const ks=merchKey(text),fk=ks.join(' ');
    const fd=m.full[fk];
    if(fd){const best=Object.entries(fd).filter(([c])=>ok(c)).sort((a,b)=>b[1]-a[1])[0];if(best){const n=Math.round(best[1]);return {c:best[0],why:n>1?`לפי ${n} פעמים שבית העסק הזה נרשם כך`:'לפי הפעם הקודמת שבית העסק הזה נרשם'}}}
    const sc={},ex={};
    ks.forEach(k=>{const d=m.tok[k];if(!d) return;const tot=m.tot[k];Object.entries(d).forEach(([c,n])=>{if(!ok(c)) return;const s=(n/tot)*Math.log(1+tot)*(k.length>=4?1.2:1);sc[c]=(sc[c]||0)+s;if(!ex[c]||s>ex[c].s)ex[c]={s,t:m.ex[k+'|'+c]}})});
    const arr=Object.entries(sc).sort((a,b)=>b[1]-a[1]);
    if(arr.length){const sum=arr.reduce((s,x)=>s+x[1],0),[c,s]=arr[0];if(s>=0.65&&s/sum>=0.6) return {c,why:ex[c]&&ex[c].t?`דומה ל"${ex[c].t}" שנרשם ב${c}`:'דומה לבתי עסק שכבר רשמתם'}}
  }
  if(type!=='i'){const g=catGuess(text);if(g&&CATS.includes(g.c)) return {c:g.c,why:g.src==='learned'?`לפי "${g.hit}" שכבר רשמתם`:`לפי "${g.hit}"`}}
  return null;
}
/* שם של אדם מהרשימה שלכם בתוך תיאור התנועה ("העברה בביט ליוסי") */
function personIn(text){
  const t=' '+nm(text)+' ',names=[...new Set(pplTx.map(x=>(x.person||'').trim()).filter(n=>n.length>=2))];
  return names.sort((a,b)=>b.length-a.length).find(n=>{const q=nm(n);return t.includes(' '+q+' ')||t.includes(' ל'+q+' ')||t.includes(' מ'+q+' ')||t.includes(q)&&q.length>=4})||'';
}
const methodOf=s=>/ביט|\bbit\b/i.test(s)?'ביט':/פייבוקס|paybox/i.test(s)?'פייבוקס':/העברה|העב'|זיכוי מ/.test(s)?'העברה בנקאית':null;

/* ---------- ייבוא פירוט אשראי או בנק: מוצא הוצאות שלא נרשמו ---------- */
/* קריאת הקובץ ב-Worker מבודד (lib/sheet-reader.js), עם הגבלת זמן */
function readSheetFile(file){
  return new Promise(async(res,rej)=>{
    if(!file||file.size>15e6){rej(new Error('size'));return}
    const buf=await file.arrayBuffer();let msg;
    if(/\.csv$/i.test(file.name)||file.type==='text/csv'){
      let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch(e){text=new TextDecoder('windows-1255').decode(buf)}
      msg={text:text.replace(/^﻿/,'')};
    }else msg={buf};
    let w;try{w=new Worker('lib/sheet-reader.js')}catch(e){rej(e);return}
    const to=setTimeout(()=>{w.terminate();rej(new Error('timeout'))},20000);
    w.onmessage=e=>{clearTimeout(to);w.terminate();const d=e.data||{};if(d.ok&&Array.isArray(d.sheets))res(d.sheets);else rej(new Error('parse'))};
    w.onerror=()=>{clearTimeout(to);w.terminate();rej(new Error('worker'))};
    w.postMessage(msg,msg.buf?[msg.buf]:[]);
  });
}
const stDate=v=>{
  let y,m,d;
  if(typeof v==='number'){if(v<20000||v>80000) return null;const t=new Date(Math.round((v-25569)*864e5));y=t.getUTCFullYear();m=t.getUTCMonth()+1;d=t.getUTCDate()}
  else{
    const s=String(v).trim();let x=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})(?:\s|$)/.exec(s);
    if(x){d=+x[1];m=+x[2];y=+x[3]<100?2000+ +x[3]:+x[3]}
    else if((x=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))){y=+x[1];m=+x[2];d=+x[3]}
    else return null;
  }
  const t=new Date(y,m-1,d,12);
  return t.getMonth()===m-1&&y>2000&&t.getTime()<Date.now()+40*864e5?t.getTime():null;
};
const stAmt=v=>{
  if(typeof v==='number') return isFinite(v)?v:null;
  let s=String(v).replace(/[‎‏‪-‮]/g,'').replace(/₪|ש"?ח|NIS|ILS/gi,'').replace(/,/g,'').trim();
  if(!s) return null;
  let neg=false;
  if(/^\(.*\)$/.test(s)){neg=true;s=s.slice(1,-1)}
  if(/-$/.test(s)){neg=true;s=s.slice(0,-1)}
  if(/^-/.test(s)){neg=!neg;s=s.slice(1)}
  if(!/^\d+(\.\d+)?$/.test(s.trim())) return null;
  const n=parseFloat(s);return neg?-n:n;
};
const CARDPAY=/ישראכרט|isracard|כאל|cal\b|לאומי קארד|מקס איט|max it|^מקס|אמריקן אקספרס|amex|דיינרס|diners|כרטיסי אשראי|חיוב כרטיס/i;
/* מאתר בכל גיליון את שורות הכותרת (תאריך, בית עסק, סכום) וקורא את התנועות שמתחתן.
   פירוט של כרטיס: סכום חיובי הוא הוצאה. פירוט של בנק: עמודת חובה/זכות, או סכום עם סימן */
function stParse(sheets,manual){
  const out=[];let found=false;
  sheets.forEach((rows,si)=>{
    let map=manual&&manual.s===si?manual:null;
    rows.forEach((row,ri)=>{
      const cells=row.map(v=>typeof v==='string'?v.replace(/\s+/g,' ').trim():v);
      if(!manual){
        const txt=cells.map(v=>typeof v==='string'?v:'');
        const di=txt.map((s,i)=>/תאריך|^date/i.test(s)&&s.length<30?i:-1).filter(i=>i>=0);
        const ni=txt.findIndex(s=>/שם\s*בית\s*ה?עסק|בית\s*ה?עסק|תיאור|תאור|פרטים|^הפעולה|שם העסק|description|merchant/i.test(s)&&s.length<30);
        const ci=txt.findIndex(s=>/סכום\s*ה?חיוב|חיוב\s*בש|סכום\s*לחיוב|סכום\s*בש/.test(s)&&s.length<30);
        const ai=ci>=0?ci:txt.findIndex(s=>/^סכום|amount/i.test(s)&&!/מקורי|עסקה\s*במט/.test(s)&&s.length<30);
        const dbi=txt.findIndex(s=>/^ב?חובה/.test(s)&&s.length<12),cri=txt.findIndex(s=>/^ב?זכות/.test(s)&&s.length<12);
        if(di.length&&ni>=0&&(ai>=0||dbi>=0)){
          const dpick=di.find(i=>/עסק|רכיש|פעולה/.test(txt[i]))??di.find(i=>!/ערך|חיוב/.test(txt[i]))??di[0];
          map={s:si,d:dpick,n:ni,a:ai,db:dbi,cr:cri,bank:dbi>=0||txt.some(s=>/יתרה/.test(s))};found=true;return;
        }
      }else if(ri<=manual.r) return;
      if(!map) return;
      const t=stDate(cells[map.d]);if(!t) return;
      const name=String(cells[map.n]||'').trim();
      if(!name||/סה"?כ|^total/i.test(name)) return;
      let a=null,type='e';
      if(map.db>=0){const db=stAmt(cells[map.db]),cr=map.cr>=0?stAmt(cells[map.cr]):null;if(db&&Math.abs(db)>0){a=Math.abs(db)}else if(cr&&Math.abs(cr)>0){a=Math.abs(cr);type='i'}}
      else{const v=stAmt(cells[map.a]);if(v==null||v===0) return;if(map.bank){a=Math.abs(v);type=v<0?'e':'i'}else{a=Math.abs(v);type=v<0?'r':'e'}}
      if(!(a>0)||a>1e6) return;
      out.push({t,name:name.slice(0,80),a:Math.round(a*100)/100,type,card:type==='e'&&map.bank&&CARDPAY.test(name)});
    });
  });
  return {rows:out,found:found||!!manual};
}
/* התאמה לתנועות שכבר נרשמו: אותו סוג, סכום כמעט זהה, עד 4 ימים הפרש. חשבון שחולק לשני חודשים נספר בסכום המלא */
function stMatch(rows,recorded){
  const cands=[],grp={};
  recorded.forEach(x=>{if(x.grp){(grp[x.grp]=grp[x.grp]||[]).push(x)}else cands.push({id:x.id,type:x.type,a:x.a,t:x.t,c:x.c,note:x.note})});
  Object.values(grp).forEach(g=>cands.push({id:g[0].id,type:g[0].type,a:Math.round(g.reduce((s,x)=>s+x.a,0)*100)/100,t:Math.max(...g.map(x=>x.t)),c:g[0].c,note:g[0].note}));
  const pairs=[];
  rows.forEach((r,i)=>{if(r.type==='r') return;cands.forEach((c,j)=>{
    if(c.type!==r.type) return;
    const da=Math.abs(c.a-r.a),dd=Math.abs(c.t-r.t)/864e5;
    if(da<=Math.max(1,r.a*0.01)&&dd<=4.5) pairs.push({i,j,s:dd+da*2});
  })});
  pairs.sort((x,y)=>x.s-y.s);
  const ui=new Set(),uj=new Set(),m={};
  pairs.forEach(p=>{if(ui.has(p.i)||uj.has(p.j)) return;ui.add(p.i);uj.add(p.j);m[p.i]=cands[p.j]});
  return m;
}
let im=null;
$('impick').onclick=()=>$('imf').click();
$('imf').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f) return;
  $('imres').hidden=true;$('immap').hidden=true;$('imst').textContent='קורא את הקובץ...';
  let sheets;
  try{sheets=await readSheetFile(f)}catch(err){$('imst').textContent=err.message==='size'?'הקובץ גדול מדי.':'לא הצלחתי לקרוא את הקובץ. בדקו שזה קובץ Excel או CSV של פירוט.';return}
  im={sheets,name:f.name};
  const p=stParse(sheets);
  if(!p.found||!p.rows.length){imManual();return}
  await imRun(p.rows);
});
/* בחירת עמודות ידנית: מהשורה הראשונה שנראית כמו כותרת */
function imManual(){
  let s=0,r=-1;
  for(let si=0;si<im.sheets.length&&r<0;si++)for(let ri=0;ri<Math.min(40,im.sheets[si].length);ri++){if(im.sheets[si][ri].filter(v=>typeof v==='string'&&/[א-תA-Za-z]/.test(v)).length>=3){s=si;r=ri;break}}
  if(r<0){$('imst').textContent='לא מצאתי בקובץ טבלה של תנועות.';return}
  const hdr=im.sheets[s][r],opts=hdr.map((v,i)=>`<option value="${i}">${esc(String(v||'עמודה '+(i+1)).slice(0,30))}</option>`).join('');
  ['imcd','imcn','imca'].forEach(id=>$(id).innerHTML=opts);
  im.hdr={s,r};$('imst').textContent='';$('immap').hidden=false;
}
$('imgo').onclick=async()=>{
  if(!im||!im.hdr) return;
  const man={s:im.hdr.s,r:im.hdr.r,d:+$('imcd').value,n:+$('imcn').value,a:+$('imca').value,db:-1,cr:-1,bank:false};
  const p=stParse(im.sheets,man);
  if(!p.rows.length){$('imst').textContent='לא מצאתי תנועות לפי העמודות שנבחרו. נסו בחירה אחרת.';return}
  $('immap').hidden=true;await imRun(p.rows);
};
async function imRun(rows){
  const t0=Math.min(...rows.map(r=>r.t))-6*864e5,t1=Math.max(...rows.map(r=>r.t))+6*864e5;
  $('imst').textContent='משווה לתנועות שכבר רשומות...';
  const [q]=await Promise.all([sb.from('tx').select('id,type,a,c,t,grp,note').eq('del',false).gte('t',t0).lt('t',t1).limit(5000),loadCatModel()]);
  const {data,error}=q;
  if(error){$('imst').textContent='אין גישה לנתונים. בדקו חיבור לאינטרנט.';return}
  let all=data||[];
  /* חשבון שחולק לשני חודשים: החצי השני יכול להיות מחוץ לטווח התאריכים של הקובץ */
  const grps=[...new Set(all.filter(x=>x.grp).map(x=>x.grp))];
  if(grps.length){const g=await sb.from('tx').select('id,type,a,c,t,grp,note').eq('del',false).in('grp',grps.slice(0,200));if(!g.error){const ids=new Set(all.map(x=>x.id));(g.data||[]).forEach(x=>{if(!ids.has(x.id))all.push(x)})}}
  const rec=all.map(x=>({...x,a:Number(x.a),t:Number(x.t)}));
  const m=stMatch(rows,rec);
  im.rows=rows.map((r,i)=>{
    const o={...r,i,match:m[i]||null,c:'',why:'',person:'',pa:'',rc:'',user:false,key:merchKey(r.name).join(' ')};
    imGuess(o);o.on=!o.match&&o.type==='e'&&!o.card;
    return o;
  });
  imRender();
}
/* הצעה לשורה: קודם אדם מהרשימה שלכם (העברה בביט), ואז מה שנלמד מההיסטוריה */
function imGuess(r){
  if(r.user||r.type==='r') return;
  const p=r.card?'':personIn(r.name);
  if(p){r.c=r.type==='i'?P_IN:P_OUT;r.person=p;r.why=r.type==='i'?`נראה כמו החזר מ${p}`:`נראה כמו תשלום עבור ${p}`;return}
  const g=guessCat(r.name,r.type==='i'?'i':'e');
  r.c=g?g.c:'';r.why=g?g.why:'';
}
function imRender(){
  const miss=im.rows.filter(r=>!r.match),ok=im.rows.filter(r=>r.match);
  const d=t=>new Date(t).toLocaleDateString('he-IL',{day:'numeric',month:'numeric'});
  $('imst').textContent=`בקובץ ${im.rows.length} תנועות. ${ok.length} כבר רשומות, ${miss.length} לא נרשמו.`;
  $('imcnt').textContent=miss.length?'':'הכול רשום';
  $('imlist').innerHTML=miss.map(r=>{
    const inc=r.type==='i',cats=inc?ICATS:CATS,ppl=r.c===P_OUT||r.c===P_IN;
    const note=r.card?'חיוב חודשי של כרטיס אשראי. ההוצאות עצמן מופיעות בפירוט של הכרטיס, ולכן לא מסומן':r.type==='r'?'זיכוי או החזר מבית העסק. לא מסומן':'';
    const why=note||(r.c&&r.why?(r.user?'':'💡 ')+r.why:ppl&&!inc?'רק חלק מהקנייה עבורו? כתבו בשדה השני כמה, והיתרה תיכנס לקטגוריה שתבחרו':inc?'הכנסה':'');
    const opts=`<option value="">בחרו קטגוריה</option>${cats.map(c=>`<option${c===r.c?' selected':''}>${esc(c)}</option>`).join('')}<option value="${inc?P_IN:P_OUT}"${ppl?' selected':''}>${inc?'החזר ממישהו (חוב שחזר)':'קנייה עבור מישהו (יחזיר לנו)'}</option>`;
    const pp=ppl?`<div class="imp"><input class="txt" data-k="person" list="pnames" maxlength="40" autocomplete="off" placeholder="${inc?'ממי':'עבור מי'}" aria-label="${inc?'ממי':'עבור מי'}" value="${esc(r.person)}">
      ${inc?'':`<input class="txt" data-k="pa" inputmode="decimal" autocomplete="off" placeholder="הכול (${money2(r.a)})" aria-label="כמה מזה עבורו" value="${esc(r.pa)}">`}</div>
      ${!inc&&r.pa&&parseFloat(r.pa)>0&&parseFloat(r.pa)<r.a?`<select class="txt" data-k="rc" aria-label="קטגוריה ליתרה"><option value="">היתרה (${money2(Math.round((r.a-parseFloat(r.pa))*100)/100)}) בקטגוריה...</option>${CATS.map(c=>`<option${c===r.rc?' selected':''}>${esc(c)}</option>`).join('')}</select>`:''}`:'';
    return `<div class="imr${r.need?' need':''}" data-i="${r.i}"><input type="checkbox" aria-label="לסמן ${esc(r.name)}"${r.on?' checked':''}${r.type==='r'?' disabled':''}>
      <div><b>${esc(r.name)}</b><div class="d">${d(r.t)}</div></div><span class="am">${inc||r.type==='r'?'+':''}${money2(r.a)}</span>
      ${r.type==='r'?'':`<select class="txt" data-k="c" aria-label="קטגוריה ל${esc(r.name)}">${opts}</select>`}
      ${pp}${why?`<div class="why">${esc(why)}</div>`:''}</div>`;
  }).join('')||'<p class="hint">כל התנועות בקובץ כבר רשומות באפליקציה.</p>';
  $('imokn').textContent=ok.length;
  $('imok').innerHTML=ok.map(r=>`<div class="li"><div><b>${esc(r.name)}</b><br><small>${d(r.t)} · נרשם כ${esc(r.match.c)}${r.match.note?' ('+esc(r.match.note)+')':''}</small></div><span>${money2(r.a)}</span></div>`).join('');
  $('imres').hidden=false;imCount();
}
function imCount(){const n=im?im.rows.filter(r=>!r.match&&r.on).length:0;$('imadd').textContent=n?`הוספת ${n} המסומנות`:'סמנו תנועות להוספה';$('imadd').disabled=!n}
$('imlist').addEventListener('change',e=>{
  const row=e.target.closest('.imr');if(!row||!im) return;const r=im.rows[+row.dataset.i];
  if(e.target.type==='checkbox'){r.on=e.target.checked;imCount();return}
  const k=e.target.dataset.k;
  if(k==='person'||k==='pa'||k==='rc'){r.need=false;row.classList.remove('need')}
  if(k==='person'){r.person=e.target.value.trim();return}
  if(k==='pa'){r.pa=e.target.value.trim();imRender();return}
  if(k==='rc'){r.rc=e.target.value;return}
  if(k!=='c') return;
  r.c=e.target.value;r.user=true;r.need=false;r.why='';if(r.c){r.on=true}
  if(r.c!==P_OUT&&r.c!==P_IN){r.person='';r.pa='';r.rc=''}
  /* לומדים מיד: שורות אחרות מאותו בית עסק מקבלות את אותה קטגוריה, וההצעות לשאר מתעדכנות */
  let same=0;
  if(r.c&&r.c!==P_OUT&&r.c!==P_IN&&r.key){
    if(catModel) catModelAdd(catModel,r.name,r.c,2);
    im.rows.forEach(o=>{if(o!==r&&!o.match&&!o.user&&o.type===r.type){if(o.key===r.key){o.c=r.c;o.why=`כמו "${r.name}" שבחרתם עכשיו`;o.on=true;same++}else if(!o.c) imGuess(o)}});
  }
  imRender();
  if(same) flash(same===1?'עוד שורה מאותו בית עסק קיבלה את אותה קטגוריה':`עוד ${same} שורות מאותו בית עסק קיבלו את אותה קטגוריה`);
});
$('imadd').onclick=async()=>{
  if(!im) return;if(!user){flash('בחרו קודם מי מתעד');return}
  const sel=im.rows.filter(r=>!r.match&&r.on);
  const bad=sel.filter(r=>{
    if(!r.c) return true;
    if(r.c===P_OUT||r.c===P_IN){if(!r.person) return true;const pa=parseFloat(r.pa);if(r.c===P_OUT&&r.pa&&(!(pa>0)||pa>r.a)) return true;if(r.c===P_OUT&&pa>0&&pa<r.a&&!r.rc) return true}
    return false;
  });
  if(bad.length){bad.forEach(r=>{r.need=true});imRender();flash(bad.length===1?'השלימו את השורה המסומנת באדום (קטגוריה, או שם וסכום)':`השלימו ${bad.length} שורות המסומנות באדום`);return}
  const parts=[];
  sel.forEach(r=>{
    if(r.c===P_OUT){
      const pa=r.pa?Math.round(parseFloat(r.pa)*100)/100:r.a;
      parts.push({type:'e',a:pa,c:P_OUT,t:r.t,note:r.name,person:r.person.slice(0,40)});
      if(pa<r.a){const o={type:'e',a:Math.round((r.a-pa)*100)/100,c:r.rc,t:r.t,note:r.name};if(SPLIT_CATS.includes(r.rc))parts.push(...splitParts(o).parts);else parts.push(o)}
      return;
    }
    if(r.c===P_IN){parts.push({type:'i',a:r.a,c:P_IN,t:r.t,note:r.name,person:r.person.slice(0,40),method:methodOf(r.name)});return}
    const o={type:r.type,a:r.a,c:r.c,t:r.t,note:r.name};
    if(r.type==='e'&&SPLIT_CATS.includes(r.c))parts.push(...splitParts(o).parts);else parts.push(o);
  });
  $('imadd').disabled=true;
  try{
    if(!(await addTx({parts,by:IMPORT_BY}))) return;
    /* כלל לכל בית עסק שבחרתם לו קטגוריה, כדי שבפעם הבאה הוא יזוהה לבד */
    const seen=new Set();for(const r of sel){const k=nm(r.name);if(r.type==='e'&&r.c!==P_OUT&&CATS.includes(r.c)&&k&&!seen.has(k)&&rules[k]!==r.c){seen.add(k);await saveRule(r.name,r.c)}}
    const np=sel.filter(r=>r.c===P_OUT||r.c===P_IN).length;
    flash(`נוספו ${sel.length} תנועות מהפירוט`+(np?`, מתוכן ${np} בחובות של אנשים`:''),true);
    await imRun(im.rows.map(({t,name,a,type,card})=>({t,name,a,type,card})));
    location.hash='import';
  }finally{imCount()}
};

/* ---------- תיק מסמכים: תרומות לזיכוי ממס ותעודות אחריות ---------- */
const DON_MIN={2026:207}; /* הסכום השנתי המינימלי לזיכוי לפי סעיף 46 (מתעדכן כל שנה) */
let docs=[],dcKind='donation',dcYear=new Date().getFullYear(),dcBlob=null;
var docSoon=[],docSoonAt=0; /* var: נקרא מ-renderRem גם לפני שהקטע הזה רץ */
const dTxt=s=>{const [y,m,d]=String(s).split('-').map(Number);return `${d}/${m}/${y}`};
const daysTo=s=>{const [y,m,d]=String(s).split('-').map(Number);const n=new Date();return Math.round((new Date(y,m-1,d)-new Date(n.getFullYear(),n.getMonth(),n.getDate()))/864e5)};
async function loadDocs(){
  const {data,error}=await sb.from('docs').select('*').eq('del',false).order('d',{ascending:false}).limit(1000);
  if(error){$('dclist').innerHTML='<p class="hint">אין גישה לתיק. בדקו חיבור לאינטרנט.</p>';return}
  docs=(data||[]).map(x=>({...x,amount:x.amount==null?null:Number(x.amount)}));renderDocs();
}
function renderDocs(){
  document.querySelectorAll('#dctabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===dcKind)));
  const L={donation:['תרומה חדשה','למי תרמתם','תאריך התרומה'],warranty:['מוצר חדש באחריות','שם המוצר','תאריך הקנייה'],other:['מסמך חדש','שם המסמך','תאריך']}[dcKind];
  $('dcfh').textContent=L[0];$('dctl').textContent=L[1];$('dcdl').textContent=L[2];$('dcuw').hidden=dcKind!=='warranty';
  if(!$('dcd').value) $('dcd').value=todayStr();
  let list=docs.filter(x=>x.kind===dcKind);
  if(dcKind==='donation'){
    const years=[...new Set([new Date().getFullYear(),...docs.filter(x=>x.kind==='donation').map(x=>+x.d.slice(0,4))])].sort((a,b)=>b-a);
    list=list.filter(x=>+x.d.slice(0,4)===dcYear);
    const tot=Math.round(list.reduce((s,x)=>s+(x.amount||0),0)*100)/100,min=DON_MIN[dcYear];
    $('dcsum').innerHTML=`<div class="lh"><h2 style="margin:0">תרומות ב-</h2><select class="txt" id="dcy" aria-label="שנה">${years.map(y=>`<option${y===dcYear?' selected':''}>${y}</option>`).join('')}</select></div>
      <b class="big">${money2(tot)}</b><small class="hint">${list.length} קבלות</small>
      <p class="hint">זיכוי משוער: <b>${money2(Math.round(tot*35)/100)}</b> (35% מהסכום, לפי סעיף 46)${min?(tot>min?'':`. הזיכוי ניתן רק כשסך התרומות בשנה עולה על ${money2(min)}`):''}.
      מ-2026 הזיכוי ניתן רק על תרומות שהעמותה דיווחה במערכת "תרומות ישראל" של רשות המסים, ושכירים יכולים לקבל אותו בתלוש דרך המעסיק. כדאי לבדוק שם שכל התרומות מופיעות.</p>
      ${list.length?'<button class="lb" type="button" id="dcxl">הורדת רשימת השנה לאקסל</button>':''}`;
  }else if(dcKind==='warranty'){
    const act=list.filter(x=>x.until&&daysTo(x.until)>=0),soon=act.filter(x=>daysTo(x.until)<=30);
    $('dcsum').innerHTML=`<p class="hint" style="margin:0">${act.length===1?'מוצר אחד':act.length+' מוצרים'} באחריות${soon.length?(act.length===1?', והיא נגמרת בחודש הקרוב':`, ${soon.length===1?'אחד':soon.length} מהם נגמרים בחודש הקרוב`):''}. חודש לפני שהאחריות נגמרת תופיע תזכורת במסך הבית.</p>`;
    list.sort((a,b)=>(a.until||'9999').localeCompare(b.until||'9999'));
  }else $('dcsum').innerHTML='<p class="hint" style="margin:0">מסמכים שכדאי לשמור: חוזים, אישורי תשלום, קבלות על קניות גדולות.</p>';
  $('dclist').innerHTML=list.length?`<section class="card">${list.map(x=>{
    let st='';if(x.kind==='warranty'&&x.until){const n=daysTo(x.until);st=n<0?`<small class="warn">האחריות נגמרה ב-${dTxt(x.until)}</small>`:`<small${n<=30?' class="warn"':''}>באחריות עד ${dTxt(x.until)}${n<=30?` (עוד ${n} ימים)`:''}</small>`}
    return `<div class="dci" data-id="${esc(x.id)}"><div class="m"><b>${esc(x.title)}</b><small>${dTxt(x.d)}${x.amount!=null?' · '+money2(x.amount):''}${x.note?' · '+esc(x.note):''}</small>${st?'<br>'+st:''}</div>
      <div class="x">${x.path?'<button class="lb" type="button" data-img>תמונה</button>':''}<button class="lb" type="button" data-del>מחיקה</button></div></div>`;
  }).join('')}</section>`:'<p class="hint" style="text-align:center">עוד אין כאן מסמכים.</p>';
}
$('dctabs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b) return;dcKind=b.dataset.k;renderDocs()});
$('dcsum').addEventListener('change',e=>{if(e.target.id==='dcy'){dcYear=+e.target.value;renderDocs()}});
$('dcsum').addEventListener('click',e=>{
  if(e.target.id!=='dcxl'||!window.XLSX) return;
  const list=docs.filter(x=>x.kind==='donation'&&+x.d.slice(0,4)===dcYear);
  const rows=[['תאריך','למי','סכום','הערה'],...list.map(x=>[dTxt(x.d),x.title,x.amount||0,x.note||''])];
  const wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'תרומות');
  dlBlob(new Blob([XLSX.write(wb,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`donations-${dcYear}.xlsx`);
});
$('dclist').addEventListener('click',async e=>{
  const row=e.target.closest('.dci');if(!row) return;const x=docs.find(d=>d.id===row.dataset.id);if(!x) return;
  if(e.target.closest('[data-img]')){const {data}=await sb.storage.from('receipts').createSignedUrl(x.path,3600);if(data&&data.signedUrl)zvOpen(data.signedUrl);else flash('לא ניתן לפתוח את התמונה');return}
  const b=e.target.closest('[data-del]');if(!b||!confirmTwice(b,'למחוק?')) return;
  const {error}=await sb.from('docs').update({del:true}).eq('id',x.id);
  if(error){flash('לא ניתן למחוק');return}
  if(x.path&&!x.tx_id) sb.storage.from('receipts').remove([x.path]);
  flash('נמחק מהתיק');docSoonAt=0;loadDocs();
});
$('dcuw').addEventListener('click',e=>{const b=e.target.closest('[data-y]');if(!b) return;const base=$('dcd').value||todayStr(),[y,m,d]=base.split('-').map(Number);$('dcu').value=`${y+ +b.dataset.y}-${pad(m)}-${pad(d)}`});
/* תמונה למסמך: מוקטנת ל-1600 פיקסלים ונשמרת כ-JPEG */
async function dcPhoto(file){
  if(!file) return;
  try{
    const im2=await loadImg(file),k=Math.min(1,1600/Math.max(im2.naturalWidth,im2.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.round(im2.naturalWidth*k);c.height=Math.round(im2.naturalHeight*k);c.getContext('2d').drawImage(im2,0,0,c.width,c.height);
    dcBlob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.8));freeCv(c);
    $('dcphs').textContent=dcBlob?'התמונה מצורפת':'';
  }catch(e){flash('לא ניתן לפתוח את התמונה')}
}
$('dccam').onclick=()=>$('dcfc').click();$('dcgal').onclick=()=>$('dcff').click();
$('dcfc').addEventListener('change',e=>{dcPhoto(e.target.files[0]);e.target.value=''});
$('dcff').addEventListener('change',e=>{dcPhoto(e.target.files[0]);e.target.value=''});
async function docUpload(blob){
  const d=new Date(),path=`${d.getFullYear()}-${pad(d.getMonth()+1)}/${uuid()}.jpg`;
  const {error}=await sb.storage.from('receipts').upload(path,blob,{contentType:'image/jpeg',upsert:false});
  if(error) throw error;return path;
}
$('dcsave').onclick=async()=>{
  const title=$('dct').value.trim(),a=$('dca').value.trim(),d=$('dcd').value,u=$('dcu').value;
  if(!title){flash(dcKind==='donation'?'כתבו למי תרמתם':'כתבו שם');return}
  if(!d){flash('בחרו תאריך');return}
  if(a&&!(parseFloat(a)>=0)){flash('הסכום לא תקין');return}
  if(dcKind==='warranty'&&!u){flash('בחרו עד מתי האחריות');return}
  $('dcsave').disabled=true;let path=null;
  try{
    if(dcBlob){try{path=await docUpload(dcBlob)}catch(e){flash('לא ניתן להעלות את התמונה. בדקו חיבור לאינטרנט');return}}
    const {error}=await sb.from('docs').insert({kind:dcKind,title:title.slice(0,80),amount:a?Math.round(parseFloat(a)*100)/100:null,d,until:dcKind==='warranty'?u:null,path,note:$('dcn').value.trim().slice(0,200)||null,by_name:user||meName||null});
    if(error){if(path)sb.storage.from('receipts').remove([path]);flash('לא ניתן לשמור. בדקו חיבור לאינטרנט');return}
    ['dct','dca','dcu','dcn'].forEach(id=>$(id).value='');dcBlob=null;$('dcphs').textContent='';
    flash('נשמר בתיק המסמכים');docSoonAt=0;loadDocs();
  }finally{$('dcsave').disabled=false}
};
/* תזכורת במסך הבית: אחריות שנגמרת בחודש הקרוב (נבדק פעם בשעה) */
async function loadDocSoon(){
  if(!sb||!authed||Date.now()-docSoonAt<36e5) return;docSoonAt=Date.now();
  const n=new Date(),a=todayStr(),b=new Date(n.getFullYear(),n.getMonth(),n.getDate()+30),bs=`${b.getFullYear()}-${pad(b.getMonth()+1)}-${pad(b.getDate())}`;
  const {data}=await sb.from('docs').select('id,title,until').eq('kind','warranty').eq('del',false).gte('until',a).lte('until',bs).limit(20);
  docSoon=data||[];renderRem();
}
/* מהסורק: שמירת הקבלה גם בתיק */
$('rcdk').addEventListener('change',()=>{$('rcdw').hidden=!$('rcdk').checked;rcDocKind()});
$('rcdt').addEventListener('change',rcDocKind);
function rcDocKind(){$('rcduw').hidden=$('rcdt').value!=='warranty';if($('rcdt').value==='warranty'&&!$('rcdu').value){const [y,m,d]=($('rcd').value||todayStr()).split('-').map(Number);$('rcdu').value=`${y+1}-${pad(m)}-${pad(d)}`}}

/* ---------- למידה מתיקונים: כל קריאה נשמרת לצד מה שנשמר בסוף, ומה שתוקן נלמד להבא ---------- */
let fixes=null,fixesAt=0;
async function loadFixes(force){
  if(!sb||!authed) return [];
  if(!force&&fixes&&Date.now()-fixesAt<300000) return fixes;
  const {data,error}=await sb.from('item_fixes').select('*').order('n',{ascending:false}).limit(500);
  if(!error){fixes=data||[];fixesAt=Date.now()}
  return fixes||[];
}
/* רמזים לקריאה המדויקת: תיקוני שמות שנלמדו, מהנפוץ לנדיר */
function fixHints(){return (fixes||[]).filter(f=>f.fixed_name&&f.raw_name).slice(0,40).map(f=>`${f.raw_name} => ${f.fixed_name}`.replace(/[\r\n]+/g,' ').slice(0,120))}
/* מחיל על קריאה חדשה את מה שנלמד: שמות שתוקנו בעבר, ומוצרים שנמכרים ביחידות. מחזיר כמה שמות תוקנו */
function applyFixes(items,store){
  if(!fixes||!fixes.length||!items) return 0;
  const byKey=new Map(fixes.map(f=>[f.raw_key,f]));let n=0;
  items.forEach(it=>{
    if(it.disc||!it.name) return;
    let f=byKey.get(nameKey(it.name));
    if(!f||!f.fixed_name){
      /* קריאה דומה מאוד באותה רשת (שם של שתי מילים לפחות) */
      const inf=nameInfo(it.name);f=null;
      if(inf.words.length>=2){let bs=0;fixes.forEach(x=>{if(!x.fixed_name||!x.raw_name||!store||x.store!==store) return;const s=nameSim(nameInfo(x.raw_name),inf);if(s>bs){bs=s;f=x}});if(bs<0.9) f=null}
    }
    if(f&&f.fixed_name&&f.fixed_name!==it.name){it.name=f.fixed_name;it.learned=true;n++}
    const u=byKey.get('u|'+nameKey(it.name));
    if(u&&u.unit==='u'&&!it.unit&&Number.isInteger(Number(it.qty)||1)) it.unit='u';
  });
  return n;
}
const slim=a=>(a||[]).slice(0,150).map(x=>({name:String(x.name||'').slice(0,80),qty:Number(x.qty)||1,price:Number(x.price),unit:x.unit||null,disc:!!x.disc}));
/* מה שהקריאה הציגה מול מה שנשמר: התאמת שורות לפי מחיר ושם */
function readingDiff(shown,final){
  const R=(shown||[]).filter(x=>!x.disc&&x.name).map((x,i)=>({...x,i,used:false})),F=(final||[]).filter(x=>!x.disc&&x.name);
  const pairs=[];let ok=0,nf=0,pf=0,added=0;
  F.forEach((f,fi)=>{
    const same=r=>Math.abs(Number(r.price)-Number(f.price))<0.005;
    const m=R.find(r=>!r.used&&same(r)&&nameKey(r.name)===nameKey(f.name))||R.find(r=>!r.used&&same(r))||R.find(r=>!r.used&&nameKey(r.name)===nameKey(f.name))||R.find(r=>!r.used&&r.i===fi);
    if(!m){added++;return}
    m.used=true;
    const nc=nameKey(m.name)!==nameKey(f.name),pc=!same(m);
    if(nc)nf++;if(pc)pf++;if(!nc&&!pc)ok++;
    pairs.push({r:m,f,nc,pc});
  });
  return {pairs,ok,nf,pf,added,removed:R.filter(r=>!r.used).length};
}
/* אחרי שמירה: לומדים מהתיקונים ושומרים את תוצאת הקריאה */
async function learnFrom(reading,final,txId,store){
  if(!reading||!sb) return;
  try{
    const d=readingDiff(reading.shown,final),learn=[];
    d.pairs.forEach(p=>{
      /* שם שתוקן בשורה שהמחיר שלה זהה: זו אותה שורה, והשם שנקרא היה שגוי */
      if(p.nc&&!p.pc&&p.f.name.trim().length>=2) learn.push({raw_key:nameKey(p.r.name),raw_name:p.r.name.slice(0,120),fixed_name:p.f.name.trim().slice(0,120),store:store||null});
      /* פרי או ירק שסומן כנמכר ביחידות או במשקל */
      if(p.f.unit&&!p.r.unit&&isProduce(nameInfo(p.f.name))) learn.push({raw_key:'u|'+nameKey(p.f.name),raw_name:null,fixed_name:null,unit:p.f.unit,store:null});
    });
    if(learn.length){const r=await sb.rpc('learn_fixes',{fixes:learn.slice(0,60)});if(!r.error) fixesAt=0}
    await sb.from('ocr_feedback').insert({tx_id:txId||null,store:(store||'').slice(0,60)||null,src:reading.src,model:reading.model||null,
      raw_n:(reading.orig||[]).filter(x=>!x.disc).length,final_n:(final||[]).filter(x=>!x.disc).length,ok_n:d.ok,name_fixed:d.nf,price_fixed:d.pf,added:d.added,removed:d.removed,
      raw:slim(reading.orig),final:slim(final)});
  }catch(e){}
}
/* כרטיס בהגדרות: כמה מדויקת הקריאה, ומה נלמד */
async function renderLearn(){
  if(!sb||!authed) return;
  const [fb,fx]=await Promise.all([sb.from('ocr_feedback').select('ok_n,final_n,name_fixed,price_fixed,added,removed,src,created_at').order('created_at',{ascending:false}).limit(60),loadFixes(true)]);
  const rows=(fb.data||[]).filter(r=>r.final_n>0);
  const acc=a=>{const t=a.reduce((s,r)=>s+r.final_n,0);return t?Math.round(a.reduce((s,r)=>s+r.ok_n,0)/t*100):null};
  const recent=acc(rows.slice(0,10)),older=rows.length>=15?acc(rows.slice(10,30)):null;
  let h=rows.length?`<p style="margin:0"><b class="big">${recent}%</b> מהשורות נקראו נכון בלי תיקון, ב-${Math.min(10,rows.length)} הקבלות האחרונות${older!=null?` (לפני כן: ${older}%)`:''}.</p>`:'<p class="hint" style="margin:0">עוד לא נשמרו קבלות עם פירוט. אחרי כל קבלה שתבדקו ותתקנו, הקריאה תלמד מהתיקונים.</p>';
  const nm=(fx||[]).filter(f=>f.fixed_name),un=(fx||[]).filter(f=>f.unit&&!f.fixed_name);
  h+=`<p class="hint">כשמתקנים שם של פריט וההוצאה נשמרת, התיקון נשמר. בקבלות הבאות הוא מוחל לבד, ונשלח גם לקריאה המדויקת כדי שתזהה את השם הנכון. כשמסמנים פרי או ירק שנמכר ביחידות, לא נשאל עליו שוב.</p>`;
  if(nm.length||un.length) h+=`<details class="scg"><summary>מה נלמד (${nm.length===1?'שם אחד':nm.length+' שמות'}${un.length?`, ${un.length===1?'מוצר אחד שנמכר':un.length+' מוצרים שנמכרים'} ביחידות או במשקל`:''})</summary>${nm.slice(0,80).map(f=>`<div class="li"><div><b>${esc(f.fixed_name)}</b><br><small>נקרא "${esc(f.raw_name||'')}"${f.store?' ב'+esc(f.store):''} · ${f.n} ${f.n===1?'פעם':'פעמים'}</small></div><button class="lb" type="button" data-fx="${esc(f.id)}">מחיקה</button></div>`).join('')}${un.slice(0,40).map(f=>`<div class="li"><div><b>${esc(f.raw_key.slice(2))}</b><br><small>נמכר ${f.unit==='u'?'ביחידות':'במשקל'}</small></div><button class="lb" type="button" data-fx="${esc(f.id)}">מחיקה</button></div>`).join('')}</details>`;
  $('lrn').innerHTML=h;
}
$('lrn').addEventListener('click',async e=>{
  const b=e.target.closest('[data-fx]');if(!b||!confirmTwice(b,'למחוק?')) return;
  const {error}=await sb.from('item_fixes').delete().eq('id',b.dataset.fx);
  flash(error?'לא ניתן למחוק':'התיקון נמחק ולא יוחל יותר');fixesAt=0;renderLearn();
});

/* ---------- תיעוד לחודש אחר (בהגדרות) ---------- */
let rtMode='e';
const isoD=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
function rtSet(m){
  rtMode=m;$('rtte').setAttribute('aria-pressed',String(m==='e'));$('rtti').setAttribute('aria-pressed',String(m==='i'));
  const list=m==='i'?ICATS:CATS,cur=$('rtc').value;
  $('rtc').innerHTML='<option value="">בחרו קטגוריה</option>'+list.map(c=>`<option${c===cur?' selected':''}>${esc(c)}</option>`).join('');
  const n=new Date(),mx=m==='i'?new Date(n.getFullYear(),n.getMonth()+2,0):n;$('rtd').max=isoD(mx);
  $('rtq').querySelector('[data-q=next]').hidden=m!=='i';
  if(!$('rtd').value||$('rtd').value>$('rtd').max) $('rtd').value=isoD(new Date(n.getFullYear(),n.getMonth(),0));
  rtHint();
}
function rtHint(){
  const v=$('rtd').value;if(!v){$('rtm').textContent='';return}
  const [y,m]=v.split('-').map(Number),c=$('rtc').value;
  $('rtm').textContent=`יירשם ל${monthName(y,m-1)}`+(rtMode==='e'&&SPLIT_CATS.includes(c)?`, חצי ב${monthName(y,m-1)} וחצי ב${monthName(new Date(y,m-2,1).getFullYear(),new Date(y,m-2,1).getMonth())}`:'');
}
$('rtte').onclick=()=>rtSet('e');$('rtti').onclick=()=>rtSet('i');
$('rtq').addEventListener('click',e=>{const b=e.target.closest('[data-q]');if(!b) return;const n=new Date();
  $('rtd').value=isoD(b.dataset.q==='next'?new Date(n.getFullYear(),n.getMonth()+1,1):new Date(n.getFullYear(),n.getMonth(),0));rtHint()});
$('rtd').addEventListener('change',rtHint);$('rtc').addEventListener('change',rtHint);
$('rtsave').onclick=async()=>{
  if(!user){flash('בחרו קודם מי מתעד');return}
  const a=parseFloat($('rta').value),c=$('rtc').value,v=$('rtd').value;
  if(!(a>0)){flash('כתבו סכום');$('rta').focus();return}
  if(!c){flash('בחרו קטגוריה');return}
  const [y,m,d]=(v||'').split('-').map(Number),dt=new Date(y,m-1,d,12);
  if(!v||dt.getMonth()!==m-1){flash('בחרו תאריך');return}
  if(v>$('rtd').max){flash(rtMode==='i'?'אפשר לרשום הכנסה עד סוף החודש הבא':'אי אפשר לרשום הוצאה בתאריך עתידי');return}
  const o={type:rtMode,a:Math.round(a*100)/100,c,t:dt.getTime()},note=$('rtn').value.trim();if(note) o.note=note;
  let msg=`נשמרו ${money(o.a)} ב${c} ל${monthName(y,m-1)}`;
  let ok;
  if(rtMode==='e'&&SPLIT_CATS.includes(c)){const s=splitParts(o);ok=await addTx({parts:s.parts});msg+=`. חולק: ${money2(s.a1)} ב${s.m1} ו-${money2(s.a2)} ב${s.m2}`}
  else ok=await addTx(o);
  if(ok){$('rta').value='';$('rtn').value='';flash(msg,true);location.hash='retro'}
};

/* ---------- איפוס חודש (בהגדרות): מחיקה רכה של כל התנועות בחודש, עם אימות ושחזור ---------- */
const rsRange=()=>{const [y,m]=$('rsm').value.split('-').map(Number);return {y,m,s:new Date(y,m,1).getTime(),e:new Date(y,m+1,1).getTime(),name:MONTHS_HE[m]}};
const MONTHS_HE=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
let rsRows=[],rsSeq=0;
function rsInit(){
  const n=new Date();let h='';
  for(let i=0;i<24;i++){const d=new Date(n.getFullYear(),n.getMonth()-i,1);h+=`<option value="${d.getFullYear()}-${d.getMonth()}">${esc(monthName(d.getFullYear(),d.getMonth()))}</option>`}
  $('rsm').innerHTML=h;$('rsm').selectedIndex=1;$('rsok').value='';rsLoad();rsHist();
}
async function rsLoad(){
  const my=++rsSeq,r=rsRange(),types=[$('rse').checked&&'e',$('rsi').checked&&'i'].filter(Boolean);
  $('rsokl').textContent=`לאישור, כתבו "${r.name}"`;$('rssum').textContent='בודק...';rsCheck();
  if(!types.length){rsRows=[];$('rssum').textContent='סמנו הוצאות או הכנסות';rsCheck();return}
  const {data,error}=await sb.from('tx').select('id,type,a,grp').eq('del',false).gte('t',r.s).lt('t',r.e).in('type',types).limit(5000);
  if(my!==rsSeq) return;
  if(error){$('rssum').textContent='אין גישה לנתונים. בדקו חיבור לאינטרנט';rsRows=[];rsCheck();return}
  rsRows=data||[];
  const ex=rsRows.filter(x=>x.type==='e').reduce((s,x)=>s+Number(x.a),0),inc=rsRows.filter(x=>x.type==='i').reduce((s,x)=>s+Number(x.a),0),sp=rsRows.filter(x=>x.grp).length;
  $('rssum').innerHTML=rsRows.length?`יימחקו <b>${rsRows.length} תנועות</b> מ${esc(monthName(r.y,r.m))}`+(ex?`: הוצאות ${money2(ex)}`:'')+(inc?`${ex?',':':'} הכנסות ${money2(inc)}`:'')+(sp?`<br><small>${sp===1?'אחת מהן היא חצי':sp+' מהן הן חצאים'} של חשבון שחולק לשני חודשים. רק החצי שבחודש הזה יימחק, והחצי שבחודש הסמוך יישאר.</small>`:''):`אין תנועות למחיקה ב${esc(monthName(r.y,r.m))}.`;
  rsCheck();
}
function rsCheck(){const r=rsRange();$('rsgo').disabled=!rsRows.length||$('rsok').value.trim()!==r.name}
$('rsm').addEventListener('change',()=>{$('rsok').value='';rsLoad()});$('rse').addEventListener('change',rsLoad);$('rsi').addEventListener('change',rsLoad);
$('rsok').addEventListener('input',rsCheck);
function rsSaved(){try{return JSON.parse(localStorage.getItem('budget-resets')||'[]')}catch(e){return []}}
function rsHist(){
  const l=rsSaved();
  $('rshist').innerHTML=l.length?'<b>איפוסים אחרונים</b>'+l.map(x=>`<div class="li"><div>${esc(x.name)}<br><small>${x.n} תנועות · ${new Date(x.stamp).toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'})}</small></div><button class="lb" type="button" data-rs="${x.stamp}">שחזור</button></div>`).join(''):'';
}
$('rsgo').onclick=async()=>{
  if(!user){flash('בחרו קודם מי מתעד');return}
  const r=rsRange();if($('rsok').value.trim()!==r.name||!rsRows.length) return;
  $('rsgo').disabled=true;
  const stamp=Date.now(),ids=rsRows.map(x=>x.id),by=`${user} (איפוס חודש)`.slice(0,40);
  let fail=false;
  for(let i=0;i<ids.length;i+=200){const {error}=await sb.from('tx').update({del:true,del_by:by,del_t:stamp}).in('id',ids.slice(i,i+200)).eq('del',false);if(error){fail=true;break}}
  if(fail){flash('האיפוס לא הושלם. בדקו חיבור לאינטרנט ונסו שוב');rsLoad();return}
  for(let i=0;i<ids.length;i+=200) sb.from('receipt_items').update({del:true}).in('tx_id',ids.slice(i,i+200)).then(()=>{itemsDirty=true});
  const l=rsSaved();l.unshift({stamp,by,n:ids.length,name:monthName(r.y,r.m)});try{localStorage.setItem('budget-resets',JSON.stringify(l.slice(0,5)))}catch(e){}
  flash(`${monthName(r.y,r.m)} אופס: ${ids.length} תנועות נמחקו. אפשר לשחזר מהרשימה למטה`);
  $('rsok').value='';await load();rsLoad();rsHist();
};
$('rshist').addEventListener('click',async e=>{
  const b=e.target.closest('[data-rs]');if(!b||!confirmTwice(b,'לשחזר?')) return;
  const stamp=Number(b.dataset.rs),x=rsSaved().find(z=>z.stamp===stamp);if(!x) return;
  const {data,error}=await sb.from('tx').update({del:false,del_by:null,del_t:null}).eq('del_t',stamp).eq('del_by',x.by).select('id');
  if(error){flash('לא ניתן לשחזר. בדקו חיבור לאינטרנט');return}
  const ids=(data||[]).map(r=>r.id);if(ids.length) sb.from('receipt_items').update({del:false}).in('tx_id',ids).then(()=>{itemsDirty=true});
  try{localStorage.setItem('budget-resets',JSON.stringify(rsSaved().filter(z=>z.stamp!==stamp)))}catch(e){}
  flash(`שוחזרו ${ids.length} תנועות של ${x.name}`);await load();rsLoad();rsHist();
});
$('nvrt').onclick=()=>{location.hash='retro'};$('nvrs').onclick=()=>{location.hash='reset'};
/* אפשר להגיע לתיעוד לחודש אחר גם מ"עוד דפים", והחזרה מובילה למקום שממנו הגיעו */
let rtFrom='settings';$('nvrt2').onclick=()=>{rtFrom='more';location.hash='retro'};$('nvrt').addEventListener('click',()=>{rtFrom='settings'});
$('rtback').onclick=()=>{location.hash=rtFrom};$('rsback').onclick=()=>{location.hash='settings'};

/* ---------- יעדי חיסכון ---------- */
let goals=[],gmoves=[];
async function loadGoals(){
  const [g,m]=await Promise.all([sb.from('goals').select('*').eq('del',false).order('created_at'),sb.from('goal_moves').select('*').order('t',{ascending:false})]);
  if(g.error||m.error){$('gllist').innerHTML='<p class="hint">לא ניתן לטעון את היעדים. בדקו חיבור.</p>';return}
  goals=g.data;gmoves=m.data.map(x=>({...x,a:Number(x.a),t:Number(x.t)}));renderGoals();
}
const gSaved=id=>gmoves.filter(x=>x.goal_id===id).reduce((s,x)=>s+x.a,0);
let gOpen=null;
function renderGoals(){
  const tot=goals.reduce((s,g)=>s+gSaved(g.id),0),tt=goals.reduce((s,g)=>s+Number(g.target),0);
  $('gltot').innerHTML=sMoney(tot);$('gltotn').textContent=goals.length?`מתוך ${money(tt)} ב-${goals.length} ${goals.length===1?'יעד':'יעדים'}`:'';
  const now=new Date();
  $('gllist').innerHTML=goals.map(g=>{
    const t=Number(g.target),s=gSaved(g.id),p=Math.max(0,Math.min(1,s/t)),left=t-s;
    let due='';
    if(g.due){const d=new Date(g.due+'T00:00'),mo=(d.getFullYear()-now.getFullYear())*12+d.getMonth()-now.getMonth();
      due=left<=0?'':mo>0?` · עד ${d.toLocaleDateString('he-IL')}: צריך ${money(Math.ceil(left/mo))} בחודש`:` · התאריך (${d.toLocaleDateString('he-IL')}) כבר עבר`}
    const hist=gOpen===g.id?gmoves.filter(x=>x.goal_id===g.id).map(x=>`<div class="li"><div><b>${sMoney(x.a)}</b>${x.note?' · '+esc(x.note):''}<br><small>${new Date(x.t).toLocaleDateString('he-IL')}${x.by_name?', '+esc(x.by_name):''}</small></div><button class="lb" data-gx="${esc(x.id)}">מחיקה</button></div>`).join('')||'<p class="hint">עדיין אין הפקדות.</p>':'';
    return `<section class="card gl" data-g="${esc(g.id)}"><div class="tt"><b>${esc(g.name)}</b><span>${sMoney(s)} מתוך ${money(t)}</span></div>
      <div class="bar"><i style="width:${p*100}%"></i></div>
      <small class="hint">${left<=0?'היעד הושג! 🎉':`נשארו ${money(left)} (${Math.round(p*100)}%)`}${due}</small>
      <div class="mv"><div class="amt"><span>₪</span><input data-ga type="text" inputmode="decimal" autocomplete="off" placeholder="סכום" aria-label="סכום להפקדה ל${esc(g.name)}"></div></div>
      <div class="acts"><button class="btn" type="button" data-gdep>הפקדה</button><button class="pill" type="button" data-gwd>משיכה</button><button class="pill" type="button" data-gh aria-expanded="${gOpen===g.id}">${gOpen===g.id?'הסתרת התנועות':'התנועות'}</button><button class="pill" type="button" data-gdel>מחיקת היעד</button></div>
      <div class="hist">${hist}</div></section>`;
  }).join('')||'<p class="hint" style="text-align:center">עדיין אין יעדים. הוסיפו יעד ראשון למטה.</p>';
}
$('glt').addEventListener('input',()=>clean($('glt')));
$('gladd').onclick=async()=>{
  const name=$('gln').value.replace(/\s+/g,' ').trim(),t=parseFloat($('glt').value),due=$('gld').value||null;
  if(!name){flash('תנו שם ליעד');$('gln').focus();return}
  if(!(t>0)){flash('הקלידו כמה צריך לחסוך');$('glt').focus();return}
  const {error}=await sb.from('goals').insert({name,target:t,due,created_by:user||meName||null});
  if(error){flash('לא ניתן לשמור. בדקו חיבור');return}
  $('gln').value='';$('glt').value='';$('gld').value='';flash(`היעד "${name}" נוסף`);loadGoals();
};
$('gllist').addEventListener('input',e=>{if(e.target.matches('[data-ga]'))clean(e.target)});
$('gllist').addEventListener('click',async e=>{
  const card=e.target.closest('.gl');if(!card) return;const id=card.dataset.g,g=goals.find(x=>x.id===id);if(!g) return;
  const b=e.target.closest('button');if(!b) return;
  if(b.dataset.gx!==undefined){const {error}=await sb.from('goal_moves').delete().eq('id',b.dataset.gx);if(error)flash('לא ניתן למחוק');else{flash('התנועה נמחקה');loadGoals()}return}
  if(b.hasAttribute('data-gh')){gOpen=gOpen===id?null:id;renderGoals();return}
  if(b.hasAttribute('data-gdel')){if(!confirmTwice(b,'לחצו שוב למחיקה'))return;const {error}=await sb.from('goals').update({del:true}).eq('id',id);if(error)flash('לא ניתן למחוק');else{flash(`היעד "${g.name}" נמחק`);loadGoals()}return}
  const dep=b.hasAttribute('data-gdep'),wd=b.hasAttribute('data-gwd');if(!dep&&!wd) return;
  const inp=card.querySelector('[data-ga]'),v=parseFloat(inp.value);
  if(!(v>0)){flash('הקלידו סכום');inp.focus();return}
  if(wd&&v>gSaved(id)+0.005){flash('אי אפשר למשוך יותר ממה שנחסך ביעד');return}
  const {error}=await sb.from('goal_moves').insert({goal_id:id,a:dep?v:-v,t:Date.now(),by_name:user||meName||null});
  if(error){flash('לא ניתן לשמור. בדקו חיבור');return}
  flash(dep?`הופקדו ${money(v)} ל"${g.name}"`:`נמשכו ${money(v)} מ"${g.name}"`);loadGoals();
});

/* ---------- מנויים וחיובים חוזרים: מזוהים מההוצאות של השנה האחרונה ---------- */
var subHide=[],subAlerts=[],subScanned=false,subList=[];
/* שם בית העסק בלי מספרים וסימנים, כדי ש"NETFLIX 1234" ו-"NETFLIX 5678" ייחשבו אותו בית עסק */
const subKey=n=>String(n||'').toLowerCase().replace(/[^a-zא-ת]+/g,' ').trim().split(' ').slice(0,3).join(' ').slice(0,30);
async function subFetch(){
  const from=new Date();from.setMonth(from.getMonth()-13);
  const {data,error}=await sb.from('tx').select('a,c,t,note').eq('type','e').eq('del',false).gte('t',from.getTime()).order('t',{ascending:true}).limit(8000);
  return error?null:data;
}
function subDetect(rows){
  const g={};
  rows.forEach(r=>{if(!r.note||isOff(r))return;const k=subKey(r.note);if(k.length<2)return;const s0=(g[k]=g[k]||{key:k,c:r.c,list:[]});s0.name=String(r.note).replace(/[\d*#]{3,}/g,' ').replace(/\s+/g,' ').trim()||r.note;s0.c=r.c;s0.list.push({a:Number(r.a),t:Number(r.t)})});
  const now=Date.now(),out=[];
  Object.values(g).forEach(s=>{
    const L=s.list;if(L.length<3) return;
    const months=new Set(L.map(x=>{const d=new Date(x.t);return d.getFullYear()*12+d.getMonth()}));
    if(months.size<3||L.length>months.size*1.25) return; /* יותר מחיוב אחד בחודש: קניות רגילות, לא מנוי */
    const gaps=[];for(let i=1;i<L.length;i++)gaps.push((L[i].t-L[i-1].t)/864e5);
    const gap=gaps.slice().sort((x,y)=>x-y)[Math.floor(gaps.length/2)];
    const per=gap>=24&&gap<=38?1:gap>=52&&gap<=72?2:0;if(!per) return;
    const last=L[L.length-1],prev=L[L.length-2];
    if(now-last.t>(per*31+20)*864e5) return; /* הפסיק לרדת */
    /* סכומים דומים: חוץ מהחיוב האחרון (שאולי עלה) כולם קרובים זה לזה */
    const base=L.slice(-6,-1).map(x=>x.a).sort((x,y)=>x-y),med=base[Math.floor(base.length/2)];
    if(base.some(x=>Math.abs(x-med)>Math.max(2,med*0.15))) return;
    const ch=last.a-prev.a;
    out.push({key:s.key,name:s.name,c:s.c,last:last.a,prev:prev.a,up:ch>Math.max(1,prev.a*0.02)?1:ch<-Math.max(1,prev.a*0.02)?-1:0,per,lastT:last.t,n:L.length,yearly:last.a*12/per});
  });
  return out.sort((x,y)=>y.yearly-x.yearly);
}
async function subScan(){
  const rows=await subFetch();if(!rows) return;
  subList=subDetect(rows);
  subAlerts=subList.filter(s=>s.up===1&&!subHide.includes(s.key)&&Date.now()-s.lastT<40*864e5);
  renderRem();
}
async function loadSubs(){
  $('sblist').innerHTML='<p class="hint">טוען…</p>';
  const rows=await subFetch();
  if(!rows){$('sblist').innerHTML='<p class="hint">לא ניתן לטעון. בדקו חיבור.</p>';return}
  subList=subDetect(rows);renderSubs();
}
function renderSubs(){
  const on=subList.filter(s=>!subHide.includes(s.key)),off=subList.filter(s=>subHide.includes(s.key));
  const m=on.reduce((t,s)=>t+s.last/s.per,0);
  $('sbm').textContent=money(Math.round(m));$('sby').textContent=money(Math.round(m*12));
  $('sblist').innerHTML=on.map(s=>`<div class="sbr" data-sk="${esc(s.key)}"><b>${esc(s.name)}</b><span class="v">${money(s.last)}${s.per===2?' / חודשיים':''}</span>
    <small>${esc(s.c)} · ${s.n} חיובים · ${money(Math.round(s.yearly))} בשנה${s.up===1?` · <span class="up">עלה מ-${money(s.prev)}</span>`:s.up===-1?` · ירד מ-${money(s.prev)}`:''}</small>
    <button class="lb" type="button" data-sh>זה לא מנוי</button></div>`).join('')||'<p class="hint">לא זוהו חיובים חוזרים. אחרי ייבוא פירוט אשראי של כמה חודשים הם יופיעו כאן.</p>';
  $('sbhidc').hidden=!off.length;
  $('sbhid').innerHTML=off.map(s=>`<div class="sbr" data-sk="${esc(s.key)}"><b>${esc(s.name)}</b><span class="v">${money(s.last)}</span><button class="lb" type="button" data-su>להחזיר לרשימה</button></div>`).join('');
}
async function subToggle(k,hide){
  const n=hide?[...new Set([...subHide,k])].slice(-200):subHide.filter(x=>x!==k);
  if(await saveSettings({sub_hide:n},hide?'סומן כלא מנוי':'הוחזר לרשימה')){subHide=n;subAlerts=subAlerts.filter(s=>!n.includes(s.key));renderSubs();renderRem()}
}
$('v-sb').addEventListener('click',e=>{const r=e.target.closest('[data-sk]');if(!r)return;if(e.target.closest('[data-sh]'))subToggle(r.dataset.sk,true);else if(e.target.closest('[data-su]'))subToggle(r.dataset.sk,false)});

/* ---------- קופות להוצאות שנתיות: הפרשה חודשית קבועה, נצבר לפי הזמן שעבר ---------- */
var funds=[];
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
function fundState(f){
  const [y,m,d]=String(f.due).split('-').map(Number),ev=Number(f.every_months)||12,amt=Number(f.amount);
  const today=new Date();today.setHours(0,0,0,0);
  let nx=new Date(y,m-1,d),k=0;
  while(nx<today&&k<600){k++;nx=new Date(y,m-1+ev*k,d)} /* תאריך שעבר: הפעם הבאה באותו מחזור */
  const st=new Date(nx.getFullYear(),nx.getMonth()-ev,nx.getDate());
  const p=Math.max(0,Math.min(1,(today-st)/(nx-st)));
  return {next:ymd(nx),monthly:amt/ev,saved:amt*p,p,ev,amt};
}
const fundsMonthly=()=>funds.reduce((s,f)=>s+fundState(f).monthly,0);
function fundsSoon(){return funds.map(f=>({...f,...fundState(f)})).filter(f=>daysTo(f.next)<=30)}
async function loadFunds(){
  const {data,error}=await sb.from('funds').select('*').eq('del',false).order('due');
  if(error){$('fnlist').innerHTML='<p class="hint">לא ניתן לטעון את הקופות. בדקו חיבור.</p>';return}
  funds=data;renderFunds();renderFundSum();
}
function renderFunds(){
  const all=funds.map(f=>({...f,...fundState(f)})).sort((x,y)=>x.next<y.next?-1:1);
  const m=all.reduce((s,f)=>s+f.monthly,0),y=all.reduce((s,f)=>s+f.amt*12/f.ev,0);
  $('fntot').textContent=money(Math.round(m));
  $('fntotn').textContent=all.length?`${money(Math.round(y))} בשנה ב-${all.length} ${all.length===1?'קופה':'קופות'}${target>0?`. זה ${Math.round(m/target*100)}% מהתקציב החודשי`:''}`:'';
  const ew={12:'כל שנה',6:'כל חצי שנה',3:'כל רבעון',24:'כל שנתיים'};
  $('fnlist').innerHTML=all.map(f=>`<section class="card gl" data-f="${esc(f.id)}"><div class="tt"><b>${esc(f.name)}</b><span>${money(f.amt)}</span></div>
    <div class="bar"><i style="width:${f.p*100}%"></i></div>
    <small class="hint">נצבר עד היום כ-${money(Math.round(f.saved))} · הפרשה של ${money(Math.round(f.monthly))} בחודש · התשלום הבא ב-${dTxt(f.next)} (${ew[f.ev]||'כל '+f.ev+' חודשים'})</small>
    <div class="acts"><button class="pill" type="button" data-fdel>מחיקה</button></div></section>`).join('')||'<p class="hint" style="text-align:center">עדיין אין קופות. הוסיפו את ההוצאה השנתית הראשונה למטה.</p>';
}
$('fna').addEventListener('input',()=>clean($('fna')));
$('fnadd').onclick=async()=>{
  const name=$('fnn').value.replace(/\s+/g,' ').trim(),a=parseFloat($('fna').value),due=$('fnd').value,ev=Number($('fne').value)||12;
  if(!name){flash('כתבו על מה הקופה');$('fnn').focus();return}
  if(!(a>0)){flash('הקלידו כמה זה עולה');$('fna').focus();return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due)){flash('בחרו מתי התשלום הבא');$('fnd').focus();return}
  const {error}=await sb.from('funds').insert({name:name.slice(0,40),amount:Math.round(a*100)/100,due,every_months:ev,created_by:user||meName||null});
  if(error){flash('לא ניתן לשמור. בדקו חיבור');return}
  $('fnn').value='';$('fna').value='';$('fnd').value='';flash(`הקופה "${name}" נוספה`);await loadFunds();render();
};
$('fnlist').addEventListener('click',async e=>{
  const b=e.target.closest('[data-fdel]');if(!b) return;
  const id=b.closest('[data-f]').dataset.f,f=funds.find(x=>x.id===id);if(!f) return;
  if(!confirmTwice(b,'לחצו שוב למחיקה')) return;
  const {error}=await sb.from('funds').update({del:true}).eq('id',id);
  if(error){flash('לא ניתן למחוק');return}
  flash(`הקופה "${f.name}" נמחקה`);await loadFunds();render();
});

/* ---------- סגירת חודש: מה חסר לפני שסוגרים ---------- */
var clFrom='more',clPick=null;
const clDefault=()=>{const n=new Date();return n.getDate()<=10?keyOf(new Date(n.getFullYear(),n.getMonth()-1,1).getFullYear(),new Date(n.getFullYear(),n.getMonth()-1,1).getMonth()):curKey()};
const clDone=()=>lget('budget-closed',{});
function clNudge(){
  const n=new Date(),p=new Date(n.getFullYear(),n.getMonth()-1,1),k=keyOf(p.getFullYear(),p.getMonth());
  const show=isCur()&&n.getDate()<=10&&!clDone()[k]&&allTx.some(x=>{const d=new Date(x.t);return keyOf(d.getFullYear(),d.getMonth())===k});
  $('clcard').hidden=!show;
  if(show){$('clct').textContent=`סגירת ${monthName(p.getFullYear(),p.getMonth())}`;$('clcn').textContent='בדיקה קצרה שלא נשכח חשבון, הכנסה או תשלום שממתין, ואז שמירת הדוח.'}
}
function clInit(){
  const n=new Date(),opts=[];
  for(let i=0;i<7;i++){const d=new Date(n.getFullYear(),n.getMonth()-i,1);opts.push([keyOf(d.getFullYear(),d.getMonth()),monthName(d.getFullYear(),d.getMonth())])}
  const k=clPick||clDefault();clPick=null;
  $('clm').innerHTML=opts.map(([v,t])=>`<option value="${v}"${v===k?' selected':''}>${esc(t)}</option>`).join('');
  clCheck();
}
$('clm').addEventListener('change',clCheck);
let clSeq=0,clMissing=[];
async function clCheck(){
  const my=++clSeq,k=$('clm').value,[y,m]=k.split('-').map(Number);
  const s=new Date(y,m-1,1).getTime(),e=new Date(y,m,1).getTime(),s3=new Date(y,m-4,1).getTime();
  $('cllist').innerHTML='<p class="hint">בודק…</p>';
  const dn=clDone()[k];
  $('clst').textContent=dn?`החודש נסגר ב-${new Date(dn).toLocaleDateString('he-IL')}. אפשר לבדוק ולסגור שוב כדי לעדכן את הדוח.`:'';
  $('clgo').textContent=dn?'עדכון הדוח':'סגירת החודש ושמירת דוח';
  const [a,b,p]=await Promise.all([
    sb.from('tx').select('type,a,c,t,rec_id,rec_month').eq('del',false).gte('t',s3).lt('t',e).limit(5000),
    sb.from('tx').select('rec_id').eq('rec_month',k),
    sb.from('pending_tx').select('id').eq('done',false).limit(50)
  ]);
  if(my!==clSeq) return;
  if(a.error){$('cllist').innerHTML='<p class="hint">לא ניתן לבדוק. בדקו חיבור.</p>';return}
  const rows=a.data.filter(x=>!isOff(x)).map(x=>({...x,a:Number(x.a),t:Number(x.t)}));
  const cur=rows.filter(x=>x.t>=s),prevM=[1,2,3].map(i=>{const a0=new Date(y,m-1-i,1).getTime(),a1=new Date(y,m-i,1).getTime();return rows.filter(x=>x.t>=a0&&x.t<a1)});
  const items=[];
  /* 1. הוראות קבע שלא נרשמו בחודש הזה */
  const done=new Set([...(b.data||[]).map(r=>r.rec_id),...cur.map(x=>x.rec_id).filter(Boolean)]);
  clMissing=recs.filter(r=>r.active&&!done.has(r.id));
  clMissing.forEach(r=>items.push(`<div class="clr" data-rid="${esc(r.id)}"><div><b>${esc(r.c)}</b><small>${r.type==='i'?'הכנסה':'הוצאה'} קבועה שלא נרשמה החודש</small></div><button class="btn" data-cla>הוספה</button><div class="amt sm"><span>₪</span><input type="text" inputmode="decimal" value="${r.a}" aria-label="סכום ${esc(r.c)}"></div></div>`));
  /* 2. הכנסות שבדרך כלל מגיעות ולא נרשמו */
  const icats=new Set(prevM.flat().filter(x=>x.type==='i').map(x=>x.c));
  icats.forEach(c=>{
    const cnt=prevM.map(L=>L.filter(x=>x.type==='i'&&x.c===c).length);if(cnt.some(n=>!n)) return;
    const typ=Math.min(...cnt),now=cur.filter(x=>x.type==='i'&&x.c===c).length;
    if(now<typ) items.push(`<div class="clr"><div><b>הכנסה: ${esc(c)}</b><small>בכל אחד מ-3 החודשים הקודמים נרשמו ${typ}, החודש ${now?'רק '+now:'אף אחת'}</small></div><button class="btn" data-clgo="retro">לתיעוד</button></div>`);
  });
  /* 3. חשבונות דו-חודשיים שלא הופיעו */
  SPLIT_CATS.forEach(c=>{
    const had=prevM.filter(L=>L.some(x=>x.type==='e'&&x.c===c)).length;
    if(had>=2&&!cur.some(x=>x.type==='e'&&x.c===c)) items.push(`<div class="clr"><div><b>חשבון ${esc(c)}</b><small>הופיע ב-${had} מ-3 החודשים הקודמים, החודש לא נרשם</small></div><button class="btn" data-clgo="retro">לתיעוד</button></div>`);
  });
  /* 4. הוצאות נמוכות מהרגיל: אולי חסר ייבוא */
  const tot=L=>L.filter(x=>x.type==='e').reduce((t,x)=>t+x.a,0),avg=prevM.reduce((t,L)=>t+tot(L),0)/3,ce=tot(cur);
  const ended=Date.now()>=e||new Date().getDate()>=25;
  if(ended&&avg>0&&ce<avg*0.6) items.push(`<div class="clr"><div><b>ההוצאות נמוכות מהרגיל</b><small>${money(Math.round(ce))} לעומת ממוצע של ${money(Math.round(avg))}. אולי חסרות הוצאות מהאשראי</small></div><button class="btn" data-clgo="import">ייבוא פירוט</button></div>`);
  /* 5. תשלומים שממתינים לקטגוריה */
  const pn=(p.data||[]).length;
  if(pn) items.push(`<div class="clr"><div><b>${pn} ${pn===1?'תשלום ממתין':'תשלומים ממתינים'} לקטגוריה</b><small>נקלטו מהודעות האשראי ועוד לא שויכו</small></div><button class="btn" data-clgo="home">לטיפול</button></div>`);
  $('clh').textContent=items.length?`מה כדאי לבדוק (${items.length})`:'מה כדאי לבדוק';
  $('cllist').innerHTML=items.join('')||'<p class="clok">הכול נראה שלם. אפשר לסגור את החודש.</p>';
}
$('cllist').addEventListener('input',e=>{if(e.target.matches('input'))clean(e.target)});
$('cllist').addEventListener('click',async e=>{
  const g=e.target.closest('[data-clgo]');
  if(g){const t=g.dataset.clgo;if(t==='retro')rtFrom='close';location.hash=t;return}
  const b=e.target.closest('[data-cla]');if(!b) return;
  const row=b.closest('.clr'),r=clMissing.find(x=>String(x.id)===row.dataset.rid),a=parseFloat(row.querySelector('input').value);
  if(!r||!(a>0)){flash('הקלידו סכום');return}
  const k=$('clm').value,[y,m]=k.split('-').map(Number),last=new Date(y,m,0).getDate();
  b.disabled=true;
  const ok=await addTx({type:r.type,a,c:r.c,t:new Date(y,m-1,Math.min(r.day,last),12).getTime(),rec_id:r.id,rec_month:k});
  b.disabled=false;
  if(ok){flash(`נשמר: ${r.c} ${money(a)} ב${monthName(y,m-1)}`);clCheck()}
});
$('clgo').onclick=async()=>{
  const k=$('clm').value;
  $('clgo').disabled=true;const {error}=await sb.rpc('build_report',{m:k});$('clgo').disabled=false;
  if(error){flash('לא ניתן לשמור את הדוח. בדקו חיבור');return}
  const d=clDone();d[k]=Date.now();lset('budget-closed',d);
  flash(`${mLabel(k)} נסגר והדוח נשמר`);renderRem();
  await loadReports();location.hash='reports';rpOpen(k);
};

/* ---------- מה חדש: חלון שמופיע פעם אחת לכל משתמש (נשמר בחשבון, אז לא חוזר גם במכשיר אחר) ---------- */
const WN_ID='2026-12-funds-subs-close-more';
var wnUser=null;
function wnCheck(){
  const m=wnUser&&wnUser.user_metadata||{};
  if(m.news_seen===WN_ID||lget('budget-news','')===WN_ID) return;
  $('wn').hidden=false;setTimeout(()=>$('wnok').focus(),50);
}
async function wnDone(go){
  $('wn').hidden=true;lset('budget-news',WN_ID);
  if(go) location.hash=go;
  if(sb&&authed){const {error}=await sb.auth.updateUser({data:{news_seen:WN_ID}});if(!error&&wnUser)wnUser.user_metadata={...wnUser.user_metadata,news_seen:WN_ID}}
}
$('wnok').onclick=()=>wnDone();
$('wn').addEventListener('click',e=>{const b=e.target.closest('[data-wn]');if(b){if(b.dataset.wn==='close')clFrom='more';wnDone(b.dataset.wn)}else if(e.target===$('wn'))wnDone()});
$('wn').addEventListener('keydown',e=>{if(e.key==='Escape')wnDone()});

/* ---------- עוד דפים: מידע קצר על האריחים ---------- */
async function moreInfo(){
  const n=new Date(),p=new Date(n.getFullYear(),n.getMonth()-1,1);
  $('mclose').hidden=$('clcard').hidden;
  $('mclt').textContent=`סגירת ${monthName(p.getFullYear(),p.getMonth())}`;
  const on=subList.filter(s=>!subHide.includes(s.key)),up=on.filter(s=>s.up===1).length;
  $('msb').textContent=on.length?`${money(Math.round(on.reduce((t,s)=>t+s.last/s.per,0)))} בחודש`:'חיובים חוזרים';
  $('msbb').hidden=!up;$('msbb').textContent=up===1?'1 התייקר':`${up} התייקרו`;
  {const y=new Date().getFullYear(),s=allTx.filter(x=>isOrg(x)&&x.type==='e'&&new Date(x.t).getFullYear()===y).reduce((t,x)=>t+x.a,0);$('morg').textContent=s?`${money(Math.round(s))} השנה`:'לא נספרות בבית'}
  $('mfn').textContent=funds.length?`${money(Math.round(fundsMonthly()))} בחודש`:'ביטוח, טסט, חגים';
  const [g,m]=await Promise.all([sb.from('goals').select('id,name,target').eq('del',false).order('created_at').limit(1),sb.from('goal_moves').select('goal_id,a')]);
  if(g.error||m.error||!g.data.length) return;
  const x=g.data[0],sv=(m.data||[]).filter(r=>r.goal_id===x.id).reduce((t,r)=>t+Number(r.a),0);
  $('mgl').textContent=`${x.name} ${Math.max(0,Math.min(100,Math.round(sv/Number(x.target)*100)))}%`;
}
$('mclose').onclick=()=>{clFrom='more';clPick=clDefault();location.hash='close'};

/* ---------- מסך הבית בשלושה מסכים: ראשי, חיסכון, יעדים ---------- */
const SCR={hero:'*',rem:'main',pending:'main',close:'main',entry:'main',month:'main',people:'people',log:'main',savings:'save',pie:'save',targets:'main',goalsum:'goals',fundsum:'goals'};
var scr=['main','save','people','goals'].includes(lget('budget-scr','main'))?lget('budget-scr','main'):'main';
function setScr(s,quiet){
  scr=s;lset('budget-scr',s);
  $('v-home').querySelectorAll(':scope>section[data-k]').forEach(el=>{const w=SCR[el.dataset.k]||'main';el.classList.toggle('scroff',w!=='*'&&w!==s)});
  $('scrnav').querySelectorAll('[data-scr]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.scr===s)));
  if(s==='goals'&&authed){renderGoalSum();renderFundSum()}
  if(!quiet) window.scrollTo(0,0);
}
$('scrnav').onclick=e=>{const b=e.target.closest('[data-scr]');if(b)setScr(b.dataset.scr)};
$('gsopen').onclick=()=>{location.hash='goals'};
$('fsopen').onclick=()=>{location.hash='funds'};
let gsSeq=0;
async function renderGoalSum(){
  const my=++gsSeq;
  const [g,m]=await Promise.all([sb.from('goals').select('id,name,target,due').eq('del',false).order('created_at'),sb.from('goal_moves').select('goal_id,a')]);
  if(my!==gsSeq) return;
  if(g.error||m.error){$('gslist').innerHTML='<p class="hint">לא ניתן לטעון את היעדים.</p>';return}
  const sv={};(m.data||[]).forEach(r=>{sv[r.goal_id]=(sv[r.goal_id]||0)+Number(r.a)});
  $('gslist').innerHTML=g.data.map(x=>{const s=Math.max(0,sv[x.id]||0),t=Number(x.target)||1,p=Math.min(100,Math.round(s/t*100));
    return `<div class="gsr"><div class="tt"><b>${esc(x.name)}</b><span>${money(s)} מתוך ${money(t)}</span></div><div class="bar sm"><i style="width:${p}%"></i></div><small>${p}%${x.due?` · עד ${dTxt(x.due)}`:''}</small></div>`}).join('')||'<p class="hint">עדיין אין יעדי חיסכון. אפשר להוסיף ב"ניהול".</p>';
}
function renderFundSum(){
  const all=funds.map(f=>({...f,...fundState(f)})).sort((x,y)=>x.next<y.next?-1:1);
  $('fslist').innerHTML=all.map(f=>`<div class="gsr"><div class="tt"><b>${esc(f.name)}</b><span>${money(Math.round(f.saved))} מתוך ${money(f.amt)}</span></div><div class="bar sm"><i style="width:${Math.round(f.p*100)}%"></i></div><small>${money(Math.round(f.monthly))} בחודש · התשלום הבא ב-${dTxt(f.next)}</small></div>`).join('')||'<p class="hint">עדיין אין קופות. אפשר להוסיף ב"ניהול".</p>';
}

/* ---------- שינוי סיסמה (למשתמש המחובר בלבד) ---------- */
$('pwshow').addEventListener('change',()=>{const t=$('pwshow').checked?'text':'password';$('pwc').type=t;$('pwn').type=t;$('pwr').type=t});
['pwc','pwn','pwr'].forEach(id=>$(id).addEventListener('input',()=>{$('pwerr').textContent=''}));
$('pwfold').addEventListener('toggle',async()=>{if(!$('pwfold').open)return;const {data}=await sb.auth.getUser();$('pwu').value=data&&data.user?String(data.user.email||'').replace(LOGIN_DOMAIN,''):''});
$('pwf').addEventListener('submit',async e=>{
  e.preventDefault();
  const c=$('pwc').value,a=$('pwn').value,b=$('pwr').value;
  if(!c){$('pwerr').textContent='הקלידו את הסיסמה הנוכחית';$('pwc').focus();return}
  if(a.length<10){$('pwerr').textContent='הסיסמה צריכה להיות לפחות 10 תווים';$('pwn').focus();return}
  if(a!==b){$('pwerr').textContent='שתי הסיסמאות לא זהות';$('pwr').focus();return}
  if(/^(.)\1+$/.test(a)||/^(0123456789|1234567890|password\d*|qwerty\w*)$/i.test(a)){$('pwerr').textContent='הסיסמה פשוטה מדי. בחרו סיסמה אחרת';return}
  if(a===c){$('pwerr').textContent='זו הסיסמה הנוכחית. בחרו סיסמה אחרת';$('pwn').focus();return}
  $('pwgo').disabled=true;
  /* בדיקת הסיסמה הנוכחית בחיבור נפרד וזמני, כדי שהחיבור הקיים (ואימות דו-שלבי שלו) לא ישתנה */
  let okPw=false;
  try{
    const {data:me}=await sb.auth.getUser(),em=me&&me.user&&me.user.email;
    if(em){const chk=supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'budget-pwcheck'}});
      const r=await chk.auth.signInWithPassword({email:em,password:c});okPw=!r.error;
      if(!r.error) await chk.auth.signOut({scope:'local'});}
  }catch(err){okPw=false}
  if(!okPw){$('pwgo').disabled=false;$('pwerr').textContent='הסיסמה הנוכחית לא נכונה';$('pwc').value='';$('pwc').focus();return}
  const {error}=await sb.auth.updateUser({password:a});
  $('pwgo').disabled=false;
  if(error){
    const m=String(error.message||'');
    $('pwerr').textContent=/same|different/i.test(m)?'זו הסיסמה הנוכחית. בחרו סיסמה אחרת':/reauth|recent/i.test(m)?'צריך להתחבר מחדש לפני שינוי סיסמה':/weak|pwned|leak/i.test(m)?'הסיסמה חלשה מדי. בחרו סיסמה אחרת':'לא ניתן לשמור. בדקו חיבור ונסו שוב';
    return;
  }
  $('pwc').value='';$('pwn').value='';$('pwr').value='';$('pwshow').checked=false;['pwc','pwn','pwr'].forEach(id=>{$(id).type='password'});$('pwfold').open=false;
  const so=await sb.auth.signOut({scope:'others'});
  flash('הסיסמה עודכנה'+(so.error?'. המכשירים האחרים לא נותקו, אפשר לנתק אותם בכפתור למטה':', ושאר המכשירים שלך נותקו'));
});

/* ---------- הוצאות עמותה: נשמרות בנפרד, עם אקסל ו-PDF של הקבלות ---------- */
let orgRows=[],orgUp=null;
const HMON=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
/* תקופות של חודשיים: ינואר-פברואר, מרץ-אפריל ... נובמבר-דצמבר */
function orgPeriods(){
  const n=new Date(),o=[];let y=n.getFullYear(),m=n.getMonth()-(n.getMonth()%2);
  for(let i=0;i<12;i++){o.push([`b${y}-${m}`,`${HMON[m]}-${HMON[m+1]} ${y}`]);m-=2;if(m<0){m=10;y--}}
  o.push([`y${n.getFullYear()}`,`כל שנת ${n.getFullYear()}`],[`y${n.getFullYear()-1}`,`כל שנת ${n.getFullYear()-1}`],['all','הכול']);
  return o;
}
function orgRange(v){
  if(v[0]==='b'){const [y,m]=v.slice(1).split('-').map(Number);return [new Date(y,m,1).getTime(),new Date(y,m+2,1).getTime()]}
  if(v[0]==='y'){const y=+v.slice(1);return [new Date(y,0,1).getTime(),new Date(y+1,0,1).getTime()]}
  return [0,8.64e15];
}
const orgLabel=()=>{const o=$('orgp');return o.options[o.selectedIndex]?o.options[o.selectedIndex].text:''};
async function loadOrg(){
  if(!$('orgp').options.length){$('orgp').innerHTML=orgPeriods().map(([v,t])=>`<option value="${v}">${esc(t)}</option>`).join('');$('orgp').selectedIndex=0}
  const [s,e]=orgRange($('orgp').value);
  $('orglist').innerHTML='<p class="hint">טוען…</p>';
  const {data,error}=await sb.from('tx').select('id,type,a,c,t,note,receipt,by_name').eq('del',false).ilike('c','%עמותה%').gte('t',s).lt('t',e).order('t',{ascending:true}).limit(2000);
  if(error){$('orglist').innerHTML='<p class="hint">לא ניתן לטעון. בדקו חיבור.</p>';return}
  orgRows=data.filter(isOrg).map(x=>({...x,a:Number(x.a),t:Number(x.t)}));
  renderOrg();
}
function renderOrg(){
  const out=orgRows.filter(x=>x.type==='e'),inn=orgRows.filter(x=>x.type==='i');
  const so=out.reduce((t,x)=>t+x.a,0),si=inn.reduce((t,x)=>t+x.a,0),nr=out.filter(x=>x.receipt).length;
  $('orgo').textContent=money(Math.round(so*100)/100);$('orgi').textContent=money(Math.round(si*100)/100);
  $('orgon').textContent=out.length?`${out.length} הוצאות · ${nr} עם קבלה`:'';
  $('orgb').textContent=so-si>0.005?`נשאר לקבל ${money(Math.round((so-si)*100)/100)}`:si-so>0.005?`הוחזר יותר ב-${money(Math.round((si-so)*100)/100)}`:out.length?'הכול הוחזר':'';
  $('orgpdf').disabled=!out.length;$('orgxl').disabled=!orgRows.length;
  $('orglist').innerHTML=orgRows.map(x=>`<div class="orr" data-id="${esc(x.id)}"><div><b>${esc(x.note||x.c)}</b><br><small>${new Date(x.t).toLocaleDateString('he-IL')} · ${esc(x.c)}${x.type==='e'?(x.receipt?' · יש קבלה':' · <span class="neg">אין קבלה</span>'):''}</small></div><span class="v${x.type==='i'?' pos':''}">${x.type==='i'?'+':''}${money(x.a)}</span>
    ${x.type==='e'?`<div class="acts">${x.receipt?'<button class="lb" type="button" data-ov>הצגת הקבלה</button>':''}<button class="lb" type="button" data-oa>${x.receipt?'החלפת קבלה':'צירוף קבלה'}</button></div>`:''}</div>`).join('')||'<p class="hint">אין הוצאות עמותה בתקופה הזו. כדי שהוצאה תופיע כאן, בחרו קטגוריה שיש בשמה "עמותה", למשל "הוצאות עמותה".</p>';
}
$('orgp').addEventListener('change',loadOrg);
$('orglist').addEventListener('click',async e=>{
  const r=e.target.closest('[data-id]');if(!r)return;const x=orgRows.find(z=>String(z.id)===r.dataset.id);if(!x)return;
  if(e.target.closest('[data-ov]')){const {data}=await sb.storage.from('receipts').createSignedUrl(x.receipt,3600);if(data&&data.signedUrl)zvOpen(data.signedUrl);else flash('לא ניתן לפתוח את התמונה');return}
  if(e.target.closest('[data-oa]')){orgUp=x;$('orgfile').value='';$('orgfile').click()}
});
/* תמונה מהטלפון: מוקטנת ל-JPEG (עד 2000 פיקסלים בצד הארוך) לפני העלאה */
function toJpeg(file,max=2000,q=0.85){
  return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{const s=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*s);c.height=Math.round(im.naturalHeight*s);
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?res(b):rej(new Error('jpeg')),'image/jpeg',q)};
    im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('image'))};im.src=u});
}
$('orgfile').addEventListener('change',async()=>{
  const f=$('orgfile').files[0],x=orgUp;orgUp=null;if(!f||!x)return;
  let blob;try{blob=await toJpeg(f)}catch(err){flash('לא ניתן לקרוא את התמונה');return}
  if(blob.size>4e6){flash('התמונה גדולה מדי');return}
  const d=new Date(),id=(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(16).slice(2)),path=`${d.getFullYear()}-${pad(d.getMonth()+1)}/${id}.jpg`;
  const up=await sb.storage.from('receipts').upload(path,blob,{contentType:'image/jpeg',upsert:false});
  if(up.error){flash('לא ניתן להעלות את התמונה. בדקו חיבור');return}
  const {error}=await sb.from('tx').update({receipt:path}).eq('id',x.id);
  if(error){sb.storage.from('receipts').remove([path]);flash('לא ניתן לצרף את הקבלה');return}
  flash('הקבלה צורפה');loadOrg();
});
$('orgxl').onclick=()=>{
  if(typeof XLSX==='undefined'){flash('הורדת אקסל לא זמינה כרגע');return}
  const so=orgRows.filter(x=>x.type==='e').reduce((t,x)=>t+x.a,0),si=orgRows.filter(x=>x.type==='i').reduce((t,x)=>t+x.a,0);
  const rows=[['תאריך','סוג','קטגוריה','פירוט','סכום','קבלה','נרשם על ידי'],...orgRows.map(x=>[new Date(x.t).toLocaleDateString('he-IL'),x.type==='i'?'החזר':'הוצאה',x.c,x.note||'',x.type==='i'?x.a:-x.a,x.receipt?'יש':'אין',x.by_name===IMPORT_BY?'טבלת אקסל':(x.by_name||'')]),[],['סך הוצאות','','','',-Math.round(so*100)/100],['סך החזרים','','','',Math.round(si*100)/100],['נשאר לקבל','','','',Math.round((so-si)*100)/100]];
  const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=[{wch:11},{wch:7},{wch:16},{wch:28},{wch:10},{wch:6},{wch:12}];
  const wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};XLSX.utils.book_append_sheet(wb,ws,'עמותה');
  dlBlob(new Blob([XLSX.write(wb,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`amuta-${$('orgp').value}.xlsx`);
};
/* PDF: כל עמוד הוא תמונת JPEG בגודל A4. עמוד סיכום, ואחריו קבלה בכל עמוד לפי סדר התאריכים */
function pdfFromJpegs(pages){
  const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const push=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);len+=b.length};
  const n=pages.length,kids=[];for(let i=0;i<n;i++)kids.push(`${3+i*3} 0 R`);
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj=(id,body)=>{offs[id]=len;push(`${id} 0 obj\n`);body();push('\nendobj\n')};
  obj(1,()=>push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2,()=>push(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`));
  pages.forEach((p,i)=>{const pid=3+i*3,cid=pid+1,iid=pid+2,W=595.28,H=841.89;
    const cs=`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(pid,()=>push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid} 0 R >>`));
    obj(cid,()=>push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(iid,()=>{push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);push(p.bytes);push('\nendstream')})});
  const total=3+n*3,xref=len;let x=`xref\n0 ${total}\n0000000000 65535 f \n`;
  for(let i=1;i<total;i++)x+=String(offs[i]).padStart(10,'0')+' 00000 n \n';
  push(x+`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts,{type:'application/pdf'});
}
const PW=1240,PH=1754; /* A4 ב-150 נקודות לאינץ' */
function pdfCanvas(){const c=document.createElement('canvas');c.width=PW;c.height=PH;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,PW,PH);g.fillStyle='#111';g.direction='rtl';g.textAlign='right';return [c,g]}
const pdfFont=(g,s,w)=>{g.font=`${w||400} ${s}px Heebo, Arial, sans-serif`};
async function canvasJpeg(c){const b=await new Promise(r=>c.toBlob(r,'image/jpeg',0.82));return {w:c.width,h:c.height,bytes:new Uint8Array(await b.arrayBuffer())}}
function fitText(g,t,w){t=String(t);if(g.measureText(t).width<=w)return t;while(t.length>1&&g.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'}
$('orgpdf').onclick=async()=>{
  const out=orgRows.filter(x=>x.type==='e');if(!out.length)return;
  const b=$('orgpdf');b.disabled=true;$('orgst').textContent='מכין את הקובץ…';
  try{
    await (document.fonts&&document.fonts.ready);
    const pages=[],M=90,R=PW-M,per=34,so=out.reduce((t,x)=>t+x.a,0),si=orgRows.filter(x=>x.type==='i').reduce((t,x)=>t+x.a,0);
    for(let s=0;s<out.length;s+=per){
      const [c,g]=pdfCanvas();let y=M+20;
      if(!s){pdfFont(g,44,700);g.fillText('הוצאות עמותה',R,y+30);pdfFont(g,26);g.fillStyle='#555';g.fillText(`${orgLabel()} · ${out.length} הוצאות · סך הכול ${money(Math.round(so*100)/100)}${si?` · הוחזר ${money(Math.round(si*100)/100)}`:''}`,R,y+80);g.fillText(`הופק ב-${new Date().toLocaleDateString('he-IL')}`,R,y+118);y+=170}
      pdfFont(g,22,700);g.fillStyle='#111';const cols=[R,R-170,R-660,R-860];
      ['תאריך','פירוט','קטגוריה','סכום'].forEach((t,i)=>g.fillText(t,cols[i],y));g.fillRect(M,y+14,PW-2*M,2);y+=50;
      pdfFont(g,22);
      out.slice(s,s+per).forEach((x,i)=>{g.fillStyle=i%2?'#fff':'#f4f6f8';g.fillRect(M,y-30,PW-2*M,40);g.fillStyle='#111';
        g.fillText(new Date(x.t).toLocaleDateString('he-IL'),cols[0],y);g.fillText(fitText(g,x.note||'—',460),cols[1],y);g.fillText(fitText(g,x.c,180),cols[2],y);
        g.textAlign='left';g.fillText(money(x.a)+(x.receipt?'':'  (ללא קבלה)'),M+10,y);g.textAlign='right';y+=40});
      pdfFont(g,18);g.fillStyle='#888';g.fillText(`עמוד ${pages.length+1}`,R,PH-50);
      pages.push(await canvasJpeg(c));
    }
    const wr=out.filter(x=>x.receipt);
    if(wr.length){
      const {data:urls}=await sb.storage.from('receipts').createSignedUrls(wr.map(x=>x.receipt),600);
      for(let i=0;i<wr.length;i++){
        const x=wr[i],u=urls&&urls[i]&&urls[i].signedUrl;$('orgst').textContent=`מוסיף קבלות… ${i+1} מתוך ${wr.length}`;
        const [c,g]=pdfCanvas();pdfFont(g,30,700);g.fillText(`${new Date(x.t).toLocaleDateString('he-IL')} · ${fitText(g,x.note||x.c,640)} · ${money(x.a)}`,R,M+20);
        pdfFont(g,20);g.fillStyle='#666';g.fillText(`קבלה ${i+1} מתוך ${wr.length} · ${x.c}`,R,M+58);
        try{
          if(!u)throw 0;const r=await fetch(u);if(!r.ok)throw 0;const bm=await createImageBitmap(await r.blob());
          const bw=PW-2*M,bh=PH-M-110-M,s=Math.min(bw/bm.width,bh/bm.height),w=bm.width*s,h=bm.height*s;
          g.drawImage(bm,M+(bw-w)/2,M+100+(bh-h)/2,w,h);bm.close&&bm.close();
        }catch(err){g.fillStyle='#b00';pdfFont(g,24);g.fillText('לא ניתן היה לטעון את תמונת הקבלה',R,M+160)}
        pages.push(await canvasJpeg(c));
      }
    }
    dlBlob(pdfFromJpegs(pages),`amuta-${$('orgp').value}.pdf`);
    $('orgst').textContent=`נוצר קובץ PDF עם ${pages.length} עמודים${out.length-wr.length?`. ל-${out.length-wr.length} הוצאות אין קבלה`:''}`;
  }catch(err){$('orgst').textContent='לא ניתן ליצור את הקובץ. נסו שוב'}
  finally{b.disabled=false}
};

/* ---------- דוחות חודשיים ---------- */
let reports=[];
const mKey=(y,m)=>y+'-'+pad(m+1),mLabel=k=>{const [y,m]=k.split('-').map(Number);return monthName(y,m-1)};
async function loadReports(){
  let q=await sb.from('reports').select('month,data,created_at').order('month',{ascending:false});
  if(q.error){$('rplist').innerHTML='<p class="hint">לא ניתן לטעון דוחות. בדקו חיבור.</p>';return}
  /* חודש שהסתיים ועדיין אין לו דוח (למשל לפני שהדוח האוטומטי רץ) נוצר עכשיו */
  const n=new Date();
  const prevKey=n.getMonth()===0?(n.getFullYear()-1)+'-12':mKey(n.getFullYear(),n.getMonth()-1);
  const have=new Set(q.data.map(r=>r.month));
  if(!have.has(prevKey)&&allTx.some(x=>{const d=new Date(x.t);return mKey(d.getFullYear(),d.getMonth())===prevKey})){await sb.rpc('build_report',{m:prevKey});q=await sb.from('reports').select('month,data,created_at').order('month',{ascending:false})}
  reports=q.data||[];renderReports();
}
function renderReports(){
  $('rplist').innerHTML=reports.map(r=>{const d=r.data,sv=d.income-d.expense;return `<button class="rpi" type="button" data-m="${esc(r.month)}"><span><b>${mLabel(r.month)}</b>${d.partial?' <small style="display:inline">(ביניים)</small>':''}<small>הוצאות ${money(Number(d.expense))} · הכנסות ${money(Number(d.income))}</small></span><b class="${sv<0?'neg':''}">${sMoney(sv)}</b></button>`}).join('')||'<p class="hint" style="text-align:center">עדיין אין דוחות. הדוח הראשון ייווצר בתחילת החודש הבא, או בלחיצה על הכפתור למעלה.</p>';
}
$('rpnow').onclick=async()=>{
  const n=new Date(),k=mKey(n.getFullYear(),n.getMonth());
  $('rpnow').disabled=true;const {error}=await sb.rpc('build_report',{m:k});$('rpnow').disabled=false;
  if(error){flash('לא ניתן להפיק דוח. בדקו חיבור');return}
  await loadReports();rpOpen(k);
};
$('rplist').addEventListener('click',e=>{const b=e.target.closest('.rpi');if(b)rpOpen(b.dataset.m)});
function rpClose(){$('rpview').hidden=true;$('rplist').hidden=false;$('rpnow').closest('section').hidden=false;scrollTo(0,0)}
function rpOpen(k){
  const r=reports.find(x=>x.month===k);if(!r) return;
  const d=r.data,num=v=>Number(v)||0,inc=num(d.income),exp=num(d.expense),sv=inc-exp,pe=num(d.prev_expense),pi=num(d.prev_income),tg=num(d.target);
  const ch=(a,b)=>b>0?Math.round((a-b)/b*100):null,arrow=(a,b,good)=>{const c=ch(a,b);if(c===null)return '';const up=c>0;return `<small class="${(up===good)?'dn2':'up'}">${up?'▲':'▼'} ${Math.abs(c)}%</small>`};
  const cats=(d.cats||[]).filter(c=>num(c.a)>0||num(c.prev)>0);
  const over=cats.filter(c=>num(c.target)>0&&num(c.a)>num(c.target));
  const tips=[];
  if(sv>0&&inc>0) tips.push(`נחסכו ${Math.round(sv/inc*100)}% מההכנסות.`);
  if(sv<0) tips.push(`ההוצאות היו גבוהות מההכנסות ב-${money(-sv)}.`);
  if(tg>0) tips.push(exp<=tg?`נשארתם ${money(tg-exp)} מתחת לתקציב.`:`חריגה של ${money(exp-tg)} מהתקציב.`);
  over.forEach(c=>tips.push(`חריגה ביעד של ${c.c}: ${money(num(c.a))} מתוך ${money(num(c.target))}.`));
  const jump=cats.filter(c=>num(c.prev)>0&&num(c.a)>num(c.prev)*1.25&&num(c.a)-num(c.prev)>100).sort((a,b)=>(num(b.a)-num(b.prev))-(num(a.a)-num(a.prev)))[0];
  if(jump) tips.push(`העלייה הגדולה ביותר: ${jump.c}, ${money(num(jump.a)-num(jump.prev))} יותר מהחודש הקודם.`);
  const by=Object.entries(d.by||{}).map(([n,c])=>`${esc(n)}: ${c}`).join(' · ');
  $('rpview').innerHTML=`<section class="card"><div class="lh"><h2 style="margin:0">${mLabel(k)}${d.partial?' (ביניים)':''}</h2><button class="pill sm" id="rpx" type="button">לכל הדוחות</button></div>
    <div class="two"><div><small>הכנסות</small><b>${money(inc)}</b>${arrow(inc,pi,true)}</div><div><small>הוצאות</small><b>${money(exp)}</b>${arrow(exp,pe,false)}</div></div>
    <div class="two"><div><small>נחסך</small><b class="${sv<0?'neg':''}">${sMoney(sv)}</b><small>${inc>0?Math.round(sv/inc*100)+'% מההכנסות':''}</small></div><div><small>תקציב</small><b>${tg>0?money(tg):'—'}</b><small class="${tg>0&&exp>tg?'neg':''}">${tg>0?(exp<=tg?'נשארו '+money(tg-exp):'חריגה '+money(exp-tg)):''}</small></div></div>
    ${tips.length?`<h3 class="svh">בקצרה</h3><ul class="hint" style="padding-inline-start:18px;margin:6px 0">${tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}
  </section>
  <section class="card"><h2>הוצאות לפי קטגוריה</h2><table class="rptab"><thead><tr><th>קטגוריה</th><th class="n">החודש</th><th class="n">חודש קודם</th></tr></thead><tbody>${cats.map(c=>`<tr><td>${esc(c.c)}${num(c.target)>0?`<br><small class="${num(c.a)>num(c.target)?'neg':'hint'}">יעד ${money(num(c.target))}</small>`:''}</td><td class="n">${money(num(c.a))} ${arrow(num(c.a),num(c.prev),false)}</td><td class="n">${money(num(c.prev))}</td></tr>`).join('')||'<tr><td colspan="3" class="hint">אין הוצאות</td></tr>'}</tbody></table></section>
  <section class="card"><h2>הכנסות</h2>${(d.incomes||[]).map(x=>`<div class="srow"><span>${esc(x.c)}</span><b>${money(num(x.a))}</b></div>`).join('')||'<p class="hint">אין הכנסות</p>'}</section>
  <section class="card"><h2>5 ההוצאות הגדולות</h2>${(d.top||[]).map(x=>`<div class="srow"><span>${esc(x.c)}${x.note?' · '+esc(String(x.note).slice(0,40)):''}<br><small class="hint">${new Date(Number(x.t)).toLocaleDateString('he-IL')}</small></span><b>${money(num(x.a))}</b></div>`).join('')||'<p class="hint">אין</p>'}</section>
  <section class="card"><h2>עוד</h2>
    <div class="srow"><span>הוצאות עבור אנשים</span><b>${money(num(d.people&&d.people.out))}</b></div>
    <div class="srow"><span>החזרים שהתקבלו</span><b>${money(num(d.people&&d.people.in))}</b></div>
    <div class="srow"><span>הופקד ליעדי חיסכון</span><b>${sMoney(num(d.goals))}</b></div>
    <div class="srow"><span>תנועות שתועדו</span><b>${num(d.count)}</b></div>
    ${by?`<p class="hint">${by}</p>`:''}
    <button class="btn" id="rpxl" type="button" style="width:100%;margin-top:10px">הורדה כקובץ Excel</button>
    <p class="hint">הופק ${new Date(r.created_at).toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'})}</p>
  </section>`;
  $('rplist').hidden=true;$('rpnow').closest('section').hidden=true;$('rpview').hidden=false;scrollTo(0,0);
  $('rpx').onclick=rpClose;
  $('rpxl').onclick=()=>{
    const rows=[['דוח חודשי',mLabel(k)+(d.partial?' (ביניים)':'')],[],['הכנסות',inc],['הוצאות',exp],['נחסך',sv],['תקציב',tg||''],[],['קטגוריה','החודש','חודש קודם','יעד'],...cats.map(c=>[c.c,num(c.a),num(c.prev),num(c.target)||'']),[],['הכנסות לפי מקור'],...(d.incomes||[]).map(x=>[x.c,num(x.a)])];
    const ws=XLSX.utils.aoa_to_sheet(rows),wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};XLSX.utils.book_append_sheet(wb,ws,'דוח');
    dlBlob(new Blob([XLSX.write(wb,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`report-${k}.xlsx`);
  };
}
function dlBlob(blob,name){const url=URL.createObjectURL(blob),l=document.createElement('a');l.href=url;l.download=name;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)}

/* ---------- גיבויים ---------- */
async function loadBackups(){
  const {data,error}=await sb.rpc('backup_list');
  if(error){$('bklist').innerHTML='<p class="hint">לא ניתן לטעון את רשימת הגיבויים.</p>';return}
  $('bksum').textContent=data&&data.length?`גיבוי אחרון: ${new Date(data[0].taken_at).toLocaleString('he-IL',{dateStyle:'medium',timeStyle:'short'})}`:'עדיין אין גיבויים';
  $('bklist').innerHTML=(data||[]).slice(0,6).map(b=>`<div class="li"><div><b>${new Date(b.taken_at).toLocaleString('he-IL',{dateStyle:'medium',timeStyle:'short'})}</b><br><small>${Math.max(1,Math.round(b.bytes/1024))} KB</small></div><div style="display:flex;gap:6px"><button class="lb" data-bk="${b.id}" data-f="xlsx">Excel</button><button class="lb" data-bk="${b.id}" data-f="json">JSON</button></div></div>`).join('')||'<p class="hint">עדיין אין גיבויים. הראשון ייווצר בשבת הקרובה, או בלחיצה על "גיבוי עכשיו".</p>';
}
$('bknow').onclick=async()=>{$('bknow').disabled=true;const {error}=await sb.rpc('take_backup');$('bknow').disabled=false;if(error){flash('הגיבוי נכשל. בדקו חיבור');return}flash('נשמר גיבוי');loadBackups()};
$('bklist').addEventListener('click',async e=>{
  const b=e.target.closest('[data-bk]');if(!b) return;
  const {data,error}=await sb.rpc('backup_get',{bid:Number(b.dataset.bk)});
  if(error||!data){flash('לא ניתן להוריד את הגיבוי');return}
  const day=new Date().toISOString().slice(0,10);
  if(b.dataset.f==='json'){dlBlob(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}),`budget-backup-${day}.json`);return}
  const wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};
  Object.entries(data).forEach(([name,rows])=>{
    const flat=(rows||[]).map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v!==null&&typeof v==='object'?JSON.stringify(v):v])));
    XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(flat.length?flat:[{}]),name.slice(0,31));
  });
  dlBlob(new Blob([XLSX.write(wb,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`budget-backup-${day}.xlsx`);
});

/* ---------- חיסכון: כמה נשאר מההכנסות, כמה נשאר מהתקציב, ומה נצבר לאורך החודשים ---------- */
/* סכום עם סימן מינוס במקום הנכון גם בטקסט מימין לשמאל */
const sMoney=n=>`<bdi dir="ltr">${n<0?'−':''}${money(Math.abs(n))}</bdi>`;
function renderSav(exp,inc){
  const cur=isCur(),sv=inc-exp;
  $('svt').textContent=cur?'חיסכון החודש':'חיסכון ב'+monthName(viewY,viewM);
  $('svm').innerHTML=sMoney(sv);$('svm').classList.toggle('neg',sv<0);
  $('svp').textContent=inc>0?(sv>=0?`${Math.round(sv/inc*100)}% מההכנסות`:`הוצאתם ${money(-sv)} יותר מההכנסות`):'עוד לא תועדו הכנסות';
  if(target>0){
    const left=target-exp;
    $('svb').textContent=left>=0?money(left):'−'+money(-left);$('svb').classList.toggle('neg',left<0);
    $('svbp').textContent=(left>=0?`מתוך ${money(target)} (נוצלו ${Math.round(exp/target*100)}%)`:`חריגה מתקציב של ${money(target)}`)+(fundsMonthly()>0?`. כדאי להשאיר ${money(Math.round(fundsMonthly()))} לקופות השנתיות`:'');
    $('svbarw').hidden=false;$('svbar').style.width=Math.min(100,exp/target*100)+'%';$('svbar').classList.toggle('over',exp>target);
  }else{$('svb').textContent='—';$('svb').classList.remove('neg');$('svbp').textContent='אפשר להגדיר תקציב בהגדרות';$('svbarw').hidden=true}
  /* לפי חודשים, מהחודש הראשון שיש בו תנועות ועד החודש הנוכחי */
  const now=new Date(),by={};
  allTx.forEach(x=>{if(isOff(x))return;const d=new Date(x.t),k=d.getFullYear()*12+d.getMonth(),r=by[k]||(by[k]={i:0,e:0});if(x.type==='i')r.i+=x.a;else r.e+=x.a});
  const ks=Object.keys(by).map(Number),last=now.getFullYear()*12+now.getMonth();
  if(!ks.length){$('svall').textContent=money(0);$('svalln').textContent='';$('svavg').textContent=money(0);$('svavgp').textContent='';$('svchart').innerHTML='';$('svlist').innerHTML='<p class="hint">עדיין אין תנועות.</p>';return}
  const first=Math.min(...ks),months=[];let run=0;
  for(let k=first;k<=Math.max(last,Math.max(...ks));k++){const r=by[k]||{i:0,e:0},s=r.i-r.e;run+=s;months.push({k,y:Math.floor(k/12),m:k%12,i:r.i,e:r.e,s,run})}
  const tot=run,ti=months.reduce((t,x)=>t+x.i,0);
  $('svall').innerHTML=sMoney(tot);$('svall').classList.toggle('neg',tot<0);
  $('svalln').textContent=`ב-${months.length} ${months.length===1?'חודש':'חודשים'}`+(ti>0?`, ${Math.round(tot/ti*100)}% מההכנסות`:'');
  const avg=tot/months.length;$('svavg').innerHTML=sMoney(Math.round(avg));$('svavg').classList.toggle('neg',avg<0);
  $('svavgp').textContent=months.filter(x=>x.s>0).length+' חודשים עם חיסכון';
  /* גרף עמודות: 12 החודשים האחרונים */
  /* קו האפס ממוקם לפי היחס בין החודש הכי חיובי לחודש הכי שלילי, כדי שלא יישאר שטח ריק */
  const sh=months.slice(-12),W=320,H=110,pad=16,bw=W/sh.length;
  const up=Math.max(0,...sh.map(x=>x.s)),dn=Math.max(0,...sh.map(x=>-x.s)),span=Math.max(1,up+dn);
  const sc=(H-8)/span,zy=4+up*sc;
  const short=new Intl.DateTimeFormat('he-IL',{month:'short'});
  let svg=`<svg viewBox="0 0 ${W} ${H+pad}" aria-hidden="true">`;
  sh.forEach((x,i)=>{
    const hgt=Math.max(x.s?2:0,Math.abs(x.s)*sc),X=W-(i+1)*bw+bw*0.18,y=x.s>=0?zy-hgt:zy;
    svg+=`<rect class="${x.s>=0?'pos':'negb'}" x="${X.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw*0.64).toFixed(1)}" height="${hgt.toFixed(1)}" rx="2"><title>${monthName(x.y,x.m)}: ${money(x.s)}</title></rect>`;
    svg+=`<text x="${(X+bw*0.32).toFixed(1)}" y="${H+pad-2}" text-anchor="middle">${short.format(new Date(x.y,x.m,1))}</text>`;
  });
  svg+=`<line class="zero" x1="0" x2="${W}" y1="${zy}" y2="${zy}"/></svg>`;
  $('svchart').innerHTML=svg;
  $('svchart').setAttribute('aria-label','חיסכון לפי חודש: '+sh.map(x=>monthName(x.y,x.m)+' '+money(x.s)).join(', '));
  $('svlist').innerHTML=months.slice().reverse().map(x=>`<div class="svr"><span>${monthName(x.y,x.m)}</span><b class="${x.s<0?'neg':''}">${sMoney(x.s)}</b><span>מצטבר ${sMoney(x.run)}</span><small>הכנסות ${money(x.i)} · הוצאות ${money(x.e)}</small></div>`).join('');
}

/* ---------- הוצאות עבור אנשים: כמה יצא, כמה חזר, וממי עוד צריך לקבל ---------- */
let pPerson=null;
function pplSet(d){
  pdir=d;$('pdo').setAttribute('aria-pressed',String(d==='out'));$('pdi').setAttribute('aria-pressed',String(d==='in'));
  $('pmeth').hidden=d!=='in'; /* דרך ההחזר: ביט, העברה בנקאית וכו' */
}
function methSet(m){pmeth=m;$('pmeth').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===m)))}
$('pdo').onclick=()=>pplSet('out');$('pdi').onclick=()=>pplSet('in');
$('pmeth').addEventListener('click',e=>{const b=e.target.closest('button');if(b)methSet(b.textContent)});
methSet('ביט');
$('pamt').addEventListener('input',()=>clean($('pamt')));
const pOpen=on=>{$('pform').hidden=!on;$('padd').setAttribute('aria-expanded',String(on));$('padd').textContent=on?'סגירה':'תיעוד';if(on)$('pamt').focus()};
$('padd').onclick=()=>pOpen($('pform').hidden);
$('psave').onclick=async()=>{
  const a=parseFloat($('pamt').value);if(!(a>0)){flash('הקלידו סכום');$('pamt').focus();return}
  const name=$('pname').value.replace(/\s+/g,' ').trim();if(!name){flash('למי או ממי?');$('pname').focus();return}
  const inn=pdir==='in',extra=$('pnote').value.trim(),note=[name,inn?pmeth:'',extra].filter(Boolean).join(' · ');
  const o={type:inn?'i':'e',a,c:inn?P_IN:P_OUT,t:Date.now(),person:name,method:inn?pmeth:null,note};
  if(await addTx(o)){
    $('pamt').value='';$('pnote').value='';
    flash(pdir==='in'?`נרשם: ${money(a)} חזרו מ${name} (${pmeth})`:`נרשם: ${money(a)} עבור ${name}`,true);
  }
};
function renderPpl(){
  const out=pplTx.filter(x=>x.c===P_OUT),inn=pplTx.filter(x=>x.c===P_IN);
  const so=out.reduce((s,x)=>s+x.a,0),si=inn.reduce((s,x)=>s+x.a,0),p=so>0?Math.min(1,si/so):0;
  $('pout').textContent=money(so);$('pin').textContent=money(si);
  $('poutn').textContent=out.length?`${out.length} ${out.length===1?'תשלום':'תשלומים'}`:'';
  $('pinn').textContent=inn.length?`${inn.length} ${inn.length===1?'החזר':'החזרים'}`:'';
  $('pbar').style.width=(p*100)+'%';$('pbar').classList.toggle('over',si>so+0.005);
  $('pinfo').textContent=!pplTx.length?'כשמשלמים עבור מישהו או מקבלים ממנו כסף בחזרה, מתעדים כאן. הסכומים לא נספרים בהוצאות ובהכנסות של הבית.'
    :so-si>0.005?`חזרו ${Math.round(si/so*100)}%. נשאר לקבל ${money(so-si)}`:si-so>0.005?`חזר ${money(si-so)} יותר ממה שיצא`:'הכול חזר';
  /* לפי אדם */
  const by={};
  pplTx.forEach(x=>{const n=(x.person||'ללא שם').trim(),r=by[n]||(by[n]={n,o:0,i:0,last:0,m:{}});if(x.c===P_OUT)r.o+=x.a;else{r.i+=x.a;if(x.method)r.m[x.method]=(r.m[x.method]||0)+x.a}if(x.t>r.last)r.last=x.t});
  const ppl=Object.values(by).sort((a,b)=>(b.o-b.i)-(a.o-a.i)||b.last-a.last);
  $('pnames').innerHTML=ppl.map(r=>`<option value="${esc(r.n)}">`).join('');
  let h=ppl.length?'<h3>לפי אדם</h3>'+ppl.map(r=>{
    const d=r.o-r.i,ms=Object.keys(r.m).map(k=>`${k} ${money(r.m[k])}`).join(', ');
    return `<button type="button" class="pp" data-p="${esc(r.n)}"><span><b>${esc(r.n)}</b><small>יצא ${money(r.o)} · חזר ${money(r.i)}${ms?' ('+esc(ms)+')':''}</small></span><b class="${d>0.005?'due':'ok'}">${d>0.005?'חייב '+money(d):d<-0.005?'עודף '+money(-d):'סגור'}</b></button>`;
  }).join(''):'';
  if(pPerson&&by[pPerson]){
    const rows=pplTx.filter(x=>(x.person||'ללא שם').trim()===pPerson);
    h+=`<h3>התנועות של ${esc(pPerson)}</h3>`+rows.map(logRow).join('');
  }
  $('plist').innerHTML=h;
}
$('plist').addEventListener('click',e=>{
  if(e.target.closest('.lb')) return logClick(e);
  const b=e.target.closest('.pp');if(!b) return;
  pPerson=pPerson===b.dataset.p?null:b.dataset.p;$('pname').value=b.dataset.p;renderPpl();
});

/* ---------- החיובים של קטגוריה אחת בחודש המוצג ---------- */
let cvCat=null;
function openCat(c){cvCat=c;renderCat();$('cv').hidden=false;$('cvx').focus()}
function closeCat(){cvCat=null;$('cv').hidden=true}
function renderCat(){
  if(cvCat==null) return;
  const rows=tx.filter(x=>x.type==='e'&&x.c===cvCat).sort((a,b)=>b.t-a.t),live=rows.filter(x=>!x.del);
  const sum=live.reduce((s,x)=>s+Number(x.a),0),t=Number(catT[cvCat])||0;
  $('cvt').textContent=cvCat;
  $('cvs').textContent=(isCur()?'החודש':monthName(viewY,viewM))+': '+(live.length?`${live.length} ${live.length===1?'חיוב':'חיובים'}, סך הכול ${money(sum)}`:'אין חיובים')+(t>0?` · יעד ${money(t)}`:'');
  $('cvl').innerHTML=rows.length?rows.map(logRow).join(''):'<p class="empty">אין חיובים בקטגוריה הזו בחודש הזה.</p>';
}
$('cvx').onclick=closeCat;
$('cv').addEventListener('click',e=>{if(e.target===$('cv'))closeCat()});
/* לחיצה על קטגוריה: בשורות של החלוקה, בעוגה וביעדים */
['legend','pie','ct'].forEach(id=>$(id).addEventListener('click',e=>{const el=e.target.closest('[data-cat]');if(el)openCat(el.dataset.cat)}));
$('more').onclick=()=>{logN+=20;render()};

/* ---------- Apple Pay popup ---------- */
function parseAmt(v){
  v=String(v||'').replace(/[^\d.,]/g,'');
  if(v.includes(',')&&v.includes('.')) v=v.lastIndexOf(',')>v.lastIndexOf('.')?v.replace(/\./g,'').replace(',','.'):v.replace(/,/g,'');
  else if(v.includes(',')) v=/,\d{1,2}$/.test(v)?v.replace(',','.'):v.replace(/,/g,'');
  return parseFloat(v)||0;
}
let apSug=null;
function apSuggest(){
  const c=rules[nm($('apm').value)];
  apSug=c&&CATS.includes(c)?c:null;
  $('apsug').hidden=!apSug;
  if(apSug) $('apone').textContent='שמירה ב'+apSug;
  $('aphint').textContent=apSug?'או בחרו קטגוריה אחרת:':'בחרו קטגוריה כדי לשמור את ההוצאה';
}
function apayCheck(){
  const p=lget('budget-pending',null);
  if(!p||!authed) return;
  $('apamt').value=p.a||''; $('apm').value=p.m||''; apSuggest(); $('ap').hidden=false;
}
function closeAp(){$('ap').hidden=true;lset('budget-pending',null)}
async function apSave(cat){
  const a=parseFloat($('apamt').value); if(!(a>0)){flash('הקלידו סכום');return}
  const merchant=$('apm').value.trim();
  if(await addTx({type:'e',a,c:cat,t:Date.now(),note:merchant})){
    if(merchant) await saveRule(merchant,cat);
    closeAp(); flash(`נשמרו ${money(a)} ב${cat}`,true);
  }
}
$('apamt').addEventListener('input',()=>clean($('apamt')));
$('apm').addEventListener('input',apSuggest);
$('apusr').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setUser(b.dataset.u)});
$('apx').onclick=closeAp;
$('apone').onclick=()=>{if(apSug)apSave(apSug)};
$('apgrid').addEventListener('click',e=>{const b=e.target.closest('button');if(b)apSave(CATS[+b.dataset.i])});
$('ct').addEventListener('keydown',e=>{const el=e.target.closest('[data-cat]');if(el&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openCat(el.dataset.cat)}});
addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('cv').hidden&&$('ed').hidden&&$('rv').hidden&&$('zv').hidden&&$('sc').hidden){closeCat();return}if(!$('zv').hidden)zvClose();else if(!$('sc').hidden)$('scx').click();else if(!$('rv').hidden)closeRv();else if(!$('ed').hidden)closeEdit();else if(!$('ap').hidden)closeAp()}});

/* ---------- settings ---------- */
const VIEWS={settings:'v-set',more:'v-more',receipts:'v-rc',prices:'v-pr',goals:'v-gl',reports:'v-rp',import:'v-im',docs:'v-dc',learn:'v-lrn',merchants:'v-mr',retro:'v-rt',reset:'v-rs',org:'v-org',subs:'v-sb',funds:'v-fn',close:'v-cl'};
function show(){
  const cur=VIEWS[location.hash.slice(1)]||'v-home';
  $('v-login').hidden=authed||mfaNeed; $('v-mfa').hidden=!mfaNeed;
  ['v-home','v-set','v-more','v-rc','v-pr','v-gl','v-rp','v-im','v-dc','v-lrn','v-mr','v-rt','v-rs','v-org','v-sb','v-fn','v-cl'].forEach(id=>{$(id).hidden=!authed||id!==cur});
  window.scrollTo(0,0);
  if(cur==='v-rc'&&authed){loadReceipts();loadItems()}
  if(cur==='v-pr'&&authed) renderPrices();
  if(cur==='v-gl'&&authed) loadGoals();
  if(cur==='v-rp'&&authed) loadReports();
  if(cur==='v-dc'&&authed) loadDocs();
  if(cur==='v-set'&&authed){loadBackups();loadKeys();setInfoCounts()}
  if(cur==='v-lrn'&&authed) renderLearn();
  if(cur==='v-rt'&&authed) rtSet(rtMode);
  if(cur==='v-rs'&&authed) rsInit();
  if(cur==='v-mr'&&authed){$('mrq').value='';renderMr()}
  if(cur==='v-sb'&&authed) loadSubs();
  if(cur==='v-org'&&authed) loadOrg();
  $('scrnav').hidden=!(authed&&cur==='v-home');document.body.classList.toggle('hasnav',!$('scrnav').hidden);
  if(cur==='v-more'&&authed) moreInfo();
  if(cur==='v-fn'&&authed) loadFunds();
  if(cur==='v-cl'&&authed) clInit();
  if(cur!=='v-rc'&&tw&&!rcBusy){tw.terminate();tw=null} /* משחרר זיכרון של מנוע הקריאה */
}
$('gear').onclick=()=>{location.hash='settings'};
$('back').onclick=()=>{location.hash='home'};
$('morebtn').onclick=()=>{location.hash='more'};
$('mrback').onclick=()=>{location.hash='home'};
let rcFrom='more'; /* חזרה מקבלות: למסך שממנו הגיעו */
$('nvrc').onclick=()=>{rcFrom='more';location.hash='receipts'};
$('navrc').onclick=()=>{rcFrom='home';location.hash='receipts'};

$('nvpr').onclick=()=>{location.hash='prices'};
$('nvgl').onclick=()=>{location.hash='goals'};
$('nvim').onclick=()=>{location.hash='import'};
$('nvdc').onclick=()=>{location.hash='docs'};
$('imback').onclick=()=>{location.hash='more'};
$('dcback').onclick=()=>{location.hash='more'};
$('nvrp').onclick=()=>{location.hash='reports'};
$('nvcl').onclick=()=>{clFrom='more';location.hash='close'};
$('nvsb').onclick=()=>{location.hash='subs'};
$('nvfn').onclick=()=>{location.hash='funds'};
$('nvorg').onclick=()=>{location.hash='org'};
$('orgback').onclick=()=>{location.hash='more'};
$('sbback').onclick=()=>{location.hash='more'};
$('fnback').onclick=()=>{location.hash='more'};
$('clback').onclick=()=>{location.hash=clFrom};
$('clopen').onclick=()=>{clFrom='home';clPick=clDefault();location.hash='close'};
$('glback').onclick=()=>{location.hash='more'};
$('rpback').onclick=()=>{if(!$('rpview').hidden){rpClose();return}location.hash='more'};
$('prback').onclick=()=>{location.hash='more'};
$('rcback').onclick=()=>{location.hash=rcFrom};
addEventListener('hashchange',show);

async function saveSettings(patch,okMsg){
  const {error}=await sb.from('settings').upsert({id:'main',...patch});
  if(error){flash('לא ניתן לשמור. בדקו חיבור לאינטרנט');return false}
  if(okMsg) flash(okMsg); return true;
}
$('tgt').addEventListener('input',()=>clean($('tgt')));
$('tgt').addEventListener('change',async()=>{
  const n=parseFloat($('tgt').value)||0;
  if(await saveSettings({target:n},n?`היעד נשמר: ${money(n)}`:'היעד נוקה')){target=n;render()}
});

/* יעד לכל קטגוריה */
$('ctset').addEventListener('input',e=>{if(e.target.matches('input'))clean(e.target)});
$('ctset').addEventListener('change',async()=>{
  const o={};
  $('ctset').querySelectorAll('input').forEach(i=>{const n=parseFloat(i.value);if(n>0)o[i.dataset.c]=n});
  if(await saveSettings({cat_targets:o},'היעדים נשמרו')){catT=o;render()}
});

/* הוראות קבע */
let rtype='e';
function fillRC(){$('rc').innerHTML=(rtype==='i'?ICATS:CATS).map(c=>`<option>${esc(c)}</option>`).join('')}
fillRC();
$('rday').innerHTML=Array.from({length:28},(_,i)=>`<option value="${i+1}">ביום ${i+1} בחודש</option>`).join('');
$('rte').onclick=()=>{rtype='e';$('rte').setAttribute('aria-pressed','true');$('rti').setAttribute('aria-pressed','false');fillRC()};
$('rti').onclick=()=>{rtype='i';$('rti').setAttribute('aria-pressed','true');$('rte').setAttribute('aria-pressed','false');fillRC()};
$('ra').addEventListener('input',()=>clean($('ra')));
$('radd').onclick=async()=>{
  const a=parseFloat($('ra').value); if(!(a>0)){flash('הקלידו סכום חודשי');return}
  if(!user){flash('בחרו קודם מי מתעד');return}
  const {error}=await sb.from('recurring').insert({type:rtype,c:$('rc').value,a,day:+$('rday').value,auto:$('rauto').checked,created_by:user});
  if(error){flash('לא ניתן לשמור. בדקו חיבור לאינטרנט');return}
  $('ra').value=''; flash('הוראת הקבע נוספה'); await load();
};
let armed=null;
$('rlist').addEventListener('click',async e=>{
  const b=e.target.closest('.lb'); if(!b) return;
  const id=b.dataset.id,r=recs.find(x=>x.id===id); if(!r) return;
  if(b.dataset.act==='tog'){
    const {error}=await sb.from('recurring').update({active:!r.active}).eq('id',id);
    if(error) flash('לא ניתן לעדכן'); else await load();
  }else{
    if(armed!==id){armed=id;b.textContent='לחצו שוב למחיקה';setTimeout(()=>{if(armed===id){armed=null;b.textContent='מחיקה'}},4000);return}
    armed=null;
    const {error}=await sb.from('recurring').delete().eq('id',id);
    if(error) flash('לא ניתן למחוק'); else {flash('הוראת הקבע נמחקה. תנועות שכבר נוספו נשארו');await load()}
  }
});
$('mrlist').addEventListener('click',async e=>{
  const b=e.target.closest('.lb[data-m]'); if(!b||!confirmTwice(b,'למחוק?')) return;
  const {error}=await sb.from('merchant_rules').delete().eq('merchant',b.dataset.m);
  if(error) flash('לא ניתן למחוק'); else {delete rules[b.dataset.m];catModelAt=0;flash('בית העסק נמחק מהרשימה');renderMr();await load()}
});
/* בונה מחדש את כל המקומות שמציגים את רשימת הקטגוריות */
function buildCats(){
  const btns=l=>l.map((c,i)=>`<button type="button" data-i="${i}">${esc(c)}</button>`).join('');
  $('grid').innerHTML=btns(CATS);$('igrid').innerHTML=btns(ICATS);$('apgrid').innerHTML=btns(CATS);
  $('ctset').innerHTML=CATS.map(c=>`<div class="ct"><span>${esc(c)}</span><input class="txt" type="text" inputmode="decimal" data-c="${esc(c)}" placeholder="ללא יעד" aria-label="יעד ל${esc(c)}"></div>`).join('');
  fillRC();
}
const cleanList=a=>Array.isArray(a)?a.map(s=>String(s||'').trim()).filter(Boolean).slice(0,60):[];
function setBase(c,m){
  const e=cleanList(c&&c.e),i=cleanList(c&&c.i),mm=cleanList(m).slice(0,6);
  if(!e.includes(DON)) e.push(DON);
  const ch=JSON.stringify([e,i])!==JSON.stringify([BASE_CATS,BASE_ICATS]);
  BASE_CATS=e;BASE_ICATS=i;
  if(JSON.stringify(mm)!==JSON.stringify(MEMBERS)){MEMBERS=mm;buildMembers()}
  return ch;
}
function setCustom(v,force){
  const n={e:cleanList(v&&v.e),i:cleanList(v&&v.i)};
  if(!force&&JSON.stringify(n)===JSON.stringify(customCats)) return;
  customCats=n;
  const before=JSON.stringify([CATS,ICATS]);
  CATS.splice(0,CATS.length,...BASE_CATS,...n.e.filter(c=>!BASE_CATS.includes(c)));
  ICATS.splice(0,ICATS.length,...BASE_ICATS,...n.i.filter(c=>!BASE_ICATS.includes(c)));
  if(JSON.stringify([CATS,ICATS])!==before){buildCats();if(!$('ap').hidden)apSuggest()}
}
/* כפתורי "מי מתעד" נבנים משמות בני הבית */
function buildMembers(){
  const html=MEMBERS.map(n=>`<button type="button" data-u="${esc(n)}" aria-pressed="false">${esc(n)}</button>`).join('');
  ['usr','apusr','rcusr'].forEach(id=>{$(id).innerHTML=html});
  if(meName&&MEMBERS.includes(meName)&&(!user||!MEMBERS.includes(user))) user=meName;
  setUser(user);
}
/* הוספת קטגוריה ומחיקה של קטגוריה שנוספה */
let nctype='e';
const ncSet=t=>{nctype=t;$('nce').setAttribute('aria-pressed',String(t==='e'));$('nci').setAttribute('aria-pressed',String(t==='i'))};
$('nce').onclick=()=>ncSet('e');$('nci').onclick=()=>ncSet('i');
async function addCat(){
  const name=$('ncn').value.replace(/\s+/g,' ').trim();
  if(!name){$('ncn').focus();return}
  if(name.length>24){flash('שם קצר יותר, עד 24 תווים');return}
  if(CATS.includes(name)||ICATS.includes(name)){flash('כבר יש קטגוריה בשם הזה');return}
  const n={e:customCats.e.slice(),i:customCats.i.slice()};n[nctype].push(name);
  if(await saveSettings({custom_cats:n},`הקטגוריה "${name}" נוספה`)){setCustom(n);$('ncn').value='';renderSettings();render()}
}
$('ncadd').onclick=addCat;
$('ncn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addCat()}});
$('nclist').addEventListener('click',async e=>{
  const b=e.target.closest('.lb');if(!b) return;
  const t=b.dataset.t,c=b.dataset.c;
  /* קטגוריה שיש בה תנועות או הוראות קבע לא נמחקת, כדי שלא ייעלמו מהחלוקה ומהדוחות */
  const q=await sb.from('tx').select('id',{count:'exact',head:true}).eq('c',c).eq('type',t);
  if(q.error){flash('לא ניתן לבדוק. בדקו חיבור לאינטרנט');return}
  if((q.count||0)>0||recs.some(r=>r.c===c&&r.type===t)){flash(`יש תנועות בקטגוריה "${c}", ולכן אי אפשר למחוק אותה`);return}
  const n={e:customCats.e.filter(x=>!(t==='e'&&x===c)),i:customCats.i.filter(x=>!(t==='i'&&x===c))};
  if(await saveSettings({custom_cats:n},`הקטגוריה "${c}" נמחקה`)){setCustom(n);renderSettings();render()}
});
buildCats();
function renderSettings(){
  const cl=[...customCats.e.map(c=>['e',c]),...customCats.i.map(c=>['i',c])];
  $('nclist').innerHTML=cl.length?cl.map(([t,c])=>`<div class="li"><div><b>${esc(c)}</b><br><small>${t==='i'?'הכנסה':'הוצאה'}</small></div><button class="lb" data-t="${t}" data-c="${esc(c)}">מחיקה</button></div>`).join(''):'<p class="hint" style="margin:0">עדיין לא נוספו קטגוריות.</p>';
  $('ctset').querySelectorAll('input').forEach(i=>{if(document.activeElement!==i)i.value=catT[i.dataset.c]||''});
  $('rlist').innerHTML=recs.length?recs.map(r=>`<div class="li"><div><b>${esc(r.c)}</b> ${money(r.a)}<br><small>${r.type==='i'?'הכנסה':'הוצאה'}, יום ${r.day}, ${r.auto?'נוספת אוטומטית':'תזכורת'}${r.active?'':', מושהית'}</small></div><div class="acts2"><button class="lb" data-act="tog" data-id="${esc(r.id)}">${r.active?'השהיה':'הפעלה'}</button><button class="lb" data-act="rdel" data-id="${esc(r.id)}">מחיקה</button></div></div>`).join(''):'<p class="empty">עוד אין הוראות קבע.</p>';
  if(!$('v-mr').hidden) renderMr();
}
/* בתי עסק שנלמדו: חיפוש, שינוי קטגוריה ומחיקה */
function renderMr(){
  if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#mrlist')) return;
  const q=nm($('mrq').value),all=Object.keys(rules).sort((x,y)=>x.localeCompare(y,'he')),ks=q?all.filter(k=>k.includes(q)||nm(rules[k]).includes(q)):all;
  $('mrcnt').textContent=all.length?(q?`${ks.length} מתוך ${all.length} בתי עסק`:`${all.length} בתי עסק`):'';
  $('mrlist').innerHTML=ks.length?ks.slice(0,300).map(k=>{const c=rules[k],list=CATS.includes(c)?CATS:[c,...CATS];
    return `<div class="mrr"><b>${esc(k)}</b><button class="lb" type="button" data-m="${esc(k)}">מחיקה</button><select class="txt" data-mc="${esc(k)}" aria-label="קטגוריה ל${esc(k)}">${list.map(x=>`<option${x===c?' selected':''}>${esc(x)}</option>`).join('')}</select></div>`}).join('')
    :`<p class="empty">${all.length?'לא נמצא בית עסק כזה.':'עוד לא נלמדו בתי עסק.'}</p>`;
}
$('mrq').addEventListener('input',renderMr);
$('mrlist').addEventListener('change',async e=>{
  const s=e.target.closest('[data-mc]');if(!s) return;
  const k=s.dataset.mc;await saveRule(k,s.value);s.blur();flash(rules[k]===s.value?`מעכשיו "${k}" יוצע כ${s.value}`:'לא ניתן לשמור');renderMr();
});
function setInfoCounts(){
  const n=Object.keys(rules).length;$('nvmrs').textContent=n?`${n} בתי עסק, ואיזו קטגוריה מוצעת לכל אחד`:'איזו קטגוריה מוצעת לכל בית עסק';
  loadFixes().then(f=>{const k=(f||[]).length;$('nvlrns').textContent=k?`${k} תיקונים נלמדו, וכמה מדויקת הקריאה`:'כמה מדויקת הקריאה, ומה נלמד מהתיקונים שלכם'}).catch(()=>{});
}
$('nvlrn').onclick=()=>{location.hash='learn'};$('nvmr').onclick=()=>{location.hash='merchants'};
$('lrnback').onclick=()=>{location.hash='settings'};$('merback').onclick=()=>{location.hash='settings'};

const BGS=[['','ברירת מחדל'],['#ffffff','לבן'],['#dbeafe','תכלת'],['#d1fae5','מנטה'],['#fef3c7','חול'],['#fce7f3','ורוד'],['#e9e1fb','סגול בהיר'],['#0e1626','כחול כהה'],['#111111','שחור']];
function applyBg(h){
  const r=document.documentElement.style;
  ['--bg','--card','--ink','--muted','--line','--chip','--accent','--accent-ink','color-scheme'].forEach(k=>r.removeProperty(k));
  if(h){
    const n=parseInt(h.slice(1),16),dark=(0.299*(n>>16)+0.587*(n>>8&255)+0.114*(n&255))<140;
    const mix=(c,p)=>`color-mix(in srgb, var(--bg) ${100-p}%, ${c} ${p}%)`;
    r.setProperty('--bg',h);
    r.setProperty('--card',dark?mix('#fff',8):mix('#fff',60));
    r.setProperty('--chip',dark?mix('#fff',12):mix('#000',5));
    r.setProperty('--line',dark?mix('#fff',16):mix('#000',12));
    r.setProperty('--ink',dark?'#eaf0fb':'#14213d');
    r.setProperty('--muted',dark?'#9aa8c0':'#566175');
    r.setProperty('--accent',dark?'#2dd4bf':'#0f766e');
    r.setProperty('--accent-ink',dark?'#06201d':'#ffffff');
    r.setProperty('color-scheme',dark?'dark':'light');
  }
  lset('budget-bg',h||'');
  document.querySelectorAll('#sw button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===(h||'')));
}
$('sw').innerHTML=BGS.map(([c,n])=>`<button type="button" data-c="${c}" aria-label="${n}" title="${n}" style="background:${c||'linear-gradient(135deg,#eef1f6 50%,#0e1626 50%)'}"></button>`).join('')+'<input type="color" id="cc" aria-label="צבע מותאם אישית" value="#dbeafe">';
$('sw').addEventListener('click',e=>{const b=e.target.closest('button');if(b)applyBg(b.dataset.c)});
$('cc').addEventListener('input',e=>applyBg(e.target.value));

/* ---------- Excel export ---------- */
$('xm').value=keyOf(T0.getFullYear(),T0.getMonth());
$('xl').onclick=async()=>{
  if(!window.XLSX){flash('ספריית האקסל לא נטענה. נסו לרענן את הדף');return}
  const [y,mo]=$('xm').value.split('-').map(Number);
  if(!y){flash('בחרו חודש');return}
  const s=new Date(y,mo-1,1).getTime(),e=new Date(y,mo,1).getTime();
  try{
    const q=await sb.from('tx').select('*').gte('t',s).lt('t',e); if(q.error) throw q.error; let rows=q.data.map(fromRow);
    rows=rows.filter(r=>r.t>=s&&r.t<e&&!r.del).sort((a,b)=>a.t-b.t);
    const exps=rows.filter(r=>r.type!=='i'&&!isOff(r)),inc=rows.filter(r=>r.type==='i'&&!isOff(r)).reduce((t,r)=>t+r.a,0),exp=exps.reduce((t,r)=>t+r.a,0);
    const cat=CATS.map(c=>[c,exps.filter(r=>r.c===c).reduce((t,r)=>t+r.a,0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
    const sum=[['דוח חודשי',$('xm').value],[],['הכנסות',inc],['הוצאות',exp],['יתרה',inc-exp],['יעד הוצאות',target||''],['נשאר מהיעד (שלילי = חריגה)',target?target-exp:''],[],['קטגוריה','סכום','אחוז מההוצאות','יעד לקטגוריה'],...cat.map(([c,v])=>[c,v,{t:'n',v:v/exp,z:'0%'},catT[c]||'']),[],['הכנסות לפי מקור','סכום'],...ICATS.map(c=>[c,rows.filter(r=>r.type==='i'&&r.c===c).reduce((t,r)=>t+r.a,0)]).filter(x=>x[1]>0)];
    const det=[['תאריך','שעה','סוג','קטגוריה','סכום','נרשם על ידי','הערה','קבלה מצורפת'],...rows.map(r=>{const d=new Date(r.t);return[d.toLocaleDateString('en-GB'),d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),r.type==='i'?'הכנסה':'הוצאה',r.c,r.a,r.by||'',r.note||'',r.receipt?'כן':'']})];
    const w1=XLSX.utils.aoa_to_sheet(sum),w2=XLSX.utils.aoa_to_sheet(det);
    w1['!cols']=[{wch:28},{wch:14},{wch:16},{wch:14}]; w2['!cols']=[{wch:12},{wch:8},{wch:10},{wch:20},{wch:12},{wch:14},{wch:22},{wch:12}];
    const wb=XLSX.utils.book_new(); wb.Workbook={Views:[{RTL:true}]};
    XLSX.utils.book_append_sheet(wb,w1,'סיכום'); XLSX.utils.book_append_sheet(wb,w2,'תנועות');
    const buf=XLSX.write(wb,{bookType:'xlsx',type:'array'});
    const url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const lnk=document.createElement('a');lnk.href=url;lnk.download=`budget-${$('xm').value}.xlsx`;document.body.appendChild(lnk);lnk.click();lnk.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
  }catch(err){flash('לא הצלחנו להפיק את הקובץ')}
};

/* ---------- קבלות: צילום, קריאה בתוך המכשיר (Tesseract) וזיהוי קטגוריה ---------- */
/* מילות מפתח לפי קטגוריה. '=' בתחילת מילה: התאמה למילה שלמה בלבד (למילים קצרות). הארוכה ביותר שמתאימה גוברת */
const RC_RULES=[
 ['מזון',['שופרסל','shufersal','רמי לוי','רמילוי','ramilevy','ויקטורי','victory','יוחננוף','yochananof','טיב טעם','tivtaam','אושר עד','osherad','מחסני השוק','חצי חינם','יינות ביתן','ביתן','קשת טעמים','פרש מרקט','freshmarket','סופר יודה','סטופ מרקט','stopmarket','קרפור','carrefour','=מגה','=mega','=אמפם','ampm','נתיב החסד','שוק העיר','זול ובגדול','פוליצר','=מכולת','מינימרקט','=מרקט','supermarket','מאפיית','bakery']],
 ['דלק',['=פז','=paz','סונול','sonol','דור אלון','doralon','=דלק','=delek','תדלוק','בנזין','=סולר','אוקטן','octane','=טן','=ten','=yellow','=ילו']],
 ['מסעדות ובילויים',['מסעדה','מסעדת','restaurant','בורגר','burger','מקדונלד','mcdonald','ארומה','aroma','=קפה','=cafe','=coffee','קופיקס','cofix','לנדוור','landwer','=גרג','פיצה','pizza','דומינו','domino','=פאב','=pub','שווארמה','פלאפל','סושי','sushi','גלידה','=גולדה','וולט','=wolt','תן ביס','10bis','סינמה','cinema','יס פלאנט','הוט סינמה','קולנוע','תיאטרון','הצגה','בר מזל']],
 ['ביגוד',['קסטרו','castro','=זארה','=zara','h&m','=פוקס','=fox','=גולף','=golf','רנואר','renuar','הוניגמן','honigman','טרמינל איקס','terminalx','=שילב','shilav','אדידס','adidas','נייקי','=nike','=מנגו','=mango','bershka','pull&bear','stradivarius','americaneagle','אמריקן איגל','גולברי','golbary','ביגוד','הלבשה','נעליים']],
 ['תחזוקת בית',['איקאה','ikea','=אייס','=ace','הום סנטר','homecenter','טמבור','tambour','נגרייה','חומרי בניין','אינסטלציה','שרברב','חשמלאי','מנעולן','שיפוצים']],
 ['חשמל',['חברת החשמל','iec','electriccorp']],
 ['גז',['סופרגז','supergas','אמישראגז','amisragas','פזגז','pazgas','גז ביתי']],
 ['מים',['תאגיד המים','תאגיד מים','מקורות','מי אביבים','מי רעננה','מי הרצליה','מי שבע']],
 ['אינטרנט ביתי',['בזק','bezeq','=הוט','=hot','סלקום','cellcom','נטוויז','netvision','אינטרנט']],
 ['ועד בית',['ועד בית','ועד הבית']],
 ['ארנונה',['ארנונה']],
 ['שכר דירה',['שכר דירה','שכירות']]
];
const BIDI=/[‎‏‪-‮⁦-⁩]/g;
const squash=s=>String(s||'').toLowerCase().replace(BIDI,'').replace(/[\s'"`´׳״’”“.,\-_|:;()*]/g,'');
const tokensOf=s=>String(s||'').toLowerCase().replace(BIDI,'').split(/[^0-9a-zא-ת]+/).filter(Boolean);
/* מציע קטגוריה: קודם בתי עסק שנלמדו, אחר כך המילון */
function catGuess(text){
  const sq=squash(text),tk=new Set(tokensOf(text));
  let best=null;
  Object.keys(rules).forEach(k=>{
    const q=squash(k);
    if(q.length>=3&&CATS.includes(rules[k])&&sq.includes(q)&&(!best||q.length>best.len)) best={c:rules[k],len:q.length,src:'learned',hit:k};
  });
  if(best) return best;
  RC_RULES.forEach(([c,kws])=>kws.forEach(kw=>{
    const only=kw[0]==='=',w=only?kw.slice(1):kw,q=squash(w);
    const ok=only||q.length<4?tk.has(w.toLowerCase()):sq.includes(q);
    if(ok&&(!best||q.length>best.len)) best={c,len:q.length,src:'dict',hit:w};
  }));
  return best;
}
/* קורא את הטקסט שהזיהוי החזיר: סכום (עם חלופות), תאריך, בית עסק וקטגוריה מוצעת */
function parseReceipt(raw){
  const text=normOcr(raw);
  const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const TOTAL=TOTALWORD;
  const STRONG=new RegExp(PAYWORD.source+'|לתשלום|total|amount\\s*due|to\\s*pay|balance\\s*due','i');
  const PAY=/אשראי|ויזה|visa|מאסטר|master|כרטיס|דביט|אמצעי\s*תשלום|credit|card|שולם/i;
  const VAT=/מע\W{0,2}מ|vat|tax/i;
  const SKIP=/עודף|change|מזומן|cash|טיפ|\btip\b|הנחה|discount|מחיר\s*ל|ליטר|כמות|יח\W|unit|qty|פקס|טל[:.\s]|\btel\b|אסמכתא|הקצאה|מספר/i;
  const AMT=/(^|[^\d.,])(\d{1,3}(?:,\d{3})+|\d{1,6})[.,](\d{2})(?!\d)/g;
  const amountsIn=ln=>{const out=[];let m;AMT.lastIndex=0;while((m=AMT.exec(ln))){const v=parseFloat(m[2].replace(/,/g,'')+'.'+m[3]);if(v>0&&v<100000)out.push(v)}return out};
  const hasLetters=s=>/[A-Za-zא-ת]/.test(s);
  const found=[];
  lines.forEach((ln,i)=>{
    let vals=amountsIn(ln);
    /* סריקה "מפוזרת": התווית בשורה אחת והסכום בשורה שאחריה */
    if(!vals.length&&(TOTAL.test(ln)||PAY.test(ln))){
      for(let j=i+1;j<=i+3&&j<lines.length;j++){if(!hasLetters(lines[j])){const v=amountsIn(lines[j]);if(v.length){vals=v;break}}}
    }
    const skip=(SKIP.test(ln)&&!TOTAL.test(ln))||(VAT.test(ln)&&!/כולל|incl/i.test(ln));
    vals.forEach(v=>found.push({v,ln,skip}));
  });
  const by=new Map();
  found.forEach(f=>{
    if(f.skip) return;
    const k=f.v.toFixed(2),o=by.get(k)||{v:f.v,s:0,tot:false};
    o.s+=0.5;
    if(TOTAL.test(f.ln)){o.s+=STRONG.test(f.ln)?4:3;o.tot=true}
    if(PAY.test(f.ln)) o.s+=2;
    by.set(k,o);
  });
  const cands=[...by.values()].sort((a,b)=>b.s-a.s||b.v-a.v);
  const best=cands[0]||null;
  const conf=!best?'none':(best.tot&&best.s>=4.5)?'high':(best.tot||best.s>=2.5)?'mid':'low';
  const alts=cands.slice(1).filter(c=>c.s>=2).slice(0,3).map(c=>c.v);
  /* תאריך: יום/חודש/שנה כמקובל בישראל, או שנה-חודש-יום */
  const now=new Date(),lo=new Date(now.getFullYear()-3,now.getMonth(),now.getDate()).getTime(),hi=now.getTime()+864e5;
  const okDate=(y,m,d)=>{const t=new Date(y,m-1,d);return t.getFullYear()===y&&t.getMonth()===m-1&&t.getDate()===d&&t.getTime()>=lo&&t.getTime()<=hi?{y,m,d}:null};
  let date=null,m;
  const dr=/(^|[^\d])(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)/g,ir=/(^|[^\d])(20\d{2})[\/.\-](\d{1,2})[\/.\-](\d{1,2})(?!\d)/g;
  while(!date&&(m=dr.exec(text))){const y=+m[4]<100?2000+ +m[4]:+m[4];date=okDate(y,+m[3],+m[2])}
  while(!date&&(m=ir.exec(text))){date=okDate(+m[2],+m[3],+m[4])}
  /* בית עסק: השורה המשמעותית הראשונה בראש הקבלה */
  const NOTNAME=/חשבונית|קבלה|invoice|receipt|ח\W?פ|ע\W?מ|טל[:.\s]|טלפון|tel[:.]|פקס|תאריך|date/i;
  let merchant='';
  for(let i=0;i<Math.min(7,lines.length)&&!merchant;i++){
    const c=lines[i].replace(/[|:;_~=*#<>\[\]{}]+/g,' ').replace(/\s+/g,' ').trim();
    if(((c.match(/[A-Za-zא-ת]/g)||[]).length>=3)&&!NOTNAME.test(c)) merchant=c.slice(0,40);
  }
  /* רשת מוכרת: בראש הקבלה (גם אם נקראה עם טעות קטנה), ואם לא נמצאה שם, בכל הקבלה (רק התאמה מדויקת).
     כשהשורה הראשונה לא מכילה את שם הרשת כמו שהוא, שם הרשת מחליף אותה */
  const head=storeIn(lines.slice(0,12).join('\n')),any=head||storeIn(text),chain=head||(any&&any.exact?any:null);
  if(chain){const m=storeIn(merchant);if(!(m&&m.exact&&m.n===chain.n)) merchant=chain.n}
  const guess=catGuess(text)||(chain?catGuess(chain.n):null);
  if(!merchant&&guess) merchant=guess.hit;
  return {best:best?best.v:null,alts,conf,date,merchant,guess};
}

/* ---------- פירוט פריטים: פענוח שורות, שמות להשוואה, רשתות והשוואת מחירים ---------- */
const STORES=[
 ['שופרסל',['שופרסל','shufersal']],['רמי לוי',['רמי לוי','רמילוי','ramilevy']],['ויקטורי',['ויקטורי','victory']],
 ['יוחננוף',['יוחננוף','yochananof']],['טיב טעם',['טיב טעם','tivtaam']],['אושר עד',['אושר עד','osherad']],
 ['חצי חינם',['חצי חינם']],['יינות ביתן',['יינות ביתן','ביתן']],['מגה',['=מגה','=mega']],['קרפור',['קרפור','carrefour']],
 ['קשת טעמים',['קשת טעמים']],['פרש מרקט',['פרש מרקט','freshmarket']],['סטופ מרקט',['סטופ מרקט','stopmarket']],
 ['סופר יודה',['סופר יודה']],['שוק העיר',['שוק העיר']],['זול ובגדול',['זול ובגדול']],['נתיב החסד',['נתיב החסד']],
 ['מחסני השוק',['מחסני השוק']],['AM:PM',['ampm','=אמפם']]
];
/* רשת מוכרת בתוך טקסט שנקרא מקבלה. סובל טעויות קריאה נפוצות: י' שנקראה כגרש, ובשם ארוך גם אות אחת שגויה או חסרה */
function storeIn(text){
  const raw=String(text||''),v1=squash(raw),v2=squash(raw.replace(/([א-ת])['׳’‘´`]/g,'$1י')),tk=new Set(tokensOf(raw));
  let best=null;
  STORES.forEach(([n,kws])=>kws.forEach(kw=>{
    const only=kw[0]==='=',w=only?kw.slice(1):kw,q=squash(w);
    const exact=only||q.length<4?tk.has(w.toLowerCase()):v1.includes(q);
    let ok=exact||(!only&&q.length>=4&&v2.includes(q));
    if(!ok&&!only&&q.length>=6){
      for(const v of [v1,v2]){
        for(let i=0;i+q.length<=v.length&&!ok;i++){let d=0;for(let j=0;j<q.length&&d<2;j++)if(v.charCodeAt(i+j)!==q.charCodeAt(j))d++;if(d<2)ok=true}
        for(let j=1;j<q.length-1&&!ok;j++)if(v.includes(q.slice(0,j)+q.slice(j+1)))ok=true;
        if(ok) break;
      }
    }
    if(ok&&(!best||(exact&&!best.exact)||(exact===best.exact&&q.length>best.len))) best={n,len:q.length,exact};
  }));
  return best;
}
/* שם הרשת כפי שיוצג וישמש להשוואה: מהמילון, ואם אין, שתי המילים הראשונות של שם בית העסק */
function storeOf(merchant){
  const t=String(merchant||''),b=storeIn(t);
  if(b) return b.n;
  const ws=tokensOf(t).filter(w=>/[a-zא-ת]/.test(w)&&w.length>1).slice(0,2);
  return ws.join(' ').slice(0,24);
}

/* --- שם מוצר להשוואה: מילים, גדלים (גרם/מ"ל), אחוזים --- */
const FINALS={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
const NAME_STOP=new Set(['של','עם','יח','יחידה','יחידות','מארז','אריזה','חדש','מבצע','מובחר','טרי','ארוז','בתפזורת','במשקל','ישראלי','פרימיומ','מהדרינ','איכות','מוזל','שקילה']);
/* מה שלא שייך לשם המוצר עצמו: שם הרשת והמותג. כך "קקאו 150 גר רמי לוי" ו"קקאו עלית 500 ג" הם אותו מוצר, קקאו */
const NAME_NOISE_RAW=['שופרסל שלי','שופרסל','רמי לוי','רמילוי','ויקטורי','יוחננוף','טיב טעם','אושר עד','חצי חינם','יינות ביתן','קרפור','קשת טעמים','פרש מרקט','סטופ מרקט','מחסני השוק','זול ובגדול',
  'תנובה','שטראוס','עלית','אסם','טרה','יטבתה','תלמה','סוגת','וילי פוד','ויליפוד','זוגלובק','טבעול','נסטלה','קנור','היינץ','אחלה','צבר','יד מרדכי','השחר העולה','פרימור','פריגת','נביעות','מי עדן','כרמית','ברמן','אנגל','מעדנות','גד','מיה','שמרית','דנונה','מולר','יופלה','פרי ניר','בייגל בייגל'];
const NAME_NOISE=NAME_NOISE_RAW.map(p=>p.replace(/[ךםןףץ]/g,c=>({'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'})[c]));
const NOISE_RE=new RegExp('(^|[^א-תa-z])('+[...new Set(NAME_NOISE)].sort((x,y)=>y.length-x.length).join('|')+')(?=$|[^א-תa-z])','g');
/* פירות וירקות: שורשי מילים אחרי החלפת אותיות סופיות ויחיד/רבים. מוצר מעובד (מיובש, מיץ, קפוא) לא נחשב */
const PRODUCE=['עגבני','מלפפונ','בצל','שומ','תפוח','תפוז','לימונ','אבוקדו','בננ','מנגו','ענב','אבטיח','מלונ','אגס','אפרסק','נקטרינ','שזיפ','קלמנטינ','מנדרינ','אשכולי','פומל','קיווי','תות','אננס','רימונ','תאנ','פלפל','גזר','קישוא','חציל','ברוקולי','כרובי','כרוב','חס','תרד','פטרוזילי','כוסבר','שמיר','נענע','סלק','צנונ','בטט','תפוא','דלעת','תירס','פטרי','גינגר','קולרבי','שעועי','אפונ','ארטישוק','סלרי','לוביה','במי','קלחי','פירות','ירקות','פרי','ירק'];
const NOT_PRODUCE=/^(מיובש|יבש|חטיפ|מיצ|ריב|רסק|שימור|קפוא|מוקפא|קלוי|ציפס|ממרח|יוגורט|בטעמ|טעמ|רוטב|גלי|שוקולד|משקה|קטשופ|חמוצ|כבוש|מרק|פתיתי|אבקה|תרכיז|נקטר|סירופ|עוגה|עוגי|במבה|ביסלי)/;
/* שם לתצוגה: השם המקורי בלי הרשת, המותג והגודל ("קקאו 150 גר רמי לוי" ← "קקאו") */
const NOISE_RAW_RE=new RegExp('(^|[^א-תa-z])('+NAME_NOISE_RAW.slice().sort((x,y)=>y.length-x.length).join('|')+')(?=$|[^א-תa-z])','gi');
function cleanName(n){
  let s=String(n||'').replace(NOISE_RAW_RE,'$1 ').replace(/\d+(?:[.,]\d+)?\s*(?:ק["״]?ג|קילו(?:גרם)?|גרם|גר['׳]?|ג['׳]?|מ["״]?ל|ליטר|ל['׳]?)(?![א-ת])/g,' ');
  s=s.replace(/\s+(מובחר|מובחרים|ארוז|ארוזה|בתפזורת|במשקל)(?=\s|$)/g,' ').replace(/\s+/g,' ').trim();
  return s.length>=2?s:String(n||'').trim();
}
function clusterName(c){const ns=c.rows.map(r=>cleanName(r.name)).filter(Boolean);return ns.sort((x,y)=>x.length-y.length)[0]||c.rows[0].name}
function isProduce(info){
  const w=info&&info.words||[];if(!w.length||w.some(x=>NOT_PRODUCE.test(x))) return false;
  return w.some(x=>PRODUCE.some(p=>p.length<=3?x===p:x.startsWith(p)));
}
/* יחיד ורבים כאותו מוצר: בננה/בננות, תפוח/תפוחים, עגבנייה/עגבניות, ביצה/ביצים, שקית/שקיות.
   מקבל מילה אחרי החלפת אותיות סופיות (ם←מ), ומשאיר לפחות שתי אותיות (מים נשאר מים) */
function heStem(w){
  let s=w;
  if(s.length>=4&&/ימ$/.test(s)) s=s.slice(0,-2);
  else if(s.length>=4&&/ות$/.test(s)) s=s.slice(0,-2);
  else if(s.length>=3&&/ה$/.test(s)) s=s.slice(0,-1);
  s=s.replace(/יי/g,'י');
  if(s.length>=4&&/ית$/.test(s)) s=s.slice(0,-1);
  return s;
}
function nameInfo(name){
  let s=String(name||'').toLowerCase().replace(BIDI,'').replace(/[״”“"׳’‘´`']/g,'').replace(/[ךםןףץ]/g,c=>FINALS[c]);
  s=s.replace(/(\d),(\d)/g,'$1.$2');
  s=s.replace(NOISE_RE,'$1 ');
  const sizes=[],pct=[];
  s=s.replace(/(\d+(?:\.\d+)?)\s*%/g,(m,n)=>{pct.push(String(+n));return' '});
  s=s.replace(/(\d+(?:\.\d+)?)\s*(קילוגרמ|קילו|קג|ליטרימ|ליטר|מיליליטר|מל|גרמ|גר|ג|ל|kg|g|ml|l)(?![א-תa-z])/g,(m,n,u)=>{
    const v=parseFloat(n);let g;
    if(/^(קילוגרמ|קילו|קג|kg)$/.test(u)) g=[v*1000,'ג'];
    else if(/^(ליטרימ|ליטר|ל|l)$/.test(u)) g=[v*1000,'מל'];
    else if(/^(מיליליטר|מל|ml)$/.test(u)) g=[v,'מל'];
    else g=[v,'ג'];
    sizes.push(Math.round(g[0])+g[1]);return' ';
  });
  const toks=s.split(/[^0-9a-zא-ת]+/).filter(Boolean);
  const words=[];
  toks.forEach(t=>{
    if(/^\d+$/.test(t)){if(t.length<=3) words.push(t);return}
    if(t.length<2||NAME_STOP.has(t)) return;
    if(/[א-ת]/.test(t)){t=heStem(t);if(NAME_STOP.has(t)) return}
    if(/^[a-z]{2,3}$/.test(t)&&/[א-ת]/.test(s)) return; /* שאריות קריאה כמו nv או sown בתוך שם בעברית */
    words.push(t);
  });
  return {words,sizes:sizes.sort(),pct:pct.sort()};
}
const nameKey=n=>{const i=nameInfo(n);return (i.words.slice().sort().join(' ')+(i.sizes.length?'|'+i.sizes.join(','):'')+(i.pct.length?'|'+i.pct.join(',')+'%':'')).slice(0,160)};
const bgCache=new Map();
const bigrams=w=>{let s=bgCache.get(w);if(s)return s;s=new Set();for(let i=0;i<w.length-1;i++)s.add(w.slice(i,i+2));if(bgCache.size>5000)bgCache.clear();bgCache.set(w,s);return s};
function wordSim(x,y){
  if(x===y) return 1;
  if(x.length<4||y.length<4||Math.abs(x.length-y.length)>2||x.charCodeAt(0)<58||y.charCodeAt(0)<58) return 0; /* קצרות מדי, שונות באורך, או מספרים */
  const A=bigrams(x),B=bigrams(y);let c=0;A.forEach(g=>{if(B.has(g))c++});
  return 2*c/(A.size+B.size)>=0.8?0.9:0;
}
const SIM_MIN=0.66;
function nameSim(a,b){
  /* גדלי אריזה שונים הם אותו מוצר: המחיר מושווה ל-100 גרם או לליטר */
  if(a.pct.length&&b.pct.length&&a.pct.join()!==b.pct.join()) return 0;
  const wa=a.words,wb=b.words; if(!wa.length||!wb.length) return 0;
  const used=new Set();let m=0,full=0;
  wa.forEach(x=>{let best=0,bj=-1;wb.forEach((y,j)=>{if(used.has(j))return;const s=wordSim(x,y);if(s>best){best=s;bj=j}});if(bj>=0){used.add(bj);m+=best;full++}});
  const mn=Math.min(wa.length,wb.length);
  let sc=m/Math.max(wa.length,wb.length);
  /* שם קצר שכולו מוכל בשם ארוך (למשל "חלב 3%" מול "חלב תנובה 3%") */
  if(full===mn&&((mn>=2)||(a.pct.length&&a.pct.join()===b.pct.join())||(a.sizes.length&&a.sizes.join()===b.sizes.join()))) sc=Math.max(sc,0.7);
  return sc;
}

/* --- ניקוי משותף לטקסט שהקריאה החזירה --- */
function normOcr(raw){
  let t=String(raw||'').replace(BIDI,'').replace(/[״”“]/g,'"').replace(/[׳’‘´`]/g,"'")
    .replace(/(\d)\s+([.,])\s*(\d{2})(?!\d)/g,'$1$2$3').replace(/(\d)\s*([.,])\s+(\d{2})(?!\d)/g,'$1$2$3');
  /* גרש בתחילת מילה הוא י' שנקראה לא נכון ("'חידה") */
  t=t.replace(/(^|[\s(])['׳](?=[א-ת]{2})/gm,'$1י');
  /* אותיות מרווחות ("ל ת ש ל ו ם") הופכות למילה אחת */
  t=t.replace(/(^|[\s:|])((?:[א-ת] ){2,}[א-ת])(?=$|[\s:|.])/gm,(m,a,w)=>a+w.replace(/ /g,''));
  return t;
}
/* "לתשלום" גם כשהקריאה הוסיפה רווחים או אות אחת מיותרת */
const PAYWORD=/ל\s*ת\s*ש\s*ל\s*(?:ו\s*)?(?:ר\s*)?ם/;
/* מילים שמסמנות שורת סיכום */
const TOTALWORD=new RegExp(PAYWORD.source+'|לתשלום|סה\\W{0,2}כ|סך\\s*הכל|סכום|total|amount\\s*due|to\\s*pay|balance\\s*due|grand','i');

/* --- פענוח שורות פריטים מהטקסט שהקריאה החזירה ---
   תומך בכמה מבנים: "שם מחיר", "שם ברקוד מחיר" (רמי לוי), שורת כמות "2 × 5.90" או "x 9.90 2 יחידה 19.80",
   מוצרים במשקל, שורות הנחה (מינוס בסוף השורה) ושם שמופיע בשורה נפרדת מהמחיר */
function parseItems(raw,total){
  const lines=normOcr(raw).split(/\r?\n/).map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean);
  const HARD_END=/סה\W{0,2}[כך]|סך\s*הכל|total|subtotal|סוף\s*הז|(^|\s)סוף(\s|$)/i;
  const STOP=/סיכום|שולם|אשראי|ויזה|visa|מאסטר|master|isracard|ישראכרט|כרטיס|מזומן|עודף|מע\W{0,2}מ|\bvat\b|\btax\b|טיפ|\btip\b|אסמכתא|הקצאה|חשבונית|קבלה|invoice|receipt|תאריך|שעה|קופה|קופאי|סניף|כתובת|טל[:.\s]|טלפון|\btel\b|פקס|ח\W?פ\b|ע\W?מ\b|תודה|להתראות|כמות\s|מחיר\s*ל|משאבה|בליטרים|מקור/i;
  const DISC=/הנח|מבצע|קופון|discount|promo|זיכוי/i;
  const GENERAL=/מועדון|כללי|סה\W{0,2}כ|חבר|זיכוי|אריזה/i;
  const UNITW="יחידות|יחידה|יח'?|ק\"?ג|קג|kg|גרם|גר'?";
  const letters=s=>(String(s).match(/[A-Za-zא-ת]/g)||[]).length;
  const hebs=s=>(String(s).match(/[א-ת]/g)||[]).length;
  const hasAmt=s=>/\d[.,]\d{2}(?!\d)/.test(s);
  /* המחיר בסוף השורה. הקריאה מוסיפה לפעמים "זבל" קצר אחרי המחיר (קצה הנייר, רקע), ולכן מדלגים על עד שתי מילים קצרות */
  const endPrice=ln=>{
    const toks=ln.split(' ');let junk=0;
    while(toks.length>1&&junk<2){
      const t=toks[toks.length-1];
      if(/^[\\|\/:;.,'"!?*_~<>()\[\]{}\-]*$/.test(t)||(t.length<=3&&!/^-?\d{1,4}[.,]\d{2}-?$/.test(t)&&!/^[xX×*]$/.test(t))){toks.pop();junk++}else break;
    }
    const m=/(^|[^\d.,])(-?)(\d{1,4})[.,](\d{2})(-?)\s*(?:₪|ש"ח|שח|nis)?\s*$/i.exec(toks.join(' '));
    if(!m) return null;
    return {v:parseFloat(m[3]+'.'+m[4])*((m[2]||m[5])?-1:1),rest:toks.join(' ').slice(0,m.index+m[1].length).trim()};
  };
  const startPrice=ln=>{
    const m=/^\s*(-?)(\d{1,4})[.,](\d{2})(-?)\s*(?:₪)?\s+(\S.*)$/.exec(ln);
    return m?{v:parseFloat(m[2]+'.'+m[3])*((m[1]||m[4])?-1:1),rest:m[5].trim()}:null;
  };
  /* שם נקי: בלי ברקוד, ובלי "זבל" בתחילת השם או בסופו (אותיות לטיניות קצרות כמו RAE, סימנים, ספרה בודדת) */
  const cleanName=s=>{
    const bm=/\b\d{7,}\b/.exec(s);
    if(bm&&hebs(s.slice(0,bm.index))>=2) s=s.slice(0,bm.index); /* כל מה שאחרי הברקוד הוא רעש: המחיר כבר נחתך */
    let t=s.replace(/\b\d{5,}\b/g,' ').replace(/[|:;_~=*#<>\[\]{}\\?]+/g,' ').replace(/\s+/g,' ').trim();
    if(hebs(t)>=2){
      let a=t.split(' ');
      const hw=a.filter(w=>/[א-ת]{2,}/.test(w)).length;
      while(a.length>1&&(/^[A-Za-z]{1,3}$/.test(a[0])||(hw>=3&&/^[A-Z]{4,5}$/.test(a[0]))||/^[א-ת]$/.test(a[0])||/^[\d₪$€%+]$/.test(a[0])||/^[^\wא-ת]+$/.test(a[0])))a.shift();
      while(a.length>2&&/^\d{4,}$/.test(a[0])&&/[א-ת]{2,}/.test(a[1]))a.shift(); /* קוד מוצר לפני השם */
      while(a.length>2&&/^[א-ת]$/.test(a[a.length-1])&&hebs(a.slice(0,-1).join(''))>=4)a.pop();
      while(a.length>1&&(/^[A-Za-z]{1,3}$/.test(a[a.length-1])||(hw>=1&&/^[A-Za-z]{4}$/.test(a[a.length-1]))||/^[^\wא-ת]+$/.test(a[a.length-1])))a.pop();
      while(a.length>2&&/^\d$/.test(a[a.length-1])&&/^\d$/.test(a[a.length-2]))a.pop(); /* "2 0" בסוף שם: רעש */
      t=a.join(' ');
    }
    return t.replace(/^[\s\-.,]+|[\s\-.,]+$/g,'').trim().slice(0,80);
  };
  /* שם בשורה נפרדת: בלי מחירים ובלי קודים בסוף (ברקוד או קוד שקילה) */
  const cleanPending=s=>cleanName(s.replace(/-?\d{1,4}[.,]\d{2}-?/g,' ')).replace(/(\s\d{3,}(\s\S)?)+$/,'').trim();
  /* שורת כמות או משקל: רק מספרים, מילת יחידה וסימן כפל (x, ×, או "א" שהקריאה טעתה בו) */
  const qtyParse=rest=>{
    const probe=rest.replace(new RegExp(UNITW,'gi'),' ').replace(/[A-Za-z]+/g,' ').replace(/(^|\s)[xX×*א](?=\s|$)/g,' ').replace(/[\d.,\s\-]/g,'');
    if(/[א-ת]/.test(probe)) return null;
    if(!/[xX×*]|(^|\s)א(\s|$)|יחיד|ק"?ג|קג|kg/i.test(rest)) return null;
    const re=new RegExp("(\\d+(?:[.,]\\d+)?)(?:\\s*("+UNITW+"))?","gi"),nums=[];let m;
    while((m=re.exec(rest))) nums.push({v:parseFloat(m[1].replace(',','.')),unit:!!m[2]});
    return nums.length?nums:null;
  };
  /* שורת כמות או משקל בכל סדר של המספרים (הקריאה הופכת לפעמים את הסדר בשורה מעורבת): מחיר ליחידה × כמות = סכום */
  const qtyLine=ln=>{
    if(!/יחיד|יח'|ק"?ג|קג|\bkg\b/i.test(ln)) return null;
    const probe=ln.replace(new RegExp(UNITW,'gi'),' ').replace(/[A-Za-z]+/g,' ').replace(/(^|[^א-ת])[א-ת]{1,2}(?![א-ת])/g,' ').replace(/[\d.,:\s\-xX×*|\\\/]/g,'');
    if(/[א-ת]/.test(probe)) return null;
    const toks=(ln.match(/\d+(?:[.,]\d+)?/g)||[]).filter(s=>s.length<=7);
    if(toks.length<2||toks.length>4) return null;
    const val=s=>parseFloat(s.replace(',','.'));
    const isP=s=>/^\d{1,4}[.,]\d{2}$/.test(s),isW=s=>/^\d{1,2}[.,]\d{3}$/.test(s),isI=s=>/^\d{1,3}$/.test(s);
    const near=(a,b)=>Math.abs(a-b)<=Math.max(0.025,0.006*Math.abs(b));
    /* הפתרון המדויק: שלושה מספרים שמתחברים */
    if(toks.length>=3){
      let hit=null;
      for(let u=0;u<toks.length;u++)for(let q=0;q<toks.length;q++)for(let t=0;t<toks.length;t++){
        if(u===q||q===t||u===t||!isP(toks[u])||!isP(toks[t])) continue;
        const U=val(toks[u]),Q=val(toks[q]),T=val(toks[t]);
        if(U>0&&Q>0&&T>0&&near(U*Q,T)&&(!hit||T>hit.t)) hit={q:Q,t:T,u:U};
      }
      if(hit) return hit;
    }
    /* אחרת (ספרה אחת נקראה לא נכון, או שחסר מספר): מזהים לפי צורת המספר */
    const ws=toks.filter(isW),ps=toks.filter(isP),is=toks.filter(isI);
    const mu=new RegExp("(\\d{1,3})\\s*(?:"+UNITW+")","i").exec(ln); /* המספר שצמוד למילת היחידה הוא הכמות */
    let Q=ws.length?val(ws[0]):mu&&is.indexOf(mu[1])>=0?val(mu[1]):is.length?val(is[0]):null;
    if(Q==null||!(Q>0)) return null;
    if(ps.length===0) return null;
    let U=null,T;
    if(ps.length===1) T=val(ps[0]);
    else{
      const a=val(ps[0]),b=val(ps[1]);
      if(Math.abs(a*Q-b)<=Math.abs(b*Q-a)){U=a;T=b}else{U=b;T=a}
      /* משקל שנקרא לא מדויק: הכמות האמיתית היא הסכום חלקי המחיר לק"ג */
      if(ws.length&&U>0&&!near(U*Q,T)) Q=Math.round(T/U*1000)/1000;
    }
    return {q:Q,t:T,u:U};
  };
  const pickQty=nums=>{
    const u=nums.find(n=>n.unit&&n.v>0);if(u) return u.v;
    const ints=nums.filter(n=>Number.isInteger(n.v)&&n.v>=1&&n.v<=99);
    if(ints.length) return ints[ints.length-1].v;
    return nums.length===1&&nums[0].v>0?nums[0].v:1;
  };
  /* "זבל" קצר בתחילת השורה (WA, RAE, סימן בודד) לפני מחיר או הנחה */
  const stripLead=ln=>{
    const a=ln.split(' ');let k=0;
    while(a.length>1&&k<2&&(/^[A-Za-z]{1,3}$/.test(a[0])||/^[^\wא-ת]$/.test(a[0])||/^[א-ת]$/.test(a[0]))){a.shift();k++}
    return k?a.join(' '):ln;
  };
  /* שורת פריט עם ברקוד שבה המחיר לא בקצה (הקריאה מערבבת כיוונים): לוקחים את המחיר הקרוב ביותר לברקוד */
  const anyPrice=ln=>{
    const b=/\b\d{7,}\b/.exec(ln);if(!b) return null;
    const re=/(?:^|[^\d.,])(\d{1,3})[.,](\d{2})(?!\d)/g;let m,best=null;
    while((m=re.exec(ln))){
      const at=m.index+m[0].length-m[1].length-3,d=Math.abs(at-b.index);
      if(!best||d<best.d) best={d,at,len:m[1].length+3,v:parseFloat(m[1]+'.'+m[2])};
    }
    if(!best) return null;
    return {v:best.v,rest:(ln.slice(0,best.at)+' '+ln.slice(best.at+best.len)).replace(/\s+/g,' ').trim()};
  };
  /* סוף הפריטים: שורת סיכום. "לתשלום" ללא סכום הוא כותרת עמודה, לא סיכום */
  let end=lines.length;
  for(let i=0;i<lines.length;i++){
    const ln=lines[i];
    if(HARD_END.test(ln)){end=i;break}
    if(PAYWORD.test(ln)){
      const nxt=lines[i+1]||'';
      if(hasAmt(ln)||(hasAmt(nxt)&&!/[A-Za-zא-ת]/.test(nxt))){end=i;break}
    }
  }
  const items=[];let pending=null,lastIdx=-9,count=null;
  const r2=n=>Math.round(n*100)/100;
  /* קבלה שבה לכל מוצר יש ברקוד (רמי לוי ודומיו). שם: שורה עם ברקוד היא תמיד מוצר, גם כשהמחיר שלה לא נקרא,
     ושורה עם מחיר ובלי ברקוד מיד מתחת למוצר היא ההנחה שלו */
  const CODE=/\b\d{12,14}\b/,codeLayout=lines.filter(l=>CODE.test(l)&&hebs(l)>=2).length>=5,DEPOSIT=/פי?קדון|deposit/i;
  /* שם של מוצר שנשאר בלי מחיר: נכנס לטבלה עם מחיר ריק, כדי שיהיה ברור שצריך להשלים אותו */
  const flush=()=>{if(pending&&pending.code&&codeLayout&&items.length<120){items.push({name:pending.name,qty:1,price:null,miss:true});lastIdx=pending.i}pending=null};
  for(let i=0;i<lines.length;i++){
    let ln=lines[i];
    /* "סה"כ פריטים: 6" (גם כשהמילה "פריטים" נקראה עם טעות) */
    const cm=/סה\W{0,2}[כך]\s*(?:[א-ת]+|items)?\W{0,3}(\d{1,3})\s*$/i.exec(ln);
    if(cm&&count==null&&!PAYWORD.test(ln)&&!/\d[.,]\d/.test(ln)) count=+cm[1];
    if(i>=end) continue;
    /* שורת כמות או משקל: מצמידה כמות וסכום לשם שממתין, או מתקנת את הכמות של הפריט שמעליה */
    const qs=qtyLine(ln);
    if(qs&&qs.t>0&&qs.t<5000){
      if(pending&&pending.name){items.push({name:pending.name,qty:qs.q,price:qs.t});lastIdx=i}
      else{
        const prev=items[items.length-1];
        if(prev&&!prev.disc&&lastIdx===i-1){
          if(Math.abs(prev.price+(prev.off||0)-qs.t)<=0.06){prev.qty=qs.q;lastIdx=i}
          /* בשורת השם נקרא המחיר ליחידה, והסכום נמצא בשורת הכמות */
          else if(!prev.off&&Math.abs(prev.price*qs.q-qs.t)<=Math.max(0.06,qs.t*0.006)){prev.price=qs.t;prev.qty=qs.q;lastIdx=i}
        }
      }
      pending=null;continue;
    }
    if(qs) continue;
    if(/\b\d{8,}\b/.test(ln)) ln=ln.replace(/(\d{1,3}):(\d{2})(?!\d)/g,'$1.$2'); /* "19:30" במקום "19.30" בשורת פריט */
    const ln2=stripLead(ln);
    const pr=endPrice(ln2)||startPrice(ln2)||anyPrice(ln);
    if(!pr){
      if(STOP.test(ln)){flush();continue}
      if(qtyParse(ln)) continue;                           /* שורת כמות בלי סכום: מתעלמים, השם ממתין */
      if(letters(ln)===0) continue;                        /* ברקוד או רעש: לא מבטל שם שממתין */
      if(hebs(ln)>=2){flush();pending={name:cleanPending(ln),code:CODE.test(ln),i}} /* שם בלי מחיר: המחיר בשורה הבאה */
      continue;
    }
    const v=pr.v,rest=pr.rest;
    if(STOP.test(ln)&&!DISC.test(ln)&&v>0){flush();continue}
    /* הנחה: מינוס בסוף או מילת הנחה. נצמדת לפריט שמעליה, אחרת נשארת שורה נפרדת */
    if(v<0||DISC.test(ln)){
      flush();
      const amt=Math.abs(v),prev=items[items.length-1];
      if(amt>0){
        if(prev&&!prev.disc&&lastIdx===i-1&&!GENERAL.test(ln)&&amt<prev.price){prev.price=r2(prev.price-amt);prev.off=r2((prev.off||0)+amt)}
        else{const nm=cleanName(rest.replace(/-?\d{1,4}[.,]\d{2}-?/g,' '));items.push({name:hebs(nm)>=2?nm:'הנחה',qty:1,price:-amt,disc:true});lastIdx=i}
      }
      pending=null;continue;
    }
    if(v<=0||v>=5000){flush();continue}
    const ql=qtyParse(rest);
    if(ql||letters(rest)===0){
      const q=ql?pickQty(ql):1;
      if(pending&&pending.name){items.push({name:pending.name,qty:q>0?q:1,price:v});lastIdx=i}
      else{
        const prev=items[items.length-1];
        if(ql&&prev&&!prev.disc&&lastIdx===i-1&&(Math.abs(prev.price+(prev.off||0)-q*v)<=0.06||Math.abs(prev.price+(prev.off||0)-v)<0.01)) prev.qty=q;
      }
      pending=null;continue;
    }
    let name=cleanName(rest),qty=1;
    /* כמות בתוך השם רק בקצה שלו ("לימונדה x2", "2x לימונדה"): באמצע השם זו כנראה טעות קריאה */
    const q1=/\s[xX×*]\s?(\d{1,2})$/.exec(name)||/^(\d{1,2})\s?[xX×*]\s/.exec(name);
    if(q1){qty=+q1[1];name=cleanName(name.replace(q1[0],' '))}
    /* בקבלה עם ברקודים: שם מוצר שממתין למחיר, ומתחתיו שורה עם מחיר ובלי ברקוד. זו שורת הכמות והסכום שלו, גם אם מילת היחידה נקראה לא נכון */
    if(pending&&pending.code&&codeLayout&&pending.i===i-1&&!CODE.test(ln)){
      const nn=(rest.match(/(?:^|\s)(\d{1,2})(?=\s|$)/g)||[]).map(s=>+s.trim()).filter(n=>n>=1);
      items.push({name:pending.name,qty:nn.length===1?nn[0]:1,price:v});lastIdx=i;pending=null;continue;
    }
    if(letters(name)<2){flush();continue}
    flush();
    /* בקבלה עם ברקודים: מחיר בלי ברקוד מיד מתחת למוצר הוא ההנחה שלו, גם כשסימן המינוס לא נקרא */
    if(codeLayout&&!/\b\d{5,}\b/.test(ln)&&!DEPOSIT.test(ln)){
      const prev=items[items.length-1];
      if(prev&&!prev.disc&&prev.price>0&&lastIdx===i-1&&v<prev.price){prev.price=r2(prev.price-v);prev.off=r2((prev.off||0)+v);continue}
    }
    items.push({name,qty:qty>0?qty:1,price:v});lastIdx=i;
    if(items.length>=120) break;
  }
  flush();
  /* שורת הסכום הסופי שנקראה בטעות כפריט (כשהמילה "סה"כ" או "סוף הזמנה" לא נקראה): מוחקים אותה ואת מה שאחריה */
  if(total>0){const j=items.findIndex((x,k)=>k>=1&&!x.disc&&x.price!=null&&Math.abs(x.price-total)<0.005);if(j>=1) items.length=j}
  const sum=r2(items.reduce((s,x)=>s+(x.price||0),0));
  return {items,sum,count};
}

/* --- השוואת מחירים בין קבלות --- */
const CMP_DAYS=120;
/* לפי מה משווים: ק"ג (במשקל), 100 גרם או ליטר (לפי הגודל בשם), או יחידה.
   פרי או ירק בלי כמות ידועה לא נכנס להשוואה, כי המחיר שלו לבדו לא אומר כמה עלה הק"ג */
const BASIS_LBL={kg:'לק"ג',g:'ל-100 גרם',ml:'לליטר',u:'ליח׳'};
function measure(qty,unit,price,info){
  qty=Number(qty);price=Number(price);if(!(qty>0)||!(price>0)) return null;
  if(unit==='kg'||(!unit&&!Number.isInteger(qty))) return {b:'kg',q:qty,u:price/qty};
  const sz=info.sizes[0];
  if(unit!=='u'&&isProduce(info)&&!sz) return null;
  if(sz){const v=parseFloat(sz),ml=/מל$/.test(sz);if(v>0){const q=ml?qty*v/1000:qty*v/100;return {b:ml?'ml':'g',q,u:price/q}}}
  return {b:'u',q:qty,u:price/qty};
}
function clusterItems(rows){
  const lim=Date.now()-CMP_DAYS*864e5;
  const list=rows.filter(r=>r.store&&r.price>0&&r.qty>0&&r.name&&Number(r.t)>=lim)
    .map(r=>{const info=nameInfo(r.name),m=measure(r.qty,r.unit,r.price,info);return m&&{tx:r.tx_id,store:r.store,name:r.name,qty:Number(r.qty),price:Number(r.price),t:Number(r.t),u:m.u,q:m.q,b:m.b,info}})
    .filter(r=>r&&r.info.words.length).sort((a,b)=>b.t-a.t);
  const cl=[];
  list.forEach(r=>{
    let best=null,bs=0;
    cl.forEach(c=>{const s=nameSim(c.info,r.info);if(s>bs){bs=s;best=c}});
    if(best&&bs>=SIM_MIN) best.rows.push(r); else cl.push({info:r.info,name:r.name,rows:[r]});
  });
  return cl;
}
/* הבסיס הנפוץ במוצר (ק"ג, 100 גרם, ליטר או יחידה) */
function mainBasis(cluster){const n={};cluster.rows.forEach(r=>{n[r.b]=(n[r.b]||0)+1});return Object.keys(n).sort((x,y)=>n[y]-n[x])[0]}
/* המחיר האחרון בכל רשת (בלי הקבלה הנוכחית), באותו בסיס השוואה, מהזול ליקר */
function storePrices(cluster,excludeTx,basis){
  const b=basis||mainBasis(cluster),by=new Map();
  cluster.rows.forEach(r=>{if(r.b===b&&r.tx!==excludeTx&&!by.has(r.store)) by.set(r.store,r)});
  return [...by.values()].sort((a,b)=>a.u-b.u);
}
/* כשהגודל ידוע רק בצד אחד ("חלב 3%" מול "חלב 3% 1 ליטר"): משווים מחיר לאריזה */
function storePricesPkg(cluster,excludeTx){
  const by=new Map();
  cluster.rows.forEach(r=>{if(r.b!=='kg'&&r.tx!==excludeTx&&!by.has(r.store)) by.set(r.store,{...r,b:'u',q:r.qty,u:r.price/r.qty})});
  return [...by.values()].sort((a,b)=>a.u-b.u);
}
function findCluster(clusters,name){
  const info=nameInfo(name);if(!info.words.length) return null;
  let best=null,bs=0;
  clusters.forEach(c=>{const s=nameSim(c.info,info);if(s>bs){bs=s;best=c}});
  return best&&bs>=SIM_MIN?best:null;
}
/* משווה את פריטי הקבלה למחיר הזול ביותר שנרשם בעבר. מחזיר שורה לכל פריט וסיכום עודפים/חיסכון */
function compareReceipt(items,store,clusters,excludeTx){
  const rows=items.map(it=>{
    if(it.disc||!(it.price>0)) return {skip:true};
    const info=nameInfo(it.name),m=measure(it.qty>0?it.qty:1,it.unit,it.price,info);
    if(!m) return {none:true,noqty:true};
    const c=findCluster(clusters,it.name);
    let sp=c?storePrices(c,excludeTx,m.b):[],mm=m;
    if(!sp.length&&c&&m.b!=='kg'){sp=storePricesPkg(c,excludeTx);mm={b:'u',q:it.qty>0?it.qty:1,u:it.price/(it.qty>0?it.qty:1)}}
    if(!sp.length) return {none:true};
    const best=sp[0],diff=Math.round((mm.u-best.u)*100)/100;
    return {best,diff,q:mm.q,u:mm.u,b:mm.b,sp};
  });
  let over=0,save=0,cmp=0;
  rows.forEach(r=>{if(r.none||r.skip) return;cmp++;if(r.diff>0.004) over+=r.diff*r.q;else if(r.diff<-0.004) save+=-r.diff*r.q});
  return {rows,over:Math.round(over*100)/100,save:Math.round(save*100)/100,cmp,total:rows.filter(r=>!r.skip).length};
}
/* תובנה לכל מוצר: באיזו רשת הזול ביותר, ומה ההפרש מול היקר ביותר */
function priceTable(clusters){
  const out=[];
  clusters.forEach(c=>{
    const sp=storePrices(c,null);
    if(sp.length<2) return;
    const lo=sp[0],hi=sp[sp.length-1];
    out.push({name:clusterName(c),stores:sp,lo,hi,gap:hi.u-lo.u,pct:lo.u>0?(hi.u-lo.u)/hi.u:0,lbl:BASIS_LBL[lo.b]});
  });
  return out.sort((a,b)=>b.gap*1-a.gap*1);
}

/* ---------- טבלת פריטים: בטופס הקבלה ובצופה, עם עודפים והפרשים ---------- */
const r2=n=>Math.round(n*100)/100;
const numOf=v=>{const x=parseFloat(String(v==null?'':v).replace(',','.').replace(/[^\d.\-]/g,''));return isFinite(x)?x:NaN};
const shortDate=t=>new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit'});
const bd=x=>`<bdi>${x}</bdi>`; /* מספרים וסכומים בתוך משפט בעברית, שלא יתהפכו */
let itemsCache=null,itemsAt=0,itemsDirty=true,itemsP=null,priceCl=[];
/* פריטי קבלות המזון (בלי הוצאות שנמחקו) מהחודשים האחרונים, ואיחוד שלהם למוצרים */
function loadItems(force){
  if(!sb||!authed) return Promise.resolve(false);
  if(!force&&!itemsDirty&&itemsCache&&Date.now()-itemsAt<120000) return Promise.resolve(true);
  if(itemsP) return itemsP;
  itemsP=(async()=>{
    try{
      const since=Date.now()-CMP_DAYS*864e5,rows=[];
      for(let p=0;p<5;p++){
        const q=await sb.from('receipt_items').select('tx_id,store,name,qty,unit,price,t').eq('cat','מזון').eq('del',false).gte('t',since).order('t',{ascending:false}).range(p*1000,p*1000+999);
        if(q.error) return false;
        rows.push(...q.data); if(q.data.length<1000) break;
      }
      itemsCache=rows;priceCl=clusterItems(rows);itemsDirty=false;itemsAt=Date.now();return true;
    }catch(e){return false}
    finally{itemsP=null}
  })();
  return itemsP;
}
async function saveItems(txId,list,meta){
  if(!list.length) return true;
  const rows=list.map((x,i)=>({tx_id:txId,store:meta.store||'',name:x.name.slice(0,120),key:nameKey(x.name),qty:Math.min(9999,Math.max(0.001,x.qty||1)),unit:x.unit==='kg'||x.unit==='u'?x.unit:(Number.isInteger(x.qty||1)?null:'kg'),price:x.price,off:x.off>0&&!x.disc?Math.round(x.off*100)/100:0,t:meta.t,cat:meta.cat,by_name:meta.by||null,del:false,pos:i}));
  const {error}=await sb.from('receipt_items').insert(rows);
  itemsDirty=true;
  return !error;
}
/* שורת ההשוואה מתחת לפריט */
function cmpNote(c,store){
  if(!c||c.skip||c.none) return '';
  const b=c.best,per=c.b!=='u'||c.q!==1?' '+BASIS_LBL[c.b]:'',same=b.store===store,d=bd(shortDate(b.t));
  if(c.diff>0.004) return `<span class="up">יקר ב-${bd(money2(c.diff))}${per} ${same?`מהמחיר שנרשם כאן ב-${d}`:`מהמחיר ב${esc(b.store)}`} (${bd(money2(b.u))}${same?'':' · '+d})</span>`;
  if(c.diff<-0.004) return `<span class="dn">הכי זול שנרשם: זול ב-${bd(money2(-c.diff))}${per} מ${same?`המחיר שנרשם כאן ב-${d}`:`המחיר ב${esc(b.store)}`} (${bd(money2(b.u))})</span>`;
  return `<span class="dn">${same?'אותו מחיר כמו בפעם הקודמת':'אותו מחיר כמו הזול ביותר שנרשם, ב'+esc(b.store)}</span>`;
}
function ItemsBox(root,opt){
  let rows=[];
  root.innerHTML=`<table class="it" hidden><colgroup><col><col style="width:60px"><col style="width:76px"><col style="width:34px"></colgroup><thead><tr><th>פריט</th><th>כמות</th><th>מחיר</th><th></th></tr></thead><tbody></tbody></table><p class="hint ie" hidden></p><div class="iact"><button type="button" class="lb" data-act="add">הוספת שורה</button></div><div class="isum" aria-live="polite"></div>`;
  const tb=root.querySelector('tbody'),tbl=root.querySelector('table'),emp=root.querySelector('.ie'),sum=root.querySelector('.isum');
  const dirty=v=>{if(opt.onChange)opt.onChange(v)};
  const model=x=>({name:String(x.name||''),qty:(x.qty>0&&x.qty!==1)?String(x.qty):'1',price:x.price==null||isNaN(x.price)?'':(+x.price).toFixed(2),disc:!!x.disc,off:Number(x.off)>0?Number(x.off):0,
    unit:x.unit==='kg'||x.unit==='u'?x.unit:(x.qty>0&&!Number.isInteger(+x.qty)?'kg':null)});
  function draw(){
    tb.innerHTML=rows.map((r,i)=>`<tr class="r" data-i="${i}"><td><input data-f="name" dir="auto" value="${esc(r.name)}" autocomplete="off" aria-label="שם הפריט"></td><td><input data-f="qty" inputmode="decimal" value="${esc(r.qty)}" autocomplete="off" aria-label="כמות"></td><td><input data-f="price" inputmode="decimal" value="${esc(r.price)}" placeholder="?" autocomplete="off" aria-label="מחיר"></td><td><button type="button" class="lb x" aria-label="מחיקת השורה">×</button></td></tr><tr class="iu" data-i="${i}" hidden><td colspan="4"></td></tr><tr class="cm" data-i="${i}" hidden><td colspan="4"></td></tr>`).join('');
    tbl.hidden=!rows.length;
    emp.hidden=!!rows.length; emp.textContent=opt.emptyText||'לא נמצאו פריטים.';
  }
  const list=()=>rows.map(r=>{const q=numOf(r.qty);return {name:r.name.trim(),qty:q>0?q:1,price:numOf(r.price),disc:r.disc,off:r.off||0,unit:r.unit||null}});
  /* מתחת לכל פריט: מחיר ליחידה (או לק"ג), ואם הייתה הנחה: המחיר לפני ההנחה, ההנחה ואחוז ההנחה */
  const unitNote=x=>{
    if(x.disc||!(x.price>0)) return '';
    const kg=x.unit==='kg'||(!x.unit&&!Number.isInteger(x.qty)),per=kg?'לק"ג':'ליחידה',parts=[];
    if(x.qty!==1) parts.push(`<b>${bd(money2(x.price/x.qty))}</b> ${per}`);
    if(x.off>0){
      const full=x.price+x.off,pct=Math.round(x.off/full*100);
      parts.push(`לפני הנחה ${bd(money2(full))}${x.qty!==1?` (${bd(money2(full/x.qty))} ${per})`:''}`);
      parts.push(`<span class="dn">הנחה ${bd(money2(x.off))}${pct>0?` (${pct}%)`:''}</span>`);
    }
    return parts.map(p=>`<span class="nw">${p}</span>`).join(' · ');
  };
  function refresh(){
    const ctx=opt.getCtx(),L=list(),store=ctx.store||'',food=ctx.cat==='מזון';
    const cr=food&&priceCl.length?compareReceipt(L,store,priceCl,ctx.exclude||null):null;
    let noqty=0;
    rows.forEach((r,i)=>{
      const tu=root.querySelector(`tr.iu[data-i="${i}"]`);
      if(tu){
        const x=L[i],info=nameInfo(x.name),prod=!x.disc&&x.price>0&&isProduce(info);
        let h=unitNote(x);
        /* פרי או ירק בלי כמות: שואלים כמה נקנה, כדי להשוות מחיר לק"ג או ליחידה */
        if(prod&&!measure(x.qty,x.unit,x.price,info)){noqty++;h=`<span class="ask">כמה קניתם?</span> <input class="aq" inputmode="decimal" autocomplete="off" aria-label="כמה ${esc(x.name)} קניתם" placeholder="כמות"> <button type="button" class="lb" data-u="kg">ק"ג</button> <button type="button" class="lb" data-u="u">יחידות</button>`}
        else if(prod&&x.unit) h=(h?h+' · ':'')+`<span class="nw">${x.unit==='kg'?`${bd(x.qty)} ק"ג`:`${bd(x.qty)} ${x.qty===1?'יחידה':'יחידות'}`}</span> <button type="button" class="lnk" data-ureset>שינוי</button>`;
        if(tu.dataset.h!==h){tu.dataset.h=h;tu.firstChild.innerHTML=h}
        tu.hidden=!h;
      }
      const tr=root.querySelector(`tr.cm[data-i="${i}"]`); if(!tr) return;
      const h=cr?cmpNote(cr.rows[i],store):''; tr.firstChild.innerHTML=h; tr.hidden=!h;
    });
    const valid=L.filter(x=>x.name&&x.price===x.price);
    if(!valid.length){sum.innerHTML='';return}
    const total=r2(valid.reduce((s,x)=>s+x.price,0));
    let h=noqty?`<p class="warn">${noqty===1?'לפרי או ירק אחד חסרה כמות':`ל-${noqty} פירות וירקות חסרה כמות`}. מלאו כמה קניתם (בק"ג או ביחידות) כדי שנדע איפה באמת הכי משתלם. בלי כמות ${noqty===1?'הוא לא נכנס':'הם לא נכנסים'} להשוואה.</p>`:'';
    h+=`<div class="srow"><span>סכום הפריטים</span><b>${money2(total)}</b></div>`;
    /* סך ההנחות: הנחות שהוצמדו לפריטים, ושורות הנחה נפרדות */
    const offs=r2(valid.reduce((s,x)=>s+(x.disc?(x.price<0?-x.price:0):(x.off||0)),0));
    if(offs>0) h+=`<div class="srow"><span>לפני הנחות</span><b>${money2(r2(total+offs))}</b></div><div class="srow"><span>סך ההנחות בקבלה</span><b class="dn">${money2(offs)}</b></div>`;
    if(ctx.total>0){
      h+=`<div class="srow"><span>סכום הקבלה</span><b>${money2(ctx.total)}</b></div>`;
      const d=r2(ctx.total-total);
      h+=Math.abs(d)<0.01?'<p class="good">הפריטים מסתכמים בדיוק בסכום הקבלה.</p>'
        :d>0?`<p class="warn">בקבלה יש ${money2(d)} יותר מסכום הפריטים. ייתכן שפריט לא נקלט או שמחיר נקרא עם טעות.</p>`
        :`<p class="warn">סכום הפריטים גבוה ב-${money2(-d)} מסכום הקבלה. ייתכן ששורה נקראה פעמיים או שהנחה לא נקלטה.</p>`;
    }
    if(!food){h+='<p class="hint">השוואת מחירים בין רשתות נעשית רק בקבלות מזון.</p>';sum.innerHTML=h;return}
    if(!cr||!cr.cmp){
      h+=`<p class="hint">${priceCl.length?'לאף אחד מהפריטים עוד אין מחיר מרשת או מקבלה קודמת להשוואה.':'עוד אין מחירים להשוואה. אחרי שתצלמו קבלות מזון, כאן יופיעו העודפים וההפרשים, והמלצה באיזו רשת עדיף לקנות כל מוצר.'}</p>`;
      sum.innerHTML=h;return;
    }
    const net=r2(cr.save-cr.over);
    h+=`<div class="cmpbox"><b>עודפים והפרשים</b><small>מול המחיר הנמוך ביותר שנרשם לכל מוצר ב-${CMP_DAYS} הימים האחרונים</small>
      <div class="srow"><span>עודף: שילמתם יותר מהמחיר הנמוך</span><b class="${cr.over>0?'up':''}">${money2(cr.over)}</b></div>
      <div class="srow"><span>חיסכון: קניתם בזול יותר מבעבר</span><b class="${cr.save>0?'dn':''}">${money2(cr.save)}</b></div>
      <div class="srow"><span>הפרש נטו</span><b class="${net>=0?'dn':'up'}">${net===0?money2(0):(net>0?'חסכתם ':'שילמתם יותר ')+money2(Math.abs(net))}</b></div>
      <small>הושוו ${cr.cmp} מתוך ${cr.total} פריטים. לשאר עוד אין מחיר להשוואה.</small></div>`;
    /* איפה עדיף לקנות */
    const there=[],here=[];
    cr.rows.forEach((c,i)=>{
      if(c.skip||c.none) return;
      const it=L[i];
      if(c.diff>0.004&&c.best.store!==store) there.push({it,c,gain:c.diff*c.q});
      else if(c.diff<=0.004&&c.sp.some(s=>s.store!==store)) here.push(cleanName(it.name));
    });
    there.sort((a,b)=>b.gain-a.gain);
    if(there.length||here.length){
      h+='<div class="cmpbox"><b>איפה עדיף לקנות</b><ul>';
      there.slice(0,6).forEach(x=>{h+=`<li><b>${esc(cleanName(x.it.name))}</b>: זול יותר ב${esc(x.c.best.store)} (${bd(money2(x.c.best.u))} במקום ${bd(money2(x.c.u))} ${BASIS_LBL[x.c.b]})</li>`});
      if(there.length>6) h+=`<li>ועוד ${there.length-6} מוצרים.</li>`;
      if(here.length) h+=`<li>${store?'ב'+esc(store):'כאן'} הכי משתלם: ${here.slice(0,5).map(esc).join(', ')}${here.length>5?' ועוד':''}</li>`;
      h+='</ul>';
      if(there.length) h+=`<div class="srow" style="margin-top:6px"><span>אם הייתם קונים אותם ברשת הזולה</span><b class="dn">חיסכון ${money2(r2(there.reduce((s,x)=>s+x.gain,0)))}</b></div>`;
      h+='</div>';
    }
    sum.innerHTML=h;
  }
  root.addEventListener('input',e=>{
    const el=e.target,tr=el.closest('tr.r'); if(!tr||!el.dataset.f) return;
    rows[+tr.dataset.i][el.dataset.f]=el.value; dirty(true); refresh();
  });
  root.addEventListener('click',e=>{
    const ub=e.target.closest('[data-u]'),ur=e.target.closest('[data-ureset]');
    if(ub||ur){
      const tu=e.target.closest('tr.iu'),i=+tu.dataset.i,r=rows[i];
      if(ur){r.unit=null;if(!Number.isInteger(numOf(r.qty)))r.qty='1'}
      else{
        let v=numOf(tu.querySelector('.aq').value);
        if(!(v>0)){if(ub.dataset.u==='u')v=numOf(r.qty)>0?numOf(r.qty):1;else{flash('כתבו כמה ק"ג קניתם');tu.querySelector('.aq').focus();return}}
        if(ub.dataset.u==='u'&&!Number.isInteger(v)){flash('ביחידות כותבים מספר שלם');return}
        r.qty=String(Math.round(v*1000)/1000);r.unit=ub.dataset.u;
      }
      draw();refresh();dirty(true);return;
    }
    const x=e.target.closest('.x');
    if(x){const i=+x.closest('tr.r').dataset.i;rows.splice(i,1);draw();refresh();dirty(true);return}
    if(e.target.closest('[data-act="add"]')){
      rows.push({name:'',qty:'1',price:'',disc:false});draw();refresh();dirty(true);
      const inp=tb.querySelector('tr.r:last-of-type input');if(inp)inp.focus();
    }
  });
  return {
    set(items){rows=(items||[]).map(model);draw();refresh()},
    get(){return list().filter(x=>x.name&&x.price===x.price&&x.price!==0)},
    refresh,
    count(){return rows.length}
  };
}
/* הטבלה בטופס הקבלה */
const rcItems=ItemsBox($('rcitems'),{
  getCtx:()=>({total:parseFloat($('rcamt').value)||0,cat:$('rcc').value,store:storeOf($('rcm').value),exclude:null}),
  emptyText:'לא זיהיתי פריטים בקבלה. אפשר להוסיף שורות ידנית.'
});

/* ---------- דף השוואת מחירים ---------- */
async function renderPrices(){
  const sumEl=$('prsum'),listEl=$('prlist');
  sumEl.innerHTML='<p class="empty">טוען...</p>';listEl.innerHTML='';$('prscard').hidden=true;$('proncard').hidden=true;
  const ok=await loadItems(true);
  if(!ok){sumEl.innerHTML='<p class="empty">לא ניתן לטעון את הנתונים. בדקו חיבור לאינטרנט.</p>';return}
  const rows=(itemsCache||[]).filter(r=>r.store&&Number(r.price)>0);
  const receipts=new Set(rows.map(r=>r.tx_id)).size;
  const table=priceTable(priceCl);
  if(!rows.length){sumEl.innerHTML='<p class="empty">עוד אין פריטים. צלמו קבלות מזון מכמה רשתות, ובדף הזה יופיע באיזו רשת זול יותר לקנות כל מוצר.</p>';return}
  /* כמה היו חוסכים בקניות שכבר נעשו, אילו הכול נקנה ברשת הזולה */
  let paid=0,gain=0;
  priceCl.forEach(c=>{
    const sp=storePrices(c,null); if(sp.length<2) return;
    c.rows.forEach(r=>{if(r.b!==sp[0].b) return;paid+=r.price;gain+=Math.max(0,r.u-sp[0].u)*r.q});
  });
  sumEl.innerHTML=`<p class="hint" style="margin:0 0 10px">לפי ${receipts} ${receipts===1?'קבלת מזון':'קבלות מזון'}: ${priceCl.length} מוצרים, ו-${table.length} מהם נקנו ביותר מרשת אחת.</p>`+
    (table.length?`<div class="cmpbox" style="margin:0 0 14px"><b>אם כל מוצר היה נקנה ברשת הזולה</b><div class="srow"><span>חיסכון בקניות שתועדו</span><b class="dn">${money2(r2(gain))}</b></div><small>מתוך ${money2(r2(paid))} שהוצאתם על המוצרים שהושוו (${paid>0?Math.round(gain/paid*100):0}%).</small></div>`:'');
  if(!table.length){listEl.innerHTML='<p class="empty">עוד אין מוצר שנקנה בשתי רשתות. כשיהיה, יופיע כאן איפה הוא זול יותר.</p>'}
  else listEl.innerHTML=table.slice(0,40).map(p=>{
    const others=p.stores.slice(1).map(s=>`${esc(s.store)} ${money2(s.u)}`).join(' · ')+` <small>(${p.lbl})</small>`;
    return `<div class="pr"><div class="ph"><b>${esc(p.name)}</b><span class="pg">פער ${money2(p.gap)} (${Math.round(p.pct*100)}%)</span></div><div class="pb dn">הכי זול ב<b>${esc(p.lo.store)}</b>: ${money2(p.lo.u)} ${p.lbl} <small>(${shortDate(p.lo.t)})</small></div><div class="po">${others}</div></div>`;
  }).join('')+(table.length>40?`<p class="hint" style="margin:8px 0 0">מוצגים 40 הפערים הגדולים מתוך ${table.length}.</p>`:'');
  /* לוח רשתות */
  const st=new Map();
  table.forEach(p=>p.stores.forEach(s=>{
    const o=st.get(s.store)||{n:0,cheap:0,prem:0};
    o.n++;if(s===p.lo)o.cheap++;o.prem+=(s.u-p.lo.u)/p.lo.u;st.set(s.store,o);
  }));
  if(st.size>=2){
    const arr=[...st.entries()].map(([s,o])=>({s,...o,avg:o.prem/o.n})).sort((a,b)=>a.avg-b.avg||b.cheap-a.cheap);
    $('prstores').innerHTML=`<p class="hint" style="margin:0 0 8px">${esc(arr[0].s)} יצאה הזולה ביותר במוצרים שהושוו: בממוצע ${Math.round(arr[0].avg*100)}% מעל המחיר הנמוך.</p><table class="pt"><thead><tr><th>רשת</th><th>מוצרים שהושוו</th><th>הכי זולה ב</th><th>יקרה מהזול ב</th></tr></thead><tbody>${arr.map(o=>`<tr><td><b>${esc(o.s)}</b></td><td>${o.n}</td><td>${o.cheap}</td><td>${Math.round(o.avg*100)}%</td></tr>`).join('')}</tbody></table>`;
    $('prscard').hidden=false;
  }
  /* מוצרים שנקנו רק ברשת אחת */
  const one=priceCl.filter(c=>storePrices(c,null).length===1);
  if(one.length){
    const by=new Map();
    one.forEach(c=>{const s=storePrices(c,null)[0];(by.get(s.store)||by.set(s.store,[]).get(s.store)).push(clusterName(c))});
    $('prone').innerHTML=`<details class="more"><summary>${one.length} מוצרים</summary>${[...by.entries()].map(([s,n])=>`<p style="margin:10px 0 0"><b>${esc(s)}</b><br><small>${n.slice(0,30).map(esc).join(', ')}${n.length>30?' ועוד':''}</small></p>`).join('')}</details>`;
    $('proncard').hidden=false;
  }
}

/* --- פתיחת קובץ תמונה --- */
function loadImg(file){
  return new Promise((res,rej)=>{
    const url=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{URL.revokeObjectURL(url);res(im)};
    im.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('img'))};
    im.src=url;
  });
}

/* ---------- סורק קבלות: זיהוי הקבלה בצילום, יישור, הלבנת הרקע וחידוד ---------- */
/* משחרר את הזיכרון של קנבס שסיימנו איתו (בטלפון הזיכרון לקנבסים מוגבל, והדפדפן לא תמיד ממהר לפנות אותו) */
const freeCv=c=>{try{if(c&&c.getContext){c.width=1;c.height=1}}catch(e){}};
const SC_FULL=()=>[[0,0],[1,0],[1,1],[0,1]];
/* התמונה כפי שהיא מוצגת (אחרי סיבוב של 0/90/180/270 מעלות), מוקטנת לצורך תצוגה וזיהוי */
function scView(img,rot,max){
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,q=rot%180!==0;
  const vw=q?ih:iw,vh=q?iw:ih,k=Math.min(1,max/Math.max(vw,vh));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(vw*k));c.height=Math.max(1,Math.round(vh*k));
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';
  x.translate(c.width/2,c.height/2);x.rotate(rot*Math.PI/180);
  const dw=q?c.height:c.width,dh=q?c.width:c.height;
  x.drawImage(img,-dw/2,-dh/2,dw,dh);
  return c;
}
/* נקודה בתצוגה (0..1) -> פיקסל בתמונת המקור */
function scToSrc(p,rot,iw,ih){
  const vx=p[0],vy=p[1];
  if(rot===90) return [vy*iw,(1-vx)*ih];
  if(rot===180) return [(1-vx)*iw,(1-vy)*ih];
  if(rot===270) return [(1-vy)*iw,vx*ih];
  return [vx*iw,vy*ih];
}
/* סיבוב המרובע עצמו ב-90 מעלות עם כיוון השעון, כשהמשתמש מסובב את התמונה */
const scRotQuad=q=>{const r=q.map(p=>[1-p[1],p[0]]);return [r[3],r[0],r[1],r[2]]};

/* --- זיהוי גבולות הקבלה --- */
function scBox(a,w,h,r){ /* ממוצע בחלון (2r+1)², מופרד */
  const t=new Float32Array(a.length),o=new Float32Array(a.length);
  for(let y=0;y<h;y++){const b=y*w;let acc=0,cnt=0;for(let x=-r;x<w;x++){const i1=x+r,i0=x-r-1;if(i1<w){acc+=a[b+i1];cnt++}if(i0>=0){acc-=a[b+i0];cnt--}if(x>=0)t[b+x]=acc/cnt}}
  for(let x=0;x<w;x++){let acc=0,cnt=0;for(let y=-r;y<h;y++){const i1=y+r,i0=y-r-1;if(i1<h){acc+=t[i1*w+x];cnt++}if(i0>=0){acc-=t[i0*w+x];cnt--}if(y>=0)o[y*w+x]=acc/cnt}}
  return o;
}
function scOtsu(hist,n){
  let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
  let wB=0,sB=0,best=-1,t=128;
  for(let i=0;i<256;i++){wB+=hist[i];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=i*hist[i];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)*(mB-mF);if(v>best){best=v;t=i}}
  return t;
}
const scCross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
function scHull(pts){
  pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const lo=[],up=[];
  for(const p of pts){while(lo.length>=2&&scCross(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
  for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(up.length>=2&&scCross(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
  lo.pop();up.pop();return lo.concat(up);
}
const scArea=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i][0]*q[1]-q[0]*p[i][1]}return a/2};
/* המרובע הגדול ביותר שקודקודיו על המעטפת, ואז הזזת כל צלע החוצה עד שכל הנייר בפנים */
function scQuadOf(hull,w,h){
  if(hull.length<4) return null;
  let v=hull.slice();
  while(v.length>22){ /* מפשטים: מסירים בכל פעם את הקודקוד שתורם הכי פחות שטח */
    let bi=0,ba=Infinity;
    for(let i=0;i<v.length;i++){const a=Math.abs(scCross(v[(i+v.length-1)%v.length],v[i],v[(i+1)%v.length]));if(a<ba){ba=a;bi=i}}
    v.splice(bi,1);
  }
  let best=null,bA=0;const n=v.length;
  for(let a=0;a<n-3;a++)for(let b=a+1;b<n-2;b++)for(let c=b+1;c<n-1;c++)for(let d=c+1;d<n;d++){
    const A=Math.abs(scArea([v[a],v[b],v[c],v[d]]));if(A>bA){bA=A;best=[v[a],v[b],v[c],v[d]]}
  }
  if(!best) return null;
  const cx=(best[0][0]+best[1][0]+best[2][0]+best[3][0])/4,cy=(best[0][1]+best[1][1]+best[2][1]+best[3][1])/4;
  const sideLen=i=>Math.hypot(best[(i+1)%4][0]-best[i][0],best[(i+1)%4][1]-best[i][1]);
  const cap=0.12*Math.min(Math.max(sideLen(0),sideLen(2)),Math.max(sideLen(1),sideLen(3)));
  const lines=[];
  for(let i=0;i<4;i++){
    const A=best[i],B=best[(i+1)%4],L=Math.hypot(B[0]-A[0],B[1]-A[1])||1,dx=(B[0]-A[0])/L,dy=(B[1]-A[1])/L;
    let nx=dy,ny=-dx;if((cx-A[0])*nx+(cy-A[1])*ny>0){nx=-nx;ny=-ny} /* נורמל שפונה החוצה */
    let far=0;for(const p of hull){const d=(p[0]-A[0])*nx+(p[1]-A[1])*ny;if(d>far)far=d}
    const s=Math.min(far,cap);
    lines.push({px:A[0]+nx*s,py:A[1]+ny*s,dx,dy});
  }
  const out=[];
  for(let i=0;i<4;i++){
    const a=lines[(i+3)%4],b=lines[i],den=a.dx*b.dy-a.dy*b.dx;
    if(Math.abs(den)<1e-6) return null;
    const t=((b.px-a.px)*b.dy-(b.py-a.py)*b.dx)/den;
    out.push([Math.max(0,Math.min(w,a.px+a.dx*t)),Math.max(0,Math.min(h,a.py+a.dy*t))]);
  }
  /* סדר: שמאל-עליון, ימין-עליון, ימין-תחתון, שמאל-תחתון */
  const mx=(out[0][0]+out[1][0]+out[2][0]+out[3][0])/4,my=(out[0][1]+out[1][1]+out[2][1]+out[3][1])/4;
  out.sort((p,q)=>Math.atan2(p[1]-my,p[0]-mx)-Math.atan2(q[1]-my,q[0]-mx));
  let s=0;for(let i=1;i<4;i++)if(out[i][0]+out[i][1]<out[s][0]+out[s][1])s=i;
  return [out[s],out[(s+1)%4],out[(s+2)%4],out[(s+3)%4]];
}
/* ניסיון זיהוי בסף אחד: מסכת "נייר", מילוי חורים (הכתב), ולכל רכיב: כמה הוא דומה למרובע וכמה מהגבול שלו יושב על קצה חד בתמונה */
function scTry(fb,gr,g0,w,h,t,all){
  const n=w*h,m=new Uint8Array(n);let on=0;
  for(let i=0;i<n;i++)if(fb[i]>t){m[i]=1;on++}
  if(on<n*0.03||on>n*0.985) return null;
  const st=new Int32Array(n);let sp=0;
  const out=new Uint8Array(n);
  const seed=i=>{if(!m[i]&&!out[i]){out[i]=1;st[sp++]=i}};
  for(let x=0;x<w;x++){seed(x);seed((h-1)*w+x)}
  for(let y=0;y<h;y++){seed(y*w);seed(y*w+w-1)}
  while(sp){const q=st[--sp],qx=q%w;if(qx>0)seed(q-1);if(qx<w-1)seed(q+1);if(q>=w)seed(q-w);if(q<n-w)seed(q+w)}
  for(let i=0;i<n;i++)if(!m[i]&&!out[i])m[i]=1; /* חורים בתוך הנייר */
  const lab=new Uint8Array(n);let best=null;
  for(let s0=0;s0<n;s0++){
    if(!m[s0]||lab[s0]) continue;
    sp=0;st[sp++]=s0;lab[s0]=1;let cnt=0,nb=0,ns=0,cl=0,cr=0,ct=0,cb=0;
    const xmin=new Int32Array(h).fill(w),xmax=new Int32Array(h).fill(-1);
    while(sp){
      const q=st[--sp],qy=(q/w)|0,qx=q-qy*w;cnt++;
      if(qx<xmin[qy])xmin[qy]=qx;if(qx>xmax[qy])xmax[qy]=qx;
      let edge=false;
      if(qx>0){if(m[q-1]){if(!lab[q-1]){lab[q-1]=1;st[sp++]=q-1}}else edge=true}else cl++;
      if(qx<w-1){if(m[q+1]){if(!lab[q+1]){lab[q+1]=1;st[sp++]=q+1}}else edge=true}else cr++;
      if(qy>0){if(m[q-w]){if(!lab[q-w]){lab[q-w]=1;st[sp++]=q-w}}else edge=true}else ct++;
      if(qy<h-1){if(m[q+w]){if(!lab[q+w]){lab[q+w]=1;st[sp++]=q+w}}else edge=true}else cb++;
      if(edge){nb++;if(gr[q]>=g0)ns++}
    }
    if(cnt<n*0.035) continue;
    /* רכיב שמכסה צלע שלמה של התמונה, נוגע בשלוש צלעות, או יושב בפינה על שתי צלעות סמוכות, הוא הרקע ולא קבלה */
    const fl=cl/h,fr=cr/h,ft=ct/w,fbm=cb/w;
    if(Math.max(fl,fr,ft,fbm)>=0.85) continue;
    if((fl>=0.3?1:0)+(fr>=0.3?1:0)+(ft>=0.3?1:0)+(fbm>=0.3?1:0)>=3) continue;
    if((fl>=0.5||fr>=0.5)&&(ft>=0.5||fbm>=0.5)) continue;
    const pts=[];
    for(let y=0;y<h;y++)if(xmax[y]>=0){pts.push([xmin[y],y],[xmin[y],y+1],[xmax[y]+1,y],[xmax[y]+1,y+1])}
    const quad=scQuadOf(scHull(pts),w,h);
    if(!quad) continue;
    const qa=Math.abs(scArea(quad));if(qa<1) continue;
    const fill=Math.min(1,cnt/qa),area=qa/n;
    if(area>0.955) continue;
    const sup=nb>=16?ns/nb:0;
    const inside=[0,1,2,3].every(i=>scCross(quad[i],quad[(i+1)%4],[w/2,h/2])>=0)||[0,1,2,3].every(i=>scCross(quad[i],quad[(i+1)%4],[w/2,h/2])<=0);
    const score=sup*sup*fill*fill*Math.sqrt(area)*(inside?1.15:1);
    const r={quad,fill,area,sup,score,t};
    if(all) all.push(r);
    if(!best||score>best.score) best=r;
  }
  return best;
}
function scDetect(src,dbg){
  const W0=src.width,H0=src.height,k=Math.min(1,400/Math.max(W0,H0));
  const w=Math.max(24,Math.round(W0*k)),h=Math.max(24,Math.round(H0*k)),n=w*h;
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);
  const p=x.getImageData(0,0,w,h).data;freeCv(c);
  /* שני מאפיינים שמבדילים נייר מרקע:
     "לובן" (הנמוך מבין שלושת ערוצי הצבע): נייר בהיר ואפור, רקע כהה או צבעוני.
     "אפרוריות" (היחס בין הערוץ הנמוך לגבוה): לא מושפעת מצל, ולכן מפרידה נייר מעץ, יד או מפה גם כשחלק מהקבלה מוצל */
  const f1=new Float32Array(n),f2=new Float32Array(n);
  for(let i=0,j=0;i<n;i++,j+=4){
    const r=p[j],g=p[j+1],b=p[j+2],mn=r<g?(r<b?r:b):(g<b?g:b),mx=r>g?(r>b?r:b):(g>b?g:b);
    f1[i]=mn;f2[i]=255*(mn+8)/(mx+8);
  }
  const all=dbg?[]:null;let best=null;
  [f1,f2].forEach((f,fi)=>{
    const fb=scBox(f,w,h,2),hist=new Uint32Array(256);
    for(let i=0;i<n;i++)hist[fb[i]|0]++;
    let lo=0,hi=255,acc=0;
    for(let i=0;i<256;i++){acc+=hist[i];if(acc>=n*0.05){lo=i;break}}
    acc=0;for(let i=255;i>=0;i--){acc+=hist[i];if(acc>=n*0.01){hi=i;break}}
    if(hi-lo<12) return;
    /* עוצמת הקצה בכל נקודה: הפרש על פני 4 פיקסלים */
    const gr=new Float32Array(n);
    for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){
      const a=fb[y*w+Math.min(w-1,xx+2)]-fb[y*w+Math.max(0,xx-2)],b=fb[Math.min(h-1,y+2)*w+xx]-fb[Math.max(0,y-2)*w+xx];
      gr[y*w+xx]=Math.max(Math.abs(a),Math.abs(b));
    }
    const g0=Math.max(10,0.13*hi),ts=[scOtsu(hist,n)];
    for(let j=1;j<=12;j++)ts.push(Math.round(lo+(hi-lo)*j/13));
    ts.filter((t,i,a)=>t>12&&t<252&&a.indexOf(t)===i).forEach(t=>{
      const l0=all?all.length:0,r=scTry(fb,gr,g0,w,h,t,all);
      if(all)for(let i=l0;i<all.length;i++)all[i].f=fi+1;
      if(r&&(!best||r.score>best.score))best=r;
    });
  });
  const res=(!best||best.fill<0.7||best.area<0.04||best.sup<0.6)
    ?{ok:false,quad:SC_FULL(),fill:best?best.fill:0,area:best?best.area:0,sup:best?best.sup:0}
    :{ok:true,quad:best.quad.map(q=>[q[0]/w,q[1]/h]),fill:best.fill,area:best.area,sup:best.sup,t:best.t};
  if(dbg) res.all=all.map(r=>({f:r.f,t:r.t,area:+r.area.toFixed(3),fill:+r.fill.toFixed(2),sup:+r.sup.toFixed(2),score:+r.score.toFixed(3)}));
  return res;
}

/* --- יישור: מיפוי פרויקטיבי מריבוע היחידה אל המרובע שסומן --- */
function scHomog(q){
  const x0=q[0][0],y0=q[0][1],x1=q[1][0],y1=q[1][1],x2=q[2][0],y2=q[2][1],x3=q[3][0],y3=q[3][1];
  const dx1=x1-x2,dx2=x3-x2,sx=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,sy=y0-y1+y2-y3,den=dx1*dy2-dx2*dy1;
  const g=den?(sx*dy2-dx2*sy)/den:0,h=den?(dx1*sy-sx*dy1)/den:0;
  return [x1-x0+g*x1,x3-x0+h*x3,x0,y1-y0+g*y1,y3-y0+h*y3,y0,g,h];
}
/* המרובע תקין לסריקה: קמור, ולא קטן מדי */
function scQuadOk(q){
  let s=0;
  for(let i=0;i<4;i++){const c=scCross(q[i],q[(i+1)%4],q[(i+2)%4]);if(Math.abs(c)<1e-5) return false;if(!s)s=Math.sign(c);else if(Math.sign(c)!==s) return false}
  return Math.abs(scArea(q))>0.004;
}
/* הסריקה עצמה. מחזיר קנבס בגווני אפור: הקבלה ישרה, הרקע לבן, הכתב מחודד.
   opt.plain: בלי הלבנה וחידוד (ניסיון קריאה חלופי) */
function scScan(img,quad,rot,opt){
  opt=opt||{};
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
  const q=quad.map(p=>scToSrc(p,rot||0,iw,ih));
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const qw=Math.max(dist(q[0],q[1]),dist(q[3],q[2])),qh=Math.max(dist(q[0],q[3]),dist(q[1],q[2]));
  if(!(qw>=8&&qh>=8)) return null;
  /* גודל הפלט: קבלה צרה וארוכה ברוחב 1500, מסמך רחב ברוחב 2000. מגדילים תמונה קטנה, אבל לא יותר מפי 2.6 */
  let W=Math.min(qh/qw>=1.7?1500:2000,qw*2.6),H=W*qh/qw;
  const cap=opt.cap||9.2e6;if(W*H>cap){const s=Math.sqrt(cap/(W*H));W*=s;H*=s}
  W=Math.max(8,Math.round(W));H=Math.max(8,Math.round(H));
  /* מהמקור לוקחים רק את המלבן שמקיף את המרובע, ברזולוציה שמספיקה לפלט */
  const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);
  const bx=Math.max(0,Math.floor(Math.min.apply(null,xs))-2),by=Math.max(0,Math.floor(Math.min.apply(null,ys))-2);
  const ex=Math.min(iw,Math.ceil(Math.max.apply(null,xs))+2),ey=Math.min(ih,Math.ceil(Math.max.apply(null,ys))+2);
  const bw=ex-bx,bh=ey-by;if(bw<4||bh<4) return null;
  const k=Math.min(1.25*W/qw,Math.sqrt(Math.min(8.5e6,cap)/(bw*bh)));
  const sw=Math.max(2,Math.round(bw*k)),sh=Math.max(2,Math.round(bh*k)),kx=sw/bw,ky=sh/bh;
  const c=document.createElement('canvas');c.width=sw;c.height=sh;
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,sw,sh);x.imageSmoothingQuality='high';x.drawImage(img,bx,by,bw,bh,0,0,sw,sh);
  let sd=x.getImageData(0,0,sw,sh).data;
  const gray=new Uint8Array(sw*sh);
  for(let i=0,j=0;i<gray.length;i++,j+=4)gray[i]=(sd[j]*77+sd[j+1]*150+sd[j+2]*29)>>8;
  sd=null;
  /* עותק קטן בצבע, לזיהוי הרקע שנשאר בתוך המסגרת */
  const lw=Math.max(8,Math.round(W/4)),lh=Math.max(8,Math.round(H/4)),cw=Math.max(2,Math.round(sw/4)),ch=Math.max(2,Math.round(sh/4));
  const c2=document.createElement('canvas');c2.width=cw;c2.height=ch;
  const x2=c2.getContext('2d');x2.imageSmoothingQuality='high';x2.drawImage(c,0,0,cw,ch);
  const cd=x2.getImageData(0,0,cw,ch).data;freeCv(c);freeCv(c2);
  const qs=q.map(p=>[(p[0]-bx)*kx,(p[1]-by)*ky]),M=scHomog(qs);
  const g=new Uint8Array(W*H);
  for(let v=0;v<H;v++){
    const fv=(v+.5)/H,nx=M[1]*fv+M[2],ny=M[4]*fv+M[5],d0=M[7]*fv+1,o=v*W;
    for(let u=0;u<W;u++){
      const fu=(u+.5)/W,d=M[6]*fu+d0;
      let X=(M[0]*fu+nx)/d-.5,Y=(M[3]*fu+ny)/d-.5;
      if(X<0)X=0;else if(X>sw-1.001)X=sw-1.001;
      if(Y<0)Y=0;else if(Y>sh-1.001)Y=sh-1.001;
      const x0=X|0,y0=Y|0,tx=X-x0,ty=Y-y0,i0=y0*sw+x0,a=gray[i0],b=gray[i0+1],e=gray[i0+sw],f=gray[i0+sw+1];
      g[o+u]=(a+(b-a)*tx)*(1-ty)+(e+(f-e)*tx)*ty+.5;
    }
  }
  const outC=document.createElement('canvas');outC.width=W;outC.height=H;
  const ox=outC.getContext('2d'),od=ox.createImageData(W,H),op=od.data;
  if(opt.plain){
    for(let i=0,j=0;i<g.length;i++,j+=4){op[j]=op[j+1]=op[j+2]=g[i];op[j+3]=255}
    ox.putImageData(od,0,0);return {canvas:outC,w:W,h:H,removed:0};
  }
  /* הרקע שנשאר בתוך המסגרת (עץ, יד, משטח כהה): צבעוני או כהה מאוד ביחס לנייר, ומחובר לשולי הסריקה. הופך ללבן */
  const lr=new Float32Array(lw*lh),lg=new Float32Array(lw*lh),lb=new Float32Array(lw*lh);
  const Ms=scHomog(qs.map(p=>[p[0]*cw/sw,p[1]*ch/sh]));
  for(let v=0;v<lh;v++){
    const fv=(v+.5)/lh;
    for(let u=0;u<lw;u++){
      const fu=(u+.5)/lw,d=Ms[6]*fu+Ms[7]*fv+1;
      let X=(Ms[0]*fu+Ms[1]*fv+Ms[2])/d-.5,Y=(Ms[3]*fu+Ms[4]*fv+Ms[5])/d-.5;
      if(X<0)X=0;else if(X>cw-1.001)X=cw-1.001;
      if(Y<0)Y=0;else if(Y>ch-1.001)Y=ch-1.001;
      const x0=X|0,y0=Y|0,tx=X-x0,ty=Y-y0,i0=(y0*cw+x0)*4,i1=i0+cw*4,w00=(1-tx)*(1-ty),w10=tx*(1-ty),w01=(1-tx)*ty,w11=tx*ty,i=v*lw+u;
      lr[i]=cd[i0]*w00+cd[i0+4]*w10+cd[i1]*w01+cd[i1+4]*w11;
      lg[i]=cd[i0+1]*w00+cd[i0+5]*w10+cd[i1+1]*w01+cd[i1+5]*w11;
      lb[i]=cd[i0+2]*w00+cd[i0+6]*w10+cd[i1+2]*w01+cd[i1+6]*w11;
    }
  }
  /* צבע הנייר: הפיקסלים הבהירים במרכז הסריקה */
  const hs=new Uint32Array(256);let hn=0;
  const x0c=Math.round(lw*.15),x1c=Math.round(lw*.85),y0c=Math.round(lh*.1),y1c=Math.round(lh*.9);
  for(let v=y0c;v<y1c;v++)for(let u=x0c;u<x1c;u++){const i=v*lw+u;hs[Math.min(255,(lr[i]*.299+lg[i]*.587+lb[i]*.114)|0)]++;hn++}
  let thr=255,acc=0;for(let i=255;i>=0;i--){acc+=hs[i];if(acc>=hn*0.3){thr=i;break}}
  let pr=0,pg=0,pb=0,pn=0;
  for(let v=y0c;v<y1c;v++)for(let u=x0c;u<x1c;u++){const i=v*lw+u;if(lr[i]*.299+lg[i]*.587+lb[i]*.114>=thr){pr+=lr[i];pg+=lg[i];pb+=lb[i];pn++}}
  pr=Math.max(40,pr/(pn||1));pg=Math.max(40,pg/(pn||1));pb=Math.max(40,pb/(pn||1));
  const like=new Uint8Array(lw*lh);
  for(let i=0;i<like.length;i++){
    const r=lr[i]/pr,gg=lg[i]/pg,b=lb[i]/pb,mx=Math.max(r,gg,b),mn=Math.min(r,gg,b);
    like[i]=(mx-mn>0.13||r*.299+gg*.587+b*.114<0.3)?1:0;
  }
  const rem=new Uint8Array(lw*lh),st=new Int32Array(lw*lh);let sp=0,nrem=0;
  const seed=i=>{if(like[i]&&!rem[i]){rem[i]=1;st[sp++]=i;nrem++}};
  for(let u=0;u<lw;u++){seed(u);seed((lh-1)*lw+u)}
  for(let v=0;v<lh;v++){seed(v*lw);seed(v*lw+lw-1)}
  while(sp){const p=st[--sp],px=p%lw;if(px>0)seed(p-1);if(px<lw-1)seed(p+1);if(p>=lw)seed(p-lw);if(p<lw*lh-lw)seed(p+lw)}
  let al=null;
  if(nrem>0&&nrem<lw*lh*0.92){
    /* מרחיבים בפיקסל אחד ומרככים, כדי שלא יישאר פס כהה בשולי הנייר */
    const a0=new Float32Array(lw*lh);
    for(let v=0;v<lh;v++)for(let u=0;u<lw;u++){
      const i=v*lw+u;
      a0[i]=(rem[i]||(u>0&&rem[i-1])||(u<lw-1&&rem[i+1])||(v>0&&rem[i-lw])||(v<lh-1&&rem[i+lw]))?1:0;
    }
    al=scBox(a0,lw,lh,1);
  }
  /* צבע הנייר המקומי (תאורה לא אחידה, צל): אחוזון גבוה בכל משבצת, התפשטות לשכנים, והחלקה */
  const cs=Math.max(12,Math.round(W/56)),gw=Math.ceil(W/cs),gh=Math.ceil(H/cs);
  let bg=new Float32Array(gw*gh);const hh=new Uint32Array(256);
  for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
    hh.fill(0);let cnt=0;const y1=Math.min(H,(gy+1)*cs),x1=Math.min(W,(gx+1)*cs);
    for(let y=gy*cs;y<y1;y+=2){const o=y*W;for(let xx=gx*cs;xx<x1;xx+=2){hh[g[o+xx]]++;cnt++}}
    let a2=0,v=255;for(let i=255;i>=0;i--){a2+=hh[i];if(a2>=cnt*0.12){v=i;break}}
    bg[gy*gw+gx]=v;
  }
  /* משבצת שכולה דיו (לוגו, כתב צפוף) או רקע כהה מקבלת את צבע הנייר מהשכנות; משבצת רגילה שומרת את שלה, כך שגם קפל או צל צר מתיישרים */
  const dil=new Float32Array(gw*gh);
  for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
    let m=0;for(let yy=Math.max(0,gy-1);yy<=Math.min(gh-1,gy+1);yy++)for(let xx=Math.max(0,gx-1);xx<=Math.min(gw-1,gx+1);xx++){const v=bg[yy*gw+xx];if(v>m)m=v}
    const own=bg[gy*gw+gx];
    dil[gy*gw+gx]=(opt.bgMax||own<m*0.72)?m:own;
  }
  bg=scBox(dil,gw,gh,1);
  /* נרמול לפי צבע הנייר, ואז מתיחה: הנייר ללבן, הדיו לכהה */
  const e=new Uint8Array(W*H),hist=new Uint32Array(256);
  for(let y=0;y<H;y++){
    const fy=Math.min(gh-1.001,Math.max(0,(y+.5)/cs-.5)),y0=fy|0,ty=fy-y0,o=y*W;
    for(let xx=0;xx<W;xx++){
      const fx=Math.min(gw-1.001,Math.max(0,(xx+.5)/cs-.5)),x0=fx|0,tx=fx-x0,i0=y0*gw+x0;
      const b=(bg[i0]*(1-tx)+bg[i0+1]*tx)*(1-ty)+(bg[i0+gw]*(1-tx)+bg[i0+gw+1]*tx)*ty;
      let v=g[o+xx]*235/(b<24?24:b);if(v>255)v=255;
      e[o+xx]=v;hist[v|0]++;
    }
  }
  let lo=0;acc=0;for(let i=0;i<256;i++){acc+=hist[i];if(acc>=W*H*0.012){lo=i;break}}
  const black=Math.min(150,lo*0.8),white=222,kk=255/(white-black);
  const lut=new Uint8Array(256);for(let i=0;i<256;i++){const v=(i-black)*kk;lut[i]=v<0?0:v>255?255:v}
  for(let i=0;i<e.length;i++)e[i]=lut[e[i]];
  /* חידוד (מסכת אי-חדות), והלבנת הרקע */
  const amt=opt.sharp==null?0.7:opt.sharp;let dark=0;
  for(let y=0;y<H;y++){
    const o=y*W,fy=al?Math.min(lh-1.001,Math.max(0,(y+.5)*lh/H-.5)):0,ay=fy|0,ty=fy-ay;
    for(let xx=0;xx<W;xx++){
      const i=o+xx;let v=e[i];
      if(amt&&y>0&&y<H-1&&xx>0&&xx<W-1){
        const bl=(e[i-W-1]+2*e[i-W]+e[i-W+1]+2*e[i-1]+4*v+2*e[i+1]+e[i+W-1]+2*e[i+W]+e[i+W+1])/16;
        v=v+amt*(v-bl);if(v<0)v=0;else if(v>255)v=255;
      }
      if(al){
        const fx=Math.min(lw-1.001,Math.max(0,(xx+.5)*lw/W-.5)),ax=fx|0,tx=fx-ax,i0=ay*lw+ax;
        let a=(al[i0]*(1-tx)+al[i0+1]*tx)*(1-ty)+(al[i0+lw]*(1-tx)+al[i0+lw+1]*tx)*ty;
        a=a*1.6;if(a>1)a=1;
        v=v+(255-v)*a;
      }
      if(v<110)dark++;
      const j=i*4;op[j]=op[j+1]=op[j+2]=v;op[j+3]=255;
    }
  }
  ox.putImageData(od,0,0);
  /* blank: כמעט בלי דיו. בטלפון זה קורה כשהדפדפן לא הצליח להקצות זיכרון לתמונה */
  return {canvas:outC,w:W,h:H,removed:al?nrem/(lw*lh):0,blank:dark<W*H*0.0003};
}

/* --- מנוע הקריאה (קבצים מקומיים באתר, עברית+אנגלית) --- */
let tw=null,tessP=null,tessLog=()=>{},tessQuiet=false,rcBusy=false;
const absUrl=p=>new URL(p,location.href).href;
function loadTess(){
  if(window.Tesseract) return Promise.resolve();
  return tessP||(tessP=new Promise((res,rej)=>{
    const s=document.createElement('script');s.src='ocr/tesseract.min.js';
    s.onload=res;s.onerror=()=>{tessP=null;rej(new Error('tess'))};document.head.appendChild(s);
  }));
}
async function getWorker(){
  await loadTess();
  if(!tw) tw=await Tesseract.createWorker('heb+eng',1,{workerPath:absUrl('ocr/worker.min.js'),corePath:absUrl('ocr/core'),langPath:absUrl('ocr/lang'),logger:m=>{if(!tessQuiet)tessLog(m)}});
  return tw;
}
const rank={none:0,low:1,mid:2,high:3};
const itemsSum=p=>Math.round(((p.items||[]).reduce((s,x)=>s+x.price,0))*100)/100;

/* --- מחירים שהקריאה פספסה ---
   מנוע הקריאה מחזיר לפעמים "0", מספר קטוע או אותיות במקום מחיר, בעיקר כשהמחיר רחוק משם המוצר באותה שורה.
   מאתרים את עמודת המחירים לפי השורות שנקראו טוב, וקוראים שוב רק את תא המחיר של השורות החשודות,
   כשהמנוע מוגבל לספרות. מחיר מתקבל רק כששתי קריאות של אותו תא, בגדלים שונים, מסכימות */
async function fixPrices(w,cv,data){
  const lines=[];
  (data.blocks||[]).forEach(b=>(b.paragraphs||[]).forEach(p=>(p.lines||[]).forEach(l=>{
    const t=String(l.text||'').replace(/\s+$/,'');
    if(t.trim()&&l.bbox) lines.push({t,bb:l.bbox,ws:(l.words||[]).filter(x=>x.text&&x.text.trim()&&x.bbox)});
  })));
  if(lines.length<3) return data.text;
  const W=cv.width,H=cv.height;
  const cl=s=>String(s).replace(BIDI,'').replace(/[|\\\/()\[\]{}:;'"`*₪]+/g,'').trim();
  const PR=/^-?\d{1,4}[.,]\d{2}-?$/,mid=x=>(x.bbox.x0+x.bbox.x1)/2,num=(a,b)=>a-b;
  /* באיזה צד המחירים, ומה גבולות העמודה */
  const left=[],right=[];
  lines.forEach(l=>{
    const pw=l.ws.filter(x=>PR.test(cl(x.text)));if(!pw.length) return;
    const a=pw.reduce((m,x)=>x.bbox.x0<m.bbox.x0?x:m),z=pw.reduce((m,x)=>x.bbox.x1>m.bbox.x1?x:m);
    if(mid(a)<W*0.4) left.push(a); else if(mid(z)>W*0.6) right.push(z);
  });
  const isL=left.length>=right.length;let col=isL?left:right;
  if(col.length<3) return data.text;
  const mc=col.map(mid).sort(num)[col.length>>1];
  col=col.filter(x=>Math.abs(mid(x)-mc)<W*0.12);
  if(col.length<3) return data.text;
  const c0=Math.min.apply(null,col.map(x=>x.bbox.x0)),c1=Math.max.apply(null,col.map(x=>x.bbox.x1));
  const hMed=col.map(x=>x.bbox.y1-x.bbox.y0).sort(num)[col.length>>1]||24;
  const inCol=x=>{const c=mid(x);return c>=c0-W*0.03&&c<=c1+W*0.03};
  const todo=[];
  lines.forEach(l=>{
    const cw=l.ws.filter(inCol);
    if(cw.some(x=>PR.test(cl(x.text)))) return;
    const t=normOcr(l.t),other=l.ws.filter(x=>!inCol(x));
    /* 1. בתא המחיר יש ספרות או "0" שאינם מחיר תקין */
    const bad=cw.filter(x=>{const s=cl(x.text);return /\d/.test(s)||/^[oO.,\-–—]+$/.test(s)});
    /* 2. שורת סיכום בלי סכום. 3. שורת כמות או משקל בלי הסכום שלה */
    const isTot=TOTALWORD.test(t)&&!/\d[.,]\d{2}/.test(t);
    const isQty=/יחיד|ק"?ג(\s|$)/.test(t)&&/\d/.test(t)&&!/\d{7,}/.test(t);
    /* 4. בתא המחיר יש משהו שנקרא כאותיות, והוא רחוק משאר השורה (כלומר תא נפרד ולא המשך של משפט) */
    let far=false;
    if(cw.length&&!bad.length&&other.length){
      const gap=isL?Math.min.apply(null,other.map(x=>x.bbox.x0))-Math.max.apply(null,cw.map(x=>x.bbox.x1)):Math.min.apply(null,cw.map(x=>x.bbox.x0))-Math.max.apply(null,other.map(x=>x.bbox.x1));
      far=gap>=W*0.06&&(other.map(x=>x.text).join('').match(/[א-ת]/g)||[]).length>=3&&cw.map(x=>cl(x.text)).join('').length<=7;
    }
    if(bad.length||isTot||(isQty&&!cw.length)||far) todo.push({l,drop:bad.length?bad:far?cw:[],pri:isTot?0:bad.length?1:2});
  });
  if(!todo.length) return data.text;
  todo.sort((a,b)=>a.pri-b.pri);
  let fixed=0;
  tessQuiet=true;
  await w.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789.,-'});
  try{
    for(const it of todo.slice(0,12)){
      const l=it.l,cy=(l.bb.y0+l.bb.y1)/2,lh=Math.min(l.bb.y1-l.bb.y0,hMed*1.6);
      const reads=[];
      for(const o of [{py:.25,th:36,m:16},{py:.25,th:56,m:20},{py:.1,th:44,m:16}]){
        const top=Math.max(0,Math.round(cy-lh/2-hMed*o.py)),bot=Math.min(H,Math.round(cy+lh/2+hMed*o.py));
        /* הצד שפונה לשאר השורה נחתך צמוד, כדי שלא תיכנס ספרה מהעמודה הסמוכה (ברקוד) */
        const L=Math.max(0,Math.round(c0-W*(isL?0.03:0.003))),R=Math.min(W,Math.round(c1+W*(isL?0.003:0.03)));
        if(R-L<8||bot-top<8) continue;
        const k=o.th/hMed,c=document.createElement('canvas');
        c.width=Math.round((R-L)*k)+2*o.m;c.height=Math.round((bot-top)*k)+2*o.m;
        const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';
        x.drawImage(cv,L,top,R-L,bot-top,o.m,o.m,Math.round((R-L)*k),Math.round((bot-top)*k));
        let s='';try{s=((await w.recognize(c)).data.text||'').replace(/\s+/g,'')}catch(e){}
        freeCv(c);reads.push(s);
      }
      /* שתי קריאות שמסכימות על מחיר מלא; או שלוש שמסכימות על מחיר שהספרה האחרונה שלו נחתכה */
      const cnt={};let neg=false;
      reads.forEach(s=>{const m=/^(-?)(\d{1,4})[.,](\d{2})(-?)$/.exec(s);if(m){const k2=(+m[2])+'.'+m[3];cnt[k2]=(cnt[k2]||0)+1;if(m[1]||m[4])neg=true}});
      let val=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];
      if(!val||cnt[val]<2){
        val=null;const one=reads.map(s=>/^(-?)(\d{1,4})[.,](\d)(-?)$/.exec(s));
        if(reads.length===3&&one.every(Boolean)&&one.every(m=>m[2]===one[0][2]&&m[3]===one[0][3])){val=(+one[0][2])+'.'+one[0][3]+'0';neg=one.some(m=>m[1]||m[4])}
      }
      if(!val||!(parseFloat(val)>0)) continue;
      const toks=l.t.replace(BIDI,'').split(/\s+/).filter(Boolean);
      if(it.drop.some(x=>/[-–—]/.test(x.text))||toks.some(tk=>/^[-–—]$/.test(tk))) neg=true;
      it.drop.map(x=>cl(x.text)).forEach(d=>{const j=toks.findIndex(tk=>cl(tk)===d);if(j>=0)toks.splice(j,1)});
      l.t=toks.filter(tk=>!/^[-–—|]+$/.test(tk)).join(' ')+' '+parseFloat(val).toFixed(2)+(neg?'-':'');
      fixed++;
    }
  }finally{
    try{await w.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''})}catch(e){}
    tessQuiet=false;
  }
  return fixed?lines.map(l=>l.t).join('\n'):data.text;
}

/* קריאת סריקה אחת: הטקסט המלא, ואז השלמת מחירים שנקראו לא נכון */
async function ocrText(w,cv){
  await w.setParameters({tessedit_pageseg_mode:'6'});
  const r=await w.recognize(cv,{},{text:true,blocks:true});
  let text=r.data.text||'';
  try{text=await fixPrices(w,cv,r.data)}catch(e){}
  return text;
}
async function ocrReceipt(cv,alt){
  const w=await getWorker();
  const read=async c=>{
    const text=await ocrText(w,c);
    let p=parseReceipt(text),it=parseItems(text,p.best);
    if(rank[p.conf]<2){ /* לא נמצאה שורת סיכום: ניסיון שני בפריסת טקסט מפוזרת */
      await w.setParameters({tessedit_pageseg_mode:'11'});
      const r=await w.recognize(c);
      const p2=parseReceipt(r.data.text);
      if(rank[p2.conf]>rank[p.conf]) p=p2;
      if(!it.items.length){const it2=parseItems(r.data.text,p.best);if(it2.items.length) it=it2}
      await w.setParameters({tessedit_pageseg_mode:'6'});
    }
    p.items=it.items;
    return p;
  };
  let p=await read(cv);
  /* לא נקרא כלום: ניסיון נוסף על אותה סריקה, בלי הלבנה וחידוד */
  if(alt&&p.conf==='none'&&!p.items.length){
    let c2=null;
    try{c2=alt();if(c2){const p2=await read(c2.canvas);if(rank[p2.conf]>rank[p.conf]||p2.items.length>p.items.length) p=p2}}catch(e){}
    if(c2) freeCv(c2.canvas);
  }
  return p;
}

/* --- קריאה מדויקת בענן: הסריקה נשלחת לפונקציה בשרת שלנו, שמעבירה אותה ל-Gemini ומחזירה פריטים מסודרים.
   המפתח של Gemini נמצא רק בשרת. אם השירות לא זמין (אין אינטרנט, אין מפתח, נגמרה המכסה היומית) עוברים לקריאה בתוך המכשיר --- */
/* הסבר קצר למה הקריאה המדויקת לא הצליחה */
function aiErrText(e){
  return e===429?'נגמרה המכסה היומית לקריאה המדויקת':e===503?'השירות של גוגל עמוס כרגע, אפשר לנסות שוב בעוד כמה דקות':e==='timeout'||e===504||e===546?'הקריאה המדויקת לקחה יותר מדי זמן':e==='net'?'אין חיבור לשרת':e===501?'המפתח של Gemini לא מוגדר בשרת':e===403||e===401?'אין הרשאה לקריאה המדויקת':`הקריאה המדויקת לא הצליחה (${e})`;
}
async function aiReceipt(cv,onSlow){
  if(!sb||!sb.functions) return null;
  try{await loadFixes()}catch(e){}
  /* תמונה בגודל סביר: הצד הארוך עד 2000 פיקסלים. תמונה גדולה יותר רק מאטה את הקריאה */
  const k=Math.min(1,2000/Math.max(cv.width,cv.height));let c=cv;
  if(k<1){c=document.createElement('canvas');c.width=Math.round(cv.width*k);c.height=Math.round(cv.height*k);const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cv,0,0,c.width,c.height)}
  const image=c.toDataURL('image/jpeg',0.85).split(',')[1];if(c!==cv) freeCv(c);
  /* השרת מנסה כמה מודלים ועוצר לבד אחרי פחות משתי דקות. כאן מחכים קצת יותר מזה */
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),130000),slow=onSlow?setTimeout(onSlow,15000):0;
  let r;
  try{r=await sb.functions.invoke('receipt-ai',{body:{image,mime:'image/jpeg',hints:fixHints()},signal:ctl.signal})}
  catch(e){return {err:ctl.signal.aborted?'timeout':'net'}}
  finally{clearTimeout(to);clearTimeout(slow)}
  if(r.error||!r.data||!r.data.data) return {err:r.error&&r.error.context&&r.error.context.status||(ctl.signal.aborted?'timeout':'x')};
  return aiToParsed(r.data.data,r.data.model);
}
function aiToParsed(d,model){
  const num=v=>{const n=typeof v==='number'?v:parseFloat(String(v||'').replace(/[^\d.\-]/g,''));return isFinite(n)?Math.round(n*1000)/1000:null};
  const r2=n=>Math.round(n*100)/100;
  const items=[];
  (Array.isArray(d.items)?d.items:[]).slice(0,150).forEach(x=>{
    const name=String(x&&x.name||'').replace(/\s+/g,' ').trim().slice(0,80);
    let price=num(x.price),off=Math.abs(num(x.discount)||0),qty=num(x.qty);
    const unit=x.unit==='kg'||(qty>0&&!Number.isInteger(qty))?'kg':x.unit==='unit'?'u':null;
    if(price==null||!name) return;
    if(!(qty>0)||qty>999) qty=1;
    if(price<0){items.push({name,qty:1,price:r2(price),disc:true});return}
    if(off>0&&off<price) items.push({name,qty,unit,price:r2(price-off),off:r2(off),unsure:!!x.unsure});
    else items.push({name,qty,unit,price:r2(price),unsure:!!x.unsure});
  });
  const sum=r2(items.reduce((s,x)=>s+x.price,0)),total=num(d.total);
  const best=total>0?r2(total):sum>0?sum:null;
  const ok=best!=null&&Math.abs(sum-best)<0.05;
  let date=null;const m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(d.date||''));
  if(m){const y=+m[1],mo=+m[2],dd=+m[3],t=new Date(y,mo-1,dd),n=new Date();
    if(t.getMonth()===mo-1&&t.getTime()<=n.getTime()+864e5&&t.getTime()>=new Date(n.getFullYear()-3,n.getMonth(),1).getTime()) date={y,m:mo,d:dd}}
  let merchant=String(d.store||'').replace(/\s+/g,' ').trim().slice(0,40);
  const chain=storeIn(merchant);if(chain&&chain.exact) merchant=chain.n;
  /* הקטגוריה לפי בית העסק. שמות הפריטים משמשים רק לזיהוי קבלת מזון (אחרת "מנגו" היה מתפרש כרשת הבגדים) */
  let guess=catGuess(merchant)||(chain?catGuess(chain.n):null);
  if(!guess&&CATS.includes('מזון')){
    const FOOD=/לחם|חלב|ביצ|גבינ|יוגורט|קוטג|עוף|בשר|דג|אורז|פסטה|קמח|סוכר|שמן|קפה|תה|ירק|פרי|עגבני|מלפפון|בצל|תפוח|תפוז|בננ|לימון|אבוקדו|חסה|גזר|פלפל|מנגו|ענב|אבטיח|שוקולד|חטיף|במבה|ביסלי|מיץ|שתיה|משקה|מים מינרליים|קפוא|שימור|טונה|חומוס|טחינה|רוטב|תבלין|מלח/;
    const n=items.filter(x=>FOOD.test(x.name)).length;
    if(n>=2&&n>=items.length*0.3) guess={c:'מזון',src:'dict',hit:'פריטי מזון'};
  }
  return {best,alts:ok||!(sum>0)||sum===best?[]:[sum],conf:best==null?'none':ok?'high':'mid',date,merchant,guess,items,ai:model||'ai'};
}

/* --- הזרימה במסך --- */
let rc=null,rcSeq=0,rcSeq0=0,rcUrl=null,rcSrc=null;
const todayStr=()=>{const n=new Date();return n.getFullYear()+'-'+pad(n.getMonth()+1)+'-'+pad(n.getDate())};
function rcProg(msg,f){$('rcst').textContent=msg;$('rcbar').style.width=Math.round(Math.max(0,Math.min(1,f))*100)+'%'}
/* מנקה את הטופס ואת הסריקה, אבל זוכר את הצילום, כדי שאפשר יהיה לתקן את המסגרת ולסרוק שוב */
function rcReset(){
  rc=null;rcSeq++;$('rcwork').hidden=true;$('rcform').hidden=true;$('rcdup').hidden=true;rcItems.set([]);
  if(rcUrl){URL.revokeObjectURL(rcUrl);rcUrl=null}
  $('rcimg').removeAttribute('src');$('rcrescan').hidden=true;$('rcnote').textContent='';
}
function rcClear(){$('rcdk').checked=false;$('rcdw').hidden=true;$('rcdu').value='';rcReset();rcSrc=null;scHide();$('rcfc').value='';$('rcff').value=''}
tessLog=m=>{
  const st=m.status||'';
  if(st==='loading tesseract core') rcProg('טוען את מנוע הקריאה...',.1+(m.progress||0)*.1);
  else if(st==='loading language traineddata') rcProg('טוען נתוני שפה...',.2+(m.progress||0)*.15);
  else if(st==='initializing api'||st==='initializing tesseract') rcProg('מאתחל...',.38);
  else if(st==='recognizing text') rcProg('קורא את הקבלה...',.4+(m.progress||0)*.55);
};
/* צילום חדש: פותחים את הסורק. הקריאה מתחילה רק אחרי שהמסגרת אושרה */
async function rcStart(file){
  if(!file||rcBusy) return;
  rcClear(); rcBusy=true;
  try{
    let img;
    try{img=await loadImg(file)}catch(e){flash('לא ניתן לפתוח את התמונה');return}
    rcSrc={img,rot:0,quad:null,ok:false,touched:false};
    scOpen();
  }finally{rcBusy=false}
}

/* --- מסך הסורק: הצילום עם מסגרת סביב הקבלה. גוררים פינה או צלע, ורואים הגדלה של המקום שנוגעים בו --- */
let scCv=null,scDrag=null;
for(let i=0;i<8;i++){const h=document.createElement('i');h.className='sch'+(i>3?' e':'');h.dataset.h=i;h.setAttribute('aria-hidden','true');$('scwrap').appendChild(h)}
function scMsg(){
  const s=rcSrc;if(!s) return;
  $('scmsg').textContent=s.touched?'כשהמסגרת מקיפה את הקבלה, לחצו על סריקה.'
    :s.ok?'הקבלה זוהתה. אם המסגרת לא מדויקת, גררו את הנקודות אל קצות הקבלה.'
    :'לא זיהיתי את גבולות הקבלה. גררו את הנקודות אל פינות הקבלה, או סרקו את כל התמונה.';
}
function scOpen(){
  const s=rcSrc;if(!s) return;
  if(scCv){scCv.remove();freeCv(scCv);scCv=null}
  try{scCv=scView(s.img,s.rot,1400)}catch(e){scCv=null}
  if(!scCv||scCv.width<2){flash('לא ניתן לפתוח את התמונה');rcClear();return}
  scCv.id='sccv';$('scwrap').insertBefore(scCv,$('scwrap').firstChild);
  if(!s.quad){
    let d=null;try{d=scDetect(scCv)}catch(e){}
    s.quad=d?d.quad:SC_FULL();s.ok=!!(d&&d.ok);s.touched=false;
  }
  scMsg();$('sc').hidden=false;scLayout();
}
function scHide(){
  $('sc').hidden=true;scDrag=null;$('sclupe').hidden=true;
  if(scCv){scCv.remove();freeCv(scCv);scCv=null}
}
function scLayout(){
  if(!scCv||$('sc').hidden) return;
  const st=$('scstage'),pad=28,aw=Math.max(60,st.clientWidth-2*pad),ah=Math.max(60,st.clientHeight-2*pad);
  const k=Math.min(aw/scCv.width,ah/scCv.height),wr=$('scwrap');
  wr.style.width=Math.round(scCv.width*k)+'px';wr.style.height=Math.round(scCv.height*k)+'px';
  scDraw();
}
function scDraw(){
  const s=rcSrc,wr=$('scwrap');if(!s||!s.quad) return;
  const dw=wr.clientWidth,dh=wr.clientHeight,P=s.quad.map(p=>[p[0]*dw,p[1]*dh]);
  const d=P.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('')+'Z';
  $('scsvg').setAttribute('viewBox','0 0 '+dw+' '+dh);
  $('scdim').setAttribute('d','M0 0H'+dw+'V'+dh+'H0Z'+d);
  $('scpoly').setAttribute('d',d);$('scpoly').classList.toggle('bad',!scQuadOk(s.quad));
  const hs=wr.querySelectorAll('.sch');
  for(let i=0;i<4;i++){
    hs[i].style.left=P[i][0]+'px';hs[i].style.top=P[i][1]+'px';
    const a=P[i],b=P[(i+1)%4],e=hs[4+i];
    e.style.left=(a[0]+b[0])/2+'px';e.style.top=(a[1]+b[1])/2+'px';
    e.style.transform='rotate('+Math.atan2(b[1]-a[1],b[0]-a[0])+'rad)';
    e.hidden=Math.hypot(b[0]-a[0],b[1]-a[1])<118; /* צלע קצרה: אין מקום לידית באמצע */
  }
}
/* זכוכית מגדלת: האצבע מסתירה את הנקודה שגוררים, ולכן מציגים אותה מוגדלת בצד השני של המסך */
function scLupe(){
  const L=$('sclupe'),d=scDrag,s=rcSrc;
  if(!d||!s||!scCv){L.hidden=true;return}
  const q=s.quad,pt=d.i<4?q[d.i]:[(q[d.i-4][0]+q[(d.i-3)%4][0])/2,(q[d.i-4][1]+q[(d.i-3)%4][1])/2];
  const S=124,dpr=Math.min(3,window.devicePixelRatio||1),px=Math.round(S*dpr);
  if(L.width!==px){L.width=px;L.height=px}
  const x=L.getContext('2d'),dw=$('scwrap').clientWidth||1,sw=S/2.6*scCv.width/dw;
  const sx=pt[0]*scCv.width-sw/2,sy=pt[1]*scCv.height-sw/2,f=px/sw;
  x.fillStyle='#0b111c';x.fillRect(0,0,px,px);
  const ax=Math.max(0,sx),ay=Math.max(0,sy),bx=Math.min(scCv.width,sx+sw),by=Math.min(scCv.height,sy+sw);
  if(bx>ax&&by>ay){x.imageSmoothingQuality='high';x.drawImage(scCv,ax,ay,bx-ax,by-ay,(ax-sx)*f,(ay-sy)*f,(bx-ax)*f,(by-ay)*f)}
  x.strokeStyle='#2dd4bf';x.lineWidth=2*dpr;x.beginPath();
  q.forEach((p,j)=>{const X=(p[0]*scCv.width-sx)*f,Y=(p[1]*scCv.height-sy)*f;if(j)x.lineTo(X,Y);else x.moveTo(X,Y)});
  x.closePath();x.stroke();
  const c=px/2,r=9*dpr;
  x.strokeStyle='#fff';x.lineWidth=1.5*dpr;x.beginPath();x.moveTo(c-r,c);x.lineTo(c+r,c);x.moveTo(c,c-r);x.lineTo(c,c+r);x.stroke();
  L.style.left=pt[0]<0.5?'auto':'12px';L.style.right=pt[0]<0.5?'12px':'auto';
  L.hidden=false;
}
const scPt=e=>{const r=$('scwrap').getBoundingClientRect();return [(e.clientX-r.left)/(r.width||1),(e.clientY-r.top)/(r.height||1)]};
$('scwrap').addEventListener('pointerdown',e=>{
  const h=e.target.closest('.sch');if(!h||!rcSrc||scDrag) return;
  e.preventDefault();
  try{h.setPointerCapture(e.pointerId)}catch(err){}
  scDrag={i:+h.dataset.h,id:e.pointerId,p0:scPt(e),q0:rcSrc.quad.map(p=>p.slice()),el:h};
  h.classList.add('on');scLupe();
});
$('scwrap').addEventListener('pointermove',e=>{
  const d=scDrag;if(!d||e.pointerId!==d.id||!rcSrc) return;
  e.preventDefault();
  const p=scPt(e),idx=d.i<4?[d.i]:[d.i-4,(d.i-3)%4];
  let dx=p[0]-d.p0[0],dy=p[1]-d.p0[1];
  /* לא יוצאים מגבולות התמונה. בגרירת צלע שתי הנקודות שלה זזות יחד */
  idx.forEach(j=>{dx=Math.max(-d.q0[j][0],Math.min(1-d.q0[j][0],dx));dy=Math.max(-d.q0[j][1],Math.min(1-d.q0[j][1],dy))});
  const q=d.q0.map(v=>v.slice());idx.forEach(j=>{q[j]=[d.q0[j][0]+dx,d.q0[j][1]+dy]});
  rcSrc.quad=q;
  if(!rcSrc.touched){rcSrc.touched=true;scMsg()}
  scDraw();scLupe();
});
const scEnd=e=>{const d=scDrag;if(!d||e.pointerId!==d.id) return;d.el.classList.remove('on');scDrag=null;scLupe()};
$('scwrap').addEventListener('pointerup',scEnd);
$('scwrap').addEventListener('pointercancel',scEnd);
addEventListener('resize',scLayout);
$('scx').onclick=()=>{scHide();if(!rc)rcClear()};
$('scrot').onclick=()=>{const s=rcSrc;if(!s) return;s.rot=(s.rot+90)%360;s.quad=scRotQuad(s.quad);scOpen()};
$('scall').onclick=()=>{const s=rcSrc;if(!s) return;s.quad=SC_FULL();s.touched=true;scMsg();scDraw()};
$('scauto').onclick=()=>{const s=rcSrc;if(!s) return;s.quad=null;scOpen()};
$('scok').onclick=()=>{
  const s=rcSrc;if(!s||rcBusy) return;
  if(!scQuadOk(s.quad)){$('scmsg').textContent='המסגרת לא תקינה. סדרו את הנקודות כך שיקיפו את הקבלה.';return}
  scHide();rcScan();
};
$('rcrescan').onclick=()=>{if(!rcBusy&&rcSrc)scOpen()};
/* הסריקה בגודל מלא, עם הגדלה */
function zvOpen(src){if(!src) return;$('zvimg').src=src;$('zv').classList.remove('big');$('zvz').textContent='הגדלה';$('zv').hidden=false;$('zvs').scrollTop=0}
function zvClose(){$('zv').hidden=true;$('zvimg').removeAttribute('src')}
const zvZoom=()=>{const b=$('zv').classList.toggle('big');$('zvz').textContent=b?'הקטנה':'הגדלה'};
$('zvx').onclick=zvClose;$('zvz').onclick=zvZoom;$('zvimg').onclick=zvZoom;
$('rcimg').onclick=()=>zvOpen(rcUrl);
$('rvimg').onclick=()=>zvOpen($('rvimg').getAttribute('src'));

/* הסריקה והקריאה: מיישרים ומחדדים לפי המסגרת, שומרים את הסריקה כתמונת הקבלה, וקוראים ממנה */
async function rcScan(){
  const s=rcSrc;if(!s||rcBusy) return;
  rcReset(); const my=rcSeq; rcBusy=true;
  $('rcwork').hidden=false; rcProg('מיישר ומחדד את הסריקה...',.04);
  try{
    await new Promise(r=>setTimeout(r,40)); /* נותנים למסך להתעדכן לפני העבודה הכבדה */
    let sc=null;
    /* אם הדפדפן לא הצליח להקצות זיכרון (הסריקה יצאה ריקה), מנסים שוב בגודל קטן יותר */
    for(const cap of [9.2e6,4.5e6]){
      try{sc=scScan(s.img,s.quad,s.rot,{cap})}catch(e){sc=null}
      if(sc&&!sc.blank) break;
      if(sc&&cap>5e6){freeCv(sc.canvas);sc=null}
    }
    if(!sc){flash('לא ניתן לעבד את התמונה. נסו לצלם שוב');rcClear();return}
    let blob=await new Promise(r=>sc.canvas.toBlob(r,'image/jpeg',0.75));
    if(blob&&blob.size>3.6e6) blob=await new Promise(r=>sc.canvas.toBlob(r,'image/jpeg',0.5));
    if(!blob||my!==rcSeq){freeCv(sc.canvas);if(!blob){flash('לא ניתן לעבד את התמונה');rcClear()}return}
    rcUrl=URL.createObjectURL(blob); $('rcimg').src=rcUrl;
    rc={blob,guess:null,key:''};
    $('rcrescan').hidden=false;
    let p=null,failed=false;const t0=Date.now();
    let ai=null;
    if(navigator.onLine!==false){
      rcProg('קורא את הקבלה...',.3);
      /* למודל שולחים את הצילום החתוך והמיושר בצבע, בלי ההלבנה (היא עוזרת לקריאה במכשיר, אבל מוחקת פרטים) */
      let pl=null;try{pl=scScan(s.img,s.quad,s.rot,{plain:true,cap:6e6})}catch(e){pl=null}
      try{ai=await aiReceipt(pl&&!pl.blank?pl.canvas:sc.canvas,()=>rcProg('הקריאה לוקחת יותר זמן מהרגיל, עוד רגע...',.5))}catch(e){ai={err:'net'}}
      if(pl) freeCv(pl.canvas);
    }
    if(my!==rcSeq){freeCv(sc.canvas);return}
    if(ai&&!ai.err&&(ai.items.length||ai.best)) p=ai;
    else try{p=await ocrReceipt(sc.canvas,()=>scScan(s.img,s.quad,s.rot,{plain:true,cap:4.5e6}))}catch(e){failed=true}
    const secs=Math.max(1,Math.round((Date.now()-t0)/1000));
    const note=p&&p.ai?`נקראה בקריאה המדויקת, ${secs} שניות`:`סריקה ${sc.w}×${sc.h}, קריאה במכשיר ${secs} שניות`+(ai&&ai.err?` (${aiErrText(ai.err)})`:'');
    freeCv(sc.canvas);
    if(my!==rcSeq) return;
    rcFill(p,failed); $('rcnote').textContent=note;
  }finally{rcBusy=false}
}
function rcFill(p,failed){
  p=p||{best:null,alts:[],conf:'none',date:null,merchant:'',guess:null};
  /* הקריאה המקורית נשמרת לצד מה שיישמר בסוף, ומה שנלמד בעבר מוחל עליה */
  let learned=0;
  if(!failed&&p.items&&p.items.length){
    const orig=slim(p.items);learned=applyFixes(p.items,storeOf(p.merchant||''));
    rc.reading={src:p.ai?'ai':'device',model:p.ai||null,orig,shown:slim(p.items)};
  }else rc.reading=null;
  rc.guess=p.guess; rc.conf=p.conf;
  rcProg(failed?'לא הצלחתי לקרוא את הקבלה':'הקבלה נקראה',1);
  $('rcform').hidden=false;
  $('rcamt').value=p.best==null?'':String(p.best);
  $('rcalts').innerHTML=p.alts.map(v=>`<button type="button" class="lb" data-v="${v}">${money2(v)}</button>`).join('');
  $('rcm').value=p.merchant||'';
  $('rcd').max=todayStr();
  $('rcd').value=p.date?p.date.y+'-'+pad(p.date.m)+'-'+pad(p.date.d):todayStr();
  if(user) setUser(user); /* מסמן את מי שמתעד כרגע; אפשר להחליף למטה */
  rcMon();
  $('rcc').innerHTML='<option value="">בחרו קטגוריה</option>'+CATS.map(c=>`<option${p.guess&&p.guess.c===c?' selected':''}>${esc(c)}</option>`).join('')+`<option value="${P_OUT}">קנייה עבור מישהו (יחזיר לנו)</option>`;
  $('rcp').value='';$('rcpw').hidden=true;
  const why=[];
  if(failed) why.push('אפשר למלא את הפרטים ידנית, והתמונה תישמר עם ההוצאה.');
  else{
    why.push(p.guess?(p.guess.src==='learned'?`הקטגוריה: ${p.guess.c}, לפי בית עסק שכבר תיעדתם.`:`הקטגוריה: ${p.guess.c}, לפי "${p.guess.hit}" בקבלה.`):'לא זיהיתי את סוג העסק. בחרו קטגוריה.');
    if(p.conf==='none') why.push('לא זיהיתי סכום. הקלידו אותו לפי התמונה.');
    else if(p.conf!=='high') why.push('לא בטוחה בסכום, כדאי לבדוק אותו מול התמונה.');
    if(!p.date) why.push('לא זיהיתי תאריך, נבחר היום.');
    if(learned) why.push(learned===1?'שם של פריט אחד תוקן לפי תיקון שעשיתם בעבר.':`שמות של ${learned} פריטים תוקנו לפי תיקונים שעשיתם בעבר.`);
  }
  $('rcwhy').innerHTML=why.map(esc).join('<br>');
  rcItems.set(p.items||[]);
  loadItems().then(()=>{if(rc)rcItems.refresh()}); /* מחירים קודמים להשוואה */
  rcSync(); rcDupSoon();
}
function rcSync(){
  const a=parseFloat($('rcamt').value),c=$('rcc').value;
  $('rcsave').textContent=a>0&&c?`שמירה ב${c}, ${money2(a)}`:'שמירה';
  if(rc) rcItems.refresh(); /* הסכום, הקטגוריה והרשת משפיעים על ההשוואה */
}
$('rccam').onclick=()=>{if(!rcBusy)$('rcfc').click()};
$('rcgal').onclick=()=>{if(!rcBusy)$('rcff').click()};
$('rcfc').addEventListener('change',e=>rcStart(e.target.files[0]));
$('rcff').addEventListener('change',e=>rcStart(e.target.files[0]));
$('rcx').onclick=rcClear;
$('rcamt').addEventListener('input',()=>{clean($('rcamt'));rcSync();rcDupSoon()});
$('rcc').addEventListener('change',()=>{$('rcpw').hidden=$('rcc').value!==P_OUT;rcSync()});
$('rcm').addEventListener('input',()=>{if(rc)rcItems.refresh()});
$('rcd').addEventListener('change',()=>{rcMon();rcDupSoon()});
$('rcusr').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setUser(b.dataset.u)});
/* אם התאריך בקבלה הוא של חודש אחר, ההוצאה לא תופיע ביומן של החודש הנוכחי: אומרים את זה לפני השמירה */
const monName=(Y,M)=>new Intl.DateTimeFormat('he-IL',{month:'long',year:'numeric',calendar:'gregory'}).format(new Date(Y,M-1,1));
function rcMon(){
  const box=$('rcmon'),d=$('rcd').value;
  if(!d){box.hidden=true;return}
  const [Y,M,D]=d.split('-').map(Number),n=new Date();
  if(Y===n.getFullYear()&&M-1===n.getMonth()){box.hidden=true;return}
  box.innerHTML=`התאריך שנקרא מהקבלה הוא <b>${D}/${M}/${Y}</b>, ולכן ההוצאה תירשם ב<b>${esc(monName(Y,M))}</b> ולא תופיע ביומן של החודש הנוכחי.<br><button class="lb" type="button" data-act="today">להשתמש בתאריך של היום</button>`;
  box.hidden=false;
}
$('rcmon').addEventListener('click',e=>{if(e.target.closest('[data-act="today"]')){$('rcd').value=todayStr();rcMon();rcDupSoon()}});
$('rcalts').addEventListener('click',e=>{const b=e.target.closest('button');if(b){$('rcamt').value=b.dataset.v;rcSync();rcDupSoon()}});

/* אם אותה קנייה כבר תועדה (למשל מחלונית Apple Pay), מציעים לצרף אליה את הקבלה ולא לספור פעמיים */
const rcDupSoon=(()=>{let t;return()=>{clearTimeout(t);t=setTimeout(rcDup,350)}})();
async function rcDup(){
  const box=$('rcdup'),my=++rcSeq0;
  const a=parseFloat($('rcamt').value),d=$('rcd').value;
  if(rc) rc.dup=null; box.hidden=true;
  if(!rc||!sb||!(a>0)||!d) return;
  const [Y,M,D]=d.split('-').map(Number);
  const q=await sb.from('tx').select('id,a,c,t,by_name,note').eq('type','e').eq('del',false).is('receipt',null).eq('a',a)
    .gte('t',new Date(Y,M-1,D-1).getTime()).lt('t',new Date(Y,M-1,D+2).getTime()).order('t',{ascending:false}).limit(3);
  if(my!==rcSeq0||!rc||q.error||!q.data||!q.data.length) return;
  rc.dup=q.data;
  box.innerHTML=q.data.map(x=>{
    const dt=new Date(Number(x.t)),when=dt.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit'})+' '+dt.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
    return `<div>כבר תועדה הוצאה כזו: <b>${esc(x.c)}, ${money2(Number(x.a))}</b>, ${when}${x.by_name?', על ידי '+esc(x.by_name):''}.<br>אם זו אותה קנייה, צרפו אליה את הקבלה ולא תיווסף הוצאה חדשה. אם זו קנייה אחרת, לחצו על השמירה למטה.<br><button class="lb" type="button" data-id="${esc(x.id)}" data-i="${esc(x.c+', '+money2(Number(x.a)))}">צירוף הקבלה להוצאה הזו</button></div>`;
  }).join('<hr style="border:0;border-top:1px solid var(--line);margin:10px 0">');
  box.hidden=false;
}

async function rcUpload(){
  const d=new Date(),id=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now()+'-'+Math.random().toString(16).slice(2);
  const path=`${d.getFullYear()}-${pad(d.getMonth()+1)}/${id}.jpg`;
  const {error}=await sb.storage.from('receipts').upload(path,rc.blob,{contentType:'image/jpeg',upsert:false});
  if(error) throw error;
  return path;
}
let rcSaving=false;
$('rcsave').onclick=async()=>{
  if(!rc||rcSaving) return;
  if(!user){flash('בחרו קודם מי מתעד');return}
  const a=parseFloat($('rcamt').value),c=$('rcc').value,d=$('rcd').value;
  if(!(a>0)){flash('הקלידו סכום');return}
  if(!c){flash('בחרו קטגוריה');return}
  if(!d){flash('בחרו תאריך');return}
  const person=c===P_OUT?$('rcp').value.trim().slice(0,40):null;
  if(c===P_OUT&&!person){flash('כתבו עבור מי הקנייה');$('rcp').focus();return}
  const [Y,M,D]=d.split('-').map(Number),isToday=d===todayStr();
  const merchant=$('rcm').value.trim();
  rcSaving=true; $('rcsave').disabled=true;
  let path=null;
  try{
    try{path=await rcUpload()}catch(e){flash('לא ניתן להעלות את התמונה. בדקו חיבור לאינטרנט');return}
    const when=isToday?Date.now():new Date(Y,M-1,D,12).getTime();
    const ok=await addTx({type:'e',a,c,t:when,note:merchant,receipt:path,person,noDoc:$('rcdk').checked});
    if(!ok){sb.storage.from('receipts').remove([path]);return}
    const txId=last;
    const g=rc.guess,key=(g&&g.hit)||merchant;
    if(key&&c!==P_OUT&&(!g||g.c!==c)) await saveRule(key,c); /* קנייה עבור מישהו לא הופכת לכלל של בית העסק */
    const li=rcItems.get();
    const itemsOk=await saveItems(txId,li,{store:storeOf(merchant),cat:c,t:when,by:user});
    if(itemsOk&&li.length&&rc.reading) learnFrom(rc.reading,li,txId,storeOf(merchant));
    let docOk=null;
    if($('rcdk').checked){
      const k=$('rcdt').value,u=$('rcdu').value;
      const r=await sb.from('docs').insert({kind:k,title:(merchant||c).slice(0,80),amount:a,d,until:k==='warranty'&&u?u:null,path,tx_id:txId,by_name:user});
      docOk=!r.error;if(!r.error)docSoonAt=0;
    }
    const now=new Date(),other=!(Y===now.getFullYear()&&M-1===now.getMonth());
    flash(`נשמרו ${money(a)} ב${c}, עם תמונת הקבלה`+(li.length&&itemsOk?` ו-${li.length} פריטים`:'')+(other?`. התאריך ${D}/${M}/${Y}, ולכן ההוצאה נמצאת ב${monName(Y,M)}`:'')+(li.length&&!itemsOk?'. פירוט הפריטים לא נשמר, אפשר לנסות שוב מהקבלות האחרונות':'')+(docOk===true?'. נשמרה גם בתיק המסמכים':docOk===false?'. השמירה בתיק המסמכים נכשלה':''),true);
    rcClear(); loadReceipts();
  }finally{rcSaving=false;$('rcsave').disabled=false}
};
$('rcdup').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-id]'); if(!b||!rc||rcSaving) return;
  rcSaving=true; b.disabled=true;
  let path=null;
  try{
    try{path=await rcUpload()}catch(err){flash('לא ניתן להעלות את התמונה. בדקו חיבור לאינטרנט');return}
    const {error}=await sb.from('tx').update({receipt:path}).eq('id',b.dataset.id);
    if(error){sb.storage.from('receipts').remove([path]);flash('לא ניתן לצרף את הקבלה. בדקו חיבור לאינטרנט');return}
    const li=rcItems.get(),ex=(rc.dup||[]).find(d=>d.id===b.dataset.id);
    let itemsOk=true;
    if(li.length&&ex) itemsOk=await saveItems(ex.id,li,{store:storeOf($('rcm').value||ex.note||''),cat:ex.c,t:Number(ex.t),by:user});
    if(li.length&&ex&&itemsOk&&rc.reading) learnFrom(rc.reading,li,ex.id,storeOf($('rcm').value||ex.note||''));
    flash(`הקבלה צורפה להוצאה הקיימת (${b.dataset.i}). לא נוספה הוצאה חדשה`+(li.length&&ex?(itemsOk?`. נשמרו ${li.length} פריטים`:'. פירוט הפריטים לא נשמר'):'')); rcClear(); await load(); loadReceipts();
  }finally{rcSaving=false;b.disabled=false}
});

/* צפייה בקבלות שנשמרו */
async function signedUrls(paths){
  if(!paths.length) return {};
  const {data,error}=await sb.storage.from('receipts').createSignedUrls(paths,3600);
  const m={}; if(!error&&data) data.forEach(x=>{if(x.signedUrl)m[x.path]=x.signedUrl});
  return m;
}
async function loadReceipts(){
  if(!sb||!authed) return;
  const q=await sb.from('tx').select('id,a,c,t,by_name,note,receipt').not('receipt','is',null).eq('del',false).order('t',{ascending:false}).limit(12);
  if(q.error){$('rclist').innerHTML='<p class="empty">לא ניתן לטעון את הקבלות</p>';return}
  const rows=q.data;
  if(!rows.length){$('rclist').innerHTML='<p class="empty">עוד אין קבלות.</p>';return}
  const urls=await signedUrls(rows.map(r=>r.receipt));
  $('rclist').innerHTML=rows.map(r=>{
    const d=new Date(Number(r.t)),when=d.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'2-digit'});
    const info=`${r.c}, ${money2(Number(r.a))}${r.note?', '+r.note:''}`;
    return `<div class="rli"><button class="thumb" type="button" data-p="${esc(r.receipt)}" data-id="${esc(r.id)}" data-i="${esc(info)}" data-a="${Number(r.a)}" data-c="${esc(r.c)}" data-n="${esc(r.note||'')}" data-t="${Number(r.t)}" aria-label="פתיחת תמונת הקבלה">${urls[r.receipt]?`<img src="${esc(urls[r.receipt])}" alt="" loading="lazy">`:''}</button><div><b>${esc(r.c)}</b> ${money2(Number(r.a))}<br><small>${esc(r.note||'')}${r.note?', ':''}${when}${r.by_name?', '+esc(r.by_name):''}</small></div></div>`;
  }).join('');
}
$('rclist').addEventListener('click',e=>{const b=e.target.closest('.thumb');if(b)openReceipt(b.dataset.p,b.dataset.i,b.dataset.id,{a:Number(b.dataset.a),c:b.dataset.c,n:b.dataset.n,t:Number(b.dataset.t)})});
let rvCur=null,rvArm=false,rvTimer=null,rvSeq=0;
function rvReset(){clearTimeout(rvTimer);rvArm=false;$('rvimgdel').textContent='מחיקת התמונה בלבד'}
function closeRv(){rvSeq++;$('rv').hidden=true;$('rvimg').removeAttribute('src');rvCur=null;rvReset();rvBox.set([]);$('rvist').textContent='';$('rvisave').hidden=true}
/* פירוט הפריטים בצופה: טעינה, עריכה ושמירה */
const rvBox=ItemsBox($('rvitems'),{
  getCtx:()=>rvCur?{total:rvCur.a||0,cat:rvCur.c||'',store:rvCur.store||'',exclude:rvCur.id}:{total:0,cat:'',store:'',exclude:null},
  onChange:d=>{$('rvisave').hidden=!d},
  emptyText:'אין פירוט פריטים לקבלה הזו. אפשר לקרוא אותו מהתמונה או להוסיף שורות ידנית.'
});
async function rvLoadItems(id){
  const my=++rvSeq;
  const q=await sb.from('receipt_items').select('id,name,qty,unit,price,off,store,pos').eq('tx_id',id).order('pos',{ascending:true});
  if(my!==rvSeq||!rvCur||rvCur.id!==id) return;
  if(q.error){$('rvist').textContent='לא ניתן לטעון את פירוט הפריטים';return}
  rvCur.itemIds=q.data.map(x=>x.id);
  rvCur.store=(q.data[0]&&q.data[0].store)||storeOf(rvCur.n||'');
  rvBox.set(q.data.map(x=>({name:x.name,qty:Number(x.qty),unit:x.unit||null,price:Number(x.price),off:Number(x.off)||0,disc:Number(x.price)<0})));
  $('rvisave').hidden=true;
  await loadItems();
  if(my===rvSeq&&rvCur&&rvCur.id===id) rvBox.refresh();
}
async function openReceipt(path,info,id,meta){
  const u=(await signedUrls([path]))[path];
  if(!u){flash('לא ניתן לפתוח את התמונה');return}
  meta=meta||{};
  rvCur={path,id,a:meta.a,c:meta.c,n:meta.n,t:meta.t,store:storeOf(meta.n||''),itemIds:[]}; rvReset(); $('toast').classList.remove('show');
  rvBox.set([]); $('rvist').textContent=''; $('rvisave').hidden=true;
  $('rvimg').src=u; $('rvfull').href=u; $('rvinfo').textContent=info||''; $('rv').hidden=false;
  rvLoadItems(id);
}
$('rvisave').onclick=async()=>{
  if(!rvCur||!rvCur.id||rcSaving) return;
  const cur=rvCur,li=rvBox.get(),old=cur.itemIds.slice();
  rcSaving=true; $('rvisave').disabled=true;
  try{
    const ok=await saveItems(cur.id,li,{store:cur.store||storeOf(cur.n||''),cat:cur.c||'',t:cur.t||Date.now(),by:user});
    if(!ok){$('rvist').textContent='לא ניתן לשמור את הפירוט. בדקו חיבור לאינטרנט';return}
    if(old.length) await sb.from('receipt_items').delete().in('id',old); /* מוחקים את הישנות רק אחרי שהחדשות נשמרו */
    if(cur.reading&&li.length){learnFrom(cur.reading,li,cur.id,cur.store||storeOf(cur.n||''));cur.reading=null}
    itemsDirty=true;
    $('rvist').textContent=li.length?`נשמרו ${li.length} פריטים`:'הפירוט נמחק';
    if(rvCur&&rvCur.id===cur.id) await rvLoadItems(cur.id);
  }finally{rcSaving=false;$('rvisave').disabled=false}
};
/* קריאה מחדש של הפריטים מהתמונה השמורה (לקבלות שנשמרו לפני שהיה פירוט) */
$('rvread').onclick=async()=>{
  if(!rvCur||rcBusy) return;
  const cur=rvCur,prevLog=tessLog; rcBusy=true; $('rvread').disabled=true;
  const st=t=>{if(rvCur&&rvCur.id===cur.id)$('rvist').textContent=t};
  st('קורא את הפריטים מהתמונה...');
  tessLog=m=>{const s=m.status||'';if(s==='loading tesseract core'||s==='loading language traineddata')st('טוען את מנוע הקריאה...');else if(s==='recognizing text')st('קורא את הפריטים מהתמונה... '+Math.round((m.progress||0)*100)+'%')};
  try{
    let blob;
    try{blob=await (await fetch($('rvimg').src)).blob()}catch(e){st('לא ניתן לקרוא את התמונה מהאחסון. צלמו את הקבלה שוב');return}
    const img=await loadImg(blob),total=+cur.a||0;
    /* קודם הקריאה המדויקת (Gemini דרך השרת), ורק אם היא לא זמינה: הקריאה במכשיר */
    let aiErr=null;
    if(navigator.onLine!==false){
      st('קורא את הפריטים בקריאה המדויקת...');
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);
      let ai=null;try{ai=await aiReceipt(c,()=>st('הקריאה המדויקת לוקחת יותר זמן מהרגיל, עוד רגע...'))}catch(e){ai={err:'net'}}finally{freeCv(c)}
      if(!rvCur||rvCur.id!==cur.id) return;
      if(ai&&!ai.err&&ai.items.length){
        const orig=slim(ai.items),n=applyFixes(ai.items,cur.store||'');
        cur.reading={src:'ai',model:ai.ai||null,orig,shown:slim(ai.items)};
        rvBox.set(ai.items);$('rvisave').hidden=false;
        st(`נקראו ${ai.items.length} פריטים בקריאה המדויקת${n?`, ו-${n} שמות תוקנו לפי תיקונים קודמים`:''}. בדקו אותם ולחצו על "שמירת הפירוט".`);return;
      }
      aiErr=ai&&ai.err?ai.err:'empty';
    }
    const w=await getWorker();
    st('קורא את הפריטים מהתמונה, במכשיר...');
    /* אותו סורק כמו בצילום חדש: בידוד הקבלה מהרקע, יישור וחידוד. תמונה שכבר נסרקה נשארת כמו שהיא */
    let det={ok:false,quad:SC_FULL()};
    try{const v=scView(img,0,1280);det=scDetect(v);freeCv(v)}catch(e){}
    const run=async quad=>{
      const sc=scScan(img,quad,0);if(!sc) return {items:[],sum:0};
      try{return parseItems(await ocrText(w,sc.canvas),total)}finally{freeCv(sc.canvas)}
    };
    let it=await run(det.quad);
    if(!it.items.length&&det.ok){st('מנסה שוב על כל התמונה...');it=await run(SC_FULL())}
    if(!rvCur||rvCur.id!==cur.id) return;
    if(!it.items.length){st('לא זיהיתי פריטים בתמונה. אפשר להוסיף שורות ידנית.');return}
    {const orig=slim(it.items);try{await loadFixes()}catch(e){}applyFixes(it.items,cur.store||'');cur.reading={src:'device',model:null,orig,shown:slim(it.items)}}
    rvBox.set(it.items); $('rvisave').hidden=false;
    st(`נקראו ${it.items.length} פריטים בקריאה במכשיר${aiErr&&aiErr!=='empty'?` (${aiErrText(aiErr)})`:''}. בדקו אותם ולחצו על "שמירת הפירוט".`);
  }catch(e){st('הקריאה נכשלה. אפשר להוסיף שורות ידנית')}
  finally{
    rcBusy=false;$('rvread').disabled=false;tessLog=prevLog;
    if(location.hash!=='#receipts'&&tw){tw.terminate();tw=null}
  }
};
$('rvx').onclick=closeRv;
/* מחיקת התמונה בלבד: הלחיצה הראשונה רק מבקשת אישור, כי אי אפשר לשחזר תמונה שנמחקה */
$('rvimgdel').onclick=async()=>{
  if(!rvCur||!rvCur.id) return;
  if(!rvArm){rvArm=true;$('rvimgdel').textContent='לחצו שוב: התמונה תימחק';rvTimer=setTimeout(rvReset,4000);return}
  const cur=rvCur; rvReset();
  const {error}=await sb.from('tx').update({receipt:null}).eq('id',cur.id);
  if(error){flash('לא ניתן למחוק. בדקו חיבור לאינטרנט');return}
  sb.storage.from('receipts').remove([cur.path]);
  closeRv(); flash('התמונה נמחקה. ההוצאה נשארה ביומן'); await load(); loadReceipts();
};
/* מחיקת ההוצאה: אותה מחיקה רכה כמו ביומן, אפשר לשחזר משם והתמונה חוזרת איתה */
$('rvtxdel').onclick=async()=>{
  if(!rvCur||!rvCur.id) return;
  const cur=rvCur;
  if(await setDel(cur.id,true)){closeRv();flash('ההוצאה נמחקה ונשארה ביומן. אפשר לשחזר אותה משם');loadReceipts()}
};

/* ---------- login & start ---------- */
(function(){
  const q=new URLSearchParams(location.search);
  if(q.get('apay')){lset('budget-pending',{a:parseAmt(q.get('amt')),m:q.get('m')||''});history.replaceState(null,'',location.pathname+location.hash)}
})();
/* כניסה: שם משתמש וסיסמה. אחרי כמה ניסיונות שגויים יש המתנה שהולכת וגדלה (ובנוסף Supabase מגביל ניסיונות בשרת) */
const LOGIN_DOMAIN='@example.com';
let meName='',failN=Number(lget('budget-fails',0))||0,lockUntil=Number(lget('budget-lock',0))||0,lockT=null;
function lockMsg(){
  const s=Math.ceil((lockUntil-Date.now())/1000);
  if(s>0){$('lerr').textContent=`יותר מדי ניסיונות שגויים. אפשר לנסות שוב בעוד ${s} שניות`;$('lbtn').disabled=true;clearTimeout(lockT);lockT=setTimeout(lockMsg,1000)}
  else{$('lbtn').disabled=false;if(/ניסיונות/.test($('lerr').textContent))$('lerr').textContent=''}
}
$('lf').addEventListener('submit',async e=>{
  e.preventDefault(); $('lerr').textContent='';
  if(!sb){$('lerr').textContent='אין חיבור לשרת';return}
  if(Date.now()<lockUntil) return lockMsg();
  let u=$('em').value.trim().toLowerCase();
  if(!u){$('lerr').textContent='הקלידו שם משתמש';$('em').focus();return}
  if(!u.includes('@')) u+=LOGIN_DOMAIN;
  $('lbtn').disabled=true;
  const {error}=await sb.auth.signInWithPassword({email:u,password:$('pw').value});
  $('lbtn').disabled=false;
  if(error){
    if(error.status===429){lockUntil=Date.now()+60000;lset('budget-lock',lockUntil);return lockMsg()}
    failN++;lset('budget-fails',failN);
    if(failN>=5){lockUntil=Date.now()+Math.min(15*60,30*2**(failN-5))*1000;lset('budget-lock',lockUntil);return lockMsg()}
    $('lerr').textContent='שם המשתמש או הסיסמה שגויים';return;
  }
  failN=0;lset('budget-fails',0);lset('budget-lock',0);$('pw').value='';
});
/* קוד מאפליקציית האימות, למי שהפעיל אימות דו-שלבי */
async function mfaCheck(){
  try{
    const {data}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    mfaNeed=!!(data&&data.nextLevel==='aal2'&&data.currentLevel!=='aal2');
  }catch(e){mfaNeed=false}
  return mfaNeed;
}
$('mf').addEventListener('submit',async e=>{
  e.preventDefault();$('merr').textContent='';
  const code=$('mcode').value.replace(/\D/g,'');
  if(code.length!==6){$('merr').textContent='הקוד הוא 6 ספרות';return}
  if(Date.now()<lockUntil){$('merr').textContent='יותר מדי ניסיונות. נסו שוב בעוד דקה';return}
  $('mbtn').disabled=true;
  try{
    const f=await sb.auth.mfa.listFactors(),fac=f.data&&f.data.totp&&f.data.totp.find(x=>x.status==='verified');
    if(!fac){$('merr').textContent='לא נמצא אמצעי אימות';return}
    const {error}=await sb.auth.mfa.challengeAndVerify({factorId:fac.id,code});
    if(error){
      failN++;lset('budget-fails',failN);
      if(failN>=5){lockUntil=Date.now()+60000*Math.min(15,failN-4);lset('budget-lock',lockUntil)}
      $('merr').textContent=error.status===429?'יותר מדי ניסיונות. נסו שוב בעוד דקה':'הקוד שגוי או שפג תוקפו';return;
    }
    failN=0;lset('budget-fails',0);$('mcode').value='';
  }finally{$('mbtn').disabled=false}
});
$('mout').onclick=()=>$('logout').click();
/* ---------- פריסות מסך הבית: לכל משתמש פריסות משלו (סדר הקוביות ומה מוצג), נשמרות בחשבון שלו ---------- */
const LAYOUT=[['hero','שעה וברכה'],['pending','תשלומים שממתינים'],['close','סגירת חודש'],['rem','תזכורות החודש'],['entry','תיעוד תנועה'],['month','סיכום החודש'],['savings','חיסכון ומה שנצבר'],['people','הוצאות עבור אנשים'],['goalsum','יעדי חיסכון'],['fundsum','קופות שנתיות'],['targets','לפי קטגוריה (פסים בצבעים)'],['pie','חלוקה לפי קטגוריות'],['log','יומן תנועות']];
const LDEF=LAYOUT.map(x=>x[0]),LNAME=Object.fromEntries(LAYOUT),LBASE='רגיל';
function normOrder(v){
  const o=(Array.isArray(v)?v:[]).filter((k,i,a)=>LDEF.includes(k)&&a.indexOf(k)===i);
  /* קובייה חדשה נכנסת למקום שלה בסדר הרגיל (אחרי הקובייה שלפניה), לא לסוף */
  LDEF.forEach((k,i)=>{if(o.includes(k))return;const p=i?o.indexOf(LDEF[i-1]):-1;o.splice(p+1,0,k)});
  return o;
}
const newLy=(n,o,hd)=>({n:String(n).slice(0,30),o:normOrder(o),h:(Array.isArray(hd)?hd:[]).filter(k=>LDEF.includes(k))});
let lys={active:LBASE,list:[newLy(LBASE)]};
const curLy=()=>lys.list.find(x=>x.n===lys.active)||lys.list[0];
function normLys(v,old){
  /* גרסה קודמת שמרה רק סדר אחד */
  if(!v&&Array.isArray(old)) v={active:'הפריסה שלי',list:[{n:LBASE,o:LDEF,h:[]},{n:'הפריסה שלי',o:old,h:[]}]};
  const list=(v&&Array.isArray(v.list)?v.list:[]).filter(x=>x&&x.n).map(x=>newLy(x.n,x.o,x.h)).filter((x,i,a)=>a.findIndex(y=>y.n===x.n)===i).slice(0,12);
  if(!list.length) list.push(newLy(LBASE));
  return {active:list.some(x=>x.n===(v&&v.active))?v.active:list[0].n,list};
}
function applyLayout(){
  const L=curLy(),home=$('v-home');
  L.o.forEach((k,i)=>{const el=home.querySelector(`:scope>section[data-k="${k}"]`);if(el){el.style.order=i;el.classList.toggle('lyoff',L.h.includes(k))}});
  setScr(scr,true);
  $('lysel').innerHTML=lys.list.map(x=>`<option${x.n===L.n?' selected':''}>${esc(x.n)}</option>`).join('');
  $('lydel').hidden=lys.list.length<2;
  $('lyl').innerHTML=L.o.map(k=>`<li data-k="${k}"${L.h.includes(k)?' class="off"':''}><span class="grip" tabindex="0" role="button" aria-label="גרירה של ${esc(LNAME[k])}. אפשר גם בחצים במקלדת" aria-roledescription="פריט שאפשר לגרור"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg></span><span class="ln">${esc(LNAME[k])}</span><label class="lyv"><input type="checkbox"${L.h.includes(k)?'':' checked'} aria-label="להציג את ${esc(LNAME[k])}"><span>מוצג</span></label></li>`).join('');
}
function setLayoutFromUser(u){
  const m=u&&u.user_metadata||{};
  lys=normLys(m.layouts||lget('budget-layouts',null),m.layout);applyLayout();
}
let lyT=null;
function saveLayout(){
  lset('budget-layouts',lys);
  clearTimeout(lyT);lyT=setTimeout(async()=>{if(sb&&authed){const {error}=await sb.auth.updateUser({data:{layouts:lys}});if(error)flash('הפריסה נשמרה רק במכשיר הזה')}},400);
}
/* כל פריסה, כולל הרגילה, נערכת במקום */
const lyEditable=()=>curLy();
const lyOrderFromDom=()=>[...$('lyl').children].map(li=>li.dataset.k);
/* גרירה: מחזיקים את הידית ומזיזים. הרשימה מתעדכנת תוך כדי, והשמירה קורית רק כשעוזבים */
let lyDrag=null;
$('lyl').addEventListener('pointerdown',e=>{
  const g=e.target.closest('.grip');if(!g) return;
  e.preventDefault();const li=g.closest('li');
  try{g.setPointerCapture(e.pointerId)}catch(err){}
  lyDrag={li,id:e.pointerId,dy:e.clientY-li.getBoundingClientRect().top};li.classList.add('drag');
});
$('lyl').addEventListener('pointermove',e=>{
  const d=lyDrag;if(!d||e.pointerId!==d.id) return;
  e.preventDefault();
  const items=[...$('lyl').children];
  for(const o of items){
    if(o===d.li) continue;
    const r=o.getBoundingClientRect(),mid=r.top+r.height/2;
    const before=items.indexOf(o)<items.indexOf(d.li);
    if(before&&e.clientY<mid){$('lyl').insertBefore(d.li,o);break}
    if(!before&&e.clientY>mid){$('lyl').insertBefore(d.li,o.nextSibling);break}
  }
  /* גלילה כשמגיעים לקצה המסך */
  if(e.clientY<60) scrollBy(0,-12); else if(e.clientY>innerHeight-60) scrollBy(0,12);
});
const lyDrop=e=>{
  const d=lyDrag;if(!d||e.pointerId!==d.id) return;
  d.li.classList.remove('drag');lyDrag=null;
  const o=lyOrderFromDom();
  if(o.join()!==curLy().o.join()){const L=lyEditable();L.o=o;applyLayout();saveLayout();const g=$('lyl').querySelector(`li[data-k="${d.li.dataset.k}"] .grip`);if(g)g.focus({preventScroll:true})}
};
$('lyl').addEventListener('pointerup',lyDrop);$('lyl').addEventListener('pointercancel',lyDrop);
/* מקלדת: חץ למעלה או למטה על הידית מזיז את הקוביה */
$('lyl').addEventListener('keydown',e=>{
  const g=e.target.closest('.grip');if(!g||(e.key!=='ArrowUp'&&e.key!=='ArrowDown')) return;
  e.preventDefault();const k=g.closest('li').dataset.k,i0=curLy().o.indexOf(k),j0=i0+(e.key==='ArrowUp'?-1:1);
  if(j0<0||j0>=LDEF.length) return;
  const L=lyEditable(),i=L.o.indexOf(k),j=i+(e.key==='ArrowUp'?-1:1);
  [L.o[i],L.o[j]]=[L.o[j],L.o[i]];applyLayout();saveLayout();$('lyl').querySelector(`li[data-k="${k}"] .grip`).focus();
});
$('lyl').addEventListener('change',e=>{
  const c=e.target.closest('input[type=checkbox]');if(!c) return;
  const L=lyEditable(),k=c.closest('li').dataset.k;
  L.h=c.checked?L.h.filter(x=>x!==k):L.h.concat(k);applyLayout();saveLayout();
});
$('lysel').onchange=()=>{lys.active=$('lysel').value;applyLayout();saveLayout();flash(`הפריסה "${lys.active}" הופעלה`)};
$('lynew').onclick=()=>{const f=$('lyform');f.hidden=!f.hidden;if(!f.hidden){$('lyname').value='';$('lyname').focus()}};
$('lysave').onclick=()=>{
  const n=$('lyname').value.replace(/\s+/g,' ').trim();
  if(!n){$('lyname').focus();return}
  if(lys.list.some(x=>x.n===n)){flash('כבר יש פריסה בשם הזה');return}
  if(lys.list.length>=12){flash('אפשר לשמור עד 12 פריסות');return}
  const L=curLy();lys.list.push(newLy(n,L.o.slice(),L.h.slice()));lys.active=n;
  $('lyform').hidden=true;applyLayout();saveLayout();flash(`נשמרה פריסה חדשה: "${n}". שינויים מעכשיו נשמרים בה`);
};
$('lyname').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('lysave').click()}});
$('lydel').onclick=()=>{
  const L=curLy();if(lys.list.length<2) return;
  if(!confirmTwice($('lydel'),'לחצו שוב למחיקה')) return;
  lys.list=lys.list.filter(x=>x!==L);lys.active=lys.list[0].n;applyLayout();saveLayout();flash(`הפריסה "${L.n}" נמחקה`);
};
$('lyreset').onclick=()=>{const L=curLy();L.o=LDEF.slice();L.h=[];applyLayout();saveLayout();flash(`הפריסה "${L.n}" חזרה לסדר ברירת המחדל`)};
/* שינוי שם לפריסה קיימת */
$('lyren').onclick=()=>{const f=$('lyrf');f.hidden=!f.hidden;if(!f.hidden){$('lyrn').value=curLy().n;$('lyrn').focus();$('lyrn').select()}};
$('lyrsave').onclick=()=>{
  const L=curLy(),n=$('lyrn').value.replace(/\s+/g,' ').trim().slice(0,30);
  if(!n){$('lyrn').focus();return}
  if(n!==L.n&&lys.list.some(x=>x.n===n)){flash('כבר יש פריסה בשם הזה');return}
  L.n=n;lys.active=n;$('lyrf').hidden=true;applyLayout();saveLayout();flash('השם עודכן');
};
$('lyrn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('lyrsave').click()}});

/* הפעלה וביטול של אימות דו-שלבי מתוך ההגדרות */
let mfaPending=null;
async function renderMfa(){
  if(!sb||!authed) return;
  const f=await sb.auth.mfa.listFactors();if(f.error) return;
  const on=(f.data.totp||[]).filter(x=>x.status==='verified');
  $('mfast').textContent=on.length?'פעיל. בכל כניסה תתבקשו גם לקוד מאפליקציית האימות.':'כבוי. מומלץ להפעיל: גם מי שיודע את הסיסמה לא ייכנס בלי הטלפון שלכם.';
  $('mfaon').hidden=!!on.length||!!mfaPending;$('mfaoff').hidden=!on.length;$('mfaoff').dataset.id=on.length?on[0].id:'';
}
$('mfaon').onclick=async()=>{
  const f=await sb.auth.mfa.listFactors();
  for(const x of (f.data&&f.data.all||[]).filter(x=>x.status!=='verified')) await sb.auth.mfa.unenroll({factorId:x.id}); /* ניסיון קודם שלא הושלם */
  const {data,error}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'budget-'+Date.now()});
  if(error){flash('לא ניתן להפעיל כרגע. נסו שוב');return}
  mfaPending=data.id;$('mfaqr').src=data.totp.qr_code;$('mfasec').textContent=data.totp.secret;
  $('mfaset').hidden=false;$('mfaon').hidden=true;$('mfacode').value='';$('mfacode').focus();
};
$('mfaver').onclick=async()=>{
  const code=$('mfacode').value.replace(/\D/g,'');if(code.length!==6){flash('הקוד הוא 6 ספרות');return}
  const {error}=await sb.auth.mfa.challengeAndVerify({factorId:mfaPending,code});
  if(error){flash('הקוד שגוי. ודאו שהשעה בטלפון מדויקת ונסו את הקוד הבא');return}
  mfaPending=null;$('mfaset').hidden=true;$('mfaqr').removeAttribute('src');$('mfasec').textContent='';
  flash('האימות הדו-שלבי הופעל');renderMfa();
};
$('mfacancel').onclick=async()=>{if(mfaPending)await sb.auth.mfa.unenroll({factorId:mfaPending});mfaPending=null;$('mfaset').hidden=true;renderMfa()};
$('mfaoff').onclick=async()=>{
  if(!confirmTwice($('mfaoff'),'לחצו שוב לביטול')) return;
  const {error}=await sb.auth.mfa.unenroll({factorId:$('mfaoff').dataset.id});
  if(error){flash('לא ניתן לבטל. צאו והיכנסו שוב עם הקוד, ואז נסו שוב');return}
  await sb.auth.refreshSession();flash('האימות הדו-שלבי בוטל');renderMfa();
};
/* לחיצה ראשונה מבקשת אישור, השנייה מבצעת */
function confirmTwice(b,txt){
  if(b.dataset.armed){delete b.dataset.armed;b.textContent=b.dataset.orig;return true}
  b.dataset.orig=b.textContent;b.dataset.armed='1';b.textContent=txt;
  setTimeout(()=>{if(b.dataset.armed){delete b.dataset.armed;b.textContent=b.dataset.orig}},4000);return false;
}
$('outoth').onclick=async()=>{
  const b=$('outoth');if(!sb||!confirmTwice(b,'לחצו שוב לניתוק')) return;
  b.disabled=true;const {error}=await sb.auth.signOut({scope:'others'});b.disabled=false;
  flash(error?'לא ניתן לנתק. בדקו חיבור לאינטרנט':'שאר המכשירים נותקו מהחשבון שלך. המכשיר הזה נשאר מחובר');
};
$('logout').onclick=async()=>{if(sb){await sb.removeAllChannels();ch=null;await sb.auth.signOut()}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authed)load()});
applyBg(lget('budget-bg','')); setUser(user); lockMsg();
if(sb){
  sb.auth.onAuthStateChange((ev,sess)=>{
    /* שם מי שמחובר: נשמר בחשבון שלו בשרת */
    meName=sess&&sess.user&&sess.user.user_metadata?String(sess.user.user_metadata.name||''):'';tick();
    if(sess&&sess.user) setLayoutFromUser(sess.user);
    if(sess&&sess.user) wnUser=sess.user;
    if(meName&&!user) setUser(meName);
    setTimeout(async()=>{
      const need=sess?await mfaCheck():false;
      authed=!!sess&&!need; mfaNeed=need; show();
      if(need) setTimeout(()=>$('mcode').focus(),50);
      if(authed){live();load();apayCheck();renderMfa();wnCheck()} else {tx=[];pplTx=[];render()}
    },0);
  });
}else $('lerr').textContent='חסרים פרטי החיבור ל-Supabase בראש קובץ הקוד';
show(); tick(); setInterval(tick,1000); render();
