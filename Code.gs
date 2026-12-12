const PARCEL_HEADERS_ = [
  'ID Rekod', 'Nama Pelajar', 'Kelas', 'Tingkatan', 'Tarikh Dihantar',
  'Butiran Parcel', 'Status', 'Tarikh dan Masa Diterima', 'Direkod Pada'
];
const PARCEL_ZONE_ = 'Asia/Kuala_Lumpur';
const PARCEL_RECORDS_TAB_ = 'Rekod Parcel';

function doPost(e) {
  let request = {};
  try { request = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (_) { return parcelJson_({ok:false,error:'Permintaan JSON tidak sah.'}); }
  try {
    const token = PropertiesService.getScriptProperties().getProperty('PARCEL_SHARED_TOKEN');
    if (!token || !request.token || !parcelTokenMatch_(String(request.token),token)) return parcelJson_({ok:false,error:'Unauthorized.'});
    switch (String(request.action || '')) {
      case 'directory': return parcelJson_({ok:true,students:parcelDirectory_()});
      case 'list': return parcelJson_({ok:true,records:parcelList_()});
      case 'save': return parcelJson_(parcelSave_(request.record || {}));
      case 'status': return parcelJson_(parcelSetStatus_(request));
      case 'pdf': return parcelJson_(parcelGeneratePdf_(request));
      default: return parcelJson_({ok:false,error:'Tindakan tidak dikenali.'});
    }
  } catch (error) {
    console.error('Parcel service error: ' + error);
    return parcelJson_({ok:false,error:String(error.message || 'Ralat perkhidmatan parcel.')});
  }
}

function authorizeParcelServices() {
  const props = PropertiesService.getScriptProperties();
  const recordsId = props.getProperty('PARCEL_RECORDS_SPREADSHEET_ID');
  if (!recordsId) throw new Error('Set PARCEL_RECORDS_SPREADSHEET_ID in Script Properties first.');
  SpreadsheetApp.openById(recordsId).getSheets();
  const rosterId = props.getProperty('PARCEL_ROSTER_SPREADSHEET_ID') || recordsId;
  SpreadsheetApp.openById(rosterId).getSheets();
  parcelRecordsSheet_();
  parcelDriveFolder_();
  return 'Google Sheets and Drive access is ready.';
}

function generateParcelToken() {
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g,'');
  console.log('Generated PARCEL_SHARED_TOKEN (copy this value into Script Properties and Netlify): ' + token);
  return token;
}

function parcelRecordsSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('PARCEL_RECORDS_SPREADSHEET_ID');
  if (!id) throw new Error('PARCEL_RECORDS_SPREADSHEET_ID belum ditetapkan.');
  const spreadsheet = SpreadsheetApp.openById(id);
  let sheet = spreadsheet.getSheetByName(PARCEL_RECORDS_TAB_);
  if (!sheet) sheet = spreadsheet.insertSheet(PARCEL_RECORDS_TAB_);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1,1,1,PARCEL_HEADERS_.length).setValues([PARCEL_HEADERS_]);
    sheet.setFrozenRows(1);
    sheet.getRange(1,1,1,PARCEL_HEADERS_.length).setFontWeight('bold').setBackground('#6b2d0d').setFontColor('#fff0ce');
  } else {
    const existing = sheet.getRange(1,1,1,PARCEL_HEADERS_.length).getDisplayValues()[0].map(v=>v.trim());
    if (PARCEL_HEADERS_.some((value,index)=>existing[index] !== value)) throw new Error('Baris pertama tab Rekod Parcel tidak sepadan dengan lajur yang diperlukan.');
  }
  return sheet;
}

function parcelRosterSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PARCEL_ROSTER_SPREADSHEET_ID') || props.getProperty('PARCEL_RECORDS_SPREADSHEET_ID');
  if (!id) throw new Error('PARCEL_ROSTER_SPREADSHEET_ID belum ditetapkan.');
  return SpreadsheetApp.openById(id);
}

