const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const context={module:{exports:{}}};vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
const {analyze,draft,SAMPLES}=context.module.exports;
let n=0;function test(name,fn){fn();console.log('PASS '+name);n++;}
test('vague input separates all three statuses',()=>{const a=analyze(SAMPLES.vague);assert(a.confirmed.some(x=>x.key==='scope'));assert(a.unclear.some(x=>x.key==='deadline'));assert(a.missing.some(x=>x.key==='budget'));assert(a.deliverables.includes('payment system'));assert(!a.deliverables.some(x=>x.includes('modern')));});
test('verbatim evidence for all recognized source items',()=>{for(const s of Object.values(SAMPLES)){const a=analyze(s);for(const x of [...a.confirmed,...a.unclear])assert.equal(s.slice(x.start,x.end),x.evidence);}});
test('concrete dates, budget and content responsibility',()=>{const a=analyze(SAMPLES.detailed);for(const k of ['deadline','budget','content','hosting','acceptance'])assert(a.confirmed.some(x=>x.key===k));});
test('contradictory payment requirements cannot be confirmed',()=>{const a=analyze(SAMPLES.conflict);assert(a.unclear.some(x=>x.reason.includes('conflict')));assert(!a.confirmed.some(x=>x.match.toLowerCase().includes('payment')));assert(!a.deliverables.some(x=>x.includes('payment')));});
test('tentative feature is not confirmed',()=>{const a=analyze('Build a website. Maybe include a contact form.');assert(a.unclear.some(x=>x.key==='features'));assert(!a.deliverables.includes('contact form'));});
test('negative feature is not a deliverable',()=>{const a=analyze('Build a mobile app. No payments are required.');assert(!a.deliverables.some(x=>x.includes('payment')));});
test('unknown request is not invented',()=>{const a=analyze('Something interesting for my business.');assert.equal(a.confirmed.length,0);assert(a.unclear.length>0);});
test('draft keeps source, missing labels and checklist state',()=>{const a=analyze(SAMPLES.vague);const t=draft(a,[true]);assert(t.includes(SAMPLES.vague));assert(t.includes('MISSING DECISIONS — TO BE CONFIRMED'));assert(t.includes('[x]'));});
console.log(`${n} automated rule tests passed.`);
