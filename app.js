(() => {
  const $ = id => document.getElementById(id);
  const form = $('parcel-form');
  const modal = $('display-overlay');
  let directory = [];
  let records = [];
  let timer;

  async function api(path, options = {}) {
    const response = await fetch(`/.netlify/functions/${path}`, {
      credentials: 'same-origin', cache: 'no-store', ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    let data;
    try { data = await response.json(); } catch (_) {
      if (response.status === 404) throw new Error('Perkhidmatan parcel tidak tersedia.');
      if (!response.ok) throw new Error('Perkhidmatan parcel tidak dapat dihubungi. Sila cuba lagi.');
      throw new Error('Pelayan memulangkan jawapan yang tidak sah.');
    }
    if (!response.ok || data?.ok !== true) throw new Error(data?.error || 'Permintaan tidak berjaya.');
    return data;
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
  }
  function dateText(value) {
    if (!value) return '—';
    return new Intl.DateTimeFormat('ms-MY', { day:'2-digit', month:'short', year:'numeric', timeZone:'Asia/Kuala_Lumpur' }).format(new Date(`${value}T12:00:00`));
  }
  function timeText(value) {
    if (!value) return '—';
    const normalized = String(value).replace(' ','T');
    const timestamp = /Z$|[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : `${normalized}+08:00`;
    return new Intl.DateTimeFormat('ms-MY', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', hour12:true, timeZone:'Asia/Kuala_Lumpur' }).format(new Date(timestamp));
  }
  function todayKualaLumpur() {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(part=>[part.type,part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }
  function showMessage(id, message, isError = false) {
    const node = $(id);
    node.textContent = message;
    node.classList.toggle('error', isError);
    node.classList.toggle('success', !isError && Boolean(message));
  }
  function renderDirectory() {
    $('student-suggestions').innerHTML = directory.map(p => `<option value="${escapeHtml(p.name)}"></option>`).join('');
    $('class-suggestions').innerHTML = [...new Set(directory.map(p => p.class))].map(c => `<option value="${escapeHtml(c)}"></option>`).join('');
  }
  function render() {
    const query = $('search-input').value.trim().toLocaleUpperCase('ms-MY');
    const level = $('form-filter').value;
    const status = $('status-filter').value;
    const filtered = records.filter(r => {
      const text = `${r.name} ${r.className} ${r.details || ''}`.toLocaleUpperCase('ms-MY');
      return (!query || text.includes(query)) && (!level || String(r.form) === level) && (status === '' || (r.received ? 'received' : 'pending') === status);
    }).sort((a,b) => String(b.date).localeCompare(String(a.date)));
    $('record-count').textContent = `${records.length} rekod`;
    $('total-count').textContent = records.length;
    $('pending-count').textContent = records.filter(r => !r.received).length;
    $('received-count').textContent = records.filter(r => r.received).length;
    $('records-body').innerHTML = filtered.length ? filtered.map(r => `<tr>
      <td class="student-cell"><strong>${escapeHtml(r.name)}</strong><small>${escapeHtml(r.details || 'Tiada butiran tambahan')}</small></td>
      <td><span class="form-pill form-${r.form}">${escapeHtml(r.className)}</span></td>
      <td>${dateText(r.date)}</td>
      <td>${r.received ? `<span class="status-badge received">SUDAH DIAMBIL</span><small class="received-time">Diterima: ${timeText(r.receivedAt)}</small>` : '<span class="status-badge pending">BELUM DIAMBIL</span>'}</td>
      <td><label class="action-label"><input type="checkbox" data-received="${escapeHtml(r.id)}" ${r.received ? 'checked' : ''}><span>PARCEL DITERIMA</span></label></td>
    </tr>`).join('') : '<tr><td colspan="5" class="empty-row">Belum ada rekod parcel yang sepadan.</td></tr>';
    updateShowcase();
  }
  function updateShowcase() {
    const pending = records.filter(r => !r.received).sort((a,b) => String(a.date).localeCompare(String(b.date)) || a.name.localeCompare(b.name));
    $('display-count').textContent = `${pending.length} parcel masih BELUM DIAMBIL`;
    const grid = $('display-cards');
    const columns = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    const cardHeight = window.innerWidth <= 480 ? 155 : window.innerWidth <= 700 ? 180 : 204;
    const available = Math.max(cardHeight, window.innerHeight - 230);
    const rows = Math.max(1, Math.floor((available + 14) / (cardHeight + 14)));
    const pageSize = columns * rows;
    const pages = Math.max(1, Math.ceil(pending.length / pageSize));
    const page = Math.min(Number(modal.dataset.page || 0), pages - 1);
    modal.dataset.page = String(page);
    grid.innerHTML = pending.slice(page * pageSize, (page + 1) * pageSize).map(r => `<article class="parcel-display-card form-${r.form}">
      <span class="slide-status">BELUM DIAMBIL</span><h3>${escapeHtml(r.name)}</h3><p class="display-class">${escapeHtml(r.className)}</p>
      ${r.details ? `<p class="display-detail">${escapeHtml(r.details)}</p>` : ''}<p class="display-date">PARCEL DIHANTAR · ${dateText(r.date)}</p>
    </article>`).join('');
    $('slide-label').textContent = pending.length ? `SLIDE ${page + 1} / ${pages}` : 'SELESAI';
    $('display-empty').hidden = pending.length > 0;
    $('previous-slide').disabled = pages < 2;
    $('next-slide').disabled = pages < 2;
    $('slide-dots').innerHTML = Array.from({length:pages}, (_, n) => `<button type="button" class="slide-dot ${n === page ? 'active' : ''}" data-page="${n}" aria-label="Slide ${n + 1}"></button>`).join('');
  }
  function switchPage(direction) {
    const pages = Number(($('slide-label').textContent.match(/\/ (\d+)/) || [])[1] || 1);
    if (pages < 2) return;
    modal.dataset.page = String((Number(modal.dataset.page || 0) + direction + pages) % pages);
    updateShowcase();
  }
  async function loadApplication() {
    showMessage('storage-note', 'Menyambung kepada Sheets dan senarai nama…');
    const [directoryResult, recordsResult] = await Promise.allSettled([api('parcel-directory'), api('parcel-records')]);
    const errors = [];
    if (directoryResult.status === 'fulfilled') {
      directory = directoryResult.value.students;
      renderDirectory();
    } else {
      errors.push(`Senarai nama: ${directoryResult.reason.message}`);
    }
    if (recordsResult.status === 'fulfilled') {
      records = recordsResult.value.records;
      render();
    } else {
      errors.push(`Rekod parcel: ${recordsResult.reason.message}`);
    }
    if (errors.length) {
      showMessage('storage-note', errors.join(' '), true);
    } else {
      showMessage('storage-note', 'Disambungkan ke Google Sheets. Cadangan nama dimuatkan.');
    }
  }
  $('parcel-date').value = todayKualaLumpur();
  $('student-suggestions').innerHTML = '';
  $('class-suggestions').innerHTML = '';
  document.addEventListener('input', event => {
    const target = event.target;
    if (target.matches('input[type="text"], textarea')) {
      const start = target.selectionStart;
      target.value = target.value.toLocaleUpperCase('ms-MY');
      target.setSelectionRange(start, start);
    }
    if (target.id === 'student-name') {
      const match = directory.find(item => item.name.toLocaleUpperCase('ms-MY') === target.value.trim().toLocaleUpperCase('ms-MY'));
      if (match) $('student-class').value = match.class;
    }
    if (target.id === 'search-input') render();
  });
  ['form-filter','status-filter'].forEach(id => $(id).addEventListener('change', render));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = $('student-name').value.trim().toLocaleUpperCase('ms-MY');
    const className = $('student-class').value.trim().toLocaleUpperCase('ms-MY');
    const match = directory.find(item => item.name.toLocaleUpperCase('ms-MY') === name && item.class.toLocaleUpperCase('ms-MY') === className);
    const level = match?.form || Number(className.match(/^([1-5])\s/)?.[1]) || 0;
    if (!name || !className || !level || !$('parcel-date').value) { showMessage('form-status','Sila pilih nama daripada cadangan dan lengkapkan semua ruangan wajib.',true); return; }
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await api('parcel-save',{method:'POST',body:JSON.stringify({name,className,form:level,date:$('parcel-date').value,details:$('parcel-details').value.trim()})});
      showMessage('form-status','Parcel berjaya direkod dalam Google Sheets.');
      form.reset(); $('parcel-date').value = todayKualaLumpur();
      try {
        records = (await api('parcel-records')).records; render();
      } catch (error) {
        showMessage('storage-note',`Rekod parcel tidak dapat dikemas kini: ${error.message}`,true);
      }
    } catch (error) { showMessage('form-status',error.message,true); }
    finally { button.disabled = false; }
  });
  $('records-body').addEventListener('change', async event => {
    const id = event.target.dataset.received;
    if (!id) return;
    event.target.disabled = true;
    try {
      await api('parcel-status',{method:'POST',body:JSON.stringify({id,received:event.target.checked})});
      records = (await api('parcel-records')).records; render();
    } catch (error) { showMessage('storage-note',error.message,true); event.target.checked = !event.target.checked; }
    finally { event.target.disabled = false; }
  });
  $('show-display').addEventListener('click', () => {
    modal.hidden = false; document.body.classList.add('display-open'); updateShowcase();
    clearInterval(timer); timer = setInterval(() => switchPage(1), 8000);
  });
  function closeShowcase() { clearInterval(timer); modal.hidden = true; document.body.classList.remove('display-open'); }
  $('close-display').addEventListener('click', closeShowcase);
  $('previous-slide').addEventListener('click', () => switchPage(-1));
  $('next-slide').addEventListener('click', () => switchPage(1));
  $('slide-dots').addEventListener('click', event => { const button = event.target.closest('[data-page]'); if (button) { modal.dataset.page = button.dataset.page; updateShowcase(); } });
  window.addEventListener('resize', () => { if (!modal.hidden) updateShowcase(); });
  $('use-date-range').addEventListener('change', event => {
    $('pdf-date-range').hidden = !event.target.checked;
    $('pdf-date-from').required = event.target.checked;
    $('pdf-date-to').required = event.target.checked;
  });
  $('export-data').addEventListener('click', async () => {
    const limited = $('use-date-range').checked;
    const from = $('pdf-date-from').value;
    const to = $('pdf-date-to').value;
    if (limited && (!from || !to || from > to)) { showMessage('storage-note','Pilih julat tarikh yang sah untuk PDF.',true); return; }
    const button = $('export-data'); button.disabled = true; button.textContent = 'MENJANA PDF…';
    try {
      const result = await api('parcel-pdf',{method:'POST',body:JSON.stringify({from:limited?from:'',to:limited?to:''})});
      const binary = atob(result.pdfBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      const link = document.createElement('a'); link.href=url; link.download=result.fileName; link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      showMessage('storage-note',`PDF disimpan ke Drive dan dimuat turun: ${result.fileName}`);
    } catch (error) { showMessage('storage-note',error.message,true); }
    finally { button.disabled=false; button.innerHTML='MUAT TURUN PDF REKOD ↓'; }
  });
  loadApplication();
})();