function parcelDirectory_() {
  const spreadsheet = parcelRosterSpreadsheet_();
  const props = PropertiesService.getScriptProperties();
  const configuredNames = (props.getProperty('PARCEL_ROSTER_SHEETS') || '').split(',').map(v=>v.trim()).filter(Boolean);
  const sheets = configuredNames.length
    ? configuredNames.map(name => {
        const sheet = spreadsheet.getSheetByName(name);
        if (!sheet) throw new Error('Tab senarai murid tidak ditemui: ' + name);
        return sheet;
      })
    : spreadsheet.getSheets().filter(s => s.getName() !== PARCEL_RECORDS_TAB_ && !/(pengawas|prefect|parcel)/i.test(s.getName()));
  const seen = {};
  const students = [];
  sheets.forEach(sheet => {
    const values = sheet.getDataRange().getDisplayValues();
    const header = parcelFindHeader_(values);
    if (!header) return;
    for (let row = header.row + 1; row < values.length; row++) {
      const name = String(values[row][header.name] || '').trim();
      const className = String(values[row][header.className] || '').trim();
      if (!name || !className || name.length > 180 || className.length > 100) continue;
      const form = parcelForm_(className,sheet.getName());
      if (!form) continue;
      const key = (name + '\u0000' + className).toLocaleLowerCase('ms-MY');
      if (seen[key]) continue;
      seen[key] = true;
      students.push({name,class:className,form});
    }
  });
  if (!students.length) throw new Error('Tiada nama murid dengan lajur Nama dan Kelas ditemui. Semak PARCEL_ROSTER_SHEETS dan tajuk lajur.');
  students.sort((a,b)=>a.form-b.form || a.name.localeCompare(b.name,'ms'));
  return students;
}

function parcelFindHeader_(values) {
  for (let r=0; r<Math.min(values.length,20); r++) {
    const normalized = values[r].map(parcelNormalize_);
    const name = normalized.findIndex(v => /^(nama|nama murid|nama pelajar|student name)$/.test(v));
    const className = normalized.findIndex(v => /^(kelas|class|kelas murid|kelas pelajar)$/.test(v));
    if (name >= 0 && className >= 0) return {row:r,name,className};
  }
  return null;
}

function parcelForm_(className,sheetName) {
  const inClass = String(className).match(/^\s*([1-5])(?:\s|[-/])/);
  if (inClass) return Number(inClass[1]);
  const tab = String(sheetName).match(/(?:^|\b)(?:tingkatan|form|t)\s*([1-5])\b/i) || String(sheetName).match(/^\s*([1-5])\b/);
  return tab ? Number(tab[1]) : 0;
}

function parcelList_() {
  const sheet = parcelRecordsSheet_();
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,PARCEL_HEADERS_.length).getValues().filter(row=>row[0]).map(row=>({
    id:String(row[0]), name:String(row[1] || ''), className:String(row[2] || ''), form:Number(row[3] || 0),
    date:parcelDate_(row[4]), details:String(row[5] || ''), received:String(row[6] || '') === 'SUDAH DIAMBIL',
    receivedAt:parcelDateTime_(row[7]), createdAt:parcelDateTime_(row[8])
  })).sort((a,b)=>b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0,5000);
}

function parcelSave_(record) {
  const name = String(record.name || '').trim();
  const className = String(record.className || '').trim();
  const form = Number(record.form);
  const date = String(record.date || '');
  const details = String(record.details || '').trim();
  if (!name || name.length > 180 || !className || className.length > 100 || ![1,2,3,4,5].includes(form) || !parcelValidDate_(date) || details.length > 240) return {ok:false,error:'Maklumat parcel tidak sah atau tidak lengkap.'};
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const id = Utilities.getUuid();
    const sheet = parcelRecordsSheet_();
    sheet.appendRow([id,parcelSafeCell_(name),parcelSafeCell_(className),form,date,parcelSafeCell_(details),'BELUM DIAMBIL','',new Date()]);
    return {ok:true,id};
  } finally { lock.releaseLock(); }
}

function parcelSetStatus_(request) {
  const id = String(request.id || '');
  if (!/^[A-Za-z0-9-]{12,80}$/.test(id) || typeof request.received !== 'boolean') return {ok:false,error:'Status parcel tidak sah.'};
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = parcelRecordsSheet_();
    if (sheet.getLastRow() < 2) return {ok:false,error:'Rekod parcel tidak ditemui.'};
    const ids = sheet.getRange(2,1,sheet.getLastRow()-1,1).getDisplayValues().flat();
    const index = ids.indexOf(id);
    if (index < 0) return {ok:false,error:'Rekod parcel tidak ditemui.'};
    const row = index + 2;
    const timestamp = request.received ? new Date() : '';
    sheet.getRange(row,7,1,2).setValues([[request.received ? 'SUDAH DIAMBIL' : 'BELUM DIAMBIL',timestamp]]);
    return {ok:true,receivedAt:timestamp ? Utilities.formatDate(timestamp,PARCEL_ZONE_,'yyyy-MM-dd HH:mm:ss') : null};
  } finally { lock.releaseLock(); }
}

function parcelDriveFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PARCEL_DRIVE_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const folder = DriveApp.createFolder('Rekod Parcel Pelajar SMSTJ');
  props.setProperty('PARCEL_DRIVE_FOLDER_ID',folder.getId());
  return folder;
}

function parcelGeneratePdf_(request) {
  const from = String(request.from || ''), to = String(request.to || '');
  if ((from || to) && (!parcelValidDate_(from) || !parcelValidDate_(to) || from > to)) return {ok:false,error:'Julat tarikh PDF tidak sah.'};
  const records = parcelList_().filter(r=>!from || (r.date >= from && r.date <= to));
  if (!records.length) return {ok:false,error:'Tiada rekod parcel untuk julat tersebut.'};
  const title = 'Rekod-Parcel-SMSTJ-' + Utilities.formatDate(new Date(),PARCEL_ZONE_,'yyyyMMdd-HHmm');
  const doc = DocumentApp.create(title + '-sementara');
  const body = doc.getBody();
  body.setPageWidth(792).setPageHeight(612).setMarginTop(28).setMarginBottom(28).setMarginLeft(28).setMarginRight(28);
  body.appendParagraph('REKOD PARCEL PELAJAR — SMSTJ').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('OPERASI PENGAWAS').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('TARIKH PARCEL DIHANTAR: ' + (from ? parcelDateDisplay_(from) + ' hingga ' + parcelDateDisplay_(to) : 'SEMUA TARIKH'));
  body.appendParagraph('Dijana: ' + Utilities.formatDate(new Date(),PARCEL_ZONE_,'dd MMM yyyy, HH:mm'));
  body.appendParagraph(records.length + ' rekod parcel');
  const rows = [['NAMA PELAJAR','KELAS','TARIKH DIHANTAR','STATUS','TARIKH/MASA DITERIMA','BUTIRAN PARCEL']];
  records.forEach(r=>rows.push([r.name,r.className,parcelDateDisplay_(r.date),r.received?'SUDAH DIAMBIL':'BELUM DIAMBIL',r.receivedAt || '—',r.details || '—']));
  const table = body.appendTable(rows);
  for (let c=0;c<table.getRow(0).getNumCells();c++) table.getCell(0,c).setBackgroundColor('#6b2d0d').editAsText().setBold(true).setForegroundColor('#ffffff').setFontSize(8);
  for (let r=1;r<table.getNumRows();r++) for (let c=0;c<table.getRow(r).getNumCells();c++) table.getCell(r,c).editAsText().setFontSize(8);
  doc.saveAndClose();
  const tempFile = DriveApp.getFileById(doc.getId());
  const pdfBlob = tempFile.getAs(MimeType.PDF).setName(title + '.pdf');
  if (pdfBlob.getBytes().length > 4300000) { tempFile.setTrashed(true); return {ok:false,error:'PDF melebihi had saiz 4.3 MB.'}; }
  const file = parcelDriveFolder_().createFile(pdfBlob);
  tempFile.setTrashed(true);
  return {ok:true,pdfBase64:Utilities.base64Encode(pdfBlob.getBytes()),fileName:file.getName(),driveUrl:file.getUrl()};
}

function parcelNormalize_(value) { return String(value || '').toLocaleLowerCase('ms-MY').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim(); }
function parcelSafeCell_(value) { const text=String(value || ''); return /^[=+\-@]/.test(text) ? "'"+text : text; }
function parcelValidDate_(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d]=value.split('-').map(Number), check=new Date(Date.UTC(y,m-1,d));
  return check.getUTCFullYear()===y && check.getUTCMonth()===m-1 && check.getUTCDate()===d;
}
function parcelDate_(value) {
  if (value instanceof Date) return Utilities.formatDate(value,PARCEL_ZONE_,'yyyy-MM-dd');
  const text=String(value || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return text;
}
function parcelDateTime_(value) {
  if (value instanceof Date) return Utilities.formatDate(value,PARCEL_ZONE_,'yyyy-MM-dd HH:mm:ss');
  return String(value || '');
}
function parcelDateDisplay_(value) {
  const parts=String(value).split('-');
  if (parts.length!==3) return String(value);
  return Utilities.formatDate(new Date(Number(parts[0]),Number(parts[1])-1,Number(parts[2]),12),PARCEL_ZONE_,'dd MMM yyyy');
}
function parcelTokenMatch_(a,b) {
  if (a.length!==b.length) return false;
  let mismatch=0;
  for (let i=0;i<a.length;i++) mismatch |= a.charCodeAt(i)^b.charCodeAt(i);
  return mismatch===0;
}
function parcelJson_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
