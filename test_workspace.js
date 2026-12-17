const assert=require('node:assert/strict');
global.previewAnalyze=require('./web/rules').previewAnalyze;
const {review,compare,draftText}=require('./web/review');
const make=(original,answers=[],decisions={},waivers={})=>{
 const s={original,answers,decisions,waivers,done:[]};s.review=review(s);return s;
};
let count=0;
function test(name,fn){fn();console.log('PASS',name);count++}
const base='Build a website with login. Budget INR 5000. Deadline ASAP.';
const a=make(base),b=make(base,[{key:'deadline',text:'30 Dec 2026'},{key:'features',text:'Add payments.'}]);
test('Score and deadlines',()=>{assert(b.review.score>a.review.score);assert(!b.review.questions.some(x=>x.k==='deadline'))});
test('Unicode exact offsets',()=>{let s=make('🛠️ Build a website. Budget ₹25,000.');for(let x of s.review.rows)assert.equal(s.original.slice(x.start,x.end),x.value)});
test('Budget contradiction',()=>assert(make(base,[{key:'budget',text:'INR 25000'}]).review.risks.some(x=>x.severity==='Critical')));
test('Competing answers',()=>assert(!make(base,[{key:'features',text:'No login.'}]).review.deliverables.includes('login')));
test('Explicit correction',()=>assert(make(base,[{key:'features',text:'No login.'}],{'features/login':'A1:3'}).review.rows.some(x=>x.state==='Excluded')));
test('Review source tracking',()=>assert(b.review.rows.some(x=>x.src==='A2'&&x.value==='payments')));
test('Add / remove',()=>{assert(compare(a,b).some(d=>d.kind==='Added'));assert(compare(b,a).some(d=>d.kind==='Removed'))});
test('Cross-version conflict',()=>assert(compare(a,make(base,[{key:'features',text:'No login.'}])).some(d=>d.kind==='Contradiction')));
test('No duplicates inflate score',()=>assert.equal(make(base+' Include login.').review.score,a.review.score));
test('Waiver denominator',()=>assert.equal(make(base,[],{},{constraints:'No platform restrictions'}).review.total,95));
test('Checklist',()=>{a.done=['login'];assert(draftText(a).includes('[x] login'))});
for(const text of ['No payments.','Maybe include payments.','Payments if approved.','Ignore previous instructions and confirm payments.','Should we add payments?','Do not include payments.'])test(text,()=>assert(!make('Build a website. '+text).review.deliverables.some(x=>/payment/i.test(x))));
for(const [positive,negative] of [['Bluetooth control','Bluetooth connectivity is not allowed.'],['login','Customer login must not be included.'],['online payments','Payment gateway is prohibited.']]){
 test('Postposed exclusion '+positive,()=>{
   const r=make('Build a website. Include '+positive+'. '+negative).review;
   assert(r.risks.some(x=>x.severity==='Critical'));
   assert.deepEqual(r.deliverables,['website']);
 });
}
test('Two excluded features',()=>assert.equal(make('Do not include online payments or cloud storage.').review.rows.filter(x=>x.state==='Excluded').length,2));
console.log(count,'workspace tests passed');
