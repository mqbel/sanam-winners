/* Uploads every approved race to GitHub and brings it down on any other device that opens the panel.
   Data lives on its own branch (data), so saving never rebuilds the site. Everything there is public.
   Reading needs no key. Uploading needs a GitHub key, typed by the user and kept in this browser only. */
const GH={api:'https://api.github.com/repos/mqbel/sanam-winners/',raw:'https://raw.githubusercontent.com/mqbel/sanam-winners/data/results/',branch:'data',dir:'results/'};
const KEY_URL='https://github.com/settings/personal-access-tokens/new?name=sanam-results&description=Sanam+results+panel&target_name=mqbel&expires_in=90&contents=write';
const WHO={name:'mqbel',email:'47826211+mqbel@users.noreply.github.com'}; // keeps the account's real address out of public commits
let ghKey='',busy=false,again=false,keyBad=false,retryT=0;
/* Per race: sha of the last GitHub copy we know, older ones (GitHub may briefly list those after a save), and the approved revision it holds. */
const cl=Array.from({length:N},()=>({sha:'',old:[],rev:0}));
const pending=i=>!!R[i].sent&&R[i].C.sentRev!==cl[i].rev;
const setCl=(i,sha,rev)=>{const o=cl[i];cl[i]={sha,rev,old:o.sha&&o.sha!==sha?[...o.old,o.sha].slice(-20):o.old};DB.set('cloud'+i,cl[i])};
function cloudState(cls,text){const el=$('cl');el.className='conn cl '+cls;$('clT').textContent=text}
function idleState(){if(!ghKey)return cloudState('','الرفع التلقائي: غير مفعّل');const n=R.filter((r,i)=>pending(i)).length;
  n?cloudState('wait',`باقي ${n} ما ارتفع`):cloudState('on','كل المحفوظ مرفوع على قيت هب')}

async function gh(path,opt={}){const r=await fetch(GH.api+path,{cache:'no-store',signal:AbortSignal.timeout(45000),...opt,headers:{Accept:'application/vnd.github+json',...(ghKey&&{Authorization:'Bearer '+ghKey}),...opt.headers}});
  if(!r.ok){const e=new Error((await r.json().catch(()=>({}))).message||'HTTP '+r.status);e.status=r.status;throw e}return r}
/* Two devices uploading at the same moment: GitHub turns one away ("is at ... but expected ..."), and it only has to try again. */
async function put(name,b64,message,sha){const body=JSON.stringify({message,content:b64,branch:GH.branch,committer:WHO,author:WHO,...(sha&&{sha})});
  for(let t=0;;t++)try{return await(await gh('contents/'+GH.dir+name,{method:'PUT',body})).json()}catch(e){if(!(e.status===409&&/expected/.test(e.message)&&t<8))throw e;await new Promise(r=>setTimeout(r,300+Math.random()*900))}}

/* PNG photos are re-encoded for the web (about ten times lighter). JPEG and WebP go as they are, so passing between devices never wears them down. */
async function light(url){if(!url.startsWith('data:image/png'))return url;
  const im=new Image();im.src=url;try{await im.decode()}catch(e){return ''} // a broken photo must not hold up the rest
  const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);
  const w=c.toDataURL('image/webp',.92);return w.startsWith('data:image/webp')?w:url}
/* The file is named after its content: same photo, same name, uploaded once. known: photos already there, by their data. */
const known=new Map();
async function putImg(src){if(!src?.startsWith('data:image/'))return '';if(known.has(src))return known.get(src);const url=await light(src);if(!url)return '';
  const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url)))].slice(0,12).map(b=>b.toString(16).padStart(2,'0')).join('');
  const ext={'image/webp':'webp','image/jpeg':'jpg','image/png':'png'}[url.slice(5,url.indexOf(';'))];if(!ext)return '';const name=`${h}.${ext}`;
  try{await put('img/'+name,url.slice(url.indexOf(',')+1),'Add photo')}catch(e){if(!(e.status===422&&/sha/.test(e.message)))throw e} // already there
  known.set(src,name);return name}
async function pushRace(i){const rev=R[i].C.sentRev,S=structuredClone(R[i].sent);delete S.settings.sound;
  for(const n of [1,2,3])for(const k of ['camelImg','ownerImg'])S.winners[n][k]=await putImg(S.winners[n][k]);
  const txt=JSON.stringify({kind:'results-cloud',at:new Date().toISOString(),...S},null,1);
  const b64=btoa(Array.from(new TextEncoder().encode(txt),b=>String.fromCharCode(b)).join(''));
  const d=await put(`race-${i+1}.json`,b64,`Save race ${i+1}`,cl[i].sha);setCl(i,d.content.sha,rev)}

