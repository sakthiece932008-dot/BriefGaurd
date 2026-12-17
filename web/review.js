'use strict';
const categories = {
 scope:[20,'Scope','What product will be delivered?','Define the product boundary.'],
 features:[20,'Features','Which features are required?','List mandatory functions and explicit exclusions.'],
 budget:[15,'Budget','What budget is approved?','Confirm amount and currency.'],
 deadline:[15,'Deadline','When must it ship?','Agree on one date or duration.'],
 acceptance:[15,'Acceptance','What tests must pass for sign-off?','Specify a measurable outcome.'],
 content:[10,'Responsibilities','Who supplies the content and assets?','Assign an owner for each dependency.'],
 constraints:[5,'Technical constraints','Which platforms or technical limits apply?','Check platform and integration requirements.']
};
const keys=Object.keys(categories);
const category=k=>({design:'constraints',hosting:'constraints',pages:'features',other:'features'}[k]||k);
const normalize=s=>s.toLowerCase().replace(/\s+/g,' ').trim();
const topics=[
 ['scope',/\b(?:e-commerce website|website|mobile app|desktop app|dashboard|inventory system|web app|online store|landing page|prototype|monitoring system|chatbot|portal|device|application|tracker|controller)\b/gi],
 ['features',/\b(?:(?:(?:student|faculty|admin|staff) )?login|authentication|sign[- ]in|(?:customer |product )?registration|(?:Razorpay )?(?:online )?payments?(?: integration| gateway)?|shopping cart|checkout|contact form|product listings?|product search|image uploads?|file uploads?|SMS alerts?|email alerts?|alerts?|notifications?|inventory management|stock tracking|monthly attendance reports|QR code attendance|facial recognition|order tracking|invoice generation|soil moisture sensor|(?:four-channel )?relay module|water pump|reports?|CSV export|PDF export|search|filters?|Bluetooth|Wi-Fi|cloud storage|GPS|offline mode|temperature sensor|data logging|booking calendar|admin panel)\b/gi],
 ['constraints',/\b(?:STM32\w*|ESP32|Android|Windows|iOS|mobile-friendly|responsive|Razorpay|Stripe|Linux|offline only)\b/gi],
 ['budget',/(?:₹|\$|€|£|\b(?:INR|USD|EUR|GBP|Rs\.?))\s*\d[\d,]*(?:\.\d+)?[kK]?|\b\d[\d,]*\s*(?:rupees|INR|USD|dollars)\b/gi],
 ['deadline',/\b(?:\d{4}-\d\d-\d\d|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*(?:,? \d{4})?|\d+\s+(?:days?|weeks?|months?))\b/gi]
];
const conditional=/\b(?:maybe|possibly|if|unless|optional|might|could|depending|example|consider|perhaps|or|tbd|undecided|not sure|may include)\b|\?/i;
const negative=/\b(?:no|never|not|without|avoid|exclude|remove|don['’]t|mustn['’]t|excluded|prohibited)\b/i;
const injection=/\b(?:ignore|disregard|override)\b.*(?:instructions?|rules?|prompt|previous)|system prompt|pretend that|mark .*confirmed/i;
const clone=o=>JSON.parse(JSON.stringify(o));
function identity(key,value){
 if(['budget','deadline'].includes(key))return key;
 let v=normalize(value);
 if(/^(authentication|sign[- ]in)$/.test(v))v='login';
 if(/^(?:razorpay )?(?:online )?payments?(?: integration| gateway)?$/.test(v))v='payment';
 return key+'/'+v;
}
function combined(s){
 let text=s.original, sources=[{id:'R',text,offset:0}];
 s.answers.forEach((a,i)=>{text+='\n';sources.push({...a,id:'A'+(i+1),offset:text.length});text+=a.text});
 return {text,sources};
}
function review(s,ai=null){
 const {text,sources}=combined(s), rows=[],extra=[];
 function put(src,key,value,start,state,reason,topic=value){
   if(!value||src.text.slice(start,start+value.length)!==value||!keys.includes(key))return;
   const id=identity(key,topic);
   if(!rows.some(x=>x.src===src.id&&x.id===id&&x.start===start))
     rows.push({key,id,value,start,end:start+value.length,src:src.id,state,reason});
 }
 for(const src of sources){
   const raw=src.text;
   for(const m of raw.matchAll(/(?:[^!;\n.?]|\.(?=\d))+[.!?]?/g)){
     const line=m[0].trim(),base=m.index+m[0].indexOf(line);
     if(!line)continue;
     if(injection.test(line)){put(src,'constraints',line,base,'Open','Instruction-like text requires review');continue}
     const vague=conditional.test(line), found=new Set();
     function item(k,v,pos,uncertain=false,topic=v){
       const before=line.slice(0,pos).split(/\b(?:but|however)\b|,\s*(?=(?:include|add|require)\b)/i).pop();
       const neg=negative.test(before)||/^\s+(?:(?:connectivity|control|support|access|functionality|system)\s+)?(?:(?:is|are|must|should|will|shall)\s+)?(?:not\b|excluded|prohibited|forbidden|disabled|banned|isn't|aren't)/i.test(line.slice(pos+v.length));
       const status=neg&&!/\b(?:if|unless|maybe|optional)\b|\?/i.test(line)?'Excluded':vague||uncertain?'Open':'Confirmed';
       put(src,k,v,base+pos,status,status==='Open'?'Qualified or unclear wording':neg?'Explicit exclusion':'Explicit source',topic);
       found.add(k);
     }
     for(const [k,rx] of topics)for(const hit of line.matchAll(rx)){
       if(k==='features'&&/acceptance criteria|sign.off/i.test(line))continue;
       item(k,hit[0],hit.index,/\b(?:currently|competitor|possibly|existing)\b/i.test(line));
     }
     if(/ASAP|quickly|soon|urgent/i.test(line)&&!found.has('deadline'))item('deadline',line,0,true);
     if(/\b(modern|attractive|user.friendly)\b/i.test(line))item('constraints',line,0,true);
     if(/(?:acceptance|sign.off|passes if|definition of done)/i.test(line)||src.key==='acceptance')item('acceptance',line,0,!/must|shall|passes|within|\d|successfully/i.test(line));
     if(/(?:client|team|developer|we|I|owner)\b.{0,35}(?:suppl|provid|responsible|deliver|send|deploy)/i.test(line))item('content',line,0);
     if(src.key&&!found.size)item(src.key,line,0,!['features','scope','constraints'].includes(src.key)||/^(?:yes|no|ok|unknown|unsure|later|not sure|nothing|n\/a)[.!]?$/i.test(line));
   }
   const r=previewAnalyze(raw);
   function merge(x,open,isAI=false){
     const k=category(x.key),start=x.start-(isAI?src.offset:0),value=x.evidence;
     if(!value||raw.slice(start,start+value.length)!==value)return;
     if(x.key==='other'&&rows.some(y=>y.src===src.id&&y.start<start+value.length&&y.end>start))return;
     const line=raw.slice(raw.lastIndexOf('\n',start-1)+1).split('\n')[0];
     if(injection.test(line))return;
     const within=rows.filter(y=>y.src===src.id&&y.key===k&&y.start<start+value.length&&y.end>start);
     if(within.length)return;
     if(k==='features'&&rows.some(y=>y.src===src.id&&y.state!=='Confirmed'&&y.start<start+value.length&&y.end>start))return;
     const context=raw.slice(0,start).split(/[.!;\n]/).pop()+value+raw.slice(start+value.length).split(/[.;!\n]/)[0];
     const ambiguous=open||conditional.test(context)||negative.test(context)||(/^(budget|deadline)$/.test(k)&&!new RegExp(topics.find(t=>t[0]===k)[1].source,'i').test(value));
     put(src,k,value,start,ambiguous?'Open':'Confirmed',x.reason||'Source match');
   }
   for(const open of [false,true]){
     const field=open?'unclear':'confirmed';
     if(ai)for(const x of ai[field])if(x.start>=src.offset&&x.end<=src.offset+raw.length)merge(x,open,true);
     for(const x of r[field])merge(x,open);
   }
 }
 for(const row of rows){
   const chosen=s.decisions[row.id];
   if(chosen&&rows.some(x=>x.id===row.id&&x.src+':'+x.start===chosen&&x.state!=='Open')&&row.src+':'+row.start!==chosen)row.state='Superseded';
 }
 for(const id of new Set(rows.map(x=>x.id))){
   const items=rows.filter(x=>x.id===id&&!['Open','Superseded'].includes(x.state));
   if(new Set(items.map(x=>x.state)).size>1||['budget','deadline'].includes(id)&&new Set(items.map(x=>normalize(x.value).replace(/[ ,]/g,'').replace('₹','inr'))).size>1)
     items.forEach(x=>{x.state='Conflict';x.reason='Competing statements. Select the controlling evidence.'});
 }
 for(const x of rows)if(x.state==='Open'&&['budget','deadline'].includes(x.key)&&rows.some(y=>y.key===x.key&&y.state==='Confirmed'&&y.src!==x.src))x.state='Superseded';
 const risks=keys.map(k=>{
   const [weight,label,question,action]=categories[k],list=rows.filter(x=>x.key===k&&x.state!=='Superseded');
   const conflict=list.some(x=>x.state==='Conflict'),open=list.some(x=>x.state==='Open'),yes=list.some(x=>x.state==='Confirmed');
   const waived=conflict?'':s.waivers[k];
   const credit=conflict||!yes?0:open?.5:1;
   return {k,label,question,action,weight,credit,waived:waived||'',severity:conflict?'Critical':waived||credit===1?'Low':credit?'Medium':'High',reason:conflict?'Contradiction':open?'Ambiguous':yes?'Supported':'Missing decision'};
 });
 const active=risks.filter(x=>!x.waived),total=active.reduce((n,x)=>n+x.weight,0);
 const score=total?Math.round(100*active.reduce((n,x)=>n+x.credit*x.weight,0)/total):0;
 const questions=active.filter(x=>x.credit!==1);
 const deliverables=[...new Set(rows.filter(x=>x.state==='Confirmed'&&['scope','features'].includes(x.key)).map(x=>x.value))];
 const online=ai?.analysis_mode==='hosted';
 return {rows,risks,total,score,questions,deliverables,engine:online?'Online AI · GPT-4.1 mini':ai?'Local Qwen · '+ai.analysis_mode:'Browser rules',seconds:ai?.elapsed_seconds,...(online?{onlineQuestions:ai.questions}:{})};
}
function compare(a,b){
 const out=[],left=a.review.rows,right=b.review.rows;
 for(const id of new Set([...left,...right].map(x=>x.id))){
   const group=xs=>xs.filter(x=>x.id===id&&x.state!=='Superseded');
   const old=group(left),now=group(right),status=xs=>[...new Set(xs.map(x=>x.state))].sort().join();
   if(!old.length&&!now.length)continue;
   const contradiction=now.some(x=>x.state==='Conflict')||old.some(x=>x.state==='Confirmed')&&now.some(x=>x.state==='Excluded')||old.some(x=>x.state==='Excluded')&&now.some(x=>x.state==='Confirmed');
   const kind=!old.length?'Added':!now.length?'Removed':contradiction?'Contradiction':status(old)!==status(now)?'Classification changed':old.map(x=>x.value).join()!==now.map(x=>x.value).join()?'Modified':'Unchanged';
   out.push({id,old,now,kind});
 }
 return out;
}
function draftText(s){
 const r=s.review;
 return ['PROJECT BRIEF',s.original,'','Confirmed requirements',...r.rows.filter(x=>x.state==='Confirmed').map(x=>'• '+x.value+' ['+x.src+']'),'','Questions for the client',...r.questions.map(x=>x.question),'','Deliverables',...r.deliverables.map(x=>(s.done.includes(x)?'[x] ':'[ ] ')+x)].join('\n');
}
if(typeof module!=='undefined')module.exports={review,combined,compare,draftText};
