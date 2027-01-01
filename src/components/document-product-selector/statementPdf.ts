import html2canvas from 'html2canvas-pro';

// Each rendered sheet is a self-contained JPEG XObject in an A4 landscape PDF.
// Keep binary offsets byte-based and release each page canvas before the next.
export async function pdf(sheets:HTMLElement[]){
 const parts:BlobPart[]=[],offsets:number[]=[0];
 let size=0;
 function append(value:string|Blob){
  parts.push(value);size+=typeof value==='string'?value.length:value.size;
 }
 function begin(id:number){offsets[id]=size;append(id+' 0 obj\n');}
 append('%PDF-1.4\n');
 begin(1);append('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
 begin(2);append('<< /Type /Pages /Count '+sheets.length+' /Kids ['+sheets.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj\n');
 for(const [i,sheet] of sheets.entries()){
  const canvas=await html2canvas(sheet,{scale:2,backgroundColor:'#fff',logging:false});
  const w=canvas.width,h=canvas.height;
  const image=await new Promise<Blob>((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(Error('JPEG unavailable')),'image/jpeg',0.96));
  canvas.width=canvas.height=0;
  const scale=Math.min(841.89/w,595.28/h),id=i*3+3;
  const draw='q '+w*scale+' 0 0 '+h*scale+' 0 '+Math.max(0,595.28-h*scale).toFixed(3)+' cm /Sheet Do Q\n';
  begin(id);append('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Sheet '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>\nendobj\n');
  begin(id+1);append('<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream\nendobj\n');
  begin(id+2);append('<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.size+' >>\nstream\n');
  append(image);append('\nendstream\nendobj\n');
 }
 const start=size;
 append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const offset of offsets.slice(1))append(String(offset).padStart(10,'0')+' 00000 n \n');
 append('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');
 return new Blob(parts,{type:'application/pdf'});
}