/* No use trying the next race: no network, or the key was refused. */
const stop=e=>!e.status||e.status===401||e.status===403||e.status===404;
/* One upload at a time; a save made meanwhile is picked up right after. */
async function syncUp(){if(!ghKey||keyBad)return idleState();if(busy){again=true;return}
  busy=true;clearTimeout(retryT);let fail=null,clash=false;
  do{again=false;for(let i=0;i<N;i++)if(pending(i)&&!(fail&&stop(fail))){cloudState('wait',`جاري رفع الشوط ${i+1}…`);
    try{await pushRace(i)}catch(e){if(e.status!==409&&e.status!==422)fail=e; // 409/422: another device saved this race first
      else if(audOn()){fail=e;clash=true}else try{await pull(i);again=true}catch(x){fail=x}}}}while(again&&!fail);
  busy=false;if(!fail)return idleState();
  if(clash){cloudState('wait','نسخة من جهاز ثاني — نحلها بعد العرض');retryT=setTimeout(syncUp,20000)}
  else if(fail.status===401||fail.status===404||(fail.status===403&&!/rate limit/i.test(fail.message))){keyBad=true;cloudState('bad','المفتاح ما اشتغل — اضغط هنا')}
  else{cloudState('bad','ما ارتفع، بعيد المحاولة لحالي');retryT=setTimeout(syncUp,20000)}}

const toData=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(b)});
async function getImg(name){const m=/^\w+\.(webp|jpg|png)$/.exec(name||'');if(!m)return '';const r=await fetch(GH.raw+'img/'+name,{signal:AbortSignal.timeout(45000)});if(!r.ok)throw new Error('photo '+r.status);
  const url=await toData(new Blob([await r.arrayBuffer()],{type:'image/'+(m[1]==='jpg'?'jpeg':m[1])}));known.set(url,name);return url}
/* Brings down races saved from another device. Work not uploaded yet is never replaced without asking, and nothing changes while the audience screen is running. */
async function pull(only){let list;try{list=await(await gh(`contents/${GH.dir.slice(0,-1)}?ref=${GH.branch}`)).json()}catch(e){if(e.status===404&&!ghKey)return;throw e}
  for(let i=0;i<N;i++){if(only!==undefined&&i!==only)continue;const f=list.find(x=>x.name===`race-${i+1}.json`);
    if(!f||f.sha===cl[i].sha||cl[i].old.includes(f.sha))continue;
    const d=await(await gh('git/blobs/'+f.sha,{headers:{Accept:'application/vnd.github.raw+json'}})).json();if(d?.kind!=='results-cloud'||!okRace(d))continue;
    cloudState('wait',`جاري تنزيل الشوط ${i+1}…`);
    await Promise.all([1,2,3].flatMap(n=>['camelImg','ownerImg'].map(async k=>{d.winners[n][k]=await getImg(d.winners[n][k])})));
    while($('dlg').open)await new Promise(r=>setTimeout(r,300));
    if(audOn())return;
    const mine=()=>R[i].sent?R[i].C.rev!==R[i].C.sentRev||pending(i):R[i].C.rev>1;
    if(mine()&&!await ask(`«${raceName(i)}» له نسخة ثانية على قيت هب محفوظة من جهاز ثاني.\nتاخذ نسخة قيت هب بدل اللي عندك؟ إذا اخترت لا، تبقى نسختك.`)){setCl(i,f.sha,cl[i].rev);continue}
    if(i===cur&&saveT){clearTimeout(saveT);saveT=0}
    const rev=R[i].C.rev+1,sound=R[i].C.settings.sound,S={winners:d.winners,settings:{...defaults(i).settings,...d.settings,sound}};
    R[i]={C:{rev,sentRev:rev,...structuredClone(S)},sent:S};DB.set(key('C',i),R[i].C);DB.set(key('sent',i),S);setCl(i,f.sha,rev);
    if(i===cur){({C,sent}=R[i]);render();syncPv(true)}else renderRaces();
    if(i===air)renderLive();
    toast(`وصلت آخر نسخة من «${raceName(i)}»`)}}
let pulledAt=0;
async function sync(){if(!audOn()&&!busy&&Date.now()-pulledAt>120000){pulledAt=Date.now();busy=true;let bad=null;try{await pull()}catch(e){bad=e}busy=false;
    if(bad?.status===401){keyBad=true;return cloudState('bad','المفتاح ما اشتغل — اضغط هنا')}
    if(bad){pulledAt=0;clearTimeout(retryT);retryT=setTimeout(sync,bad.status===403?120000:10000);return cloudState('bad','ما قدرت أجيب آخر البيانات، بعيد المحاولة')}} // new photos can take GitHub a few seconds to serve
  return syncUp()}

function cloudDlg(){$('cldK').value='';$('cldOff').hidden=!ghKey;$('cldS').textContent=ghKey?(keyBad?'المفتاح الحالي ما اشتغل. حط واحد جديد.':'الرفع التلقائي مفعّل على هذا المتصفح.'):'';$('cld').showModal()}
function setKey(v){v=v.trim();if(!v)return toast('الصق المفتاح أول');ghKey=v;keyBad=false;DB.set('ghKey',v);$('cldK').value='';$('cld').close();pulledAt=0;sync()}
function dropKey(){ghKey='';keyBad=false;DB.set('ghKey','');$('cld').close();idleState()}
/* Called once the panel has loaded its own data. The pause lets an audience window already on air report first. */
async function startCloud(){const k=await DB.get('ghKey');ghKey=k||'';await Promise.all(cl.map(async(_,i)=>{const v=await DB.get('cloud'+i);if(v)cl[i]={sha:v.sha,old:v.old||[],rev:v.rev}}));
  idleState();setTimeout(sync,2500);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});addEventListener('online',syncUp)}
