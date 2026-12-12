const { json, callAppsScript, readBody, validDate } = require('../lib/parcel-common');
exports.handler = async event => {
  if (event.httpMethod !== 'POST') return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try {
    const r = readBody(event, 12000);
    const name = String(r.name || '').trim().toLocaleUpperCase('ms-MY');
    const className = String(r.className || '').trim().toLocaleUpperCase('ms-MY');
    const level = Number(r.form);
    const details = String(r.details || '').trim().toLocaleUpperCase('ms-MY');
    if (!name || name.length > 180 || !className || className.length > 100 || ![1,2,3,4,5].includes(level) || !validDate(r.date) || details.length > 240) return json(400,{ok:false,error:'Semak nama, kelas, tingkatan, tarikh dan butiran parcel.'});
    const result = await callAppsScript('save',{record:{name,className,form:level,date:r.date,details}});
    return json(200,{ok:true,id:result.id});
  } catch (error) { return json(502,{ok:false,error:error.message || 'Parcel tidak dapat direkod.'}); }
};
