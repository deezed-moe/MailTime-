const { json, callAppsScript } = require('../lib/parcel-common');
exports.handler = async event => {
  if (event.httpMethod !== 'GET') return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try {
    const result = await callAppsScript('list');
    if (!Array.isArray(result.records)) return json(502,{ok:false,error:'Rekod parcel tidak sah.'});
    return json(200,{ok:true,records:result.records});
  } catch (error) { return json(502,{ok:false,error:error.message || 'Rekod parcel tidak dapat dimuatkan.'}); }
};
