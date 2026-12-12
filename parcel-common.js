function json(statusCode, body, headers = {}) {
  return { statusCode, headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store', ...headers }, body:JSON.stringify(body) };
}
function appScriptConfig() {
  const url = process.env.PARCEL_APPS_SCRIPT_URL;
  const token = process.env.PARCEL_SHARED_TOKEN;
  if (!url || !token) throw new Error('Tetapan Apps Script di Netlify belum lengkap.');
  return {url,token};
}
async function callAppsScript(action, payload = {}) {
  const {url,token} = appScriptConfig();
  const response = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token,...payload})});
  const text = await response.text();
  let result;
  try { result = JSON.parse(text); } catch (_) { throw new Error('Apps Script tidak memulangkan JSON. Semak URL /exec dan akses deployment.'); }
  if (!response.ok || result.ok !== true) throw new Error(result.error || 'Apps Script tidak dapat menyelesaikan permintaan.');
  return result;
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}
function readBody(event, max = 100000) {
  if (!event.body || event.body.length > max) throw new Error('Permintaan terlalu besar atau kosong.');
  return JSON.parse(event.body);
}
module.exports = {json,callAppsScript,validDate,readBody};
