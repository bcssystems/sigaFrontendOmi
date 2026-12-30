let state = {
  tab: 'solicitudes', areas: [], puestos: [], personas: [], roles: [], organizacion: [],
  flujos: [], solicitudes: [], horas: [], compendio: [], editAreaId: null,
  editPuestoId: null, editOrgPersonaId: null, editFlujoId: null, editCompendioId: null, reemplazarCompendio: false,
  saldoHoras: { minutosAcumulados: 0, minutosSolicitados: 0, minutosDisponibles: 0, montoEstimado: 0 },
  solicitudEstadoFiltro: 'TODAS', solicitudTipoFiltro: 'TODOS'
};

const TIPOS_SOLICITUD = [
  { value: 'VACACIONES', label: 'Vacaciones' },
  { value: 'PERMISO_AUSENCIA', label: 'Permiso de ausencia' },
  { value: 'PERMISO_HORAS', label: 'Permiso por horas' },
  { value: 'MATERNIDAD', label: 'Maternidad' },
  { value: 'PATERNIDAD', label: 'Paternidad' },
  { value: 'INCAPACIDAD', label: 'Incapacidad' },
  { value: 'OTRO', label: 'Otro' },
  { value: 'REMUNERACION_HORAS_EXTRA', label: 'Remuneración de horas extra' },
  { value: 'COMPENSACION_HORAS_EXTRA', label: 'Tiempo compensatorio de horas extra' }
];
const TIPOS_FLUJO = [{ value: 'GENERAL', label: 'General' }, ...TIPOS_SOLICITUD];
const solicitudTipoLabel = value => TIPOS_FLUJO.find(item => item.value === value)?.label || value;
const solicitudEstadoLabel = value => ({ PENDIENTE_APROBACION: 'Pendiente', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada', DEVUELTA: 'Devuelta', CANCELADA: 'Cancelada', BORRADOR: 'Borrador' }[value] || value);

const can = permiso => Utils.hasPermiso(permiso);
const sessionUser = () => API.getSession()?.usuario || localStorage.getItem('username') || '';
const esc = value => Utils.esc(value == null ? '' : String(value));
const modal = id => new bootstrap.Modal(document.getElementById(id));
const hideModal = id => bootstrap.Modal.getInstance(document.getElementById(id))?.hide();

export function init() {
  bindEvents();
  prepararPermisos();
  cargarCatalogos().then(() => cargarTab(state.tab));
}

function prepararPermisos() {
  if (!can('RH_SOLICITUDES_CREAR')) document.getElementById('btnRhNew')?.classList.add('d-none');
  if (!can('RH_ORGANIZACION_VER')) document.querySelector('[data-rh-tab="organizacion"]')?.closest('li')?.classList.add('d-none');
  if (!can('RH_FLUJOS_VER')) document.querySelector('[data-rh-tab="flujos"]')?.closest('li')?.classList.add('d-none');
  if (!can('RH_COMPENDIO_VER')) document.querySelector('[data-rh-tab="compendio"]')?.closest('li')?.classList.add('d-none');
}

function bindEvents() {
  document.querySelectorAll('[data-rh-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-rh-tab]').forEach(item => item.classList.remove('active'));
    button.classList.add('active'); state.tab = button.dataset.rhTab; cargarTab(state.tab);
  }));
  document.getElementById('btnRhNew')?.addEventListener('click', abrirSolicitud);
  document.getElementById('btnRhSaveSolicitud')?.addEventListener('click', guardarSolicitud);
  document.getElementById('btnRhSaveArea')?.addEventListener('click', guardarArea);
  document.getElementById('btnRhSavePuesto')?.addEventListener('click', guardarPuesto);
  document.getElementById('btnRhSaveOrg')?.addEventListener('click', guardarOrganizacion);
  document.getElementById('btnRhSaveHora')?.addEventListener('click', guardarHora);
  document.getElementById('rhSolicitudTipo')?.addEventListener('change', actualizarSolicitudTipo);
  document.getElementById('rhHoraCompensacion')?.addEventListener('change', actualizarCompensacionHora);
  document.getElementById('btnRhAddStep')?.addEventListener('click', () => agregarPasoFlujo());
  document.getElementById('btnRhSaveFlujo')?.addEventListener('click', guardarFlujo);
  document.getElementById('btnRhSaveCompendio')?.addEventListener('click', guardarCompendio);
  document.getElementById('rhCompendioRelacionado')?.addEventListener('change', event => { if (event.target.value) document.getElementById('rhCompendioFirma').checked = true; });
}

