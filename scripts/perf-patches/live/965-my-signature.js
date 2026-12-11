/* My signature: draw it or upload an image. It prints on the contracts and appraisals this person has signed. */
PL.sigLoad = () => PL.res('mySignature', async () => (await PL.get('/performance/contracts/my-signature')) || {});
PL.sigCard = () => {
  const e = PL.sigLoad(); const img = e && e.data && e.data.image;
  const now = img ? `<img src="${img}" alt="Your signature" style="max-height:60px;max-width:260px;background:#fff;border:1px solid #dce4f0;border-radius:8px;padding:6px">` : '<span class="muted">No signature set yet.</span>';
  return PL.section('My signature', 'Printed on the performance documents you sign', `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${now}${PL.btn(img ? 'Change signature' : 'Set signature', 'sig-open', 'primary', 'edit')}${img ? PL.btn('Remove', 'sig-remove', '') : ''}</div>`);
};
PL.actions['sig-open'] = () => {
  modal('My signature', 'Draw in the box with your mouse or finger, or upload a picture of your signature.', '<canvas id="plSigPad" width="600" height="200" style="width:100%;border:1px dashed #98a2b3;border-radius:10px;background:#fff;touch-action:none;cursor:crosshair"></canvas><div style="margin-top:10px"><input type="file" id="plSigFile" accept="image/png,image/jpeg"></div>', '<button type="button" class="btn" data-pl="sig-clear">Clear</button><button type="button" class="btn btn-primary" data-pl="sig-save">Save signature</button>');
  const c = document.getElementById('plSigPad'); if (!c) return; const x = c.getContext('2d'); x.lineWidth = 3; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0b1f44';
  let down = false;
  const at = (ev) => { const r = c.getBoundingClientRect(); return [(ev.clientX - r.left) * c.width / r.width, (ev.clientY - r.top) * c.height / r.height]; };
  c.onpointerdown = (ev) => { down = true; c.setPointerCapture(ev.pointerId); x.beginPath(); x.moveTo(...at(ev)); };
  c.onpointermove = (ev) => { if (!down) return; x.lineTo(...at(ev)); x.stroke(); c.dataset.used = '1'; };
  c.onpointerup = () => { down = false; };
  document.getElementById('plSigFile').onchange = (ev) => {
    const f = ev.target.files && ev.target.files[0]; if (!f) return; const i = new Image();
    i.onload = () => { const k = Math.min(c.width / i.width, c.height / i.height); x.clearRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, i.width * k, i.height * k); c.dataset.used = '1'; URL.revokeObjectURL(i.src); };
    i.src = URL.createObjectURL(f);
  };
};
PL.actions['sig-clear'] = () => { const c = document.getElementById('plSigPad'); if (c) { c.getContext('2d').clearRect(0, 0, c.width, c.height); c.dataset.used = ''; } };
PL.sigDone = async (message) => { delete PL.cache.mySignature; closeOverlays(); toast(message, ''); PL.redraw(); };
PL.actions['sig-save'] = async (el) => {
  const c = document.getElementById('plSigPad');
  if (!c || !c.dataset.used) { toast('Nothing to save', 'Draw your signature or choose an image first.'); return; }
  el.disabled = true; el.classList.add('pl-busy');
  try { await PL.put('/performance/contracts/my-signature', { image: c.toDataURL('image/png') }); await PL.sigDone('Signature saved'); }
  catch (e) { toast('Not saved', PL.msg(e)); el.disabled = false; el.classList.remove('pl-busy'); }
};
PL.actions['sig-remove'] = async (el) => {
  el.disabled = true; el.classList.add('pl-busy');
  try { await PL.del('/performance/contracts/my-signature'); await PL.sigDone('Signature removed'); }
  catch (e) { toast('Not removed', PL.msg(e)); el.disabled = false; el.classList.remove('pl-busy'); }
};
const sigOrigMy = PL.pages.myPerformance;
PL.pages.myPerformance = () => sigOrigMy().replace(/(<\/div>\s*)$/, `${PL.sigCard()}$1`);
