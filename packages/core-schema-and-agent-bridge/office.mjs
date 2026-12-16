import { unzipSync } from 'fflate';
import { SaxesParser } from 'saxes';
import { Problem } from './schema.mjs';

export const fileLimit = 12 * 1024 * 1024;
export const formats = {
  svg:'image/svg+xml', png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp',
  csv:'text/csv', docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation', pdf:'application/pdf',
};
export function fileExt(name) {
  const ext = name.toLowerCase().split('.').at(-1);
  if (!Object.hasOwn(formats, ext)) throw new Problem(415, 'Choose PNG, JPG, WebP, SVG, CSV, DOCX, XLSX, PPTX, or PDF.');
  return ext;
}
const utf8 = b => new TextDecoder().decode(b);
function xmlScan(input, handlers) {
  const parser = new SaxesParser({ xmlns:false });
  parser.on('doctype', () => { throw new Error('Document type declarations are not supported.'); });
  for (const [event, handle] of Object.entries(handlers)) parser.on(event, handle);
  parser.write(utf8(input)).close();
}
function xmlText(data, wanted, divider) {
  const result = [];
  let active = 0, temp = '';
  xmlScan(data, {
    opentag: tag => { if (wanted.includes(tag.name)) { active++; temp=''; } },
    text: value => { if (active) temp+=value; },
    closetag: tag => { if (wanted.includes(tag.name)) { active--; result.push(temp); } else if (divider.includes(tag.name)) result.push('\n'); },
  });
  return result.join('').replace(/\n{3,}/g,'\n\n').trim();
}
function csvRows(text) {
  const rows = [];
  let row=[], value='', inside=false;
  const pushCell = () => { if (row.length < 20) row.push(value); value=''; };
  const pushRow = () => { pushCell(); rows.push(row); row=[]; };
  for (let i=0; i<text.length && rows.length<90; i++) {
    const ch=text[i];
    if (ch==='"' && inside && text[i+1]==='"') { if (value.length<500) value+='"'; i++; }
    else if (ch==='"' && (inside || !value)) inside=!inside;
    else if (!inside && ch===',') pushCell();
    else if (!inside && (ch==='\n' || ch==='\r')) { pushRow(); if (ch==='\r' && text[i+1]==='\n') i++; }
    else if (value.length<500) value+=ch;
  }
  if (row.length || value) pushRow();
  return rows;
}
const colNumber = ref => [...(ref?.match(/^[A-Z]+/i)?.[0] || '')].reduce((n, ch) => n*26+ch.toUpperCase().charCodeAt(0)-64,0)-1;
function workbookRows(file, strs) {
  const rows=[];
  let row=null, capture='', value='', enabled=false, readType='', ref='';
  xmlScan(file, {
    opentag: tag => {
      if (tag.name==='row') row=[];
      if (tag.name==='c') { ref=tag.attributes.r; readType=tag.attributes.t; value=''; }
      if (tag.name==='v' || tag.name==='t') { enabled=true; capture=''; }
    },
    text: text => { if (enabled && capture.length<5000) capture+=text; },
    closetag: tag => {
      if (['v','t'].includes(tag.name)) { enabled=false; value+=capture; }
      if (tag.name==='c' && row && row.length<21) {
        const col=colNumber(ref); if (col<20) { if (col>=0) while(row.length<col) row.push(''); row.push((readType==='s' ? strs[Number(value)] ?? value : value).slice(0,500)); }
      }
      if (tag.name==='row' && row?.length && rows.length<90) rows.push(row);
    },
  });
  return rows;
}
function indexArchive(data, ext) {
  let bytes=0, count=0;
  const pattern = ext==='docx' ? /^word\/document\.xml$/ : ext==='pptx' ? /^ppt\/slides\/slide\d+\.xml$/ : /^xl\/(?:worksheets\/sheet\d+|sharedStrings)\.xml$/;
  const files = unzipSync(data, { filter(file) {
    if (!pattern.test(file.name)) return false;
    if (++count>40 || file.originalSize>3_000_000 || (bytes+=file.originalSize)>7_000_000) throw new Error('Document exceeds safe archive indexing limits.');
    return true;
  } });
  const keys = Object.keys(files).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  if (!keys.length) throw new Error('Office archive is missing its document XML.');
  if (ext==='docx') return excerpt(xmlText(files[keys[0]], ['w:t'], ['w:p']), 'Word document · extracted text');
  if (ext==='pptx') return excerpt(keys.map((file,i)=>`Slide ${i+1}\n${xmlText(files[file], ['a:t'], ['a:p'])}`).join('\n\n'), `${keys.length} slide${keys.length===1?'':'s'} · extracted text`);
  const strings=[];
  if (files['xl/sharedStrings.xml']) {
    let value='', enabled=false;
    xmlScan(files['xl/sharedStrings.xml'], {
      opentag: tag => { if (tag.name==='si') value=''; if(tag.name==='t') enabled=true; },
      text: text=>{ if(enabled) value+=text; },
      closetag: tag=>{ if(tag.name==='t') enabled=false; if(tag.name==='si') strings.push(value); },
    });
  }
  const sheets=keys.filter(k=>k.startsWith('xl/worksheets/'));
  if (!sheets.length) throw new Error('Workbook is missing worksheets.');
  return { mode:'table', rows: workbookRows(files[sheets[0]],strings), details:`Excel · first worksheet of ${sheets.length} (up to 90 rows × 20 columns)` };
}
function excerpt(text, details) {
  return { mode:'text', text:text.slice(0,36000), truncated:text.length>36000, details };
}
async function pdfParser(bytes, render=false) {
  const { PDFParse }=await import('pdf-parse');
  return new PDFParse({data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:!render,useSystemFonts:render,useWasm:false,stopAtErrors:true,maxImageSize:4_000_000,canvasMaxAreaInBytes:16_000_000});
}
export async function renderPdfPage(bytes) {
  let pdf;
  try {
    pdf=await pdfParser(bytes,true);
    const details=await pdf.getInfo({parsePageInfo:true,partial:[1]});
    const page=details.pages[0];
    if(!page || !Number.isFinite(page.width+page.height) || page.width<1 || page.height<1 || page.height/page.width>100)throw Error('Unsupported page dimensions.');
    const desiredWidth=Math.max(1,Math.floor(Math.min(900,1400*page.width/page.height)));
    const result=await pdf.getScreenshot({partial:[1],desiredWidth,imageBuffer:true,imageDataUrl:false});
    const png=result.pages[0]?.data;
    if(!png?.length || png.length>5_000_000)throw Error('Rendered page exceeds preview limits.');
    return png;
  } catch(error) { throw new Problem(422,`First page could not be rendered: ${String(error.message||error).slice(0,220)}`); }
  finally { await pdf?.destroy().catch(()=>{}); }
}
export async function inspectBytes(data, ext) {
  if (!data.length || data.length>fileLimit) throw new Problem(413, 'Files must be between 1 byte and 12 MiB.');
  try {
    if (formats[ext].startsWith('image/')) {
      const near=data.subarray(0,4800);
      const valid = ext==='svg'? /<svg(?:\s|>)/i.test(utf8(near)) : ext==='png'? Buffer.from(near.subarray(0,8)).toString('hex')==='89504e470d0a1a0a' : ext==='webp'? utf8(near.subarray(0,4))==='RIFF' && utf8(near.subarray(8,12))==='WEBP' : near[0]===0xff && near[1]===0xd8;
      if (!valid) throw new Error('Image signature does not match its extension.');
      return { mode:'image', details:`${ext.toUpperCase()} image · local visual` };
    }
    if (ext==='csv') {
      const text=utf8(data).replace(/^\uFEFF/,'');
      if (text.includes('\u0000')) throw new Error('CSV must use UTF-8 encoding.');
      return { mode:'table', rows:csvRows(text), details:'CSV · up to 90 rows × 20 columns', truncated:text.length>50000 };
    }
    if (ext==='pdf') {
      if (!utf8(data.subarray(0,1024)).includes('%PDF-')) throw new Error('Missing PDF header.');
      const pdf=await pdfParser(data);
      try {
        const result=await pdf.getText({ first:8 });
        return { ...excerpt(result.text.trim() || 'No embedded text. This PDF may be scanned; open the original locally.', `PDF · ${result.total} pages · first 8 pages indexed`), truncated:result.total>8 || result.text.length>36000 };
      } finally { await pdf.destroy(); }
    }
    return indexArchive(data,ext);
  } catch (error) {
    throw new Problem(422, `Could not index this ${ext.toUpperCase()}: ${String(error.message || error).slice(0,280)}`);
  }
}
