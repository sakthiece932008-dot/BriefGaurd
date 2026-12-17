
'use strict';
const SAMPLES={vague:'Build a modern e-commerce website with a payment system. Complete it quickly.',detailed:'Build a website with 4 pages: Home, About, Services and Contact. Include a contact form and payment gateway using Razorpay. Deadline: 20 December 2026. Budget: ₹15,000. The client will provide text and images. The developer will deploy the website to the client’s hosting account. Acceptance criteria: the contact form must send an email and payment must complete successfully.',conflict:'Build a mobile app with user login. The app must support payments. No payments are required. Complete it ASAP. Budget is flexible.'};
// Classification is deliberately conservative: source phrases, not invented paraphrases.
const RULES=[
 {key:'scope',label:'Project type',rx:/\b(?:e-commerce website|ecommerce website|web application|web app|website|mobile app(?:lication)?|android app|ios app|dashboard|landing page|portfolio site|desktop app(?:lication)?|online store|software system|logo|brochure|chatbot)\b/i,question:'What type of product and scope should we deliver?'},
 {key:'pages',label:'Pages / screens',rx:/\b(?:\d+\s+(?:pages|screens)|(?:pages|screens)\s*:\s*[^.!?;\n]+|(?:home|about|services|contact|product|checkout)\s+pages?)\b/i,question:'Which pages or screens are required, and how many?'},
 {key:'features',label:'Functional requirements',rx:/\b(?:payments?(?:\s+(?:system|gateway|integration))?|checkout|contact form|(?:user|customer) (?:login|registration|authentication)|sign[- ]?up|search(?:\s+functionality)?|shopping cart|product catalog(?:ue)?|product listings?|admin (?:panel|dashboard)|notifications?|booking(?:\s+system)?|reports?|upload(?:s|ing)?|export(?:s|ing)?|inventory(?:\s+management)?|email integration)\b/i,question:'Which features are mandatory, and what should each feature do?'},
 {key:'design',label:'Design and usability',rx:/\b(?:design|layout|theme|branding|responsive|mobile[- ]friendly|accessible|accessibility|colour|color|font|modern|simple|attractive|professional|clean|minimalist|user[- ]friendly)\b/i,question:'What visual style, accessibility needs or design references should be followed?'},
 {key:'deadline',label:'Delivery timeline',rx:/\b(?:deadline|delivery date|due(?:\s+date)?|complete(?:d)?\s+(?:by|within|in|it\s+quickly)|finish\s+(?:by|within|in)|deliver(?:y)?\s+(?:by|within|in)|ASAP|quickly|soon|urgent|\d+\s+(?:days|weeks|months))\b/i,question:'What is the exact delivery date or agreed project duration?'},
 {key:'budget',label:'Budget',rx:/(?:\b(?:budget|cost|price|payment terms)\b|[₹$€£]\s*\d|\b(?:INR|USD|EUR)\s*\d)/i,question:'What is the approved project budget and payment arrangement?'},
 {key:'content',label:'Content responsibilities',rx:/\b(?:content|copywriting|text and images|images and text|product photos|product images|logo files|assets)\b/i,question:'Who will provide the required content, images and brand assets?'},
 {key:'hosting',label:'Hosting / deployment',rx:/\b(?:hosting|deploy(?:ment)?|domain|server|publish(?:ing)?|app store|play store)\b/i,question:'Who is responsible for hosting, domain setup and deployment?'},
 {key:'acceptance',label:'Acceptance criteria',rx:/\b(?:acceptance criteria|definition of done|sign[- ]off|success criteria|approval criteria|must pass|must send an email|must complete successfully)\b/i,question:'What specific conditions must be met for the client to approve delivery?'}
];
const VAGUE=/\b(?:modern|simple|attractive|professional|beautiful|clean|nice|fast|quickly|soon|ASAP|urgent|flexible|affordable|cheap|reasonable|user[- ]friendly|easy|high[- ]quality|scalable|robust|etc\.?|and more|as needed|something like)\b/i;
const TENTATIVE=/\b(?:maybe|perhaps|possibly|might|could|if possible|not sure|to be decided|TBD|optional|consider|preferably|would be nice|depends|whether|not decided)\b/i;
const NEG=/\b(?:no|not|without|exclude|avoid|do not|don't|never)\b/i;
const POS=/\b(?:build|create|develop|make|include|add|support|provide|must|need|require|want|should|will|use|implement|deliver|design|integrate|deploy)\b/i;
const clausesOf=text=>{const out=[];const re=/[^\n!?;]+(?:[!?;]|$)|[^\n!?;]+/g;for(const match of text.matchAll(re)){let part=match[0];let base=match.index; // Split sentences, but preserve decimal numbers and common abbreviations.
  const boundaries=[...part.matchAll(/\.\s+(?=[A-Z0-9₹$])|\s+(?:but|however)\s+/g)];let start=0;for(const b of boundaries){const end=b.index+(b[0][0]==='.'?1:0);push(part.slice(start,end),base+start);start=b.index+b[0].length;}push(part.slice(start),base+start);}
  function push(raw,index){const clean=raw.trim();if(!clean)return;out.push({text:clean,start:index+raw.indexOf(clean),end:index+raw.indexOf(clean)+clean.length});}return out;};
function analyze(text){const confirmed=[],unclear=[],missing=[],seen=new Set(),byFeature=new Map();const cs=clausesOf(text);const web=/\b(?:website|web app|web application|online store|landing page|e-commerce|ecommerce|mobile app|android app|ios app|dashboard)\b/i.test(text);
  for(const c of cs){const sentence=c.text;const hits=RULES.filter(r=>r.rx.test(sentence)&&!(r.key==='scope'&&/\b(?:deploy|hosting|publish)\w*\b/i.test(sentence)&&!/\b(?:build|create|develop|make|new)\b/i.test(sentence)));if(!hits.length){unclear.push({key:'other',label:'Unclassified wording',evidence:sentence,start:c.start,end:c.end,reason:'A specific requirement could not be verified by this rules engine.',question:'What specific requirement or decision does this wording describe: “'+sentence+'”?' });continue;}
    for(const r of hits){const matches=[...sentence.matchAll(new RegExp(r.rx.source,'gi'))].map(m=>m[0]);const matched=matches[0];const hasVague=VAGUE.test(sentence), hasTentative=TENTATIVE.test(sentence), isQuestion=sentence.endsWith('?')||/^\s*(?:can|could|would|what|which|when|how|is|are|should)\b/i.test(sentence);let reason='';
      if(hasTentative||isQuestion)reason='Tentative wording or a question; client confirmation is needed.';
      else if(r.key==='design'&&hasVague)reason='Subjective design language needs specific acceptance criteria.';
      else if(r.key==='deadline'&&!(/\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\b\d{4}-\d{2}-\d{2}\b|\b\d+\s+(?:days|weeks|months)\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/i.test(sentence)))reason='No concrete delivery date or duration was detected.';
      else if(r.key==='budget'&&!(/(?:[₹$€£]\s*\d|\b(?:INR|USD|EUR)\s*\d|\b\d[\d,.]*\s*(?:rupees|dollars|INR|USD|EUR)\b)/i.test(sentence)))reason='No explicit monetary amount was detected.';
      else if(r.key==='pages'&&!(/\b\d+\s+(?:pages|screens)|\b(?:pages|screens)\s*:\s*\S|\b(?:home|about|services|contact|product|checkout)\s+pages?\b/i.test(sentence)))reason='The required pages or screens are not specific.';
      else if(r.key==='content'&&!(/\b(?:client|customer|developer|team|agency|I|we|you|designer)\b/i.test(sentence)&&/\b(?:provide|supply|write|create|prepare|send|responsible)\b/i.test(sentence)))reason='Content is mentioned but ownership is not explicit.';
      else if(r.key==='hosting'&&!(/\b(?:client|customer|developer|team|agency|I|we|you|designer)\b/i.test(sentence)&&/\b(?:provide|supply|deploy|host|manage|purchase|responsible|publish)\w*\b/i.test(sentence)))reason='Hosting is mentioned but responsibility is not explicit.';
      else if(r.key==='acceptance'&&!(/\b(?:must|shall|should|when|if|successfully|criteria\s*:|definition of done\s*:)/i.test(sentence)))reason='The approval condition is not specific.';
      else if(['scope','features','design'].includes(r.key)&&!POS.test(sentence)&&!NEG.test(sentence)&&!/^\s*(?:scope|features|requirements|design)\s*:/i.test(sentence))reason='A topic is mentioned, but an explicit requested action was not detected.';
      const evidence=sentence; // Whole clause preserves qualifiers and negation.
      const neg=NEG.test(sentence);if(neg&&hits.length>1&&!reason)reason='Negation affects a multi-topic clause; clarify its exact scope.';
      const item={key:r.key,label:r.label,evidence,start:c.start,end:c.end,reason,question:r.question,neg,match:matched,matches};seen.add(r.key);(reason?unclear:confirmed).push(item);
      if(r.key==='features'){for(const phrase of matches){const k=phrase.toLowerCase().replace(/^payments?(?:\s+(?:system|gateway|integration))?$/,'payment');if(!byFeature.has(k))byFeature.set(k,[]);byFeature.get(k).push(item);}}
    }
  }
  // Flag direct positive/negative conflicts for identical recognised feature families.
  for(const [k,items] of byFeature){if(items.some(x=>x.neg)&&items.some(x=>!x.neg)){for(const item of items){const at=confirmed.indexOf(item);if(at>=0)confirmed.splice(at,1);if(!unclear.includes(item))unclear.push(item);item.reason='Potential conflict: this feature is both requested and excluded.';item.question='Should '+k+' be included or excluded?';}}}
  for(const r of RULES){if(!seen.has(r.key)&&((web||['scope','features','deadline','budget','acceptance'].includes(r.key))))missing.push({key:r.key,label:r.label,reason:'No matching decision was identified in the request.',question:r.question});}
  const valid=confirmed.filter(x=>text.slice(x.start,x.end)===x.evidence);const unresolved=unclear.filter(x=>text.slice(x.start,x.end)===x.evidence);const priorityKeys=['scope','deadline','budget','features','acceptance'];const qs=new Map();for(const x of [...unresolved,...missing]){const q=x.question;if(q&&!qs.has(q))qs.set(q,{text:q,high:priorityKeys.includes(x.key)||x.reason.includes('conflict')});}
  const deliverables=[...new Set(valid.filter(x=>['scope','pages','features'].includes(x.key)&&!x.neg&&!/^\s*(?:acceptance criteria|definition of done)\s*:/i.test(x.evidence)).flatMap(x=>x.key==='pages'?[x.evidence]:x.matches.map(m=>m.trim())))];return {original:text,confirmed:valid,unclear:unresolved,missing,deliverables,questions:[...qs.values()].sort((a,b)=>Number(b.high)-Number(a.high))};}

// Conservative atomization for preliminary display; the server independently validates AI results.
const ATOMS = [["scope", "product", "\\b(?:e[- ]?commerce website|online store|web application|web app|mobile app(?:lication)?|desktop app(?:lication)?|website|dashboard|landing page|inventory system|booking system|chatbot|brochure|logo|prototype)\\b", "What exact product and scope should be delivered?"], ["features", "products", "\\b(?:product listings?|product catalog(?:ue)?|product search)\\b", "Which product fields and catalogue functions are required?"], ["features", "login", "\\b(?:(?:customer|user|admin|staff)\\s+(?:login|registration|authentication)|login|sign[- ]?up)\\b", "Which login methods and user roles are required?"], ["features", "payments", "\\b(?:(?:online\\s+)?payments?(?:\\s+(?:system|gateway|integration))?)\\b", "Which payment gateway and payment methods should be supported?"], ["features", "cart", "\\b(?:shopping cart|checkout)\\b", "What checkout and cart behaviour is required?"], ["features", "contact", "\\bcontact form\\b", "Which contact fields and destination are required?"], ["features", "admin", "\\badmin (?:panel|dashboard)\\b", "Which admin actions and permissions are required?"], ["features", "notifications", "\\b(?:push notifications?|email notifications?|alerts?)\\b", "Which events trigger notifications and through which channels?"], ["features", "reports", "\\b(?:reports?|CSV export|PDF export|data export)\\b", "Which report fields and export formats are required?"], ["features", "search", "\\b(?:search functionality|search bar|filtering)\\b", "Which search and filtering options are required?"], ["features", "inventory", "\\b(?:inventory management|stock tracking)\\b", "Which inventory operations must be supported?"], ["features", "booking", "\\b(?:appointment booking|booking calendar)\\b", "What booking rules and availability are required?"], ["features", "uploads", "\\b(?:file uploads?|image uploads?)\\b", "Which upload formats and size limits are required?"], ["design", "responsive", "\\b(?:mobile[- ]friendly|responsive(?: design| layout)?)\\b", "Which devices and viewport sizes must be supported?"], ["design", "style", "\\b(?:modern|simple|attractive|professional|user[- ]friendly)\\b", "What design references or measurable style criteria should be followed?"], ["deadline", "urgency", "\\b(?:ASAP|as soon as possible|quickly|soon|urgent(?:ly)?)\\b", "What is the agreed delivery date or duration?"]];
function previewAnalyze(text){
 const r=analyze(text), found=[];
 const unsafe=/\b(?:no|not|never|without|exclude|avoid|don't|if|unless|except|instead|but|however|although|rather|only|or|depending|maybe|perhaps|possibly|might|could|optional|consider|whether|TBD|example|currently|competitor)\b|\?/i;
 // A conservative preview leaves any qualified or conflicting source to AI review.
 if(unsafe.test(text))return r;
 for(const c of clausesOf(text)){
   if(!POS.test(c.text))continue;
   for(const [key,family,pattern,question] of ATOMS){
     if(!['features','design'].includes(key)||family==='style')continue;
     for(const match of c.text.matchAll(new RegExp(pattern,'gi'))){
       const evidence=match[0],start=c.start+match.index;
       if(found.some(x=>x.key===key&&x.evidence.toLowerCase()===evidence.toLowerCase()))continue;
       const item={key,label:key==='features'?'Functional requirement':'Design and usability',evidence,start,end:start+evidence.length,reason:'Explicit phrase in a requested clause; preliminary rule detection.',question,context:c.text,neg:false,match:evidence,matches:[evidence]};
       found.push(item);
     }
   }
 }
 for(const [key, items] of [['features',found.filter(x=>x.key==='features')],['design',found.filter(x=>x.key==='design')]]){
   if(!items.length)continue;
   // Keep broad source clauses containing additional unknown topics rather than removing them.
   r.confirmed=r.confirmed.filter(x=>x.key!==key||!items.some(y=>x.evidence.includes(y.evidence)));
   // A vague design word is distinct from an explicit responsive/mobile requirement.
   if(key==='design'){
     for(const x of r.unclear.filter(x=>x.key===key&&items.some(y=>x.evidence.includes(y.evidence)))){
       const m=x.evidence.match(VAGUE); if(m){x.start+=m.index;x.evidence=m[0];x.end=x.start+m[0].length;}
     }
   }
   r.unclear=r.unclear.filter(x=>x.key!==key||!items.some(y=>x.evidence.includes(y.evidence))||VAGUE.test(x.evidence));
   r.confirmed.push(...items);
   if(key==='features')r.deliverables=[...new Set([...r.deliverables,...items.map(x=>x.evidence)])];
 }
 return r;
}

function draft(r,checks=[]){const lines=[r.engine==='preview'?'PROJECT BRIEF — PRELIMINARY RULES DRAFT (not AI verified)':'PROJECT BRIEF — DRAFT','Review required; confirmed means explicitly detected, not client-approved.','','ORIGINAL REQUEST',r.original,'','CONFIRMED REQUIREMENTS',...r.confirmed.map(x=>'- '+x.label+': '+x.evidence),'','UNCLEAR REQUIREMENTS — TO BE CONFIRMED',...r.unclear.map(x=>'- '+x.label+': '+x.evidence+' ('+x.reason+')'),'','MISSING DECISIONS — TO BE CONFIRMED',...r.missing.map(x=>'- '+x.label),'','DELIVERABLES CHECKLIST',...r.deliverables.map((x,i)=>(checks[i]?'[x] ':'[ ] ')+x),'','CLIENT QUESTIONS',...r.questions.map((x,i)=>(i+1)+'. '+(x.high?'[High priority] ':'')+x.text)];return lines.join('\n');}
if(typeof module!=='undefined')module.exports={analyze,previewAnalyze,draft,SAMPLES};

