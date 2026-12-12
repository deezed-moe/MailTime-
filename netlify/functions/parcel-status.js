const { json, callAppsScript, readBody } = require('../lib/parcel-common');
exports.handler = async event => {
  if (event.httpMethod !== 'POST') return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try {
    const data = readBody(event, 3000);
    if (!/^[A-Za-z0-9-]{12,80}$/.test(String(data.id || '')) || typeof data.received !== 'boolean') return json(400,{ok:false,error:'Maklumat status parcel tidak sah.'});
    const result = await callAppsScript('status',{id:data.id,received:data.received});
    return json(200,{ok:true,receivedAt:result.receivedAt || null});
  } catch (error) { return json(502,{ok:false,error:error.message || 'Status parcel tidak dapat dikemas kini.'}); }
};
