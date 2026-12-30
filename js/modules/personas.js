let state = { data: [], currentPage: 0, totalPages: 0, pageSize: 10, editingId: null, verInactivas: false, detallePersonaId: null, documentosPersonaId: null, tiposDocumento: [], documentos: [], cameraStream: null, cameraTipo: null, subiendoDocumento: false, firmaTipo: null, firmaDibujando: false };
let roles = [];
let permisosPorModulo = {};

export function init() {
  bindEvents();
  configurarInteraccionFirma();
  cargarPersonas(0);
  cargarRolesYPermisos();
}

function bindEvents() {
  if (!Utils.hasPermiso('PERSONAS_CREAR')) {
    const btn = document.getElementById('btnNuevaPersona');
    if (btn) btn.style.display = 'none';
  }
  document.getElementById('btnNuevaPersona')?.addEventListener('click', () => abrirModal(null));
  document.getElementById('btnGuardarFirmaDocumento')?.addEventListener('click', guardarFirmaDocumento);
  document.getElementById('btnLimpiarFirmaDocumento')?.addEventListener('click', limpiarFirmaDocumento);
  document.getElementById('btnGuardarPersona')?.addEventListener('click', guardarPersona);
  document.getElementById('personaSueldoSemanal')?.addEventListener('input', actualizarSueldoHoraAutomatico);
  document.querySelectorAll('.horario-persona-dia input[type="time"]').forEach(input => input.addEventListener('input', actualizarSueldoHoraAutomatico));
  document.getElementById('tablePersonasBody')?.addEventListener('click', handleTableClick);
  document.getElementById('buscarPersonas')?.addEventListener('input', Utils.debounce(() => cargarPersonas(0), 300));
  document.getElementById('personaPermisosAdicionales')?.addEventListener('change', e => {
    if (e.target.classList.contains('permiso-modulo-check')) seleccionarModuloPermiso(e.target);
  });
  document.getElementById('btnTogglePersonasInactivas')?.addEventListener('click', () => {
    state.verInactivas = !state.verInactivas;
    const btn = document.getElementById('btnTogglePersonasInactivas');
    if (btn) btn.innerHTML = state.verInactivas ? '<i class="fas fa-eye-slash me-1"></i> Mostrar activos' : '<i class="fas fa-eye me-1"></i> Mostrar inactivos';
    cargarPersonas(0);
  });
  document.getElementById('btnDetalleEditarPersona')?.addEventListener('click', () => {
    if (state.detallePersonaId) {
      new bootstrap.Modal(document.getElementById('personaDetalleModal'))?.hide();
      abrirModal(state.detallePersonaId);
    }
  });
  document.getElementById('btnCerrarCamaraDocumento')?.addEventListener('click', detenerCamaraDocumento);
  document.getElementById('btnCapturarDocumento')?.addEventListener('click', capturarDocumento);
  document.getElementById('personaDocumentosModal')?.addEventListener('hidden.bs.modal', detenerCamaraDocumento);
  document.querySelectorAll('.horario-persona-dia .hp-activo').forEach(check => check.addEventListener('change', () => {
    const row = check.closest('.horario-persona-dia');
    row.querySelectorAll('input[type="time"]').forEach(input => { input.disabled = !check.checked; if (!check.checked) input.value = ''; });
    actualizarSueldoHoraAutomatico();
  }));
}

async function cargarRolesYPermisos() {
  try {
    const [rolesResp, permisosResp] = await Promise.all([
      API.get('/roles'),
      API.get('/roles/permisos'),
    ]);
    roles = rolesResp || [];
    permisosPorModulo = permisosResp || {};
    cargarSelectRoles();
  } catch (err) {
    console.warn('No se pudieron cargar roles/permisos', err);
  }
}

function cargarSelectRoles() {
  const sel = document.getElementById('personaRol');
  if (!sel) return;
  sel.innerHTML = (roles || [])
    .map(r => `<option value="${r.idRol}" ${r.activo === false ? 'disabled' : ''}>${Utils.esc(r.nombre)}${r.activo === false ? ' (Inactivo)' : ''}</option>`)
    .join('');
  Utils.makeSearchableSelect('personaRol');
}

function permisosDelRol(idRol) {
  const rol = (roles || []).find(r => r.idRol === Number(idRol));
  return rol && rol.permisos ? rol.permisos : [];
}

async function cargarPersonas(page) {
  state.currentPage = page;
  try {
    const activaParam = state.verInactivas ? '' : '&activa=true';
    const texto = document.getElementById('buscarPersonas')?.value.trim() || '';
    const busquedaParam = texto ? '&search=' + encodeURIComponent(texto) : '';
    const result = await API.get('/personas?page=' + page + '&size=' + state.pageSize + '&sort=idPersona,DESC' + activaParam + busquedaParam);
    state.data = result.content;
    state.totalPages = result.totalPages;
    renderTable();
    renderPagination();
  } catch (err) { Utils.showToast(err.message, 'error'); }
}

