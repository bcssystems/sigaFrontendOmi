let state = { page: 0, pageSize: 20, data: [], totalPages: 0 };

export function init() {
  state.page = 0;
  const canCreate = Utils.hasPermiso('PRESTAMOS_CREAR');
  const newButton = document.getElementById('btnNuevoPrestamo');
  if (!canCreate && newButton) newButton.classList.add('d-none');
  newButton?.addEventListener('click', () => abrirModal());
  document.getElementById('btnGuardarPrestamo')?.addEventListener('click', guardar);
  document.getElementById('buscarPrestamo')?.addEventListener('input', Utils.debounce(() => cargar(0), 300));
  document.getElementById('filtroEstadoPrestamo')?.addEventListener('change', () => cargar(0));
  document.getElementById('prestamosBody')?.addEventListener('click', gestionarAccion);
  cargar(0);
}

async function cargar(page = state.page) {
  const body = document.getElementById('prestamosBody');
  if (!body) return;
  state.page = page;
  const search = document.getElementById('buscarPrestamo')?.value.trim() || '';
  const estado = document.getElementById('filtroEstadoPrestamo')?.value || '';
  try {
    const query = '/prestamos?page=' + page + '&size=' + state.pageSize + (search ? '&search=' + encodeURIComponent(search) : '') + (estado ? '&estado=' + estado : '');
    const response = await API.get(query);
    state.data = response.content || [];
    state.totalPages = response.totalPages || 0;
    renderTable();
    renderPagination();
  } catch (error) {
    body.innerHTML = '<tr><td colspan="9" class="text-center text-danger">' + Utils.esc(error.message) + '</td></tr>';
  }
}

function renderTable() {
  const body = document.getElementById('prestamosBody');
  if (!state.data.length) { body.innerHTML = '<tr><td colspan="9" class="text-center text-muted">No hay préstamos registrados.</td></tr>'; return; }
  body.innerHTML = state.data.map(p => '<tr><td>' + p.id + '</td><td>' + Utils.esc(p.personaNombre || '-') + '</td><td>' + Utils.formatDateTime(p.fechaCreacion) + '</td><td>' + Utils.formatCurrency(p.montoPrincipal) + '</td><td>' + Utils.formatDate(p.fechaPrimerPago) + '</td><td>' + Number(p.tasaInteresPorcentaje || 0) + '%</td><td>' + p.numeroParcialidades + '</td><td>' + estadoBadge(p.estado) + '</td><td><button type="button" class="btn-kebab-toggle prestamo-action" data-id="' + p.id + '" title="Acciones"><i class="fas fa-ellipsis-v"></i></button></td></tr>').join('');
}

