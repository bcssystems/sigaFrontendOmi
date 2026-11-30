let lote = [];
let detalles = [];
let personas = [];
let nominas = [];
let deducciones = [];
let fijas = [];
let comisiones = [];
let editDedId = null;
let editFijaId = null;
let editComId = null;

export function init() {
  setFechas();
  bindEvents();
  moverAccionesRevision();
  cargarPersonas();
  cargarDeducciones();
  cargarFijas();
  cargarComisiones();
  cargarNominas();
}

function moverAccionesRevision() {
  const revision = document.getElementById('nominaRevision');
  const confirm = document.getElementById('btnConfirmarNomina');
  const generate = document.getElementById('btnGenerarNomina');
  if (!revision || !confirm || !generate || revision.querySelector('.nomina-revision-actions')) return;
  const footer = document.createElement('div');
  footer.className = 'nomina-revision-actions d-flex justify-content-end gap-2 border-top pt-3 mt-3';
  footer.append(confirm, generate);
  revision.appendChild(footer);
}

function bindEvents() {
  document.querySelectorAll('.nomina-tab').forEach(button => button.addEventListener('click', () => activarTab(button.dataset.tab)));
  document.getElementById('btnPrepararNomina')?.addEventListener('click', prepararLote);
  document.getElementById('btnConfirmarNomina')?.addEventListener('click', confirmarRevision);
  document.getElementById('btnGenerarNomina')?.addEventListener('click', generarLote);
  document.getElementById('btnDeduccionesManuales')?.addEventListener('click', () => mostrarDeducciones('manuales'));
  document.getElementById('btnDeduccionesFijas')?.addEventListener('click', () => mostrarDeducciones('fijas'));
  document.getElementById('btnNuevaDeduccion')?.addEventListener('click', () => { limpiarDeduccion(); bootstrap.Modal.getOrCreateInstance(document.getElementById('deduccionManualModal')).show(); });
  document.getElementById('btnAgregarDeduccionFila')?.addEventListener('click', () => agregarFilaDeduccion());
  document.getElementById('btnGuardarDeduccion')?.addEventListener('click', crearDeduccion);
  document.getElementById('btnNuevaDeduccionFija')?.addEventListener('click', () => { limpiarFija(); bootstrap.Modal.getOrCreateInstance(document.getElementById('deduccionFijaModal')).show(); });
  document.getElementById('btnGuardarDeduccionFija')?.addEventListener('click', crearFija);
  document.getElementById('btnCrearComision')?.addEventListener('click', () => { limpiarComision(); bootstrap.Modal.getOrCreateInstance(document.getElementById('comisionModal')).show(); });
  document.getElementById('btnAgregarComisionFila')?.addEventListener('click', () => agregarFilaComision());
  document.getElementById('btnGuardarComision')?.addEventListener('click', crearComision);
  ['dedFiltroTexto','dedFiltroEstado','dedFiltroPersona','dedFiltroDesde','dedFiltroHasta'].forEach(id => document.getElementById(id)?.addEventListener('input', renderDeducciones));
  ['comFiltroTexto','comFiltroEstado','comFiltroPersona','comFiltroDesde','comFiltroHasta'].forEach(id => document.getElementById(id)?.addEventListener('input', renderComisiones));
  ['nomFiltroTexto','nominaEstado','nomFiltroPersona','nomFiltroDesde','nomFiltroHasta'].forEach(id => document.getElementById(id)?.addEventListener('input', renderNominas));
  document.getElementById('dedBody')?.addEventListener('click', gestionarDeduccion);
  document.getElementById('deduccionFilas')?.addEventListener('click', quitarFilaDeduccion);
  document.getElementById('fijaBody')?.addEventListener('click', gestionarFija);
  document.getElementById('comBody')?.addEventListener('click', gestionarComision);
  document.getElementById('comisionFilas')?.addEventListener('click', quitarFilaComision);
  document.getElementById('nominaBody')?.addEventListener('click', gestionarNomina);
}

