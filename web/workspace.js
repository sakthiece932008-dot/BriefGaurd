'use strict';
const el=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(a,t,cls='',i='')=>'<button class="'+cls+'" data-do="'+a+'" data-i="'+esc(i)+'">'+esc(t)+'</button>';
const tag=t=>'<span class="tag '+esc(t.split(' ')[0])+'">'+esc(t)+'</span>';
const date=t=>new Date(t).toLocaleString(),now=()=>new Date().toISOString();
const pages=['Dashboard','Analyse','Clarify','Readiness & risks','Versions','Brief editor','Export centre','Settings'];
let db={schema:1,projects:[],dark:false,mode:'hybrid'},rev=0,desktop=false,ready=false,volatile=false,locked=false;
let page=0,p=null,proposal=null,job=null,serial=Promise.resolve(),drafts={},left=0,right=0;
const storageKey='briefguard.v1',cache=new Map();
const gateway='https://briefguard.netlify.app';
const hosted=location.origin===gateway || (location.origin==='https://www.viyontech.cv' && location.pathname.startsWith('/briefguard/'));
const aiName='Online AI · GPT-4.1 mini';
function onlinePanel(){
 const button=btn('online','Review with AI','primary').replace('<button','<button '+(job?'disabled':''));
 return '<article class="online"><div class="heading"><h2>'+aiName+'</h2>'+button+'</div><p>Optional · Sends the original request and client answers to OpenAI through Netlify for this review. Leave sensitive data out. Rules only keeps analysis in this browser. Limit 5,000 characters.</p></article>';
}
function suggestions(r){
 return Array.isArray(r.onlineQuestions)&&r.onlineQuestions.length?'<details open><summary>AI-suggested questions for the client</summary><ul>'+r.onlineQuestions.slice(0,3).map(q=>'<li>'+esc(q)+'</li>').join('')+'</ul></details>':'';
}
const msg=t=>el('alert').textContent=t;
function validateProject(x){
 const str=v=>typeof v==='string'&&v.length<=150000;
 function valid(s){
   if(!s||!str(s.original)||s.original.trim().length<5||!str(s.brief)||!Array.isArray(s.answers)||s.answers.length>500||!s.answers.every(a=>keys.includes(a.key)&&str(a.text)&&str(a.time))||combined(s).text.length>15000||!Array.isArray(s.done)||!s.done.every(str))return false;
   for(const obj of [s.decisions,s.waivers])if(!obj||obj.constructor!==Object||!Object.values(obj).every(str))return false;
   const r=s.review,src=combined(s).sources;
   if(!r||!str(r.engine)||!Number.isInteger(r.score)||r.score<0||r.score>100||!Array.isArray(r.rows)||!Array.isArray(r.deliverables))return false;
   if(!r.rows.every(y=>keys.includes(y.key)&&str(y.value)&&str(y.id)&&['Confirmed','Open','Conflict','Excluded','Superseded'].includes(y.state)&&str(y.reason)&&Number.isInteger(y.start)&&y.start>=0&&y.end===y.start+y.value.length&&src.find(a=>a.id===y.src)?.text.slice(y.start,y.end)===y.value))return false;
   if(!r.deliverables.every(v=>str(v)&&r.rows.some(y=>y.state==='Confirmed'&&y.value===v&&['scope','features'].includes(y.key))))return false;
   return [r.risks,r.questions].every(z=>Array.isArray(z)&&z.every(q=>keys.includes(q.k)&&str(q.severity)&&str(q.question)&&str(q.label)&&[0,.5,1].includes(q.credit)&&q.weight===categories[q.k][0]))&&r.risks.length===keys.length;
 }
 if(!str(x.id)||!str(x.name)||!valid(x.work)||!Array.isArray(x.versions)||!x.versions.length||!x.versions.every((v,i)=>v.n===i+1&&str(v.time)&&str(v.note)&&valid(v.s)&&v.s.original===x.work.original))throw Error('Invalid project or unsupported evidence.');
}
function parse(raw){
 if(raw.length>12000000)throw Error('Backup too large.');
 return JSON.parse(raw,(k,v)=>{if(['__proto__','constructor','prototype'].includes(k))throw Error('Unsafe backup');return v});
}
function save(){
 if(locked||volatile){el('save').textContent='Session only';return}
 const payload=JSON.stringify(db);
 el('save').textContent='Saving…';
 serial=serial.then(async()=>{
   if(locked)return;
   if(desktop){
     const res=await fetch('/api/workspace',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({rev,data:JSON.parse(payload)})});
     if(!res.ok){if(res.status===409)locked=true;throw Error('Save failed ('+res.status+'). Export a backup before reloading.')}
     rev=(await res.json()).rev;
   }else{
     const old=localStorage.getItem(storageKey);
     if((old?parse(old).rev:0)!==rev){locked=true;throw Error('Another tab changed your projects. Export before reloading.')}
     localStorage.setItem(storageKey,JSON.stringify({rev:rev+1,data:JSON.parse(payload)}));rev++;
   }
   el('save').textContent='Saved';
 }).catch(e=>{el('save').textContent='Unsaved';msg(e.message+' Keep this tab open. Export JSON or retry in Settings.')});
}
function snapshot(note){
 const n=p.versions.length+1;
 p.versions.push({n,parent:n-1||null,time:now(),note,s:clone(p.work)});
 left=Math.max(n-2,0);right=n-1;save();
}
function select(x){
 p=x;proposal=null;drafts={};job=null;cache.clear();el('busy').textContent='';
 right=p?p.versions.length-1:0;left=Math.max(0,right-1);
}
function go(i){page=i;msg('');render();scrollTo(0,0)}
function details(s){
 const r=s.review;
 return '<details><summary>Source records · '+(s.answers.length+1)+'</summary>'+combined(s).sources.map(a=>'<pre><b>'+a.id+' · '+esc(a.key||'Original request')+'</b> '+esc(a.time?date(a.time):'')+'\n'+esc(a.text)+'</pre>').join('')+'</details>'+
 '<div class="bar"><input id="search" style="flex:1;min-width:130px" type="search" placeholder="Find evidence" aria-label="Search requirements"><select id="filter" aria-label="Status">'+['All','Confirmed','Open','Conflict','Excluded','Superseded','Missing'].map(v=>'<option>'+v+'</option>').join('')+'</select></div>'+
 [...r.rows,...r.risks.filter(x=>x.reason==='Missing decision'&&!x.waived).map(x=>({state:'Missing',key:x.k,value:x.question,reason:'No verified decision'}))].map((x,i)=>'<div class="row evidence" data-state="'+esc(x.state)+'">'+tag(x.state)+'<div class="grow"><small>'+categories[x.key][1]+' '+(x.src?esc(x.src)+' · '+Number(x.start)+'–'+Number(x.end):'')+'</small><br><b>'+esc(x.value)+'</b><div class="sub">'+esc(x.reason)+'</div></div>'+(x.state==='Conflict'?btn('resolve','Use this statement','',i):'')+'</div>').join('');
}
function metric(label,v){return '<article><small>'+label+'</small><div class="metric">'+esc(v)+'</div></article>'}
function dashboard(){
 return '<article class="hero"><div class="eyebrow">Project workspace</div><h1>Turn client requests into clear project briefs.</h1><p>'+(hosted?'Start with instant browser rules. Choose Review with AI in Analyse for a second look and suggested client questions.':'Check the evidence, ask follow-up questions and track each decision from the first request to sign-off.')+'</p>'+btn('new','Start a project →')+'</article>'+
 '<div class="grid">'+metric('Projects',db.projects.length)+metric('Open questions',db.projects.reduce((n,x)=>n+x.work.review.questions.length,0))+metric('Saved versions',db.projects.reduce((n,x)=>n+x.versions.length,0))+'</div><article><h2>Projects</h2>'+
 (db.projects.map((x,i)=>'<div class="row"><div class="grow"><b>'+esc(x.name)+'</b><div class="sub">v'+x.versions.length+' · '+date(x.versions.at(-1).time)+'</div></div>'+tag(x.work.review.score+'% ready')+btn('open','Open','',i)+btn('remove','Delete','danger',i)+'</div>').join('')||'<p>No projects yet. Start with a request or try a sample.</p>')+'</article>'+samples();
}
function samples(){return '<article><h2>Guided samples</h2><p>No login needed. Choose Vague website, select Analyse request, then open Clarify to add a budget and deadline.</p><div class="bar">'+['Vague website','Detailed brief','Conflicting scope'].map((x,i)=>btn('sample',x,'',i)).join('')+'</div></article>'}
function modeSelect(){return '<label>Analysis mode <select id="mode">'+el('modes').innerHTML+'</select></label>'}
function newForm(){return '<article><label>Project name<input type="text" id="name" maxlength="90" placeholder="Client or project"></label><label>Original request<textarea id="raw" rows="8" maxlength="15000" placeholder="Paste the client’s message here…"></textarea></label><p>English · 5–15,000 characters · The original stays unchanged.</p><div class="bar">'+modeSelect()+btn('create','Analyse request','primary')+'</div></article>'+samples()}
function diff(a,b){
 const show=xs=>xs.map(x=>esc(x.value)+' · '+esc(x.state)+' ['+esc(x.src)+':'+Number(x.start)+']').join('<br>')||'—';
 const delta=(x,y)=>x.review.deliverables.filter(t=>!y.review.deliverables.includes(t));
 return '<p>Added deliverables · '+esc(delta(b,a).join(', ')||'None')+'<br>Removed deliverables · '+esc(delta(a,b).join(', ')||'None')+'</p>'+
 (delta(b,a).length?'<p>Check added scope against the approved brief. Clarifications may already be included.</p>':'')+
 compare(a,b).map(d=>'<div class="row">'+tag(d.kind)+'<b>'+esc(d.id)+'</b></div><div class="split"><div>'+show(d.old)+'</div><div>'+show(d.now)+'</div></div>').join('')+'<p>Matches use the same topic or exact phrase. Review unmatched wording manually.</p>';
}
function render(){
 document.body.classList.toggle('dark',!!db.dark);
 el('theme').textContent=db.dark?'Light mode':'Dark mode';
 el('local').textContent=desktop?'Desktop · SQLite':'Browser · Local storage';
 el('project').innerHTML='<option value="">Choose project</option>'+db.projects.map((x,i)=>'<option value="'+i+'" '+(p===x?'selected':'')+'>'+esc(x.name)+'</option>').join('');
 document.querySelector('nav').innerHTML=pages.map((x,i)=>'<button data-do="page" data-i="'+i+'" '+(page===i?'aria-current="page"':'')+'><span aria-hidden="true">'+['▦','⌕','◫','◔','⑂','✎','⇩','⚙'][i]+'</span>'+x+'</button>').join('');
 el('path').textContent='Workspace  /  '+(pages[page]||'New project');
 const s=p?.work,r=s?.review;
 let body='<div class="eyebrow">'+esc(p&&page!==7?p.name:'BriefGuard')+'</div><h1>'+(pages[page]||'New project')+'</h1>';
 if(page===0)body=dashboard();
 else if(page===8)body+=newForm();
 else if(page===7)body+='<article><h2>Privacy and preferences</h2><p>'+(desktop?'Desktop projects and one recovery copy are saved in your Windows profile. Local Qwen runs on this computer.':'Rules run in this browser. Projects are stored in this browser profile on this site. Clearing site data removes them.')+' Anyone using this profile can access saved projects. Export a backup before clearing data.</p>'+modeSelect()+'<p><label><input id="private" type="checkbox" '+(volatile?'checked':'')+'> Temporary session (discard unsaved changes on reload)</label></p><div class="bar">'+btn('retry','Retry save')+(desktop?btn('recover','Recover previous save'):'')+'</div></article><article><h2>Import project backup</h2><input type="file" id="import" aria-label="Choose JSON backup" accept=".json"><p>Import creates a separate copy. Only open backups you trust.</p></article><article><h2>Shortcuts</h2>Alt + N · New project<br>Alt + S · Save version<br>Alt + 1–8 · Navigate sections</article>';
 else if(!p)body+=newForm();
 else{
 body+='<div class="bar">'+tag(r.engine)+(r.seconds?' '+Number(r.seconds)+' s':'')+tag('v'+p.versions.length)+tag(r.score+'% ready')+btn('version','Save version')+'</div>';
 if(proposal)body+='<article><h2>Review proposed changes</h2><p>'+esc(proposal.note)+' · '+proposal.s.review.score+'% ready. Edited drafts will be preserved.</p><div class="bar">'+btn('apply','Apply changes','primary')+btn('dismiss','Discard proposal')+'</div>'+diff(s,proposal.s)+'</article>';
 if(page===1)body+='<article><div class="heading"><h2>Requirement evidence</h2><div class="bar">'+modeSelect()+btn('refine','Reanalyse')+btn('clarify','Clarify →','primary')+'</div></div>'+details(s)+'</article>';
 if(page===2){
 body+='<article><h2>'+ (r.total?r.risks.filter(x=>!x.waived&&x.credit===1).length:0)+' of '+r.risks.filter(x=>!x.waived).length+' decisions settled</h2><progress max="7" value="'+(7-r.questions.length)+'"></progress><p>Answer one or more questions. Use explicit wording, such as “Budget INR 25000”. Blank answers are skipped.</p>';
 const field=k=>'<label>'+esc(categories[k][2])+'<textarea data-answer="'+k+'" maxlength="3500">'+esc(drafts[k]||'')+'</textarea></label>'+btn('answer','Review answer','',k);
 body+=r.questions.map(q=>'<div class="row"><div class="grow">'+field(q.k)+'</div>'+tag(q.severity)+'</div>').join('')+btn('all','Review all answers','primary')+'<details><summary>Revise a settled decision or add scope</summary>'+r.risks.filter(x=>!r.questions.some(q=>q.k===x.k)).map(x=>field(x.k)).join('')+'</details></article><article><h2>Answer history</h2>'+s.answers.map((a,i)=>'<div class="row"><div class="grow"><small>A'+(i+1)+' · '+esc(a.key)+' · '+date(a.time)+'</small><br>'+esc(a.text)+'</div>'+btn('editanswer','Update','',i)+'</div>').join('')+details(s)+'</article>';
 }
 if(page===3)body+='<article><div class="bar"><div class="ring" style="--score:'+r.score+'%"><b>'+r.score+'%</b></div><div class="grow"><h2>'+(r.score===100&&!r.questions.length?'Ready for client review':'Review outstanding decisions')+'</h2><p>Weighted completion, not a prediction. Supported decisions earn full weight, partly settled categories earn half. Missing and conflicting decisions earn zero. Applicable weight '+Number(r.total)+'.</p>'+btn('clarify','Resolve gaps →')+'</div></div></article>'+r.risks.map(x=>'<article><div class="heading"><h2>'+esc(x.label)+'</h2>'+tag(x.severity)+'</div><p>'+esc(x.waived?'Excluded · '+x.waived:x.reason+' · '+x.credit*x.weight+' / '+x.weight+' points')+'</p>'+(x.severity!=='Low'?'<b>'+esc(x.action)+'</b>':'')+'<p>'+esc(r.rows.filter(y=>y.key===x.k).map(y=>y.src+' · '+y.value).join(' / '))+'</p>'+(x.severity==='Critical'?'':btn('waive',x.waived?'Reinstate':'Mark inapplicable','',x.k))+'</article>').join('');
 if(page===4){
 const options=i=>p.versions.map((v,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>v'+v.n+' · '+esc(v.note)+' · '+date(v.time)+'</option>').join('');
 body+='<article><h2>Compare snapshots</h2><div class="split"><label>Earlier<br><select id="left">'+options(left)+'</select></label><label>Later<br><select id="right">'+options(right)+'</select></label></div>'+diff(p.versions[left].s,p.versions[right].s)+'</article><article><h2>Revision history</h2>'+p.versions.map((v,i)=>'<div class="row"><div class="grow"><b>v'+v.n+' · '+esc(v.note)+'</b><p>'+date(v.time)+' · '+v.s.review.score+'%</p><details><summary>View brief and evidence</summary><pre>'+esc(report(v.s))+'</pre></details></div>'+btn('restore','Restore as new version','',i)+'</div>').reverse().join('')+'</article>';
 }
 if(page===5)body+='<article><h2>Deliverables</h2>'+ (r.deliverables.map((x,i)=>'<div><label><input type="checkbox" data-check="'+i+'" '+(s.done.includes(x)?'checked':'')+'> '+esc(x)+'</label></div>').join('')||'No confirmed items yet.')+'</article><article><label>Project brief '+(s.edited?'· Edited':'')+'<textarea rows="16" id="brief">'+esc(s.brief)+'</textarea></label><div class="bar">'+btn('generate','Regenerate draft')+btn('copy','Copy brief')+btn('export','Export →','primary')+'</div></article>';
 if(page===6)body+='<article><h2>Current brief and evidence</h2><p>Each report includes unresolved decisions, source records and checklist status. JSON also contains every saved version.</p><div class="bar">'+['PDF','DOCX','TXT','JSON'].map(x=>btn('download',x==='JSON'?'JSON backup':x,'primary',x)).join('')+'</div><pre>'+esc(report(s))+'</pre></article>';
 }
 if(hosted&&page===1&&s&&!proposal)body=body.replace('<article>',onlinePanel()+suggestions(r)+'<article>');
 if(hosted&&proposal?.s.review.onlineQuestions&&page>0&&page<7)body=body.replace('<h2>Review proposed changes</h2>','<h2>Review proposed changes</h2>'+suggestions(proposal.s.review));
 if(hosted&&el('modes')&&(page===8||(!p&&page>0&&page<7)))body=body.replace('The original stays unchanged.','Start with instant rules, then choose Review with AI to request an online review.');
 el('view').innerHTML=body;
 if(el('mode')){el('mode').value=ready?db.mode:'rules';el('mode').disabled=!ready;if(hosted)el('mode').parentElement.title='Online review is available separately in Analyse.';else if(!ready)el('mode').parentElement.title='Local model unavailable. Browser rules only.'}
}

function refresh(s,ai){
 s.review=review(s,ai);
 s.done=s.done.filter(x=>s.review.deliverables.includes(x));
 if(!s.edited)s.brief=draftText(s);
 return s;
}
function propose(s,note,ai){
 job=null;el('busy').textContent='';proposal={s:refresh(s,ai),note};render();scrollTo(0,0);
}
async function onlineReview(){
 if(!hosted||job||!p||proposal)return;
 const s=clone(p.work),text=combined(s).text;
 if(text.length>5000)throw Error('Online AI accepts up to 5,000 characters including answers. Your current review is unchanged.');
 const token=job={};
 const key='hosted:'+text;
 el('busy').textContent='Reviewing source evidence with GPT-4.1 mini… You can keep editing.';
 render();
 try{
   let ai=cache.get(key);
   if(!ai){
     const res=await fetch(gateway+'/api/review',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json','X-BriefGuard':'review'},body:JSON.stringify({text}),signal:AbortSignal.timeout(32000)});
     if(!res.ok)throw Error(res.status===429?'AI request limit reached. Wait a minute before retrying.':res.status===422?'AI found no usable evidence.':'Online AI is unavailable. Try again later.');
     ai=await res.json();
     if(ai.engine!=='llm'||ai.model!=='gpt-4.1-mini'||!Array.isArray(ai.questions)||![ai.confirmed,ai.unclear].every(Array.isArray)||![...ai.confirmed,...ai.unclear].some(x=>x.evidence&&text.slice(x.start,x.end)===x.evidence))throw Error('AI evidence could not be verified.');
     if(!volatile&&job===token){cache.clear();cache.set(key,ai)}
   }
   if(job===token)propose(s,aiName+' · '+Number(ai.elapsed_seconds).toFixed(1)+' s',ai);
 }catch(e){
   if(job===token){
     job=null;el('busy').textContent='';render();
     msg(e.message+' Your previous review is unchanged. Browser rules remain available.');
   }
 }
}
async function refine(){
 if(!ready||db.mode==='rules'){propose(clone(p.work),'Rules review');return}
 const s=clone(p.work),text=combined(s).text,mode=db.mode,key=mode+text,token=job={};
 el('busy').textContent='Local Qwen is reviewing evidence… You can continue editing.';
 try{
   let ai=cache.get(key);
   if(!ai){
     const res=await fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,mode}),signal:AbortSignal.timeout(600000)});
     if(!res.ok)throw Error('Local analysis failed.');
     ai=await res.json();
     if(ai.engine!=='llm'||ai.original!==text)throw Error('Invalid model result.');
   if(!volatile&&job===token){cache.clear();cache.set(key,ai)}
   }
   if(job===token)propose(s,'Local Qwen review',ai);
 }catch(e){if(job===token){msg(e.message+' Previous review retained. Retry in Analyse.');el('busy').textContent='';job=null}}
}
function apply(){
 const {s,note}=proposal;
 s.edited=p.work.edited;s.done=p.work.done.filter(x=>s.review.deliverables.includes(x));
 s.brief=s.edited?p.work.brief:draftText(s);
 for(const answer of s.answers.slice(p.work.answers.length)){
   if(drafts[answer.key]?.trim()===answer.text)delete drafts[answer.key];
 }
 p.work=s;proposal=null;snapshot(note);render();
}
async function action(a,i){
 msg('');
 const s=p?.work;
 switch(a){
 case 'page':go(+i);break;
 case 'theme':db.dark=!db.dark;document.body.classList.toggle('dark',db.dark);el('theme').textContent=db.dark?'Light mode':'Dark mode';save();break;
 case 'open':select(db.projects[i]);go(1);break;
 case 'new':go(8);break;
 case 'sample':go(8);el('raw').value=Object.values(SAMPLES)[i];el('name').value=['Website','Service site','Mobile app'][i];break;
 case 'remove':if(confirm('Delete this project and its version history? A previous desktop save may remain until the next save.')){if(p===db.projects[i])select(null);db.projects.splice(+i,1);save();render()}break;
 case 'create':{
   const original=el('raw').value;
   if(original.trim().length<5||original.length>15000)throw Error('Enter 5–15,000 characters.');
   const work=refresh({original,answers:[],decisions:{},waivers:{},done:[],edited:false});
   select({name:el('name').value.trim()||original.trim().slice(0,45),id:crypto.randomUUID(),work,versions:[]});
   db.projects.unshift(p);snapshot('Original request');go(1);
   if(ready&&db.mode!=='rules')refine();break;
 }
 case 'clarify':go(2);break;
 case 'export':go(6);break;
 case 'refine':await refine();break;
 case 'online':await onlineReview();break;
 case 'answer':case 'all':{
   const next=clone(s);
   for(const k of a==='all'?keys:[i]){
     const text=drafts[k]?.trim();
     if(text){
       next.answers.push({key:k,text,time:now()});delete next.waivers[k];
       const newSource='A'+next.answers.length;
       const affected=review({...next,decisions:{}}).rows.filter(x=>x.src===newSource);
       for(const item of affected){delete next.decisions[item.id];delete next.waivers[item.key]}
     }
   }
   if(next.answers.length===s.answers.length)throw Error('Enter a client answer first.');
   if(combined(next).text.length>15000||next.answers.length>500)throw Error('Combined request exceeds the review limit.');
   propose(next,'Client clarification');break;
 }
 case 'editanswer':{
   const a=s.answers[i];drafts[a.key]=a.text;render();const t=document.querySelector('[data-answer="'+a.key+'"]');if(t.closest('details'))t.closest('details').open=true;t.focus();break;
 }
 case 'apply':{
   if(!proposal)return;
   const note=proposal.note;
   apply();
   if(note==='Client clarification'&&ready&&db.mode!=='rules')refine();
   break;
 }
 case 'dismiss':proposal=null;render();break;
 case 'resolve':{
   const next=clone(s),row=s.review.rows[i];next.decisions[row.id]=row.src+':'+row.start;
   propose(next,'Resolve '+row.key);break;
 }
 case 'waive':{
   const next=clone(s);
   if(next.waivers[i])delete next.waivers[i];else{
     const reason=prompt('Why is this category inapplicable?')?.trim();if(!reason)return;
     next.waivers[i]=reason;
   }
   propose(next,'Change applicability');break;
 }
 case 'version':if(p&&page!==8){
   const last=p.versions.at(-1);
   if(last?.note==='Manual snapshot'&&JSON.stringify(last.s)===JSON.stringify(p.work)){
     if(el('save').textContent==='Saved')el('save').textContent='Saved · No changes since last version';
     break;
   }
   snapshot('Manual snapshot');render();
 }break;
 case 'restore':if(confirm('Restore v'+(+i+1)+' as a new version? Unsaved edits in the current draft will be replaced.')){const x=p;select(x);p.work=clone(x.versions[i].s);snapshot('Restored v'+(+i+1));render()}break;
 case 'generate':if(!s.edited||confirm('Replace your edited draft?')){s.edited=false;s.brief=draftText(s);save();render()}break;
 case 'copy':await navigator.clipboard.writeText(s.brief);el('save').textContent='Copied';break;
 case 'download':download(p,i);break;
 case 'retry':if(locked)throw Error('Export your project and reload before saving.');save();break;
 case 'recover':{
   const res=await fetch('/api/workspace?previous=true'),old=(await res.json()).data;
   if(!old)throw Error('No previous save available.');
   old.projects.forEach(validateProject);
   if(confirm('Replace workspace with the previous save?')){db=old;select(db.projects[0]);save();go(0)}break;
 }
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(b)action(b.dataset.do,b.dataset.i).catch(e=>msg(e.message))});
document.addEventListener('keydown',e=>{
 if(!e.altKey)return;
 if(/^[1-8]$/.test(e.key)){e.preventDefault();go(+e.key-1)}
 if(['n','s'].includes(e.key)){e.preventDefault();action(e.key==='n'?'new':'version').catch(e=>msg(e.message))}
});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.dataset.answer)drafts[t.dataset.answer]=t.value;
 if(t.id==='brief'){p.work.brief=t.value;p.work.edited=true;save()}
 if(t.id==='search'||t.id==='filter')document.querySelectorAll('.evidence').forEach(row=>{
   row.style.display=(!normalize(row.textContent).includes(normalize(el('search').value))||el('filter').value!=='All'&&row.dataset.state!==el('filter').value)?'none':'';
 });
});
document.addEventListener('change',async e=>{
 const t=e.target;
 try{
   if(t.id==='mode'){db.mode=t.value;save()}
   if(t.id==='project'){select(db.projects[t.value]);go(p?1:0)}
   if(t.id==='private'){
     if(!t.checked){if(confirm('Reload and discard temporary changes?'))location.reload();else t.checked=true;return}
     volatile=true;cache.clear();save();
   }
   if(t.id==='left'||t.id==='right'){left=+el('left').value;right=+el('right').value;render()}
   if(t.dataset.check!==undefined){
     const s=p.work,v=s.review.deliverables[t.dataset.check];
     s.done=t.checked?[...s.done,v]:s.done.filter(x=>x!==v);if(!s.edited)s.brief=draftText(s);save();render();
   }
   if(t.id==='import'){
     const file=t.files[0];if(!file)return;
     if(file.size>11000000)throw Error('Backup exceeds 11 MB.');
     const data=parse(await file.text());
     if(data.schema!==1||!data.project)throw Error('Unsupported backup.');
     const x=data.project;validateProject(x);x.id=crypto.randomUUID();x.name+=' (imported)';
     db.projects.unshift(x);select(x);save();go(1);
   }
 }catch(err){msg('Could not apply change. '+err.message)}
});
async function start(){
 desktop=['127.0.0.1','localhost'].includes(location.hostname)&&location.protocol==='http:';
 try{
   let state;
   if(desktop){
     const res=await fetch('/api/workspace');
     if(res.status===404)desktop=false;
     else if(!res.ok)throw Error('Workspace unavailable');
     else{state=await res.json();ready=!!(await (await fetch('/api/health')).json()).ready}
   }
   if(!desktop)state=parse(localStorage.getItem(storageKey)||'null');
   if(state?.data){
     if(state.data.schema!==1)throw Error('Unsupported database');
     state.data.projects.forEach(validateProject);db=state.data;rev=state.rev;
   }
   select(db.projects[0]);
 }catch(e){locked=true;msg('Storage unavailable. Existing data is protected. Use JSON backup. '+e.message)}
 render();
}
start();