function renderPagination() {
  const container = document.getElementById('prestamosPaginacion');
  if (!container) return;
  if (state.totalPages <= 1) { container.innerHTML = ''; return; }
  let html = '<nav><ul class="pagination pagination-sm justify-content-center mb-0">';
  html += '<li class="page-item ' + (state.page === 0 ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + (state.page - 1) + '"><i class="fas fa-chevron-left"></i></a></li>';
  for (let i = 0; i < state.totalPages; i++) {
    if (i === 0 || i === state.totalPages - 1 || (i >= state.page - 2 && i <= state.page + 2)) html += '<li class="page-item ' + (i === state.page ? 'active' : '') + '"><a class="page-link" href="#" data-page="' + i + '">' + (i + 1) + '</a></li>';
    else if (i === state.page - 3 || i === state.page + 3) html += '<li class="page-item disabled"><a class="page-link" href="#">...</a></li>';
  }
  html += '<li class="page-item ' + (state.page === state.totalPages - 1 ? 'disabled' : '') + '"><a class="page-link" href="#" data-page="' + (state.page + 1) + '"><i class="fas fa-chevron-right"></i></a></li></ul></nav>';
  container.innerHTML = html;
  container.querySelectorAll('[data-page]').forEach(link => link.addEventListener('click', event => { event.preventDefault(); const page = Number(link.dataset.page); if (page >= 0 && page < state.totalPages) cargar(page); }));
}

function gestionarAccion(event) {
  const button = event.target.closest('.prestamo-action');
  if (!button) return;
  const loan = state.data.find(item => String(item.id) === button.dataset.id);
  if (!loan) return;
  const actions = [{ icon: 'fa-eye', text: 'Ver parcialidades', onClick: () => verDetalle(loan.id) }];
  if (loan.estado === 'ACTIVO' && Utils.hasPermiso('PRESTAMOS_CREAR')) {
    actions.unshift({ icon: 'fa-edit', text: 'Editar préstamo', onClick: () => editar(loan.id) });
    actions.push({ icon: 'fa-ban', text: 'Cancelar préstamo', danger: true, onClick: () => cancelar(loan.id) });
  }
  Utils.abrirMenuKebab(button, actions);
}

async function cargarPersonas() {
  const response = await API.get('/personas?activa=true&size=500');
  const personas = Array.isArray(response) ? response : (response.content || []);
  const select = document.getElementById('prestamoPersona');
  select.innerHTML = '<option value="">Selecciona un empleado</option>' + personas.map(p => '<option value="' + p.idPersona + '">' + Utils.esc((p.nombre || '') + ' ' + (p.apellido || '')) + '</option>').join('');
}

function fechaLocal(date) { return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0'); }

async function abrirModal() {
  try {
    await cargarPersonas();
    document.getElementById('prestamoId').value = '';
    document.getElementById('prestamoModalTitle').textContent = 'Nuevo préstamo';
    document.getElementById('prestamoPersona').disabled = false;
    document.getElementById('prestamoPersona').value = '';
    document.getElementById('prestamoMonto').value = '';
    document.getElementById('prestamoTasa').value = '0';
    document.getElementById('prestamoNumero').value = '';
    const firstPayment = new Date(); firstPayment.setDate(firstPayment.getDate() + 7);
    document.getElementById('prestamoPrimerPago').value = fechaLocal(firstPayment);
    bootstrap.Modal.getOrCreateInstance(document.getElementById('prestamoModal')).show();
  } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function guardar() {
  const id = document.getElementById('prestamoId').value;
  const personaId = Number(document.getElementById('prestamoPersona').value);
  const montoPrincipal = Number(document.getElementById('prestamoMonto').value);
  const tasaInteresPorcentaje = Number(document.getElementById('prestamoTasa').value || 0);
  const numeroParcialidades = Number(document.getElementById('prestamoNumero').value);
  const fechaPrimerPago = document.getElementById('prestamoPrimerPago').value;
  if ((!id && !personaId) || !Number.isFinite(montoPrincipal) || montoPrincipal <= 0 || !Number.isFinite(tasaInteresPorcentaje) || tasaInteresPorcentaje < 0 || !Number.isInteger(numeroParcialidades) || numeroParcialidades < 1 || numeroParcialidades > 520 || !fechaPrimerPago) return Utils.showToast('Completa los datos válidos del préstamo', 'warning');
  const button = document.getElementById('btnGuardarPrestamo'); button.disabled = true;
  try {
    const data = { montoPrincipal, tasaInteresPorcentaje, numeroParcialidades, fechaPrimerPago };
    if (id) await API.put('/prestamos/' + id, data); else await API.post('/prestamos', { personaId, ...data });
    bootstrap.Modal.getInstance(document.getElementById('prestamoModal'))?.hide();
    Utils.showToast(id ? 'Préstamo actualizado' : 'Préstamo creado', 'success');
    cargar(state.page);
  } catch (error) { Utils.showToast(error.message, 'error'); } finally { button.disabled = false; }
}

async function editar(id) {
  try {
    const loan = await API.get('/prestamos/' + id);
    await cargarPersonas();
    const select = document.getElementById('prestamoPersona');
    if (![...select.options].some(option => option.value === String(loan.personaId))) select.insertAdjacentHTML('beforeend', '<option value="' + loan.personaId + '">' + Utils.esc(loan.personaNombre || '-') + '</option>');
    document.getElementById('prestamoId').value = id;
    select.value = loan.personaId;
    select.disabled = true;
    document.getElementById('prestamoMonto').value = loan.montoPrincipal;
    document.getElementById('prestamoTasa').value = loan.tasaInteresPorcentaje || 0;
    document.getElementById('prestamoNumero').value = loan.numeroParcialidades;
    document.getElementById('prestamoPrimerPago').value = loan.fechaPrimerPago || '';
    document.getElementById('prestamoModalTitle').textContent = 'Editar préstamo';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('prestamoModal')).show();
  } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function verDetalle(id) {
  try {
    const loan = await API.get('/prestamos/' + id);
    const rows = (loan.parcialidades || []).map(item => '<tr><td>' + item.numero + '</td><td>' + Utils.formatDate(item.fechaVencimiento) + '</td><td>' + Utils.formatCurrency(item.capital) + '</td><td>' + Utils.formatCurrency(item.interes) + '</td><td>' + Utils.formatCurrency(item.monto) + '</td><td>' + Utils.formatCurrency(item.saldo) + '</td><td>' + estadoBadge(item.estado) + '</td></tr>').join('');
    const total = (loan.parcialidades || []).reduce((sum, item) => sum + Number(item.monto || 0), 0);
    Utils.showDialog('Préstamo #' + id, '<p><strong>Empleado:</strong> ' + Utils.esc(loan.personaNombre || '-') + '</p><p><strong>Principal:</strong> ' + Utils.formatCurrency(loan.montoPrincipal) + ' | <strong>Total programado:</strong> ' + Utils.formatCurrency(total) + '</p><div class="table-responsive"><table class="table table-sm"><thead><tr><th>#</th><th>Vence</th><th>Capital</th><th>Interés</th><th>Pago</th><th>Saldo</th><th>Estado</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7">Sin parcialidades</td></tr>') + '</tbody></table></div>');
  } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function cancelar(id) {
  if (!await Utils.confirmAction('¿Cancelar este préstamo?', 'Confirmar', 'Cancelar')) return;
  try { await API.post('/prestamos/' + id + '/cancelar', {}); Utils.showToast('Préstamo cancelado', 'success'); cargar(state.page); } catch (error) { Utils.showToast(error.message, 'error'); }
}

function estadoBadge(value) { const text = value === 'ACTIVO' ? 'Activo' : value === 'LIQUIDADO' ? 'Liquidado' : value === 'CANCELADO' ? 'Cancelado' : (value || '-'); const style = value === 'ACTIVO' || value === 'LIQUIDADO' ? 'badge-active' : 'badge-inactive'; return '<span class="badge-status ' + style + '">' + text + '</span>'; }