async function cargarCatalogos() {
  const calls = [];
  const keys = [];
  if (can('RH_ORGANIZACION_VER') || can('RH_FLUJOS_ADMIN')) { const todas = can('RH_ORGANIZACION_ADMIN'); calls.push(API.get(`/rh/areas?todas=${todas}`)); keys.push('areas'); calls.push(API.get(`/rh/puestos?todas=${todas}`)); keys.push('puestos'); }
  if (can('RH_ORGANIZACION_ADMIN') || can('RH_FLUJOS_ADMIN') || can('RH_HORAS_EXTRAS_ADMIN')) { calls.push(API.get('/personas?activa=true&page=0&size=500&sort=nombre,ASC')); keys.push('personas'); }
  if (can('RH_FLUJOS_VER')) { calls.push(API.get('/rh/flujos')); keys.push('flujos'); }
  if (can('RH_FLUJOS_ADMIN')) { calls.push(API.get('/roles')); keys.push('roles'); }
  try {
    const response = await Promise.all(calls);
    response.forEach((value, index) => {
      const key = keys[index];
      if (key === 'personas') state.personas = value?.content || value || [];
      else if (key) state[key] = value || [];
    });
  } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function cargarTab(tab) {
  const content = document.getElementById('rhContent');
  if (!content) return;
  content.innerHTML = '<div class="rh-empty"><span class="spinner-border spinner-border-sm text-primary me-2"></span>Cargando...</div>';
  try {
    if (tab === 'solicitudes') { state.solicitudes = await API.get('/rh/solicitudes?todas=true'); renderSolicitudes(); }
    else if (tab === 'organizacion') { state.organizacion = await API.get('/rh/organizacion'); renderOrganizacion(); }
    else if (tab === 'horas') { const [horas, saldo] = await Promise.all([API.get('/rh/horas-extras?todas=true'), API.get('/rh/horas-extras/saldo')]); state.horas = horas || []; state.saldoHoras = saldo || state.saldoHoras; renderHoras(); }
    else if (tab === 'flujos') { state.flujos = await API.get('/rh/flujos'); renderFlujos(); }
    else { state.compendio = await API.get(`/rh/compendio?todas=${can('RH_COMPENDIO_ADMIN')}`); renderCompendio(); }
  } catch (error) { content.innerHTML = '<div class="rh-empty text-danger">' + esc(error.message) + '</div>'; }
}

function renderSolicitudes() {
  const current = sessionUser();
  const filtered = state.solicitudes.filter(item => (state.solicitudEstadoFiltro === 'TODAS' || item.estado === state.solicitudEstadoFiltro) && (state.solicitudTipoFiltro === 'TODOS' || item.tipo === state.solicitudTipoFiltro));
  const rows = filtered.map(item => {
    const own = String(item.solicitanteId) === String(API.getSession()?.idPersona) || item.solicitante === API.getSession()?.nombre;
    const pendingForMe = (item.aprobaciones || []).some(step => step.aprobadorUsuario === current && step.estado === 'PENDIENTE');
    const actions = [
      { icon: 'fa-eye', text: 'Ver detalle', color: 'var(--info)', onClick: () => verSolicitud(item) },
    ];
    if (pendingForMe && can('RH_SOLICITUDES_APROBAR')) {
      actions.push({ icon: 'fa-check', text: 'Aprobar', color: 'var(--success)', onClick: () => responderSolicitud(item.id, true) });
      actions.push({ danger: true, icon: 'fa-times', text: 'Rechazar', onClick: () => responderSolicitud(item.id, false) });
    }
    if (own && item.estado === 'PENDIENTE_APROBACION' && can('RH_SOLICITUDES_CREAR')) {
      actions.push({ danger: true, icon: 'fa-ban', text: 'Cancelar', onClick: () => cancelarSolicitud(item.id) });
    }
    return `<tr><td>#${item.id}</td><td><strong>${esc(item.titulo)}</strong><small class="d-block text-muted">${esc(solicitudTipoLabel(item.tipo))}</small></td><td>${esc(item.solicitante)}</td><td>${item.fechaInicio ? Utils.formatDate(item.fechaInicio) : '-'}</td><td>${esc(item.flujo || '-')}</td><td><span class="rh-status ${esc(item.estado)}">${esc(solicitudEstadoLabel(item.estado))}</span></td><td><button class="btn-kebab-toggle rh-kebab" data-rh-kind="solicitud" data-rh-id="${item.id}" title="Acciones"><i class="fas fa-ellipsis-v"></i></button></td></tr>`;
  }).join('');
  const estadoOptions = ['TODAS', 'PENDIENTE_APROBACION', 'APROBADA', 'RECHAZADA', 'DEVUELTA', 'CANCELADA', 'BORRADOR'].map(value => `<option value="${value}" ${state.solicitudEstadoFiltro === value ? 'selected' : ''}>${value === 'TODAS' ? 'Todos los estados' : esc(solicitudEstadoLabel(value))}</option>`).join('');
  const tipoOptions = [{ value: 'TODOS', label: 'Todos los tipos' }, ...TIPOS_SOLICITUD].map(item => `<option value="${item.value}" ${state.solicitudTipoFiltro === item.value ? 'selected' : ''}>${esc(item.label)}</option>`).join('');
  document.getElementById('rhContent').innerHTML = `<div class="rh-summary-grid"><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-inbox"></i></div><div><small>Total solicitudes</small><strong>${state.solicitudes.length}</strong></div></div><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-hourglass-half"></i></div><div><small>Pendientes</small><strong>${state.solicitudes.filter(x => x.estado === 'PENDIENTE_APROBACION').length}</strong></div></div><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-check-circle"></i></div><div><small>Aprobadas</small><strong>${state.solicitudes.filter(x => x.estado === 'APROBADA').length}</strong></div></div><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-times-circle"></i></div><div><small>Rechazadas</small><strong>${state.solicitudes.filter(x => x.estado === 'RECHAZADA').length}</strong></div></div></div><div class="d-flex gap-2 mb-3"><select class="form-select form-select-sm" id="rhSolicitudEstadoFiltro" style="max-width:220px">${estadoOptions}</select><select class="form-select form-select-sm" id="rhSolicitudTipoFiltro" style="max-width:280px">${tipoOptions}</select></div><div class="panel-card overflow-hidden"><div class="table-responsive"><table class="table table-custom rh-table mb-0"><thead><tr><th>ID</th><th>Solicitud</th><th>Solicitante</th><th>Fecha</th><th>Flujo</th><th>Estado</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7"><div class="rh-empty">No hay solicitudes para los filtros seleccionados</div></td></tr>'}</tbody></table></div></div>`;
  document.getElementById('rhSolicitudEstadoFiltro').addEventListener('change', event => { state.solicitudEstadoFiltro = event.target.value; renderSolicitudes(); });
  document.getElementById('rhSolicitudTipoFiltro').addEventListener('change', event => { state.solicitudTipoFiltro = event.target.value; renderSolicitudes(); });
  bindKebabs();
}

function renderOrganizacion() {
  const admin = can('RH_ORGANIZACION_ADMIN');
  const areaRows = state.areas.map(area => {
    const puestos = state.puestos.filter(item => Number(item.areaId) === Number(area.id));
    const empleados = state.organizacion.filter(item => Number(item.areaId) === Number(area.id));
    return `<tr><td><strong>${esc(area.nombre)}</strong><small class="d-block text-muted">${esc(area.codigo || '')}</small></td><td>${esc(area.areaPadreNombre || '-')}</td><td>${esc(area.responsableNombre || '-')}</td><td><strong>${puestos.length}</strong></td><td><strong>${empleados.length}</strong></td><td><span class="rh-status ${area.activo ? 'APROBADA' : 'CANCELADA'}">${area.activo ? 'Activo' : 'Inactivo'}</span></td><td><button class="btn-kebab-toggle rh-kebab" data-rh-kind="area" data-rh-id="${area.id}" title="Acciones"><i class="fas fa-ellipsis-v"></i></button></td></tr>`;
  }).join('');
  document.getElementById('rhContent').innerHTML = `<div class="d-flex justify-content-between align-items-center mb-3"><div><h6 class="mb-1">Organización</h6><span class="rh-muted">${state.organizacion.length} empleados organizados</span></div>${admin ? '<button class="btn btn-outline-primary btn-sm" id="btnRhArea"><i class="fas fa-layer-group me-1"></i>Nueva área</button>' : ''}</div><div class="panel-card overflow-hidden"><div class="table-responsive"><table class="table table-custom rh-table mb-0"><thead><tr><th>Área</th><th>Área padre</th><th>Responsable</th><th>Puestos</th><th>Empleados</th><th>Estado</th><th></th></tr></thead><tbody>${areaRows || '<tr><td colspan="7"><div class="rh-empty">No hay áreas registradas</div></td></tr>'}</tbody></table></div></div>`;
  document.getElementById('btnRhArea')?.addEventListener('click', () => abrirArea());
  bindKebabs();
}

function renderHoras() {
  const saldo = state.saldoHoras || {};
  const rows = state.horas.map(item => {
    const estado = item.estado === 'ACUMULADA' ? 'Acumulada' : solicitudEstadoLabel(item.estado);
    const compensacion = item.compensacion === 'DINERO' ? 'Pago monetario' : item.compensacion === 'TIEMPO' ? 'Tiempo compensatorio' : 'Disponible';
    return `<tr><td>${Utils.formatDate(item.fecha)}</td><td>${esc(item.persona)}</td><td><strong>${Math.floor(item.minutos / 60)}h ${item.minutos % 60}m</strong>${item.minutosUtilizados ? `<small class="d-block text-muted">Utilizadas: ${Math.floor(item.minutosUtilizados / 60)}h ${item.minutosUtilizados % 60}m</small>` : ''}</td><td>${esc(compensacion)}</td><td>${item.monto != null ? Utils.formatMonto(item.monto) : '-'}</td><td><span class="rh-status ${esc(item.estado)}">${esc(estado)}</span></td><td><button class="btn-kebab-toggle rh-kebab" data-rh-kind="hora" data-rh-id="${item.id}" title="Acciones"><i class="fas fa-ellipsis-v"></i></button></td></tr>`;
  }).join('');
  const puedeSolicitar = can('RH_SOLICITUDES_CREAR') && Number(saldo.minutosDisponibles || 0) > 0;
  document.getElementById('rhContent').innerHTML = `<div class="d-flex justify-content-between align-items-center mb-3"><div><h6 class="mb-1">Horas extras</h6><span class="rh-muted">Se generan automáticamente al registrar la salida después del horario</span></div>${puedeSolicitar ? '<div class="d-flex gap-2"><button class="btn btn-outline-primary btn-sm" id="btnRhSolicitarTiempo"><i class="fas fa-clock me-1"></i>Solicitar tiempo</button><button class="btn btn-primary btn-sm" id="btnRhSolicitarPago"><i class="fas fa-money-bill-wave me-1"></i>Solicitar remuneración</button></div>' : ''}</div><div class="rh-summary-grid"><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-stopwatch"></i></div><div><small>Acumuladas</small><strong>${Math.floor((saldo.minutosAcumulados || 0) / 60)}h ${(saldo.minutosAcumulados || 0) % 60}m</strong></div></div><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-hourglass-half"></i></div><div><small>En solicitudes</small><strong>${Math.floor((saldo.minutosSolicitados || 0) / 60)}h ${(saldo.minutosSolicitados || 0) % 60}m</strong></div></div><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-wallet"></i></div><div><small>Disponibles</small><strong>${Math.floor((saldo.minutosDisponibles || 0) / 60)}h ${(saldo.minutosDisponibles || 0) % 60}m</strong></div></div><div class="rh-summary-card"><div class="rh-summary-icon"><i class="fas fa-coins"></i></div><div><small>Valor estimado</small><strong>${Utils.formatMonto(saldo.montoEstimado || 0)}</strong></div></div></div><div class="panel-card overflow-hidden"><div class="table-responsive"><table class="table table-custom rh-table mb-0"><thead><tr><th>Fecha</th><th>Empleado</th><th>Tiempo</th><th>Compensación</th><th>Monto</th><th>Estado</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7"><div class="rh-empty">No hay horas extras registradas</div></td></tr>'}</tbody></table></div></div>`;
  document.getElementById('btnRhSolicitarTiempo')?.addEventListener('click', () => abrirSolicitud('COMPENSACION_HORAS_EXTRA'));
  document.getElementById('btnRhSolicitarPago')?.addEventListener('click', () => abrirSolicitud('REMUNERACION_HORAS_EXTRA'));
  bindKebabs();
}

function renderFlujos() {
  const rows = state.flujos.map(item => `<tr><td><span class="badge bg-light text-dark">${esc(item.codigo)}</span></td><td><strong>${esc(item.nombre)}</strong><small class="d-block text-muted">${esc(solicitudTipoLabel(item.tipoSolicitud))}</small></td><td>${(item.pasos || []).map(step => `<span class="badge bg-primary-subtle text-primary me-1">${step.orden}. ${esc(step.nombre)}</span>`).join('')}</td><td><span class="rh-status ${item.activo ? 'APROBADA' : 'CANCELADA'}">${item.activo ? 'Activo' : 'Inactivo'}</span></td><td><button class="btn-kebab-toggle rh-kebab" data-rh-kind="flujo" data-rh-id="${item.id}" title="Acciones"><i class="fas fa-ellipsis-v"></i></button></td></tr>`).join('');
  document.getElementById('rhContent').innerHTML = `<div class="d-flex justify-content-between align-items-center mb-3"><div><h6 class="mb-1">Flujos de aprobación</h6><span class="rh-muted">Configura aprobadores y aprobaciones múltiples</span></div>${can('RH_FLUJOS_ADMIN') ? '<button class="btn btn-primary btn-sm" id="btnRhFlow"><i class="fas fa-plus me-1"></i>Nuevo flujo</button>' : ''}</div><div class="panel-card overflow-hidden"><div class="table-responsive"><table class="table table-custom rh-table mb-0"><thead><tr><th>Código</th><th>Flujo</th><th>Pasos</th><th>Estado</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5"><div class="rh-empty">No hay flujos configurados</div></td></tr>'}</tbody></table></div></div>`;
  document.getElementById('btnRhFlow')?.addEventListener('click', () => abrirFlujo());
  bindKebabs();
}

function renderCompendio() {
  const rows = state.compendio.map(item => `<tr><td><strong>${esc(item.titulo)}</strong><small class="d-block text-muted">${esc(item.nombreArchivo)}</small></td><td><span class="badge bg-light text-dark">${esc(item.categoria)}</span></td><td>v${item.version}</td><td>${item.requiereFirma ? `<span class="rh-status ${item.estadoFirma === 'FIRMADO' ? 'APROBADA' : 'PENDIENTE'}">${item.estadoFirma === 'FIRMADO' ? 'Firmado' : 'Firma requerida'}</span>` : '<span class="text-muted">No requerida</span>'}</td><td>${item.tipoDocumentoRelacionado ? `<small class="text-muted"><i class="fas fa-link me-1"></i>${esc(item.tipoDocumentoRelacionado)}</small>` : '<span class="text-muted">-</span>'}</td><td><button class="btn-kebab-toggle rh-kebab" data-rh-kind="documento" data-rh-id="${item.id}" title="Acciones"><i class="fas fa-ellipsis-v"></i></button></td></tr>`).join('');
  document.getElementById('rhContent').innerHTML = `<div class="d-flex justify-content-between align-items-center mb-3"><div><h6 class="mb-1">Compendio general</h6><span class="rh-muted">Documentos institucionales para empleados autorizados</span></div>${can('RH_COMPENDIO_ADMIN') ? '<button class="btn btn-primary btn-sm" id="btnRhUploadDoc"><i class="fas fa-upload me-1"></i>Publicar documento</button>' : ''}</div><div class="panel-card overflow-hidden"><div class="table-responsive"><table class="table table-custom rh-table mb-0"><thead><tr><th>Documento</th><th>Categoría</th><th>Versión</th><th>Firma</th><th>Vínculo privado</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6"><div class="rh-empty">No hay documentos publicados</div></td></tr>'}</tbody></table></div></div>`;
  document.getElementById('btnRhUploadDoc')?.addEventListener('click', subirCompendio);
  bindKebabs();
}

function bindKebabs() {
  document.querySelectorAll('.rh-kebab').forEach(button => button.onclick = () => {
    const id = Number(button.dataset.rhId);
    const kind = button.dataset.rhKind;
    const collection = state[({ solicitud: 'solicitudes', area: 'areas', puesto: 'puestos', organizacion: 'organizacion', hora: 'horas', flujo: 'flujos', documento: 'compendio' })[kind]];
    const item = collection?.find(value => Number(kind === 'organizacion' ? value.personaId : value.id) === id);
    const actions = actionsFor(button.dataset.rhKind, item);
    Utils.abrirMenuKebab(button, actions);
  });
}

function actionsFor(kind, item) {
  if (!item) return [];
  if (kind === 'solicitud') {
    const current = sessionUser();
    const pendingForMe = (item.aprobaciones || []).some(step => step.aprobadorUsuario === current && step.estado === 'PENDIENTE');
    const actions = [{ icon: 'fa-eye', text: 'Ver detalle', color: 'var(--info)', onClick: () => verSolicitud(item) }];
    if (pendingForMe && can('RH_SOLICITUDES_APROBAR')) {
      actions.push({ icon: 'fa-check', text: 'Aprobar', color: 'var(--success)', onClick: () => responderSolicitud(item.id, true) });
      actions.push({ danger: true, icon: 'fa-times', text: 'Rechazar', onClick: () => responderSolicitud(item.id, false) });
    }
    const own = String(item.solicitanteId) === String(API.getSession()?.idPersona) || item.solicitante === API.getSession()?.nombre;
    if (own && item.estado === 'PENDIENTE_APROBACION' && can('RH_SOLICITUDES_CREAR')) actions.push({ danger: true, icon: 'fa-ban', text: 'Cancelar', onClick: () => cancelarSolicitud(item.id) });
    return actions;
  }
  if (kind === 'area') {
    const actions = [{ icon: 'fa-list-alt', text: 'Ver detalle', color: 'var(--info)', onClick: () => verDetalleArea(item) }];
    if (can('RH_ORGANIZACION_ADMIN')) {
      actions.push({ icon: 'fa-id-badge', text: 'Nuevo puesto', color: 'var(--primary)', onClick: () => abrirPuesto(item.id) });
      actions.push({ icon: 'fa-user-tag', text: 'Asignar empleado', color: 'var(--primary)', onClick: () => abrirOrganizacion(item.id) });
      actions.push({ icon: 'fa-edit', text: 'Editar', color: 'var(--primary)', onClick: () => abrirArea(item.id) });
      actions.push(item.activo ? { danger: true, icon: 'fa-trash', text: 'Desactivar', onClick: () => eliminarArea(item.id) } : { icon: 'fa-undo', text: 'Reactivar', color: 'var(--success)', onClick: () => reactivarArea(item.id) });
    }
    return actions;
  }
  if (kind === 'puesto') return can('RH_ORGANIZACION_ADMIN') ? [{ icon: 'fa-edit', text: 'Editar', color: 'var(--primary)', onClick: () => abrirPuesto(item.areaId, item.id) }, item.activo ? { danger: true, icon: 'fa-trash', text: 'Desactivar', onClick: () => eliminarPuesto(item.id) } : { icon: 'fa-undo', text: 'Reactivar', color: 'var(--success)', onClick: () => reactivarPuesto(item.id) }] : [];
  if (kind === 'organizacion') return can('RH_ORGANIZACION_ADMIN') ? [{ icon: 'fa-edit', text: 'Editar asignación', color: 'var(--primary)', onClick: () => abrirOrganizacion(item.areaId, item.personaId) }, { danger: true, icon: 'fa-trash', text: 'Quitar asignación', onClick: () => eliminarOrganizacion(item.personaId) }] : [];
  if (kind === 'flujo') return can('RH_FLUJOS_ADMIN') ? [{ icon: 'fa-eye', text: 'Ver pasos', color: 'var(--info)', onClick: () => verFlujo(item) }, { icon: 'fa-edit', text: 'Editar', color: 'var(--primary)', onClick: () => abrirFlujo(item.id) }, item.activo ? { danger: true, icon: 'fa-trash', text: 'Desactivar', onClick: () => eliminarFlujo(item.id) } : { icon: 'fa-undo', text: 'Reactivar', color: 'var(--success)', onClick: () => reactivarFlujo(item.id) }] : [{ icon: 'fa-eye', text: 'Ver pasos', color: 'var(--info)', onClick: () => verFlujo(item) }];
  if (kind === 'hora') {
    const actions = [{ icon: 'fa-eye', text: 'Ver detalle', color: 'var(--info)', onClick: () => verHora(item) }];
    if (item.estado === 'PENDIENTE' && !item.automatica && can('RH_HORAS_EXTRAS_ADMIN')) {
      actions.push({ icon: 'fa-edit', text: 'Editar', color: 'var(--primary)', onClick: () => abrirHora(item.id) });
      actions.push({ danger: true, icon: 'fa-trash', text: 'Eliminar', onClick: () => eliminarHora(item.id) });
    }
    if (item.estado === 'PENDIENTE' && !item.automatica && can('RH_HORAS_EXTRAS_APROBAR')) {
      actions.push({ icon: 'fa-check', text: 'Aprobar', color: 'var(--success)', onClick: () => responderHora(item.id, true) });
      actions.push({ danger: true, icon: 'fa-times', text: 'Rechazar', onClick: () => responderHora(item.id, false) });
    }
    return actions;
  }
  if (kind === 'documento') {
    const actions = [{ icon: 'fa-eye', text: 'Ver documento', color: 'var(--info)', onClick: () => verCompendio(item.id) }];
    if (can('RH_COMPENDIO_ADMIN')) { actions.push({ icon: 'fa-edit', text: 'Editar información', color: 'var(--primary)', onClick: () => editarCompendio(item) }); actions.push({ icon: 'fa-sync-alt', text: 'Reemplazar y crear versión', color: 'var(--primary)', onClick: () => reemplazarCompendio(item) }); actions.push({ icon: 'fa-history', text: 'Ver historial', color: 'var(--info)', onClick: () => verHistorialCompendio(item.id) }); actions.push({ danger: true, icon: 'fa-trash', text: 'Eliminar', onClick: () => eliminarCompendio(item.id) }); }
    return actions;
  }
  return [];
}

function abrirSolicitud(tipo = null) {
  fillSelect('rhSolicitudTipo', TIPOS_SOLICITUD, 'value', item => item.label, '<option value="">Selecciona un tipo</option>');
  document.getElementById('rhSolicitudForm').reset();
  document.getElementById('rhSolicitudTipo').value = tipo || '';
  if (tipo === 'REMUNERACION_HORAS_EXTRA') document.getElementById('rhSolicitudTitulo').value = 'Solicitud de remuneración de horas extra';
  if (tipo === 'COMPENSACION_HORAS_EXTRA') document.getElementById('rhSolicitudTitulo').value = 'Solicitud de tiempo compensatorio';
  actualizarSolicitudTipo();
  modal('rhSolicitudModal').show();
}

function actualizarSolicitudTipo() {
  const tipo = document.getElementById('rhSolicitudTipo')?.value;
  const horasExtra = tipo === 'REMUNERACION_HORAS_EXTRA' || tipo === 'COMPENSACION_HORAS_EXTRA';
  const minutos = document.getElementById('rhSolicitudMinutos');
  const ayuda = document.getElementById('rhSolicitudMinutosHelp');
  minutos?.toggleAttribute('required', horasExtra);
  if (horasExtra) {
    minutos.max = state.saldoHoras?.minutosDisponibles || 0;
    if (ayuda) ayuda.textContent = `Disponible: ${state.saldoHoras?.minutosDisponibles || 0} minutos`;
  } else {
    minutos?.removeAttribute('max');
    if (ayuda) ayuda.textContent = 'Solo aplica para solicitudes de horas extra.';
  }
}

async function guardarSolicitud() {
  const form = document.getElementById('rhSolicitudForm'); if (!form.reportValidity()) return;
  try {
    await API.post('/rh/solicitudes', { tipo: document.getElementById('rhSolicitudTipo').value, titulo: document.getElementById('rhSolicitudTitulo').value.trim(), descripcion: document.getElementById('rhSolicitudDescripcion').value.trim(), fechaInicio: document.getElementById('rhSolicitudInicio').value || null, fechaFin: document.getElementById('rhSolicitudFin').value || null, minutos: Number(document.getElementById('rhSolicitudMinutos').value) || null, datosJson: null });
    hideModal('rhSolicitudModal'); Utils.showToast('Solicitud enviada', 'success'); cargarTab('solicitudes');
  } catch (error) { Utils.showToast(error.message, 'error'); }
}

function verSolicitud(item) {
  const steps = (item.aprobaciones || []).map(step => `<li class="mb-1"><strong>${esc(step.paso)}</strong>: ${esc(step.aprobador)} <span class="rh-status ${esc(step.estado)}">${esc(step.estado)}</span>${step.comentario ? `<small class="d-block text-muted">${esc(step.comentario)}</small>` : ''}</li>`).join('');
  Utils.showDialog('Solicitud #' + item.id, `<div class="small"><p class="mb-1"><strong>${esc(item.titulo)}</strong></p><p class="mb-1">Tipo: ${esc(solicitudTipoLabel(item.tipo))}</p>${item.minutos ? `<p class="mb-1">Minutos: ${item.minutos}</p>` : ''}${item.montoEstimado != null ? `<p class="mb-1">Monto estimado: ${Utils.formatMonto(item.montoEstimado)}</p>` : ''}<p class="mb-2">${esc(item.descripcion || 'Sin descripción')}</p><hr><strong>Flujo de aprobación</strong><ul class="mt-2 ps-3">${steps || '<li>Sin aprobaciones</li>'}</ul></div>`);
}

async function responderSolicitud(id, aprobar) {
  const action = aprobar ? 'aprobar' : 'rechazar';
  if (!await Utils.confirmAction(aprobar ? '¿Aprobar esta solicitud?' : '¿Rechazar esta solicitud?', 'Confirmar acción', aprobar ? 'Aprobar' : 'Rechazar')) return;
  try { await API.post(`/rh/solicitudes/${id}/${action}`, { comentario: '' }); Utils.showToast(aprobar ? 'Solicitud aprobada' : 'Solicitud rechazada', 'success'); cargarTab('solicitudes'); } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function cancelarSolicitud(id) {
  if (!await Utils.confirmAction('¿Cancelar esta solicitud?', 'Confirmar acción', 'Cancelar')) return;
  try { await API.post(`/rh/solicitudes/${id}/cancelar`, {}); Utils.showToast('Solicitud cancelada', 'success'); cargarTab('solicitudes'); } catch (error) { Utils.showToast(error.message, 'error'); }
}

function abrirArea(id = null) {
  const item = id == null ? null : state.areas.find(value => value.id === Number(id)); state.editAreaId = item?.id || null;
  document.getElementById('rhAreaForm').reset(); document.getElementById('rhAreaNombre').value = item?.nombre || ''; document.getElementById('rhAreaCodigo').value = item?.codigo || ''; document.getElementById('rhAreaDescripcion').value = item?.descripcion || '';
  fillSelect('rhAreaPadre', state.areas.filter(value => value.activo && value.id !== state.editAreaId), 'id', value => value.nombre, '<option value="">Sin área padre</option>');
  fillSelect('rhAreaResponsable', state.personas, 'idPersona', value => `${value.nombre || ''} ${value.apellido || ''}`, '<option value="">Sin responsable</option>');
  document.getElementById('rhAreaPadre').value = item?.areaPadreId || ''; document.getElementById('rhAreaResponsable').value = item?.responsableId || ''; modal('rhAreaModal').show();
}

async function guardarArea() {
  const form = document.getElementById('rhAreaForm'); if (!form.reportValidity()) return;
  const body = { nombre: document.getElementById('rhAreaNombre').value.trim(), codigo: document.getElementById('rhAreaCodigo').value.trim(), descripcion: document.getElementById('rhAreaDescripcion').value.trim(), areaPadreId: Number(document.getElementById('rhAreaPadre').value) || null, responsableId: Number(document.getElementById('rhAreaResponsable').value) || null, activo: true };
  try { if (state.editAreaId) await API.put(`/rh/areas/${state.editAreaId}`, body); else await API.post('/rh/areas', body); hideModal('rhAreaModal'); await cargarCatalogos(); Utils.showToast('Área guardada', 'success'); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function eliminarArea(id) {
  if (!await Utils.confirmAction('¿Desactivar esta área?', 'Confirmar acción', 'Desactivar')) return;
  try { await API.del(`/rh/areas/${id}`); Utils.showToast('Área desactivada', 'success'); await cargarCatalogos(); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); }
}
async function reactivarArea(id) { try { await API.put(`/rh/areas/${id}/reactivar`, {}); Utils.showToast('Área reactivada', 'success'); await cargarCatalogos(); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); } }

function cerrarDetalleArea() {
  document.getElementById('dynamicDialog')?.remove();
  Utils.cerrarMenuKebab?.();
}

function verDetalleArea(area) {
  const admin = can('RH_ORGANIZACION_ADMIN');
  const puestos = state.puestos.filter(item => Number(item.areaId) === Number(area.id));
  const empleadosArea = state.organizacion.filter(item => Number(item.areaId) === Number(area.id));
  const puestoSections = puestos.map(puesto => {
    const empleados = empleadosArea.filter(item => Number(item.puestoId) === Number(puesto.id));
    const empleadosHtml = empleados.map(empleado => `<div class="d-flex align-items-center justify-content-between gap-2 border-top py-2"><div><strong>${esc(empleado.personaNombre)}</strong><small class="d-block text-muted">${esc(empleado.usuario || '')}${empleado.fechaIngreso ? ` · Ingreso: ${Utils.formatDate(empleado.fechaIngreso)}` : ''}</small></div>${admin ? `<button class="btn-kebab-toggle rh-detail-kebab" data-rh-detail-kind="empleado" data-rh-detail-id="${empleado.personaId}" title="Acciones del empleado"><i class="fas fa-ellipsis-v"></i></button>` : ''}</div>`).join('');
    return `<div class="border rounded p-3 mb-3"><div class="d-flex align-items-start justify-content-between gap-2"><div><strong>${esc(puesto.nombre)}</strong><small class="d-block text-muted">${esc(puesto.descripcion || 'Sin descripción')}</small><span class="rh-status ${puesto.activo ? 'APROBADA' : 'CANCELADA'} mt-2 d-inline-block">${puesto.activo ? 'Activo' : 'Inactivo'}</span></div>${admin ? `<button class="btn-kebab-toggle rh-detail-kebab" data-rh-detail-kind="puesto" data-rh-detail-id="${puesto.id}" title="Acciones del puesto"><i class="fas fa-ellipsis-v"></i></button>` : ''}</div><div class="mt-2">${empleadosHtml || '<small class="text-muted">No hay empleados asignados a este puesto</small>'}</div></div>`;
  }).join('');
  const sinPuesto = empleadosArea.filter(item => !item.puestoId);
  const sinPuestoHtml = sinPuesto.length ? `<div class="border rounded p-3 mb-3"><strong>Empleados sin puesto</strong>${sinPuesto.map(empleado => `<div class="d-flex align-items-center justify-content-between gap-2 border-top py-2"><div><strong>${esc(empleado.personaNombre)}</strong><small class="d-block text-muted">${esc(empleado.usuario || '')}</small></div>${admin ? `<button class="btn-kebab-toggle rh-detail-kebab" data-rh-detail-kind="empleado" data-rh-detail-id="${empleado.personaId}" title="Acciones del empleado"><i class="fas fa-ellipsis-v"></i></button>` : ''}</div>`).join('')}</div>` : '';
  const acciones = admin ? '<div class="d-flex justify-content-end mb-3"><button class="btn btn-sm btn-primary" id="btnRhDetalleAsignar"><i class="fas fa-user-tag me-1"></i>Asignar empleado</button></div>' : '';
  Utils.showDialog('Detalle de ' + esc(area.nombre), `<div class="small mb-3"><div><strong>Área padre:</strong> ${esc(area.areaPadreNombre || 'Sin área padre')}</div><div><strong>Responsable:</strong> ${esc(area.responsableNombre || 'Sin responsable')}</div><div><strong>Estado:</strong> ${area.activo ? 'Activo' : 'Inactivo'}</div></div>${acciones}<h6 class="fw-bold">Puestos y empleados</h6>${puestoSections || '<div class="rh-empty">No hay puestos registrados en esta área</div>'}${sinPuestoHtml}`);
  document.getElementById('btnRhDetalleAsignar')?.addEventListener('click', () => { cerrarDetalleArea(); abrirOrganizacion(area.id); });
  document.querySelectorAll('.rh-detail-kebab').forEach(button => button.addEventListener('click', () => {
    const id = Number(button.dataset.rhDetailId);
    const kind = button.dataset.rhDetailKind;
    const item = kind === 'puesto'
      ? state.puestos.find(value => Number(value.id) === id)
      : state.organizacion.find(value => Number(value.personaId) === id);
    const actions = kind === 'puesto' ? [
      { icon: 'fa-edit', text: 'Editar puesto', color: 'var(--primary)', onClick: () => { cerrarDetalleArea(); abrirPuesto(area.id, item.id); } },
      { icon: 'fa-user-tag', text: 'Asignar empleado', color: 'var(--primary)', onClick: () => { cerrarDetalleArea(); abrirOrganizacion(area.id, null, item.id); } },
      item.activo ? { danger: true, icon: 'fa-trash', text: 'Desactivar puesto', onClick: () => { cerrarDetalleArea(); eliminarPuesto(item.id); } } : { icon: 'fa-undo', text: 'Reactivar puesto', color: 'var(--success)', onClick: () => { cerrarDetalleArea(); reactivarPuesto(item.id); } }
    ] : [
      { icon: 'fa-edit', text: 'Editar asignación', color: 'var(--primary)', onClick: () => { cerrarDetalleArea(); abrirOrganizacion(area.id, item.personaId); } },
      { danger: true, icon: 'fa-user-minus', text: 'Quitar asignación', onClick: () => { cerrarDetalleArea(); eliminarOrganizacion(item.personaId); } }
    ];
    Utils.abrirMenuKebab(button, actions);
  }));
}

function abrirPuesto(areaId = null, id = null) {
  const item = id == null ? null : state.puestos.find(value => value.id === Number(id));
  const selectedAreaId = areaId || item?.areaId || null;
  state.editPuestoId = item?.id || null;
  document.getElementById('rhPuestoForm').reset(); document.getElementById('rhPuestoModalTitle').textContent = item ? 'Editar puesto' : 'Nuevo puesto'; document.getElementById('rhPuestoNombre').value = item?.nombre || ''; document.getElementById('rhPuestoDescripcion').value = item?.descripcion || '';
  fillSelect('rhPuestoArea', state.areas.filter(value => value.activo || Number(value.id) === Number(selectedAreaId)), 'id', value => `${value.nombre}${value.activo ? '' : ' (inactiva)'}`, '<option value="">Selecciona un área</option>');
  document.getElementById('rhPuestoArea').value = selectedAreaId || '';
  modal('rhPuestoModal').show();
}

async function guardarPuesto() {
  const form = document.getElementById('rhPuestoForm'); if (!form.reportValidity()) return;
  const body = { nombre: document.getElementById('rhPuestoNombre').value.trim(), descripcion: document.getElementById('rhPuestoDescripcion').value.trim(), areaId: Number(document.getElementById('rhPuestoArea').value) || null, activo: state.editPuestoId ? state.puestos.find(item => Number(item.id) === Number(state.editPuestoId))?.activo !== false : true };
  try { if (state.editPuestoId) await API.put(`/rh/puestos/${state.editPuestoId}`, body); else await API.post('/rh/puestos', body); hideModal('rhPuestoModal'); await cargarCatalogos(); Utils.showToast('Puesto guardado', 'success'); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function eliminarPuesto(id) {
  if (!await Utils.confirmAction('¿Desactivar este puesto?', 'Confirmar acción', 'Desactivar')) return;
  try { await API.del(`/rh/puestos/${id}`); Utils.showToast('Puesto desactivado', 'success'); await cargarCatalogos(); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); }
}
async function reactivarPuesto(id) { try { await API.put(`/rh/puestos/${id}/reactivar`, {}); Utils.showToast('Puesto reactivado', 'success'); await cargarCatalogos(); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); } }

function abrirOrganizacion(areaId = null, personaId = null, puestoId = null) {
  const item = personaId == null ? null : state.organizacion.find(value => Number(value.personaId) === Number(personaId));
  const selectedAreaId = areaId || item?.areaId || null;
  const selectedPuestoId = puestoId || item?.puestoId || null;
  state.editOrgPersonaId = item?.personaId || null;
  fillSelect('rhOrgPersona', state.personas, 'idPersona', value => `${value.nombre || ''} ${value.apellido || ''} · ${value.usuario}`);
  fillSelect('rhOrgArea', state.areas.filter(value => value.activo || Number(value.id) === Number(selectedAreaId)), 'id', value => `${value.nombre}${value.activo ? '' : ' (inactiva)'}`, '<option value="">Sin área</option>');
  document.getElementById('rhOrganizacionForm').reset(); document.getElementById('rhOrgPersona').value = item?.personaId || ''; document.getElementById('rhOrgPersona').disabled = Boolean(item); document.getElementById('rhOrgArea').value = selectedAreaId || '';
  const cargarPuestosArea = () => {
    const areaSeleccionada = Number(document.getElementById('rhOrgArea').value) || null;
    const puestos = state.puestos.filter(value => value.activo && (!areaSeleccionada || Number(value.areaId) === areaSeleccionada));
    fillSelect('rhOrgPuesto', puestos, 'id', value => value.nombre, '<option value="">Sin puesto</option>');
    if (selectedPuestoId && puestos.some(value => Number(value.id) === Number(selectedPuestoId))) document.getElementById('rhOrgPuesto').value = selectedPuestoId;
  };
  document.getElementById('rhOrgArea').onchange = cargarPuestosArea;
  cargarPuestosArea();
  document.getElementById('rhOrgFecha').value = item?.fechaIngreso || ''; modal('rhOrganizacionModal').show();
}

async function guardarOrganizacion() {
  const personaId = Number(document.getElementById('rhOrgPersona').value); if (!personaId) return Utils.showToast('Selecciona un empleado', 'warning');
  try { await API.post('/rh/organizacion', { personaId, areaId: Number(document.getElementById('rhOrgArea').value) || null, puestoId: Number(document.getElementById('rhOrgPuesto').value) || null, fechaIngreso: document.getElementById('rhOrgFecha').value || null, activo: true }); hideModal('rhOrganizacionModal'); Utils.showToast('Asignación guardada', 'success'); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function eliminarOrganizacion(personaId) {
  if (!await Utils.confirmAction('¿Quitar la asignación organizacional?', 'Confirmar acción', 'Quitar')) return;
  try { await API.del(`/rh/organizacion/${personaId}`); Utils.showToast('Asignación eliminada', 'success'); cargarTab('organizacion'); } catch (error) { Utils.showToast(error.message, 'error'); }
}

function abrirHora(id = null) {
  const item = id == null ? null : state.horas.find(value => Number(value.id) === Number(id)); state.editHoraId = item?.id || null;
  fillSelect('rhHoraPersona', state.personas, 'idPersona', value => `${value.nombre || ''} ${value.apellido || ''} · ${value.usuario}`); document.getElementById('rhHoraPersonaWrap').classList.toggle('d-none', !state.personas.length); document.getElementById('rhHoraForm').reset(); document.getElementById('rhHoraPersona').value = item?.personaId || ''; document.getElementById('rhHoraFecha').value = item?.fecha || ''; document.getElementById('rhHoraMinutos').value = item?.minutos || ''; document.getElementById('rhHoraCompensacion').value = item?.compensacion || 'DINERO'; document.getElementById('rhHoraMonto').value = item?.monto || ''; document.getElementById('rhHoraFechaCompensacion').value = item?.fechaCompensacion || ''; document.getElementById('rhHoraMotivo').value = item?.motivo || ''; actualizarCompensacionHora(); modal('rhHoraModal').show();
}

async function guardarHora() {
  const form = document.getElementById('rhHoraForm'); if (!form.reportValidity()) return;
  const body = { personaId: Number(document.getElementById('rhHoraPersona').value) || null, fecha: document.getElementById('rhHoraFecha').value, minutos: Number(document.getElementById('rhHoraMinutos').value), motivo: document.getElementById('rhHoraMotivo').value.trim(), compensacion: document.getElementById('rhHoraCompensacion').value, monto: Number(document.getElementById('rhHoraMonto').value) || null, fechaCompensacion: document.getElementById('rhHoraFechaCompensacion').value || null };
  try { if (state.editHoraId) await API.put(`/rh/horas-extras/${state.editHoraId}`, body); else await API.post('/rh/horas-extras', body); hideModal('rhHoraModal'); Utils.showToast('Hora extra guardada', 'success'); cargarTab('horas'); } catch (error) { Utils.showToast(error.message, 'error'); }
}
function actualizarCompensacionHora() { const tiempo = document.getElementById('rhHoraCompensacion')?.value === 'TIEMPO'; document.getElementById('rhHoraMontoWrap')?.classList.toggle('d-none', tiempo); document.getElementById('rhHoraFechaCompWrap')?.classList.toggle('d-none', !tiempo); document.getElementById('rhHoraMonto')?.toggleAttribute('required', !tiempo); document.getElementById('rhHoraFechaCompensacion')?.toggleAttribute('required', tiempo); }

function verHora(item) { Utils.showDialog('Hora extra', `<div class="small"><p class="mb-1"><strong>${esc(item.persona)}</strong></p><p class="mb-1">Fecha: ${Utils.formatDate(item.fecha)}</p><p class="mb-1">Tiempo: ${Math.floor(item.minutos / 60)}h ${item.minutos % 60}m</p><p class="mb-1">Compensación: ${esc(item.compensacion)}</p><p class="mb-0">Motivo: ${esc(item.motivo || 'Sin motivo')}</p></div>`); }
async function eliminarHora(id) { if (!await Utils.confirmAction('¿Eliminar esta hora extra pendiente?', 'Confirmar acción', 'Eliminar')) return; try { await API.del(`/rh/horas-extras/${id}`); Utils.showToast('Hora extra eliminada', 'success'); cargarTab('horas'); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function responderHora(id, aprobar) { if (!await Utils.confirmAction(aprobar ? '¿Aprobar esta hora extra?' : '¿Rechazar esta hora extra?', 'Confirmar acción', aprobar ? 'Aprobar' : 'Rechazar')) return; try { await API.post(`/rh/horas-extras/${id}/${aprobar ? 'aprobar' : 'rechazar'}`, {}); Utils.showToast(aprobar ? 'Hora extra aprobada' : 'Hora extra rechazada', 'success'); cargarTab('horas'); } catch (error) { Utils.showToast(error.message, 'error'); } }

function abrirFlujo(id = null) {
  const item = id == null ? null : state.flujos.find(value => Number(value.id) === Number(id)); state.editFlujoId = item?.id || null; document.getElementById('rhFlujoForm').reset(); document.getElementById('rhFlujoPasos').innerHTML = ''; document.getElementById('rhFlujoCodigo').value = item?.codigo || ''; document.getElementById('rhFlujoNombre').value = item?.nombre || ''; fillSelect('rhFlujoTipo', TIPOS_FLUJO, 'value', value => value.label, '<option value="">Selecciona un tipo</option>'); document.getElementById('rhFlujoTipo').value = item?.tipoSolicitud || ''; (item?.pasos || []).forEach(step => agregarPasoFlujo(step)); if (!item) agregarPasoFlujo(); document.querySelector('#rhFlujoModal .modal-title').textContent = item ? 'Editar flujo de aprobación' : 'Nuevo flujo de aprobación'; modal('rhFlujoModal').show();
}

function agregarPasoFlujo(step = null) {
  const container = document.getElementById('rhFlujoPasos'); const index = container.children.length + 1; const row = document.createElement('div'); row.className = 'rh-step-row'; row.innerHTML = `<div class="row g-2 align-items-end"><div class="col-md-2"><label class="form-label small">Orden</label><input class="form-control form-control-sm flow-order" type="number" min="1" value="${step?.orden || index}"></div><div class="col-md-3"><label class="form-label small">Nombre</label><input class="form-control form-control-sm flow-name" required value="${esc(step?.nombre || `Paso ${index}`)}"></div><div class="col-md-3"><label class="form-label small">Tipo</label><select class="form-select form-select-sm flow-type"><option value="PERSONA">Persona</option><option value="ROL">Rol</option><option value="RESPONSABLE_AREA">Responsable de área</option></select></div><div class="col-md-3"><label class="form-label small">Aprobador</label><select class="form-select form-select-sm flow-ref" required></select></div><div class="col-md-1"><button type="button" class="btn btn-sm btn-outline-danger flow-remove" title="Eliminar"><i class="fas fa-trash"></i></button></div><div class="col-md-4"><label class="form-label small">Regla</label><select class="form-select form-select-sm flow-mode"><option value="UNO">Cualquiera de los aprobadores</option><option value="TODOS">Todos / cantidad requerida</option></select></div><div class="col-md-3"><label class="form-label small">Aprobaciones requeridas</label><input class="form-control form-control-sm flow-required" type="number" min="1" value="${step?.aprobacionesRequeridas || 1}"></div></div>`;
  container.appendChild(row); const type = row.querySelector('.flow-type'); const ref = row.querySelector('.flow-ref'); const mode = row.querySelector('.flow-mode'); type.value = step?.tipoAprobador || 'PERSONA'; mode.value = step?.modo || 'UNO'; const update = () => { const list = type.value === 'PERSONA' ? state.personas.map(value => ({ id: value.idPersona, label: `${value.nombre || ''} ${value.apellido || ''}` })) : type.value === 'ROL' ? state.roles.map(value => ({ id: value.idRol, label: value.nombre })) : state.areas.filter(value => value.activo).map(value => ({ id: value.id, label: value.nombre })); ref.innerHTML = list.map(value => `<option value="${value.id}">${esc(value.label)}</option>`).join(''); ref.value = step?.referenciaId || ''; }; type.addEventListener('change', update); row.querySelector('.flow-remove').addEventListener('click', () => row.remove()); update();
}

async function guardarFlujo() {
  const form = document.getElementById('rhFlujoForm'); if (!form.reportValidity()) return;
  const pasos = Array.from(document.querySelectorAll('#rhFlujoPasos .rh-step-row')).map(row => ({ orden: Number(row.querySelector('.flow-order').value), nombre: row.querySelector('.flow-name').value.trim(), tipoAprobador: row.querySelector('.flow-type').value, referenciaId: Number(row.querySelector('.flow-ref').value), modo: row.querySelector('.flow-mode').value, aprobacionesRequeridas: Number(row.querySelector('.flow-required').value) || 1 }));
  if (!pasos.length || pasos.some(step => !step.referenciaId)) return Utils.showToast('Completa todos los aprobadores del flujo', 'warning');
  const body = { codigo: document.getElementById('rhFlujoCodigo').value.trim(), nombre: document.getElementById('rhFlujoNombre').value.trim(), tipoSolicitud: document.getElementById('rhFlujoTipo').value.trim(), descripcion: '', activo: true, pasos };
  try { if (state.editFlujoId) await API.put(`/rh/flujos/${state.editFlujoId}`, body); else await API.post('/rh/flujos', body); hideModal('rhFlujoModal'); await cargarCatalogos(); Utils.showToast('Flujo guardado', 'success'); cargarTab('flujos'); } catch (error) { Utils.showToast(error.message, 'error'); }
}

function verFlujo(item) { const steps = (item.pasos || []).map(step => `<li>${esc(step.orden)}. ${esc(step.nombre)} — ${esc(step.tipoAprobador)} #${esc(step.referenciaId)} (${esc(step.modo)})</li>`).join(''); Utils.showDialog('Flujo: ' + esc(item.nombre), `<ul class="small ps-3 mb-0">${steps || '<li>Sin pasos</li>'}</ul>`); }
async function eliminarFlujo(id) { if (!await Utils.confirmAction('¿Desactivar este flujo?', 'Confirmar acción', 'Desactivar')) return; try { await API.del(`/rh/flujos/${id}`); Utils.showToast('Flujo desactivado', 'success'); await cargarCatalogos(); cargarTab('flujos'); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function reactivarFlujo(id) { try { await API.put(`/rh/flujos/${id}/reactivar`, {}); Utils.showToast('Flujo reactivado', 'success'); await cargarCatalogos(); cargarTab('flujos'); } catch (error) { Utils.showToast(error.message, 'error'); } }

function subirCompendio() { abrirModalCompendio(); }
async function verCompendio(id) { const item = state.compendio.find(value => Number(value.id) === Number(id)); if (!item) return; try { const blob = await API.download(item.descargaUrl); const url = URL.createObjectURL(blob); window.open(url, '_blank', 'noopener,noreferrer'); setTimeout(() => URL.revokeObjectURL(url), 60000); } catch (error) { Utils.showToast(error.message, 'error'); } }
function abrirModalCompendio(item = null, reemplazar = false) {
  state.editCompendioId = item?.id || null; state.reemplazarCompendio = Boolean(reemplazar);
  const form = document.getElementById('rhCompendioForm'); form?.reset();
  document.getElementById('rhCompendioModalTitle').textContent = reemplazar ? 'Reemplazar documento' : item ? 'Editar documento' : 'Publicar documento';
  document.getElementById('rhCompendioTitulo').value = item?.titulo || '';
  document.getElementById('rhCompendioCategoria').value = item?.categoria || '';
  document.getElementById('rhCompendioDescripcion').value = item?.descripcion || '';
  document.getElementById('rhCompendioLectura').checked = Boolean(item?.requiereLectura);
  document.getElementById('rhCompendioFirma').checked = Boolean(item?.requiereFirma);
  document.getElementById('rhCompendioRelacionado').value = item?.tipoDocumentoRelacionado || '';
  document.getElementById('rhCompendioArchivo').required = !item || reemplazar;
  document.getElementById('rhCompendioArchivoHelp').textContent = reemplazar ? 'El archivo nuevo se publicará como la siguiente versión y las firmas deberán realizarse nuevamente.' : item ? 'Déjalo vacío para conservar el archivo actual.' : 'Preferentemente PDF si requiere firma.';
  modal('rhCompendioModal').show();
}
function editarCompendio(item) { abrirModalCompendio(item, false); }
function reemplazarCompendio(item) { abrirModalCompendio(item, true); }
async function guardarCompendio() {
  const form = document.getElementById('rhCompendioForm'); if (!form.reportValidity()) return;
  const file = document.getElementById('rhCompendioArchivo').files?.[0];
  const payload = { titulo: document.getElementById('rhCompendioTitulo').value.trim(), categoria: document.getElementById('rhCompendioCategoria').value.trim(), descripcion: document.getElementById('rhCompendioDescripcion').value.trim(), publicado: true, requiereLectura: document.getElementById('rhCompendioLectura').checked, requiereFirma: document.getElementById('rhCompendioFirma').checked, tipoDocumentoRelacionado: document.getElementById('rhCompendioRelacionado').value || null };
  try {
    if (!state.editCompendioId) { const data = new FormData(); Object.entries(payload).forEach(([key, value]) => data.append(key, value == null ? '' : String(value))); data.append('archivo', file, file.name); await API.upload('/rh/compendio', data); Utils.showToast('Documento publicado', 'success'); }
    else if (state.reemplazarCompendio) { const data = new FormData(); Object.entries(payload).forEach(([key, value]) => data.append(key, value == null ? '' : String(value))); data.append('archivo', file, file.name); await API.upload(`/rh/compendio/${state.editCompendioId}/reemplazar`, data); Utils.showToast('Nueva versión publicada', 'success'); }
    else { await API.put(`/rh/compendio/${state.editCompendioId}`, payload); Utils.showToast('Información actualizada', 'success'); }
    hideModal('rhCompendioModal'); cargarTab('compendio');
  } catch (error) { Utils.showToast(error.message, 'error'); }
}
async function verHistorialCompendio(id) { try { const items = await API.get(`/rh/compendio/${id}/historial`); Utils.showDialog('Historial de versiones', `<div class="small">${(items || []).map(item => `<div class="border-bottom py-2"><strong>v${item.version}</strong> · ${esc(item.nombreArchivo)}<br><span class="text-muted">${item.vigente ? 'Vigente' : 'Histórica'} · ${item.fechaPublicacion ? Utils.formatDateTime(item.fechaPublicacion) : ''}</span></div>`).join('') || 'Sin historial'}</div>`); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function eliminarCompendio(id) { if (!await Utils.confirmAction('¿Eliminar este documento del compendio?', 'Confirmar acción', 'Eliminar')) return; try { await API.del(`/rh/compendio/${id}`); Utils.showToast('Documento eliminado', 'success'); cargarTab('compendio'); } catch (error) { Utils.showToast(error.message, 'error'); } }

function fillSelect(id, items, key, label, empty = '') { const select = document.getElementById(id); if (!select) return; select.innerHTML = empty; items.forEach(item => { const option = document.createElement('option'); option.value = item[key]; option.textContent = label(item); select.appendChild(option); }); }