function setFechas() {
  const today = new Date();
  const day = today.getDay();
  const daysUntilFriday = (5 - day + 7) % 7;
  const payment = new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysUntilFriday);
  const end = new Date(payment.getFullYear(), payment.getMonth(), payment.getDate() - 1);
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
  document.getElementById('nominaInicio').value = dateValue(start);
  document.getElementById('nominaFin').value = dateValue(end);
  document.getElementById('nominaPago').value = dateValue(payment);
  document.getElementById('fijaInicio').value = dateValue(today);
}
function dateValue(value) { return value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0'); }
function activarTab(tab) { document.querySelectorAll('.nomina-tab').forEach(x => x.classList.toggle('active', x.dataset.tab === tab)); document.querySelectorAll('.nomina-panel').forEach(x => x.classList.add('d-none')); document.getElementById('nominaTab' + tab.charAt(0).toUpperCase() + tab.slice(1))?.classList.remove('d-none'); }
function mostrarDeducciones(tipo) { const manual = tipo === 'manuales'; document.getElementById('deduccionesManualesPanel').classList.toggle('d-none', !manual); document.getElementById('deduccionesFijasPanel').classList.toggle('d-none', manual); document.getElementById('btnDeduccionesManuales').className = manual ? 'btn btn-primary' : 'btn btn-outline-primary'; document.getElementById('btnDeduccionesFijas').className = manual ? 'btn btn-outline-primary' : 'btn btn-primary'; }

async function cargarPersonas() {
  try { const response = await API.get('/personas?activa=true&size=500'); personas = Array.isArray(response) ? response : (response.content || []); const options = personas.map(p => '<option value="' + p.idPersona + '">' + Utils.esc((p.nombre || '') + ' ' + (p.apellido || '')) + '</option>').join(''); ['dedPersona', 'comPersona'].forEach(id => { const select = document.getElementById(id); if (select) select.innerHTML = options; }); const checks = document.getElementById('fijaPersonasChecks'); if (checks) checks.innerHTML = personas.map(p => '<label class="d-block form-check"><input class="form-check-input fija-persona-check me-2" type="checkbox" value="' + p.idPersona + '"> ' + Utils.esc((p.nombre || '') + ' ' + (p.apellido || '')) + '</label>').join(''); ['dedFiltroPersona','comFiltroPersona','nomFiltroPersona'].forEach(id => { const select = document.getElementById(id); if (select) select.innerHTML = '<option value="">Todos los empleados</option>' + options; }); } catch (error) { Utils.showToast('No se pudieron cargar los empleados: ' + error.message, 'error'); }
}

async function prepararLote() {
  const inicio = document.getElementById('nominaInicio').value, fin = document.getElementById('nominaFin').value, pago = document.getElementById('nominaPago').value;
  if (!inicio || !fin || inicio > fin) return Utils.showToast('Indica un periodo válido', 'warning');
  const button = document.getElementById('btnPrepararNomina'); button.disabled = true;
  try { const response = await API.post('/nomina/preparar-lote', { fechaInicio: inicio, fechaFin: fin, fechaPago: pago }); lote = response.nominas || []; detalles = await Promise.all(lote.map(async n => ({ n, d: await API.get('/nomina/desglose/' + n.personaId + '?inicio=' + encodeURIComponent(inicio) + '&fin=' + encodeURIComponent(fin)) }))); renderRevision(); document.getElementById('nominaRevision').classList.remove('d-none'); Utils.showToast('Lote preparado para revisión', 'success'); } catch (error) { Utils.showToast(error.message, 'error'); } finally { button.disabled = false; }
}

function renderRevision() {
  const body = document.getElementById('nominaRevisionBody');
  body.innerHTML = detalles.map(({ n, d }) => { const commissions = (d.comisiones || []).map(x => '<label class="d-block small"><input class="lote-concepto me-1" data-nomina="' + n.id + '" data-type="c" value="' + x.id + '" data-amount="' + x.monto + '" type="checkbox" checked> ' + Utils.esc(x.concepto || 'Comisión') + ' ' + Utils.formatCurrency(x.monto) + '</label>').join('') || '<span class="text-muted small">Sin comisiones</span>'; const deductions = (d.deducciones || []).map(x => '<label class="d-block small"><input class="lote-concepto me-1" data-nomina="' + n.id + '" data-type="d" value="' + x.id + '" data-amount="' + x.monto + '" type="checkbox" checked> ' + Utils.esc(x.concepto || 'Deducción') + ' ' + Utils.formatCurrency(x.monto) + '</label>').join('') || '<span class="text-muted small">Sin deducciones</span>'; return '<tr><td>' + Utils.esc(n.personaNombre || '-') + '</td><td>' + commissions + '</td><td>' + deductions + '</td><td class="neto-revision" data-base="' + n.sueldoBase + '">' + Utils.formatCurrency(n.sueldo) + '</td><td>' + n.estado + '</td></tr>'; }).join('');
  body.querySelectorAll('.lote-concepto').forEach(input => input.addEventListener('change', actualizarTotales)); actualizarTotales();
}
function actualizarTotales() { let base = 0, commissions = 0, deductions = 0; lote.forEach(n => base += Number(n.sueldoBase || 0)); document.querySelectorAll('.lote-concepto:checked').forEach(x => x.dataset.type === 'c' ? commissions += Number(x.dataset.amount) : deductions += Number(x.dataset.amount)); document.getElementById('revisionBase').textContent = Utils.formatCurrency(base); document.getElementById('revisionComisiones').textContent = Utils.formatCurrency(commissions); document.getElementById('revisionDeducciones').textContent = Utils.formatCurrency(deductions); document.getElementById('revisionNeto').textContent = Utils.formatCurrency(base + commissions - deductions); document.querySelectorAll('.neto-revision').forEach(cell => { let c = 0, d = 0; cell.closest('tr').querySelectorAll('.lote-concepto:checked').forEach(x => x.dataset.type === 'c' ? c += Number(x.dataset.amount) : d += Number(x.dataset.amount)); cell.textContent = Utils.formatCurrency(Number(cell.dataset.base) + c - d); }); }
async function confirmarRevision() { try { for (const n of lote) { const selected = [...document.querySelectorAll('.lote-concepto[data-nomina="' + n.id + '"]:checked')]; await API.post('/nomina/' + n.id + '/revisar', { comisionIds: selected.filter(x => x.dataset.type === 'c').map(x => Number(x.value)), deduccionIds: selected.filter(x => x.dataset.type === 'd').map(x => Number(x.value)) }); n.estado = 'REVISADA'; } Utils.showToast('Revisión aplicada correctamente', 'success'); renderRevision(); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function abrirPdf(ids, imprimir = false) { const popup = window.open('', '_blank'); try { const blob = await API.downloadPost('/nomina/lote/pdf', ids); const url = URL.createObjectURL(blob); if (popup) { popup.location.href = url; if (imprimir) setTimeout(() => { try { popup.focus(); popup.print(); } catch (_) {} }, 1500); } else { const a = document.createElement('a'); a.href = url; a.download = 'nomina-lote.pdf'; a.click(); } setTimeout(() => URL.revokeObjectURL(url), 60000); } catch (error) { if (popup) popup.close(); throw error; } }
async function generarLote() { const ids = lote.filter(n => n.estado === 'REVISADA').map(n => n.id); if (!ids.length) return Utils.showToast('Aplica la revisión antes de generar', 'warning'); try { await API.post('/nomina/generar-lote', ids); await abrirPdf(ids, true); Utils.showToast('Nóminas generadas y PDF abierto para imprimir', 'success'); cargarNominas(); } catch (error) { Utils.showToast(error.message, 'error'); } }

async function cargarDeducciones() { try { deducciones = await API.get('/deduccion') || []; renderDeducciones(); } catch (error) { Utils.showToast(error.message, 'error'); } }
function renderDeducciones() { const text = (document.getElementById('dedFiltroTexto')?.value || '').toLowerCase(), estado = document.getElementById('dedFiltroEstado')?.value || '', persona = document.getElementById('dedFiltroPersona')?.value || '', desde = document.getElementById('dedFiltroDesde')?.value || '', hasta = document.getElementById('dedFiltroHasta')?.value || ''; const rows = deducciones.filter(d => (!text || ((d.personaNombre || '') + ' ' + (d.concepto || '')).toLowerCase().includes(text)) && (!estado || d.estado === estado) && (!persona || String(d.personaId) === persona) && (!desde || d.fecha >= desde) && (!hasta || d.fecha <= hasta)); document.getElementById('dedBody').innerHTML = rows.length ? rows.map(d => '<tr><td>' + d.id + '</td><td>' + Utils.esc(d.personaNombre || '-') + '</td><td>' + Utils.esc(d.concepto || '-') + '</td><td>' + Utils.formatCurrency(d.monto) + '</td><td>' + (d.fecha || '-') + '</td><td>' + (d.origen || '-') + '</td><td>' + (d.estado || '-') + '</td><td><button class="btn-kebab-toggle ded-action" data-id="' + d.id + '"><i class="fas fa-ellipsis-v"></i></button></td></tr>').join('') : '<tr><td colspan="8" class="text-center text-muted">No hay deducciones que coincidan con los filtros</td></tr>'; }
function limpiarDeduccion() { editDedId = null; document.getElementById('dedPersona').selectedIndex = 0; renderDeduccionFilas([{}]); document.getElementById('btnAgregarDeduccionFila').classList.remove('d-none'); }
function crearFilaDeduccion(data = {}) {
  const row = document.createElement('div');
  row.className = 'row g-2 align-items-end deduccion-row mb-2';
  row.innerHTML = '<div class="col-md-5"><label class="form-label small">Concepto</label><input class="form-control ded-concepto"></div><div class="col-md-3"><label class="form-label small">Monto</label><input class="form-control ded-monto" type="number" min="0.01" step="0.01"></div><div class="col-md-3"><label class="form-label small">Fecha</label><input class="form-control ded-fecha" type="date"></div><div class="col-md-1"><button type="button" class="btn btn-outline-danger w-100 ded-quitar" title="Quitar deducción"><i class="fas fa-trash"></i></button></div>';
  row.querySelector('.ded-concepto').value = data.concepto || '';
  row.querySelector('.ded-monto').value = data.monto || '';
  row.querySelector('.ded-fecha').value = data.fecha || dateValue(new Date());
  return row;
}
function renderDeduccionFilas(rows) { const container = document.getElementById('deduccionFilas'); if (!container) return; container.replaceChildren(...rows.map(crearFilaDeduccion)); actualizarBotonesDeduccion(); }
function agregarFilaDeduccion() { document.getElementById('deduccionFilas')?.appendChild(crearFilaDeduccion()); actualizarBotonesDeduccion(); }
function actualizarBotonesDeduccion() { const buttons = document.querySelectorAll('#deduccionFilas .ded-quitar'); buttons.forEach(button => { button.disabled = buttons.length === 1; }); }
function quitarFilaDeduccion(event) { const button = event.target.closest('.ded-quitar'); if (!button || button.disabled) return; button.closest('.deduccion-row')?.remove(); actualizarBotonesDeduccion(); }
async function crearDeduccion() {
  const personaId = Number(document.getElementById('dedPersona').value);
  const rows = [...document.querySelectorAll('#deduccionFilas .deduccion-row')].map(row => ({ concepto: row.querySelector('.ded-concepto').value.trim(), monto: Number(row.querySelector('.ded-monto').value), fecha: row.querySelector('.ded-fecha').value }));
  if (!personaId || rows.some(row => !row.concepto || row.monto <= 0 || !row.fecha)) return Utils.showToast('Completa empleado, concepto, monto y fecha en todas las filas', 'warning');
  const button = document.getElementById('btnGuardarDeduccion'); button.disabled = true;
  try {
    if (editDedId) await API.put('/deduccion/' + editDedId, { personaId, ...rows[0] });
    else for (const row of rows) await API.post('/deduccion', { personaId, ...row });
    editDedId = null; bootstrap.Modal.getInstance(document.getElementById('deduccionManualModal'))?.hide(); Utils.showToast(rows.length === 1 ? 'Deducción guardada' : rows.length + ' deducciones guardadas', 'success'); cargarDeducciones();
  } catch (error) { Utils.showToast(error.message, 'error'); } finally { button.disabled = false; }
}
async function gestionarDeduccion(event) { const button = event.target.closest('.ded-action'); if (!button) return; const d = deducciones.find(x => String(x.id) === button.dataset.id); if (!d) return; const actions = []; if (d.estado === 'PENDIENTE') { actions.push({ icon: 'fa-check', text: 'Aprobar', onClick: () => cambiarDeduccion(d.id, 'aprobar') }); actions.push({ icon: 'fa-edit', text: 'Editar', onClick: () => editarDeduccion(d) }); } if (d.estado !== 'APLICADA' && !d.nominaId) { actions.push({ icon: 'fa-ban', text: 'Cancelar', danger: true, onClick: () => cambiarDeduccion(d.id, 'cancelar') }); actions.push({ icon: 'fa-trash', text: 'Eliminar', danger: true, onClick: () => eliminarDeduccion(d.id) }); } Utils.abrirMenuKebab(button, actions); }
async function cambiarDeduccion(id, action) { try { await API.post('/deduccion/' + id + '/' + action, {}); cargarDeducciones(); } catch (error) { Utils.showToast(error.message, 'error'); } }
function editarDeduccion(d) { editDedId = d.id; document.getElementById('dedPersona').value = d.personaId; renderDeduccionFilas([d]); document.getElementById('btnAgregarDeduccionFila').classList.add('d-none'); bootstrap.Modal.getOrCreateInstance(document.getElementById('deduccionManualModal')).show(); }
async function eliminarDeduccion(id) { if (!await Utils.confirmAction('¿Eliminar esta deducción?', 'Confirmar', 'Eliminar')) return; try { await API.del('/deduccion/' + id); cargarDeducciones(); } catch (error) { Utils.showToast(error.message, 'error'); } }

async function cargarFijas() { try { fijas = await API.get('/deduccion-fija') || []; const body = document.getElementById('fijaBody'); const header = body?.closest('table')?.tHead?.rows[0]; if (header && header.cells.length < 7) header.insertAdjacentHTML('beforeend', '<th class="fija-actions-header" style="width:70px"></th>'); body.innerHTML = fijas.length ? fijas.map(d => '<tr><td>' + d.idDeduccionFija + '</td><td>' + Utils.esc(d.concepto) + '</td><td>' + Utils.formatCurrency(d.monto) + '</td><td>' + (d.personas?.length || 0) + '</td><td>' + (d.fechaInicio || 'Sin inicio') + (d.fechaFin ? ' - ' + d.fechaFin : ' - Sin fin') + '</td><td>' + (d.activo ? 'Activa' : 'Inactiva') + '</td><td class="fija-actions-cell"><button class="btn-kebab-toggle fija-action" data-id="' + d.idDeduccionFija + '"><i class="fas fa-ellipsis-v"></i></button></td></tr>').join('') : '<tr><td colspan="7" class="text-center text-muted">No hay deducciones fijas</td></tr>'; } catch (error) { Utils.showToast(error.message, 'error'); } }
function limpiarFija() { document.getElementById('fijaConcepto').value = ''; document.getElementById('fijaMonto').value = ''; document.getElementById('fijaInicio').value = ''; document.getElementById('fijaFin').value = ''; document.querySelectorAll('.fija-persona-check').forEach(option => option.checked = false); }
async function crearFija() { const concepto = document.getElementById('fijaConcepto').value.trim(), monto = Number(document.getElementById('fijaMonto').value), fechaInicio = document.getElementById('fijaInicio').value || null, fechaFin = document.getElementById('fijaFin').value || null, personaIds = [...document.querySelectorAll('.fija-persona-check:checked')].map(x => Number(x.value)); if (!concepto || monto <= 0 || !personaIds.length) return Utils.showToast('Completa concepto, monto y selecciona uno o más empleados', 'warning'); if (fechaInicio && fechaFin && fechaFin < fechaInicio) return Utils.showToast('La fecha final no puede ser anterior al inicio', 'warning'); try { const body = { concepto, monto, activo: true, fechaInicio, fechaFin, personaIds }; if (editFijaId) await API.put('/deduccion-fija/' + editFijaId, body); else await API.post('/deduccion-fija', body); editFijaId = null; bootstrap.Modal.getInstance(document.getElementById('deduccionFijaModal'))?.hide(); Utils.showToast('Deducción fija guardada', 'success'); limpiarFija(); cargarFijas(); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function gestionarFija(event) { const b = event.target.closest('.fija-action'); if (!b) return; const d = fijas.find(x => String(x.idDeduccionFija) === b.dataset.id); if (!d) return; Utils.abrirMenuKebab(b, [{ icon: 'fa-edit', text: 'Editar', onClick: () => editarFija(d) }, { icon: 'fa-trash', text: 'Eliminar', danger: true, onClick: async () => { if (await Utils.confirmAction('¿Eliminar esta deducción fija?', 'Confirmar', 'Eliminar')) { await API.del('/deduccion-fija/' + d.idDeduccionFija); cargarFijas(); } } }]); }
function editarFija(d) { editFijaId = d.idDeduccionFija; document.getElementById('fijaConcepto').value = d.concepto || ''; document.getElementById('fijaMonto').value = d.monto || ''; document.getElementById('fijaInicio').value = d.fechaInicio || ''; document.getElementById('fijaFin').value = d.fechaFin || ''; document.querySelectorAll('.fija-persona-check').forEach(x => x.checked = (d.personas || []).some(p => String(p.idPersona) === x.value)); bootstrap.Modal.getOrCreateInstance(document.getElementById('deduccionFijaModal')).show(); }

async function cargarComisiones() { try { comisiones = await API.get('/comision') || []; renderComisiones(); } catch (error) { Utils.showToast(error.message, 'error'); } }
function renderComisiones() { const text = (document.getElementById('comFiltroTexto')?.value || '').toLowerCase(), estado = document.getElementById('comFiltroEstado')?.value || '', persona = document.getElementById('comFiltroPersona')?.value || '', desde = document.getElementById('comFiltroDesde')?.value || '', hasta = document.getElementById('comFiltroHasta')?.value || ''; const rows = comisiones.filter(c => (!text || ((c.personaNombre || '') + ' ' + (c.concepto || '')).toLowerCase().includes(text)) && (!estado || c.estado === estado) && (!persona || String(c.personaId) === persona) && (!desde || c.fecha >= desde) && (!hasta || c.fecha <= hasta)); document.getElementById('comBody').innerHTML = rows.length ? rows.map(c => '<tr><td>' + c.id + '</td><td>' + Utils.esc(c.personaNombre || '-') + '</td><td>' + Utils.esc(c.concepto || '-') + '</td><td>' + tipoComisionLabel(c.tipo) + '</td><td>' + Utils.formatCurrency(c.monto) + '</td><td>' + (c.fecha || '-') + '</td><td>' + (c.estado || '-') + '</td><td class="comision-actions-cell"><button class="btn-kebab-toggle com-action" data-id="' + c.id + '"><i class="fas fa-ellipsis-v"></i></button></td></tr>').join('') : '<tr><td colspan="8" class="text-center text-muted">No hay comisiones que coincidan con los filtros</td></tr>'; }
function tipoComisionLabel(tipo) { return ({ VENTA: 'Venta', BONO: 'Bono', COBRANZA: 'Cobranza', MANUAL: 'Manual' })[tipo] || 'Manual'; }
function limpiarComision() { editComId = null; document.getElementById('comPersona').selectedIndex = 0; renderComisionFilas([{}]); document.getElementById('btnAgregarComisionFila').classList.remove('d-none'); }
function crearFilaComision(data = {}) {
  const row = document.createElement('div');
  row.className = 'row g-2 align-items-end comision-row mb-2';
  row.innerHTML = '<div class="col-md-3"><label class="form-label small">Tipo</label><select class="form-select com-tipo"><option value="MANUAL">Manual</option><option value="VENTA">Venta</option><option value="COBRANZA">Cobranza</option><option value="BONO">Bono</option></select></div><div class="col-md-5"><label class="form-label small">Concepto</label><input class="form-control com-concepto"></div><div class="col-md-3"><label class="form-label small">Monto</label><input class="form-control com-monto" type="number" min="0.01" step="0.01"></div><div class="col-md-1"><button type="button" class="btn btn-outline-danger w-100 com-quitar" title="Quitar comisión"><i class="fas fa-trash"></i></button></div>';
  row.querySelector('.com-tipo').value = ['MANUAL', 'VENTA', 'COBRANZA', 'BONO'].includes(data.tipo) ? data.tipo : 'MANUAL';
  row.querySelector('.com-concepto').value = data.concepto || '';
  row.querySelector('.com-monto').value = data.monto || '';
  return row;
}
function renderComisionFilas(rows) { const container = document.getElementById('comisionFilas'); if (!container) return; container.replaceChildren(...rows.map(crearFilaComision)); actualizarBotonesComision(); }
function agregarFilaComision() { document.getElementById('comisionFilas')?.appendChild(crearFilaComision()); actualizarBotonesComision(); }
function actualizarBotonesComision() { const buttons = document.querySelectorAll('#comisionFilas .com-quitar'); buttons.forEach(button => { button.disabled = buttons.length === 1; }); }
function quitarFilaComision(event) { const button = event.target.closest('.com-quitar'); if (!button || button.disabled) return; button.closest('.comision-row')?.remove(); actualizarBotonesComision(); }
async function crearComision() {
  const personaId = Number(document.getElementById('comPersona').value);
  const rows = [...document.querySelectorAll('#comisionFilas .comision-row')].map(row => ({ tipo: row.querySelector('.com-tipo').value, concepto: row.querySelector('.com-concepto').value.trim(), monto: Number(row.querySelector('.com-monto').value) }));
  if (!personaId || rows.some(row => !row.concepto || row.monto <= 0)) return Utils.showToast('Completa empleado, tipo, concepto y monto en todas las filas', 'warning');
  const button = document.getElementById('btnGuardarComision'); button.disabled = true;
  try {
    if (editComId) { const row = rows[0]; await API.put('/comision/' + editComId, { personaId, ...row, montoBase: row.monto, porcentaje: 0, fecha: dateValue(new Date()) }); }
    else for (const row of rows) await API.post('/comision', { personaId, ...row, montoBase: row.monto, porcentaje: 0, fecha: dateValue(new Date()) });
    editComId = null; bootstrap.Modal.getInstance(document.getElementById('comisionModal'))?.hide(); Utils.showToast(rows.length === 1 ? 'Comisión guardada' : rows.length + ' comisiones guardadas', 'success'); cargarComisiones();
  } catch (error) { Utils.showToast(error.message, 'error'); } finally { button.disabled = false; }
}
async function gestionarComision(event) { const b = event.target.closest('.com-action'); if (!b) return; const c = comisiones.find(x => String(x.id) === b.dataset.id); if (!c) return; const actions = []; if (c.estado === 'PENDIENTE') actions.push({ icon: 'fa-edit', text: 'Editar', onClick: () => editarComision(c) }); if (c.estado === 'PENDIENTE' && !c.nominaId) actions.push({ icon: 'fa-trash', text: 'Eliminar', danger: true, onClick: async () => { if (await Utils.confirmAction('¿Eliminar esta comisión?', 'Confirmar', 'Eliminar')) { await API.del('/comision/' + c.id); cargarComisiones(); } } }); Utils.abrirMenuKebab(b, actions); }
function editarComision(c) { editComId = c.id; document.getElementById('comPersona').value = c.personaId; renderComisionFilas([c]); document.getElementById('btnAgregarComisionFila').classList.add('d-none'); bootstrap.Modal.getOrCreateInstance(document.getElementById('comisionModal')).show(); }

async function cargarNominas() { try { nominas = await API.get('/nomina') || []; renderNominas(); } catch (error) { Utils.showToast(error.message, 'error'); } }
function renderNominas() { const text = (document.getElementById('nomFiltroTexto')?.value || '').toLowerCase(), estado = document.getElementById('nominaEstado')?.value || '', persona = document.getElementById('nomFiltroPersona')?.value || '', desde = document.getElementById('nomFiltroDesde')?.value || '', hasta = document.getElementById('nomFiltroHasta')?.value || ''; const rows = nominas.filter(n => (!text || (n.personaNombre || '').toLowerCase().includes(text)) && (!estado || n.estado === estado) && (!persona || String(n.personaId) === persona) && (!desde || n.fechaNomina >= desde) && (!hasta || n.fechaNomina <= hasta)); const groups = [...rows.reduce((map, n) => { const key = n.loteId || (n.fechaInicio + '|' + n.fechaFin); if (!map.has(key)) map.set(key, []); map.get(key).push(n); return map; }, new Map()).values()]; document.getElementById('nominaBody').innerHTML = groups.length ? groups.map(g => { const first = g[0], estadoLote = g.every(n => n.estado === 'GENERADA') ? 'GENERADA' : g.every(n => n.estado === 'CANCELADA') ? 'CANCELADA' : g.some(n => n.estado === 'REVISADA') ? 'REVISADA' : 'PENDIENTE_REVISION'; return '<tr><td><strong>Lote #' + (first.loteId || '-') + '</strong><br><small>' + g.length + ' empleados</small></td><td>' + first.fechaInicio + ' - ' + first.fechaFin + '</td><td>' + Utils.formatCurrency(g.reduce((a,n)=>a+Number(n.totalComisiones||0),0)) + '</td><td>' + Utils.formatCurrency(g.reduce((a,n)=>a+Number(n.totalDeducciones||0),0)) + '</td><td><strong>' + Utils.formatCurrency(g.reduce((a,n)=>a+Number(n.sueldo||0),0)) + '</strong></td><td>' + estadoLote + '</td><td><button class="btn-kebab-toggle nomina-lote-action" data-key="' + (first.loteId || first.fechaInicio + '|' + first.fechaFin) + '"><i class="fas fa-ellipsis-v"></i></button></td></tr>'; }).join('') : '<tr><td colspan="7" class="text-center text-muted">No hay nóminas que coincidan con los filtros</td></tr>'; }
function gestionarNomina(event) { const button = event.target.closest('.nomina-lote-action'); if (!button) return; const group = nominas.filter(n => String(n.loteId || (n.fechaInicio + '|' + n.fechaFin)) === button.dataset.key); if (!group.length) return; const actions = [{ icon: 'fa-eye', text: 'Ver nóminas del lote', onClick: () => verLote(group) }, { icon: 'fa-file-pdf', text: 'Abrir PDF del lote', onClick: () => abrirPdf(group.map(n => n.id)) }]; if (group.some(n => n.estado !== 'CANCELADA')) actions.push({ icon: 'fa-ban', text: 'Cancelar lote', danger: true, onClick: () => cancelarLote(group) }); Utils.abrirMenuKebab(button, actions); }
async function verLote(group) { const parts = await Promise.all(group.map(async n => { const d = await API.get('/nomina/' + n.id + '/desglose'); return '<div class="border rounded p-2 mb-2 d-flex justify-content-between align-items-start gap-2"><div class="flex-grow-1"><strong>' + Utils.esc(d.personaNombre || '-') + '</strong><div>Sueldo semanal: ' + Utils.formatCurrency(d.sueldoBase) + ' | Comisiones: ' + Utils.formatCurrency(d.totalComisiones) + ' | Deducciones: ' + Utils.formatCurrency(d.totalDeducciones) + '</div><div class="small mt-1"><b>Comisiones:</b> ' + ((d.comisiones || []).map(x => Utils.esc(x.concepto) + ' ' + Utils.formatCurrency(x.monto)).join(', ') || 'Ninguna') + '</div><div class="small"><b>Deducciones:</b> ' + ((d.deducciones || []).map(x => Utils.esc(x.concepto) + ' ' + Utils.formatCurrency(x.monto)).join(', ') || 'Ninguna') + '</div></div><button type="button" class="btn-kebab-toggle nomina-detail-action" data-id="' + n.id + '" title="Acciones de la nómina"><i class="fas fa-ellipsis-v"></i></button></div>'; })); Utils.showDialog('Desglose del lote', parts.join('')); document.querySelectorAll('#dynamicDialog .nomina-detail-action').forEach(button => button.addEventListener('click', () => gestionarDetalleNomina(button))); }
function gestionarDetalleNomina(button) { const n = nominas.find(x => String(x.id) === String(button.dataset.id)); if (!n) return; const actions = [{ icon: 'fa-eye', text: 'Ver desglose', onClick: () => verDesgloseNomina(n.id) }, { icon: 'fa-file-pdf', text: 'Descargar PDF', onClick: () => descargarNomina(n.id) }]; if (n.estado !== 'CANCELADA') actions.push({ icon: 'fa-ban', text: 'Cancelar nómina', danger: true, onClick: () => cancelarNomina(n.id) }); Utils.abrirMenuKebab(button, actions); }
async function cancelarLote(group) { const pendientes = group.filter(x => x.estado !== 'CANCELADA'); if (!pendientes.length) return Utils.showToast('Todas las nóminas del lote ya están canceladas', 'warning'); if (!await Utils.confirmAction('¿Cancelar todas las nóminas no canceladas del lote?', 'Confirmar', 'Cancelar lote')) return; try { for (const n of pendientes) await API.post('/nomina/' + n.id + '/cancelar', {}); Utils.showToast('Lote cancelado', 'success'); cargarNominas(); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function verDesgloseNomina(id) { try { const data = await API.get('/nomina/' + id + '/desglose'); const html = '<p><strong>Empleado:</strong> ' + Utils.esc(data.personaNombre || '-') + '</p><p><strong>Sueldo semanal:</strong> ' + Utils.formatCurrency(data.sueldoBase) + '</p><h6>Comisiones</h6>' + ((data.comisiones || []).map(x => '<div class="d-flex justify-content-between"><span>' + Utils.esc(x.concepto || 'Comisión') + '</span><span>' + Utils.formatCurrency(x.monto) + '</span></div>').join('') || '<small class="text-muted">Sin comisiones</small>') + '<h6 class="mt-3">Deducciones</h6>' + ((data.deducciones || []).map(x => '<div class="d-flex justify-content-between"><span>' + Utils.esc(x.concepto || 'Deducción') + '</span><span>' + Utils.formatCurrency(x.monto) + '</span></div>').join('') || '<small class="text-muted">Sin deducciones</small>'); Utils.showDialog('Desglose de nómina', html); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function descargarNomina(id) { try { await abrirPdf([id]); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function cancelarNomina(id) { if (!await Utils.confirmAction('¿Cancelar esta nómina?', 'Confirmar', 'Cancelar')) return; try { await API.post('/nomina/' + id + '/cancelar', {}); Utils.showToast('Nómina cancelada', 'success'); cargarNominas(); } catch (error) { Utils.showToast(error.message, 'error'); } }