function renderTable() {
  const tbody = document.getElementById('tablePersonasBody');
  if (!tbody) return;

  if (!state.data || state.data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-users"></i><p>No hay usuarios</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = state.data.map(p => `<tr class="${p.activa ? '' : 'inactive-row'}">
    <td>${Utils.esc(p.nombre)} ${Utils.esc(p.apellido)}</td>
    <td>${Utils.esc(p.usuario)}</td>
    <td><span class="badge bg-primary-light text-primary">${p.rol && p.rol.nombre ? Utils.esc(p.rol.nombre) : '-'}</span></td>
    <td>${Utils.formatDate(p.fechaRegistro)}</td>
    <td><span class="badge-status ${p.activa ? 'badge-active' : 'badge-inactive'}">${p.activa ? 'Activo' : 'Inactivo'}</span></td>
    <td class="acciones-cell">
      <button type="button" class="btn-kebab-toggle kebab-trigger" data-id="${p.idPersona}" title="Acciones"><i class="fas fa-ellipsis-v"></i></button>
    </td>
  </tr>`).join('');
}

function renderPagination() {
  const container = document.getElementById('paginationPersonas');
  if (!container) return;
  if (state.totalPages <= 1) { container.innerHTML = ''; return; }

  let html = '<nav><ul class="pagination pagination-sm justify-content-center mb-0">';
  html += `<li class="page-item ${state.currentPage === 0 ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${state.currentPage - 1}"><i class="fas fa-chevron-left"></i></a></li>`;
  for (let i = 0; i < state.totalPages; i++) {
    if (i === 0 || i === state.totalPages - 1 || (i >= state.currentPage - 2 && i <= state.currentPage + 2)) {
      html += `<li class="page-item ${i === state.currentPage ? 'active' : ''}"><a class="page-link" href="#" data-page="${i}">${i + 1}</a></li>`;
    } else if (i === state.currentPage - 3 || i === state.currentPage + 3) {
      html += `<li class="page-item disabled"><a class="page-link" href="#">...</a></li>`;
    }
  }
  html += `<li class="page-item ${state.currentPage === state.totalPages - 1 ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${state.currentPage + 1}"><i class="fas fa-chevron-right"></i></a></li>`;
  html += '</ul></nav>';
  container.innerHTML = html;

  container.querySelectorAll('[data-page]').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      const page = parseInt(el.dataset.page);
      if (page >= 0 && page < state.totalPages) cargarPersonas(page);
    });
  });
}

function handleTableClick(e) {
  const kebab = e.target.closest('.kebab-trigger');
  if (kebab) {
    e.preventDefault();
    abrirAccionesPersona(kebab, parseInt(kebab.dataset.id));
    return;
  }
  const btn = e.target.closest('.btn-action');
  if (!btn) return;
  const id = parseInt(btn.dataset.id);
  if (btn.dataset.action === 'edit') abrirModal(id);
  else if (btn.dataset.action === 'delete') confirmarEliminar(id);
}

function abrirAccionesPersona(anchor, id) {
  const p = (state.data || []).find(x => x.idPersona === id);
  const activa = !p || p.activa !== false;
  const items = [
    { icon: 'fa-eye', text: 'Ver', color: 'var(--info)', onClick: () => abrirDetallePersona(id) },
  ];
  if (Utils.hasPermiso('PERSONAS_DOCUMENTOS_VER') || Utils.hasPermiso('RH_COMPENDIO_FIRMAR')) {
    items.push({ icon: 'fa-folder-open', text: 'Ver documentos', color: 'var(--primary)', onClick: () => abrirDocumentos(id) });
  }
  if (Utils.hasPermiso('PERSONAS_EDITAR')) {
    items.push({ icon: 'fa-edit', text: 'Editar', color: 'var(--primary)', onClick: () => abrirModal(id) });
  }
  if (Utils.hasPermiso('PERSONAS_ELIMINAR')) {
    items.push(activa
      ? { danger: true, icon: 'fa-user-slash', text: 'Desactivar', onClick: () => confirmarEliminar(id) }
      : { icon: 'fa-user-check', text: 'Reactivar', color: 'var(--success)', onClick: () => reactivarPersona(id) });
  }
  Utils.abrirMenuKebab(anchor, items);
}

function abrirDetallePersona(id) {
  const p = (state.data || []).find(x => x.idPersona === id);
  if (!p) { Utils.showToast('Usuario no encontrado', 'warning'); return; }
  state.detallePersonaId = id;

  const info = '<div class="mb-1"><span class="text-muted">Nombre:</span> <strong>' + Utils.esc(p.nombre + ' ' + p.apellido) + '</strong></div>' +
    '<div class="mb-1"><span class="text-muted">Usuario:</span> ' + Utils.esc(p.usuario) + '</div>' +
    '<div class="mb-1"><span class="text-muted">Rol base:</span> ' + Utils.esc(p.rol && p.rol.nombre ? p.rol.nombre : '-') + '</div>' +
    '<div class="mb-1"><span class="text-muted">Registro:</span> ' + (p.fechaRegistro ? Utils.formatDateTime(p.fechaRegistro) : '-') + '</div>' +
    '<div class="mb-0"><span class="text-muted">Estado:</span> ' + (p.activa === false ? '<span class="text-danger">Inactivo</span>' : '<span class="text-success">Activo</span>') + '</div>';
  document.getElementById('personaDetalleInfo').innerHTML = info;

  const basePermisos = permisosDelRol(p.rol ? p.rol.idRol : null);
  const permisosMap = {};
  Object.values(permisosPorModulo || {}).forEach(list => {
    (list || []).forEach(perm => { permisosMap[perm.idPermiso] = perm; });
  });
  const listaPermisos = basePermisos.map(clave => {
    const perm = Object.values(permisosMap).find(x => x.clave === clave);
    return { nombre: perm ? perm.nombre : clave, adicional: false };
  });
  (p.permisosAdicionales || []).forEach(idp => {
    const perm = permisosMap[Number(idp)];
    if (perm && !listaPermisos.some(l => l.nombre === perm.nombre)) {
      listaPermisos.push({ nombre: perm.nombre, adicional: true });
    }
  });
  if (listaPermisos.length === 0) {
    document.getElementById('personaDetallePermisos').innerHTML = '<span class="text-muted">Sin permisos adicionales</span>';
    return;
  }
  document.getElementById('personaDetallePermisos').innerHTML = listaPermisos.map(l =>
    '<div class="mb-1 d-flex align-items-center gap-2">' +
    (l.adicional ? '<span class="badge bg-success" style="font-size:0.65rem">adicional</span>' : '<span class="badge bg-secondary" style="font-size:0.65rem">rol</span>') +
    '<span>' + Utils.esc(l.nombre) + '</span></div>').join('');

  new bootstrap.Modal(document.getElementById('personaDetalleModal')).show();
}

async function reactivarPersona(id) {
  const p = (state.data || []).find(x => x.idPersona === id);
  if (!p) return;
  const confirmed = await Utils.confirmAction('Reactivar este usuario?', 'Confirmar', 'Reactivar');
  if (!confirmed) return;
  try {
    await API.put('/personas/' + id, {
      nombre: p.nombre || '',
      apellido: p.apellido || '',
      usuario: p.usuario || '',
      password: '',
      idRol: p.rol ? p.rol.idRol : null,
      permisosAdicionales: p.permisosAdicionales || [],
      activa: true,
    });
    Utils.showToast('Usuario reactivado', 'success');
    cargarPersonas(state.currentPage);
  } catch (err) { Utils.showToast(err.message, 'error'); }
}

function renderPermisosAdicionales(idRol, seleccionados) {
  const container = document.getElementById('personaPermisosAdicionales');
  if (!container) return;

  if (!permisosPorModulo || Object.keys(permisosPorModulo).length === 0) {
    container.innerHTML = '<div class="text-muted small">No hay permisos disponibles</div>';
    return;
  }

  const permisosRol = permisosDelRol(idRol);
  const baseClaves = new Set(permisosRol || []);

  let html = '';
  for (const [modulo, permisos] of Object.entries(permisosPorModulo)) {
    const hayBase = permisos.some(p => baseClaves.has(p.clave));
    const hayAdicional = permisos.some(p => !baseClaves.has(p.clave));
    if (!hayBase && !hayAdicional) continue;

    html += `<div class="permiso-grupo mb-2" data-modulo="${Utils.esc(modulo)}">
      <div class="permiso-grupo-header d-flex align-items-center gap-2 mb-1">
        <input type="checkbox" class="form-check-input permiso-modulo-check" data-modulo="${Utils.esc(modulo)}">
        <span>${Utils.esc(modulo)}</span>
        ${hayBase ? '<small class="text-muted fw-normal">(incluye permisos del rol base)</small>' : ''}
      </div>
      <div class="permiso-grupo-items">`;
    permisos.forEach(p => {
      const esBase = baseClaves.has(p.clave);
      let checked = '';
      let disabledAttr = '';
      let extraClass = '';
      let title = '';
      if (esBase) {
        checked = 'checked';
        disabledAttr = 'disabled';
        extraClass = ' permiso-item-base';
        title = 'Ya incluido en el rol base';
      } else if ((seleccionados || []).includes(p.idPermiso)) {
        checked = 'checked';
      }
      html += `<label class="permiso-item${extraClass}" title="${title}">
        <input type="checkbox" class="form-check-input permiso-check" data-modulo="${Utils.esc(modulo)}" data-id="${p.idPermiso}" ${checked} ${disabledAttr}>
        <span>${Utils.esc(p.nombre)}</span>
        ${esBase ? '<small class="text-muted"><i class="fas fa-lock ms-1"></i></small>' : ''}
      </label>`;
    });
    html += `</div></div>`;
  }

  container.innerHTML = html || '<div class="text-muted small">No hay permisos disponibles</div>';
  sincronizarChecksModulosPermiso(container);
}

function sincronizarChecksModulosPermiso(container) {
  if (!container) return;
  container.querySelectorAll('.permiso-grupo').forEach(grupo => {
    const checks = grupo.querySelectorAll('.permiso-check:not(:disabled)');
    const moduloCheck = grupo.querySelector('.permiso-modulo-check');
    if (!moduloCheck) return;
    const total = checks.length;
    const marcados = Array.from(checks).filter(c => c.checked).length;
    moduloCheck.checked = total > 0 && marcados === total;
    moduloCheck.indeterminate = marcados > 0 && marcados < total;
  });
}

function seleccionarModuloPermiso(moduloCheck) {
  const grupo = moduloCheck.closest('.permiso-grupo');
  if (!grupo) return;
  const checked = moduloCheck.checked;
  grupo.querySelectorAll('.permiso-check:not(:disabled)').forEach(cb => cb.checked = checked);
  sincronizarChecksModulosPermiso(grupo.closest('#personaPermisosAdicionales'));
}

async function abrirModal(id) {
  if (!roles || roles.length === 0) await cargarRolesYPermisos();
  state.editingId = id;
  const modal = new bootstrap.Modal(document.getElementById('personaModal'));
  document.getElementById('personaModalTitle').textContent = id ? 'Editar Usuario' : 'Nuevo Usuario';
  document.getElementById('formPersona').reset();
  document.getElementById('personaId').value = '';
  document.getElementById('personaUsuario').readOnly = false;
  cargarSelectRoles();

  if (id) {
    const p = state.data.find(p => p.idPersona === id);
    if (p) {
      document.getElementById('personaId').value = p.idPersona;
      document.getElementById('personaNombre').value = p.nombre || '';
      document.getElementById('personaApellido').value = p.apellido || '';
      document.getElementById('personaUsuario').value = p.usuario || '';
       const rolSelect = document.getElementById('personaRol');
       const rolId = p.rol && p.rol.idRol != null ? String(p.rol.idRol) : '';
       rolSelect.value = rolId;
       const rolInput = rolSelect.parentElement?.querySelector('.searchable-input');
       const rolOption = Array.from(rolSelect.options).find(option => option.value === rolId);
       if (rolInput) rolInput.value = rolOption ? rolOption.textContent : '';
      document.getElementById('personaPassword').required = false;
       document.getElementById('personaActiva').checked = p.activa !== false;
       document.getElementById('personaSueldoSemanal').value = p.sueldoSemanal ?? '';
       document.getElementById('personaSueldoHora').value = p.sueldoHora ?? '';
       limpiarEditorHorario();
       actualizarSueldoHoraAutomatico();
       try { const assignment = await API.horarioEmpleado(id); cargarEditorHorario(assignment?.horario); } catch (_) {}
      renderPermisosAdicionales(p.rol ? p.rol.idRol : null, p.permisosAdicionales || []);
    }
  } else {
    document.getElementById('personaPassword').required = true;
    document.getElementById('personaActiva').checked = true;
    document.getElementById('personaSueldoSemanal').value = '';
    document.getElementById('personaSueldoHora').value = '';
    limpiarEditorHorario();
    const primerRol = (roles || [])[0];
    renderPermisosAdicionales(primerRol ? primerRol.idRol : null, []);
  }

  const sel = document.getElementById('personaRol');
  sel.onchange = () => {
    const seleccionados = Array.from(document.querySelectorAll('#personaPermisosAdicionales .permiso-check:checked:not(:disabled)'))
      .map(cb => Number(cb.dataset.id));
    renderPermisosAdicionales(sel.value, seleccionados);
  };

  modal.show();
}

async function guardarPersona() {
  const data = {
    nombre: document.getElementById('personaNombre').value.trim(),
    apellido: document.getElementById('personaApellido').value.trim(),
    usuario: document.getElementById('personaUsuario').value.trim(),
    password: document.getElementById('personaPassword').value,
    idRol: Number(document.getElementById('personaRol').value),
    permisosAdicionales: Array.from(document.querySelectorAll('.permiso-check:checked:not(:disabled)'))
      .map(cb => Number(cb.dataset.id)),
    activa: document.getElementById('personaActiva').checked,
    sueldoSemanal: Number(document.getElementById('personaSueldoSemanal').value) || 0,
  };

  if (!data.nombre || !data.apellido || !data.usuario) {
    Utils.showToast('Nombre, apellido y correo IONOS son obligatorios', 'warning');
    return;
  }
  if (!data.idRol) {
    Utils.showToast('Selecciona un rol base', 'warning');
    return;
  }
  if (!state.editingId && !data.password) {
    Utils.showToast('La contraseña es obligatoria', 'warning');
    return;
  }

  let expedientePendienteId = null;
  try {
    const horario = obtenerHorarioUsuario(data.usuario);
    const sueldoHora = calcularSueldoHora(data.sueldoSemanal, horario);
    document.getElementById('personaSueldoHora').value = sueldoHora || '';
    if (state.editingId) {
      await API.put('/personas/' + state.editingId, data);
      await guardarHorarioUsuario(state.editingId, horario);
      Utils.showToast('Usuario actualizado', 'success');
    } else {
      const created = await API.post('/personas', data);
      const newId = created?.idPersona;
      if (created?.usuario) {
        data.usuario = created.usuario;
        if (horario) horario.nombre = 'Horario - ' + created.usuario;
        document.getElementById('personaUsuario').value = created.usuario;
      }
      if (newId && horario?.dias?.length) await guardarHorarioUsuario(newId, horario);
      Utils.showToast('Usuario creado', 'success');
      if (newId && (Utils.hasPermiso('PERSONAS_DOCUMENTOS_VER') || Utils.hasPermiso('RH_COMPENDIO_FIRMAR')) && Utils.hasPermiso('PERSONAS_DOCUMENTOS_SUBIR')) {
        const subirDocumentos = await Utils.confirmAction('¿Deseas subir ahora los documentos del empleado?', 'Expediente del empleado', 'Subir documentos');
        if (subirDocumentos) expedientePendienteId = newId;
      }
    }
    const personaModal = document.getElementById('personaModal');
    if (expedientePendienteId && personaModal) {
      personaModal.addEventListener('hidden.bs.modal', () => abrirDocumentos(expedientePendienteId), { once: true });
    }
    bootstrap.Modal.getInstance(personaModal)?.hide();
    cargarPersonas(state.currentPage);
  } catch (err) { Utils.showToast(err.message, 'error'); }
}

function actualizarUsuarioAutomatico() {
  if (state.editingId) return;
  const nombre = document.getElementById('personaNombre')?.value.trim() || '';
  const apellido = document.getElementById('personaApellido')?.value.trim() || '';
  const primerNombre = normalizarUsuario(nombre.split(/\s+/)[0] || '');
  const primerApellido = normalizarUsuario(apellido.split(/\s+/)[0] || '');
  if (!primerNombre || !primerApellido) {
    document.getElementById('personaUsuario').value = '';
    return;
  }
  const base = primerNombre.charAt(0) + primerApellido;
  const existentes = new Set((state.data || []).map(p => String(p.usuario || '').toLowerCase()));
  let usuario = base;
  let consecutivo = 2;
  while (existentes.has(usuario.toLowerCase())) usuario = base + consecutivo++;
  document.getElementById('personaUsuario').value = usuario;
}

function normalizarUsuario(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function actualizarSueldoHoraAutomatico() {
  const semanal = Number(document.getElementById('personaSueldoSemanal')?.value) || 0;
  let minutos = 0;
  document.querySelectorAll('.horario-persona-dia').forEach(row => {
    if (!row.querySelector('.hp-activo')?.checked) return;
    const entrada = convertirHoraAMinutos(row.querySelector('.hp-entrada')?.value);
    const salida = convertirHoraAMinutos(row.querySelector('.hp-salida')?.value);
    if (entrada == null || salida == null || salida <= entrada) return;
    let jornada = salida - entrada;
    const breakInicio = convertirHoraAMinutos(row.querySelector('.hp-break-in')?.value);
    const breakFin = convertirHoraAMinutos(row.querySelector('.hp-break-out')?.value);
    if (breakInicio != null && breakFin != null && breakFin > breakInicio) jornada -= breakFin - breakInicio;
    if (jornada > 0) minutos += jornada;
  });
  const horas = minutos / 60;
  document.getElementById('personaSueldoHora').value = semanal > 0 && horas > 0 ? (semanal / horas).toFixed(2) : '';
}

function calcularSueldoHora(sueldoSemanal, horario) {
  const minutos = (horario?.dias || []).reduce((total, dia) => {
    const entrada = convertirHoraAMinutos(dia.entrada);
    const salida = convertirHoraAMinutos(dia.salida);
    if (entrada == null || salida == null || salida <= entrada) return total;
    const descansos = (dia.breaks || []).reduce((sum, descanso) => {
      const inicio = convertirHoraAMinutos(descanso.inicio);
      const fin = convertirHoraAMinutos(descanso.fin);
      return inicio != null && fin != null && fin > inicio ? sum + fin - inicio : sum;
    }, 0);
    return total + Math.max(0, salida - entrada - descansos);
  }, 0);
  const horas = minutos / 60;
  return Number(sueldoSemanal) > 0 && horas > 0 ? Number((Number(sueldoSemanal) / horas).toFixed(2)) : 0;
}

function convertirHoraAMinutos(value) {
  if (!value) return null;
  const [horas, minutos] = String(value).split(':').map(Number);
  return Number.isFinite(horas) && Number.isFinite(minutos) ? horas * 60 + minutos : null;
}

function limpiarEditorHorario() {
  document.querySelectorAll('.horario-persona-dia').forEach(row => {
    const check = row.querySelector('.hp-activo');
    check.checked = false;
    row.querySelectorAll('input[type="time"]').forEach(input => { input.value = ''; input.disabled = true; });
  });
}

function cargarEditorHorario(horario) {
  limpiarEditorHorario();
  (horario?.dias || []).forEach(dia => {
    const row = document.querySelector(`.horario-persona-dia[data-dia="${dia.dia}"]`);
    if (!row) return;
    row.querySelector('.hp-activo').checked = true;
    row.querySelector('.hp-entrada').value = (dia.entrada || '').substring(0, 5);
    row.querySelector('.hp-salida').value = (dia.salida || '').substring(0, 5);
    row.querySelector('.hp-break-in').value = (dia.breaks?.[0]?.inicio || '').substring(0, 5);
    row.querySelector('.hp-break-out').value = (dia.breaks?.[0]?.fin || '').substring(0, 5);
    row.querySelectorAll('input[type="time"]').forEach(input => input.disabled = false);
  });
  actualizarSueldoHoraAutomatico();
}

function obtenerHorarioUsuario(nombreUsuario) {
  const dias = [];
  document.querySelectorAll('.horario-persona-dia').forEach(row => {
    const activo = row.querySelector('.hp-activo').checked;
    if (!activo) return;
    const entrada = row.querySelector('.hp-entrada').value;
    const salida = row.querySelector('.hp-salida').value;
    const breakInicio = row.querySelector('.hp-break-in').value;
    const breakFin = row.querySelector('.hp-break-out').value;
    if (!entrada || !salida || entrada >= salida) throw new Error('Completa correctamente la entrada y salida de ' + row.dataset.dia);
    if ((breakInicio && !breakFin) || (!breakInicio && breakFin) || (breakInicio && breakInicio >= breakFin)) throw new Error('El descanso de ' + row.dataset.dia + ' es inválido');
    dias.push({ dia: row.dataset.dia, entrada, salida, breaks: breakInicio ? [{ inicio: breakInicio, fin: breakFin }] : [] });
  });
  return dias.length ? { nombre: 'Horario - ' + nombreUsuario, dias } : null;
}

async function guardarHorarioUsuario(personaId, horarioData) {
  if (!horarioData?.dias?.length) {
    await API.del('/personas/' + personaId + '/horario');
    return;
  }
  const horario = await API.post('/horarios', horarioData);
  await API.guardarHorarioEmpleado(personaId, { horarioId: horario.idHorario });
}

async function confirmarEliminar(id) {
  const confirmed = await Utils.confirmAction('¿Desactivar este usuario?', 'Confirmar', 'Desactivar');
  if (!confirmed) return;
  try {
    await API.del('/personas/' + id);
    Utils.showToast('Usuario desactivado', 'success');
    cargarPersonas(state.currentPage);
  } catch (err) { Utils.showToast(err.message, 'error'); }
}

async function abrirDocumentos(id) {
  if (!Utils.hasPermiso('PERSONAS_DOCUMENTOS_VER') && !Utils.hasPermiso('RH_COMPENDIO_FIRMAR')) {
    Utils.showToast('No tienes permiso para ver expedientes', 'warning');
    return;
  }
  const persona = (state.data || []).find(p => p.idPersona === Number(id));
  state.documentosPersonaId = Number(id);
  state.documentos = [];
  state.tiposDocumento = [];
  const title = document.getElementById('personaDocumentosTitle');
  const subtitle = document.getElementById('personaDocumentosSubtitle');
  if (title) title.textContent = persona ? 'Expediente de ' + persona.nombre + ' ' + persona.apellido : 'Expediente del empleado';
  if (subtitle) subtitle.textContent = persona ? persona.usuario : 'Los archivos solo están disponibles para usuarios autorizados.';
  document.getElementById('personaDocumentosGrid').innerHTML = '<div class="documentos-loading"><span class="spinner-border spinner-border-sm text-primary"></span> Cargando expediente...</div>';
  new bootstrap.Modal(document.getElementById('personaDocumentosModal')).show();
  await cargarDocumentos();
}

async function cargarDocumentos() {
  if (!state.documentosPersonaId) return;
  try {
    const [tipos, documentos] = await Promise.all([
      API.get('/personas/documentos/tipos'),
      API.get('/personas/' + state.documentosPersonaId + '/documentos'),
    ]);
    state.tiposDocumento = tipos || [];
    state.documentos = documentos || [];
    renderDocumentos();
  } catch (err) {
    document.getElementById('personaDocumentosGrid').innerHTML = '<div class="documentos-loading text-danger"><i class="fas fa-exclamation-triangle me-1"></i>' + Utils.esc(err.message) + '</div>';
  }
}

function renderDocumentos() {
  const grid = document.getElementById('personaDocumentosGrid');
  if (!grid) return;
  const documentosMap = new Map((state.documentos || []).map(d => [d.tipo, d]));
  const total = (state.tiposDocumento || []).length;
  const cargados = (state.documentos || []).filter(d => d.id || d.firmaEstado === 'FIRMADO').length;
  const progress = document.getElementById('personaDocumentosProgress');
  if (progress) progress.textContent = cargados + ' de ' + total + ' cargados';
  if (!total) { grid.innerHTML = '<div class="documentos-loading">No hay tipos de documento configurados.</div>'; return; }

  grid.innerHTML = state.tiposDocumento.map(tipo => {
    const doc = documentosMap.get(tipo.tipo);
    const hasFile = Boolean(doc?.id);
    const icon = tipo.tipo === 'FOTO' ? 'fa-camera' : tipo.tipo.includes('CURP') ? 'fa-address-card' : tipo.tipo.includes('BANCO') ? 'fa-university' : 'fa-file-alt';
    const optional = tipo.opcional ? '<span class="badge bg-light text-muted documento-status">Opcional</span>' : '';
    const linkedSignature = Boolean(doc?.firmaRequerida || doc?.documentoCompendioId);
    const firmado = doc?.firmaEstado === 'FIRMADO';
    const file = hasFile
      ? '<div class="documento-card-file" title="' + Utils.esc(doc.nombreArchivo) + '"><i class="fas fa-paperclip"></i><span class="text-truncate">' + Utils.esc(doc.nombreArchivo) + '</span></div>'
      : linkedSignature ? '<div class="documento-card-file text-warning"><i class="fas fa-signature"></i><span>Pendiente de firma</span></div>' : '<div class="documento-card-file text-muted"><i class="fas fa-clock"></i><span>Pendiente de cargar</span></div>';
    const view = hasFile ? '<button type="button" class="btn btn-outline-secondary doc-action" data-doc-action="view" data-doc-type="' + tipo.tipo + '"><i class="fas fa-eye me-1"></i> Ver</button>' : linkedSignature && doc?.documentoCompendioId ? '<button type="button" class="btn btn-outline-secondary doc-action" data-doc-action="view-linked" data-doc-type="' + tipo.tipo + '"><i class="fas fa-book-open me-1"></i> Leer</button>' : '';
    const upload = linkedSignature
      ? ((Utils.hasPermiso('PERSONAS_DOCUMENTOS_SUBIR') || Utils.hasPermiso('RH_COMPENDIO_FIRMAR')) && !firmado ? '<button type="button" class="btn btn-primary doc-action" data-doc-action="sign" data-doc-type="' + tipo.tipo + '"><i class="fas fa-signature me-1"></i> Firmar documento</button>' : '')
      : Utils.hasPermiso('PERSONAS_DOCUMENTOS_SUBIR')
      ? '<button type="button" class="btn btn-outline-primary doc-action" data-doc-action="upload" data-doc-type="' + tipo.tipo + '"><i class="fas fa-upload me-1"></i> ' + (hasFile ? 'Reemplazar' : 'Subir') + '</button><button type="button" class="btn btn-outline-primary doc-action" data-doc-action="camera" data-doc-type="' + tipo.tipo + '" title="Tomar foto"><i class="fas fa-camera"></i></button>'
      : '';
    const remove = hasFile && !linkedSignature && Utils.hasPermiso('PERSONAS_DOCUMENTOS_ELIMINAR') ? '<button type="button" class="btn btn-outline-danger doc-action" data-doc-action="delete" data-doc-type="' + tipo.tipo + '" title="Eliminar"><i class="fas fa-trash"></i></button>' : '';
    return '<article class="documento-card ' + (hasFile ? 'is-uploaded' : '') + '">' +
      '<div class="documento-card-top"><div class="documento-icon"><i class="fas ' + icon + '"></i></div><div class="documento-card-title"><strong>' + Utils.esc(tipo.etiqueta) + '</strong><small>' + (firmado ? 'Firmado ' + Utils.formatDateTime(doc.fechaActualizacion) : hasFile ? 'Actualizado ' + Utils.formatDateTime(doc.fechaActualizacion) : linkedSignature ? 'Requiere firma' : 'Sin archivo') + '</small></div>' + optional + '</div>' +
      file + '<div class="documento-card-actions">' + view + upload + remove + '</div></article>';
  }).join('');

  grid.querySelectorAll('.doc-action').forEach(button => button.addEventListener('click', () => {
    const tipo = button.dataset.docType;
    const action = button.dataset.docAction;
    if (action === 'upload') seleccionarArchivoDocumento(tipo);
    else if (action === 'camera') activarCamaraDocumento(tipo);
    else if (action === 'view') verDocumento(tipo);
    else if (action === 'view-linked') verDocumentoVinculado(tipo);
    else if (action === 'sign') abrirFirmaDocumento(tipo);
    else if (action === 'delete') eliminarDocumento(tipo);
  }));
  setDocumentosAccionesBloqueadas(state.subiendoDocumento);
}

function setDocumentosAccionesBloqueadas(bloqueadas) {
  document.querySelectorAll('#personaDocumentosGrid .doc-action, #btnCapturarDocumento').forEach(button => {
    button.disabled = Boolean(bloqueadas);
  });
}

function seleccionarArchivoDocumento(tipo) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,image/*,application/pdf';
  input.addEventListener('change', () => { if (input.files?.[0]) subirDocumento(tipo, input.files[0]); });
  input.click();
}

async function subirDocumento(tipo, archivo) {
  if (!state.documentosPersonaId || !archivo || state.subiendoDocumento) return;
  if (archivo.size > API.uploadMaxBytes) {
    Utils.showToast('El archivo "' + (archivo.name || 'seleccionado') + '" pesa ' + API.formatFileSize(archivo.size) + ' y supera el límite máximo permitido de 50 MB.', 'warning');
    return;
  }
  state.subiendoDocumento = true;
  setDocumentosAccionesBloqueadas(true);
  try {
    const form = new FormData();
    form.append('tipo', tipo);
    form.append('archivo', archivo, archivo.name || tipo.toLowerCase() + '.jpg');
    await API.upload('/personas/' + state.documentosPersonaId + '/documentos', form);
    Utils.showToast('Documento guardado correctamente', 'success');
    detenerCamaraDocumento();
    await cargarDocumentos();
  } catch (err) { Utils.showToast(err.message, 'error'); }
  finally {
    state.subiendoDocumento = false;
    setDocumentosAccionesBloqueadas(false);
  }
}

async function activarCamaraDocumento(tipo) {
  if (!navigator.mediaDevices?.getUserMedia) { Utils.showToast('Este navegador no permite usar la cámara', 'warning'); return; }
  try {
    detenerCamaraDocumento();
    state.cameraTipo = tipo;
    const tipoDocumento = (state.tiposDocumento || []).find(item => item.tipo === tipo);
    document.getElementById('documentoCameraLabel').textContent = 'Capturando: ' + (tipoDocumento?.etiqueta || tipo);
    document.getElementById('documentoCameraMessage').textContent = 'Coloca el documento dentro del encuadre.';
    document.getElementById('documentoCameraPanel').classList.remove('d-none');
    const video = document.getElementById('documentoCameraPreview');
    state.cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = state.cameraStream;
    video.classList.remove('d-none');
    document.getElementById('documentoCameraMessage')?.classList.add('d-none');
    await video.play();
  } catch (err) {
    detenerCamaraDocumento();
    Utils.showToast('No se pudo activar la cámara: ' + err.message, 'error');
  }
}

function capturarDocumento() {
  if (state.subiendoDocumento) return;
  const video = document.getElementById('documentoCameraPreview');
  if (!state.cameraStream || !video.videoWidth) { Utils.showToast('Activa la cámara antes de tomar la foto', 'warning'); return; }
  const canvas = document.getElementById('documentoCameraCanvas');
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.toBlob(blob => {
    if (!blob) { Utils.showToast('No se pudo capturar la imagen', 'error'); return; }
    subirDocumento(state.cameraTipo, new File([blob], state.cameraTipo.toLowerCase() + '-' + Date.now() + '.jpg', { type: 'image/jpeg' }));
  }, 'image/jpeg', .92);
}

function detenerCamaraDocumento() {
  state.cameraStream?.getTracks().forEach(track => track.stop());
  state.cameraStream = null;
  const video = document.getElementById('documentoCameraPreview');
  if (video) { video.pause?.(); video.srcObject = null; video.classList.add('d-none'); }
  document.getElementById('documentoCameraMessage')?.classList.remove('d-none');
  document.getElementById('documentoCameraPanel')?.classList.add('d-none');
}

async function verDocumento(tipo) {
  const doc = (state.documentos || []).find(item => item.tipo === tipo);
  if (!doc) return;
  const tab = window.open('about:blank', '_blank');
  try {
    const blob = await API.download(doc.descargaUrl);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) { if (tab) tab.close(); Utils.showToast(err.message, 'error'); }
}

async function verDocumentoVinculado(tipo) {
  const doc = (state.documentos || []).find(item => item.tipo === tipo);
  if (!doc?.documentoCompendioId) return;
  const tab = window.open('about:blank', '_blank');
  try {
    const blob = await API.download('/rh/compendio/' + doc.documentoCompendioId + '/descarga');
    const url = URL.createObjectURL(blob); if (tab) tab.location.href = url; else window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) { if (tab) tab.close(); Utils.showToast(err.message, 'error'); }
}

function prepararCanvasFirma() {
  const canvas = document.getElementById('personaFirmaCanvas');
  if (!canvas) return null;
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio);
  const context = canvas.getContext('2d'); context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.fillStyle = '#fff'; context.fillRect(0, 0, rect.width, rect.height);
  context.strokeStyle = '#173b72'; context.lineWidth = 2.2; context.lineCap = 'round'; context.lineJoin = 'round';
  return { canvas, context, rect };
}

function abrirFirmaDocumento(tipo) {
  const doc = (state.documentos || []).find(item => item.tipo === tipo);
  const tipoDocumento = (state.tiposDocumento || []).find(item => item.tipo === tipo);
  state.firmaTipo = tipo; state.firmaDibujando = false;
  document.getElementById('personaFirmaTitulo').textContent = 'Firmar ' + (tipoDocumento?.etiqueta || tipo);
  document.getElementById('personaFirmaDescripcion').textContent = doc?.documentoCompendioTitulo ? 'Firma el documento: ' + doc.documentoCompendioTitulo : 'Dibuja tu firma con el dedo, mouse o lápiz.';
  const modalElement = document.getElementById('personaFirmaModal');
  bootstrap.Modal.getOrCreateInstance(modalElement).show();
  modalElement.addEventListener('shown.bs.modal', () => prepararCanvasFirma(), { once: true });
}

function limpiarFirmaDocumento() { prepararCanvasFirma(); }

function obtenerPuntoFirma(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const touch = event.touches?.[0] || event;
  return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
}

function configurarInteraccionFirma() {
  const canvas = document.getElementById('personaFirmaCanvas'); if (!canvas) return;
  const comenzar = event => { event.preventDefault(); const context = canvas.getContext('2d'); context.beginPath(); const point = obtenerPuntoFirma(event, canvas); context.moveTo(point.x, point.y); state.firmaDibujando = true; };
  const dibujar = event => { if (!state.firmaDibujando) return; event.preventDefault(); const context = canvas.getContext('2d'); const point = obtenerPuntoFirma(event, canvas); context.lineTo(point.x, point.y); context.stroke(); };
  const terminar = () => { state.firmaDibujando = false; };
  canvas.addEventListener('mousedown', comenzar); canvas.addEventListener('mousemove', dibujar); window.addEventListener('mouseup', terminar);
  canvas.addEventListener('touchstart', comenzar, { passive: false }); canvas.addEventListener('touchmove', dibujar, { passive: false }); canvas.addEventListener('touchend', terminar);
}

async function guardarFirmaDocumento() {
  const canvas = document.getElementById('personaFirmaCanvas');
  if (!canvas || !state.documentosPersonaId || !state.firmaTipo) return;
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let marcada = false; for (let i = 0; i < pixels.length; i += 4) { if (pixels[i] < 245 || pixels[i + 1] < 245 || pixels[i + 2] < 245) { marcada = true; break; } }
  if (!marcada) return Utils.showToast('Dibuja tu firma antes de continuar', 'warning');
  const button = document.getElementById('btnGuardarFirmaDocumento'); button.disabled = true;
  try {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const form = new FormData(); form.append('firma', blob, 'firma.png');
    await API.upload('/personas/' + state.documentosPersonaId + '/documentos/' + encodeURIComponent(state.firmaTipo) + '/firmar', form);
    bootstrap.Modal.getInstance(document.getElementById('personaFirmaModal'))?.hide();
    Utils.showToast('Documento firmado correctamente', 'success'); await cargarDocumentos();
  } catch (err) { Utils.showToast(err.message, 'error'); }
  finally { button.disabled = false; }
}

async function eliminarDocumento(tipo) {
  const doc = (state.documentos || []).find(item => item.tipo === tipo);
  if (!doc || !await Utils.confirmAction('¿Eliminar este documento del expediente?', 'Eliminar documento', 'Eliminar')) return;
  try {
    await API.del('/personas/' + state.documentosPersonaId + '/documentos/' + encodeURIComponent(tipo));
    Utils.showToast('Documento eliminado', 'success');
    await cargarDocumentos();
  } catch (err) { Utils.showToast(err.message, 'error'); }
}
