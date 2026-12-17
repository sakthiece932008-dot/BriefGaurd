'use strict';
function report(s){
 const r=s.review;
 return [s.brief,'','READINESS · '+r.score+'% · '+r.engine,...r.risks.map(x=>x.label+' — '+x.severity+' · '+(x.waived||x.reason)+(x.severity==='Low'?'':' · '+x.action)),'','REQUIREMENTS AND EVIDENCE',...r.rows.map(x=>x.state+' · '+x.key+' · '+x.src+' ['+x.start+','+x.end+') '+x.value),'','UNRESOLVED',...r.questions.map(x=>x.question),'','DELIVERABLES',...r.deliverables.map(x=>(s.done.includes(x)?'[x] ':'[ ] ')+x),'','SOURCE RECORDS',...combined(s).sources.map(x=>x.id+' · '+(x.key||'Original')+'\n'+x.text)].join('\n');
}
const utf=s=>new TextEncoder().encode(s);
function zip(files){
 const chunks=[],directory=[];let offset=0;
 const pack=(...ns)=>new Uint8Array(ns.flatMap(([n,w])=>Array.from({length:w},(_,i)=>(n>>>(8*i))&255)));
 for(const [name,text] of Object.entries(files)){
   const bytes=utf(text),path=utf(name);let crc=-1;
   for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
   const meta=pack([20,2],[0,4],[0,2],[33,2],[~crc,4],[bytes.length,4],[bytes.length,4],[path.length,2],[0,2]);
   chunks.push(pack([0x04034b50,4]),meta,path,bytes);
   directory.push(pack([0x02014b50,4],[20,2]),meta,pack([0,4],[0,2],[0,4],[offset,4]),path);
   offset+=30+path.length+bytes.length;
 }
 const count=Object.keys(files).length;
 return new Blob([...chunks,...directory,pack([0x06054b50,4],[0,4],[count,2],[count,2],[directory.reduce((n,x)=>n+x.length,0),4],[offset,4],[0,2])],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function docx(text){
 return zip({
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+text.replace(/[\x00-\x08\x0b-\x1f\ufffe\uffff]/g,'').split('\n').map(x=>'<w:p><w:r><w:t xml:space="preserve">'+esc(x)+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>'
 });
}
// Image pages retain native platform text shaping and Unicode without a font download.
function pdf(text){
 const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;
 const ctx=canvas.getContext('2d'),pages=[];let y;
 function begin(){ctx.fillStyle='white';ctx.fillRect(0,0,1190,1684);ctx.fillStyle='#096f60';ctx.font='bold 29px Segoe UI';ctx.fillText('BriefGuard     /     Project review                                        '+(pages.length+1),80,80);ctx.fillStyle='#142c38';ctx.font='23px Segoe UI';y=145}
 function finish(){pages.push(Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.93).split(',')[1]),c=>c.charCodeAt(0)))}
 function line(s){if(y>1600){finish();begin()}ctx.fillText(s,80,y);y+=34}
 begin();
 for(const raw of text.split('\n')){
   let row='';
   for(const ch of raw){if(ctx.measureText(row+ch).width>1020){line(row);row=''}row+=ch}
   line(row);
 }
 finish();
 const parts=[],positions=[0];let length=0;
 function write(s){const b=typeof s==='string'?utf(s):s;parts.push(b);length+=b.length}
 function obj(s,b){positions.push(length);write((positions.length-1)+' 0 obj\n'+s);if(b){write('\nstream\n');write(b);write('\nendstream')}write('\nendobj\n')}
 write('%PDF-1.4\n');obj('<< /Type /Catalog /Pages 2 0 R >>');
 obj('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 pages.forEach((b,i)=>{
   obj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im '+(4+i*3)+' 0 R >> >> /Contents '+(5+i*3)+' 0 R >>');
   obj('<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+b.length+' >>',b);
   const cmd='q 595 0 0 842 0 0 cm /Im Do Q';obj('<< /Length '+cmd.length+' >>',cmd);
 });
 const xref=length;
 write('xref\n0 '+positions.length+'\n0000000000 65535 f \n'+positions.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+positions.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
 return new Blob(parts,{type:'application/pdf'});
}
function download(project,format){
 const text=project.name+'\n'+report(project.work);
 const blob=format==='DOCX'?docx(text):format==='PDF'?pdf(text):format==='JSON'?new Blob([JSON.stringify({schema:1,project})],{type:'application/json'}):new Blob([text],{type:'text/plain;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='BriefGuard-v'+project.versions.length+'.'+format.toLowerCase();a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
