const { json, callAppsScript } = require('../lib/parcel-common');
exports.handler = async event => {
  if (event.httpMethod !== 'GET') return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try {
    const result = await callAppsScript('directory');
    if (!Array.isArray(result.students)) return json(502,{ok:false,error:'Senarai nama tidak sah.'});
    return json(200,{ok:true,students:result.students});
  } catch (error) { return json(502,{ok:false,error:error.message || 'Senarai nama tidak dapat dimuatkan.'}); }
};
