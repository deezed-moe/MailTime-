const { json, callAppsScript, readBody, validDate } = require('../lib/parcel-common');
exports.handler = async event => {
  if (event.httpMethod !== 'POST') return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try {
    const data = readBody(event, 3000);
    const from = String(data.from || ''), to = String(data.to || '');
    if ((from || to) && (!validDate(from) || !validDate(to) || from > to)) return json(400,{ok:false,error:'Julat tarikh PDF tidak sah.'});
    const result = await callAppsScript('pdf',{from,to});
    if (typeof result.pdfBase64 !== 'string' || !result.pdfBase64.startsWith('JVBERi0') || result.pdfBase64.length > 5_800_000) return json(502,{ok:false,error:'Apps Script tidak menghasilkan PDF yang sah.'});
    return json(200,{ok:true,pdfBase64:result.pdfBase64,fileName:String(result.fileName || 'Rekod-Parcel-SMSTJ.pdf'),driveUrl:String(result.driveUrl || '')});
  } catch (error) { return json(502,{ok:false,error:error.message || 'PDF tidak dapat dijana atau disimpan ke Drive.'}); }
};
