let correoState = { cuenta: null, carpetas: [], carpeta: 'INBOX', pagina: 0, tamano: 25, buscar: '', hayMas: false, mensajes: [], seleccionado: null };

export function init() {
  bindEvents();
  if (!Utils.tienePermisoDeModulo('CORREOS_ENVIAR') && !Utils.hasPermiso('CORREOS_ENVIAR')) {
    const compose = document.getElementById('btnCorreoCompose');
    if (compose) compose.style.display = 'none';
  }
  cargarTodo();
}

function bindEvents() {
  if (!window._correoKeyboardReady) {
    window._correoKeyboardReady = true;
    window.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && document.getElementById('correoSearch')) {
        event.preventDefault();
        document.getElementById('correoSearch').focus();
      }
    });
  }
  document.getElementById('btnCorreoCompose')?.addEventListener('click', () => abrirRedactor());
  document.getElementById('correoPrev')?.addEventListener('click', () => { if (correoState.pagina > 0) { correoState.pagina--; cargarMensajes(); } });
  document.getElementById('correoNext')?.addEventListener('click', () => { if (correoState.hayMas) { correoState.pagina++; cargarMensajes(); } });
  document.getElementById('correoSearch')?.addEventListener('input', Utils.debounce(() => { correoState.buscar = document.getElementById('correoSearch').value.trim(); correoState.pagina = 0; cargarMensajes(); }, 350));
  document.getElementById('correoFolders')?.addEventListener('click', e => { const button = e.target.closest('[data-folder]'); if (!button) return; correoState.carpeta = button.dataset.folder; correoState.pagina = 0; correoState.seleccionado = null; renderReaderEmpty(); renderFolders(); cargarMensajes(); });
  document.getElementById('correoMessages')?.addEventListener('click', e => { const row = e.target.closest('[data-uid]'); if (row) abrirMensaje(Number(row.dataset.uid)); });
  document.getElementById('correoReader')?.addEventListener('click', manejarReaderClick);
  document.getElementById('btnCorreoSend')?.addEventListener('click', () => enviarCorreo(false));
  document.getElementById('btnCorreoDraft')?.addEventListener('click', () => enviarCorreo(true));
  document.getElementById('correoArchivos')?.addEventListener('change', () => { const files = document.getElementById('correoArchivos').files; document.getElementById('correoArchivosLabel').textContent = files.length ? Array.from(files).map(f => f.name).join(', ') : 'Sin archivos adjuntos'; });
}

async function cargarTodo() {
  try {
    const cuenta = await API.get('/correo/cuenta');
    correoState.cuenta = cuenta;
    document.getElementById('correoCuentaLabel').textContent = cuenta.correo + (cuenta.ultimoError ? ' · Revisa la conexión' : ' · IONOS');
    document.querySelector('.correo-status-dot')?.classList.toggle('correo-status-offline', Boolean(cuenta.ultimoError));
    correoState.carpetas = await API.get('/correo/carpetas') || [];
    if (correoState.carpetas.length && !correoState.carpetas.some(x => x.nombre === correoState.carpeta)) correoState.carpeta = correoState.carpetas[0].nombre;
    renderFolders();
    await cargarMensajes();
    await abrirEnlaceProfundo();
  } catch (error) {
    document.getElementById('correoCuentaLabel').textContent = 'No se pudo conectar con la cuenta';
    document.querySelector('.correo-status-dot')?.classList.add('correo-status-offline');
    document.getElementById('correoMessages').innerHTML = '<div class="correo-error"><i class="fas fa-exclamation-triangle me-1"></i>' + Utils.esc(error.message) + '</div>';
  }
}

async function abrirEnlaceProfundo() {
  const link = window.sigaCorreoDeepLink;
  if (!link || link.uid == null) return;
  delete window.sigaCorreoDeepLink;
  if (link.carpeta && correoState.carpetas.some(folder => folder.nombre === link.carpeta)) {
    correoState.carpeta = link.carpeta;
    correoState.pagina = 0;
    renderFolders();
    await cargarMensajes();
  }
  await abrirMensaje(Number(link.uid));
}

async function cargarMensajes() {
  const container = document.getElementById('correoMessages');
  if (!container) return;
  container.innerHTML = '<div class="correo-empty"><span class="correo-spinner correo-spinner-dark"></span><p>Cargando mensajes...</p></div>';
  try {
    const query = '/correo/mensajes?carpeta=' + encodeURIComponent(correoState.carpeta) + '&pagina=' + correoState.pagina + '&tamano=' + correoState.tamano + (correoState.buscar ? '&buscar=' + encodeURIComponent(correoState.buscar) : '');
    const page = await API.get(query);
    correoState.mensajes = page?.contenido || [];
    correoState.hayMas = Boolean(page?.hayMas);
    renderMessages();
    document.getElementById('correoPageLabel').textContent = 'Página ' + (correoState.pagina + 1);
    document.getElementById('correoPrev').disabled = correoState.pagina === 0;
    document.getElementById('correoNext').disabled = !correoState.hayMas;
    const folder = correoState.carpetas.find(x => x.nombre === correoState.carpeta);
    document.getElementById('correoFolderTitle').textContent = folder?.etiqueta || correoState.carpeta;
  } catch (error) { container.innerHTML = '<div class="correo-error">' + Utils.esc(error.message) + '</div>'; }
}

function renderFolders() {
  const container = document.getElementById('correoFolders');
  if (!container) return;
  const folderCount = document.getElementById('correoFolderCount');
  if (folderCount) folderCount.textContent = correoState.carpetas.length + (correoState.carpetas.length === 1 ? ' carpeta' : ' carpetas');
  container.innerHTML = correoState.carpetas.length ? correoState.carpetas.map(folder => {
    const icon = iconoCarpeta(folder);
    return '<button class="correo-folder ' + (folder.nombre === correoState.carpeta ? 'active' : '') + '" data-folder="' + Utils.esc(folder.nombre) + '"><i class="fas ' + icon + '"></i><span>' + Utils.esc(folder.etiqueta) + '</span>' + (folder.noLeidos ? '<span class="correo-folder-count">' + folder.noLeidos + '</span>' : '') + '</button>';
  }).join('') : '<div class="small text-muted p-2">No hay carpetas disponibles</div>';
}

function renderMessages() {
  const container = document.getElementById('correoMessages');
  const count = document.getElementById('correoMessageCount');
  if (count) count.textContent = correoState.mensajes.length + (correoState.mensajes.length === 1 ? ' mensaje' : ' mensajes');
  if (!correoState.mensajes.length) { container.innerHTML = '<div class="correo-empty"><div class="correo-empty-art"><i class="fas fa-inbox"></i></div><p>' + (correoState.buscar ? 'No hay coincidencias' : 'No hay mensajes en esta carpeta') + '</p></div>'; return; }
  container.innerHTML = correoState.mensajes.map(m => '<div class="correo-message ' + (m.leido ? '' : 'unread ') + (correoState.seleccionado === m.uid ? 'active' : '') + '" data-uid="' + m.uid + '">' +
    '<div class="correo-message-avatar">' + Utils.esc((m.remitenteNombre || m.remitente || '?').charAt(0).toUpperCase()) + '</div>' +
    '<div class="correo-message-main"><div class="correo-message-top"><span class="correo-message-sender">' + Utils.esc(m.remitenteNombre || m.remitente || 'Remitente desconocido') + '</span><span class="correo-message-date">' + Utils.esc(formatearFecha(m.fecha)) + '</span></div>' +
    '<div class="correo-message-bottom"><span class="correo-message-subject">' + Utils.esc(m.asunto || '(Sin asunto)') + '</span>' + (m.tieneAdjuntos ? '<i class="fas fa-paperclip text-muted small"></i>' : '') + '</div><div class="correo-message-preview">' + Utils.esc(m.vistaPrevia || 'Sin contenido') + '</div></div></div>').join('');
}

async function abrirMensaje(uid) {
  correoState.seleccionado = uid;
  renderMessages();
  const reader = document.getElementById('correoReader');
  reader.innerHTML = '<div class="correo-empty"><span class="correo-spinner correo-spinner-dark"></span><p>Abriendo mensaje...</p></div>';
  try {
    const m = await API.get('/correo/mensajes/' + uid + '?carpeta=' + encodeURIComponent(correoState.carpeta));
    renderReader(m);
    const row = correoState.mensajes.find(x => x.uid === uid);
    if (row) row.leido = true;
    renderMessages();
    notificarCorreoActualizado();
  } catch (error) { reader.innerHTML = '<div class="correo-error">' + Utils.esc(error.message) + '</div>'; }
}

function renderReader(m) {
  const attachments = (m.adjuntos || []).map(a => '<a href="#" class="correo-attachment" data-attachment="' + Utils.esc(a.id) + '" data-uid="' + m.uid + '"><i class="fas fa-paperclip"></i><span>' + Utils.esc(a.nombre) + '</span><small>(' + formatoTamano(a.tamano) + ')</small></a>').join('');
  const moveOptions = correoState.carpetas.filter(folder => folder.nombre !== correoState.carpeta).map(folder => '<option value="' + Utils.esc(folder.nombre) + '">' + Utils.esc(folder.etiqueta) + '</option>').join('');
  document.getElementById('correoReader').innerHTML = '<div class="correo-reader-content"><div class="correo-reader-toolbar"><button class="btn btn-sm btn-light" data-reader-action="reply"><i class="fas fa-reply"></i> Responder</button><button class="btn btn-sm btn-light" data-reader-action="forward"><i class="fas fa-share"></i> Reenviar</button><button class="btn btn-sm btn-light" data-reader-action="unread"><i class="fas fa-envelope"></i> No leído</button>' + (moveOptions ? '<select class="form-select form-select-sm correo-move-select" data-move-select>' + moveOptions + '</select><button class="btn btn-sm btn-light" data-reader-action="move"><i class="fas fa-folder"></i></button>' : '') + '<button class="btn btn-sm btn-outline-danger" data-reader-action="delete"><i class="fas fa-trash"></i></button></div>' +
    '<h5 class="correo-reader-subject">' + Utils.esc(m.asunto || '(Sin asunto)') + '</h5><div class="correo-reader-meta"><div class="correo-reader-avatar">' + Utils.esc((m.remitenteNombre || m.remitente || '?').charAt(0).toUpperCase()) + '</div><div><strong>' + Utils.esc(m.remitenteNombre || m.remitente) + '</strong><div class="small text-muted">' + Utils.esc(m.remitente) + ' · ' + Utils.esc(formatearFecha(m.fecha)) + '</div><div class="small text-muted">Para: ' + Utils.esc(m.para || '') + (m.cc ? ' · CC: ' + Utils.esc(m.cc) : '') + '</div></div></div><div class="correo-reader-body">' + Utils.esc(m.cuerpo || '(Sin contenido)') + '</div>' + (attachments ? '<div class="mt-4 pt-3 border-top"><div class="small fw-semibold text-muted mb-1">Adjuntos</div>' + attachments + '</div>' : '') + '</div>';
}

function manejarReaderClick(e) {
  const attachment = e.target.closest('[data-attachment]');
  if (attachment) { e.preventDefault(); descargarAdjunto(attachment.dataset.uid, attachment.dataset.attachment); return; }
  const action = e.target.closest('[data-reader-action]')?.dataset.readerAction;
  if (action === 'reply') responder(false);
  else if (action === 'forward') reenviar();
  else if (action === 'unread') marcarNoLeido();
  else if (action === 'move') moverMensaje();
  else if (action === 'delete') eliminarMensaje();
}

async function marcarNoLeido() {
  if (!correoState.seleccionado) return;
  try { await API.patch('/correo/mensajes/' + correoState.seleccionado + '/leido?valor=false&carpeta=' + encodeURIComponent(correoState.carpeta)); Utils.showToast('Mensaje marcado como no leído', 'success'); correoState.seleccionado = null; renderReaderEmpty(); cargarMensajes(); notificarCorreoActualizado(); } catch (error) { Utils.showToast(error.message, 'error'); }
}

async function moverMensaje() {
  const destino = document.querySelector('[data-move-select]')?.value;
  if (!destino || !correoState.seleccionado) return;
  try { await API.post('/correo/mensajes/' + correoState.seleccionado + '/mover?carpeta=' + encodeURIComponent(correoState.carpeta) + '&destino=' + encodeURIComponent(destino), {}); Utils.showToast('Mensaje movido', 'success'); correoState.seleccionado = null; renderReaderEmpty(); cargarMensajes(); notificarCorreoActualizado(); } catch (error) { Utils.showToast(error.message, 'error'); }
}

function abrirRedactor(values = {}) {
  document.getElementById('correoComposeTitle').textContent = values.title || 'Nuevo correo';
  document.getElementById('correoPara').value = values.para || '';
  document.getElementById('correoCc').value = values.cc || '';
  document.getElementById('correoCco').value = '';
  document.getElementById('correoAsunto').value = values.asunto || '';
  document.getElementById('correoCuerpo').value = values.cuerpo || '';
  document.getElementById('correoArchivos').value = '';
  document.getElementById('correoArchivosLabel').textContent = 'Sin archivos adjuntos';
  bootstrap.Modal.getOrCreateInstance(document.getElementById('correoComposeModal')).show();
}

async function enviarCorreo(borrador) {
  const para = document.getElementById('correoPara').value.trim();
  if (!borrador && !para) { Utils.showToast('Indica al menos un destinatario', 'warning'); return; }
  const form = new FormData();
  form.append('para', para); form.append('cc', document.getElementById('correoCc').value.trim()); form.append('cco', document.getElementById('correoCco').value.trim()); form.append('asunto', document.getElementById('correoAsunto').value); form.append('cuerpo', document.getElementById('correoCuerpo').value);
  Array.from(document.getElementById('correoArchivos').files || []).forEach(file => form.append('archivos', file));
  const button = borrador ? document.getElementById('btnCorreoDraft') : document.getElementById('btnCorreoSend');
  button.disabled = true;
  try { await API.requestUpload(borrador ? '/correo/borradores' : '/correo/enviar', form); bootstrap.Modal.getInstance(document.getElementById('correoComposeModal'))?.hide(); Utils.showToast(borrador ? 'Borrador guardado' : 'Correo enviado', 'success'); if (!borrador) { correoState.carpeta = carpetaEnviados(); correoState.pagina = 0; renderFolders(); cargarMensajes(); } notificarCorreoActualizado(); } catch (error) { Utils.showToast(error.message, 'error'); } finally { button.disabled = false; }
}

function responder(todos) { const m = correoState.mensajes.find(x => x.uid === correoState.seleccionado); if (!m) return; abrirRedactor({ title: 'Responder', para: m.remitente, cc: todos ? m.para : '', asunto: m.asunto?.toLowerCase().startsWith('re:') ? m.asunto : 'Re: ' + m.asunto, cuerpo: '\n\n' }); }
function reenviar() { const m = correoState.mensajes.find(x => x.uid === correoState.seleccionado); if (!m) return; abrirRedactor({ title: 'Reenviar', asunto: m.asunto?.toLowerCase().startsWith('fwd:') ? m.asunto : 'Fwd: ' + m.asunto, cuerpo: '\n\n--- Mensaje reenviado ---\nDe: ' + m.remitente + '\n\n' + (m.vistaPrevia || '') }); }
async function eliminarMensaje() { if (!correoState.seleccionado || !(await Utils.confirmAction('¿Eliminar este mensaje?', 'Eliminar correo', 'Eliminar'))) return; try { await API.del('/correo/mensajes/' + correoState.seleccionado + '?carpeta=' + encodeURIComponent(correoState.carpeta)); Utils.showToast('Mensaje eliminado', 'success'); correoState.seleccionado = null; renderReaderEmpty(); cargarMensajes(); notificarCorreoActualizado(); } catch (error) { Utils.showToast(error.message, 'error'); } }
async function descargarAdjunto(uid, id) { try { const blob = await API.download('/correo/mensajes/' + uid + '/adjuntos/' + encodeURIComponent(id) + '?carpeta=' + encodeURIComponent(correoState.carpeta)); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'adjunto'; a.click(); URL.revokeObjectURL(url); } catch (error) { Utils.showToast(error.message, 'error'); } }
function renderReaderEmpty() { document.getElementById('correoReader').innerHTML = '<div class="correo-empty correo-reader-empty"><div class="correo-empty-art"><i class="fas fa-envelope-open-text"></i></div><strong>Tu espacio de lectura</strong><p>Selecciona un mensaje para ver su contenido.</p></div>'; }
function carpetaEnviados() { return correoState.carpetas.find(x => /sent|enviado/i.test(x.nombre))?.nombre || correoState.carpeta; }
function notificarCorreoActualizado() { window.dispatchEvent(new CustomEvent('siga:correo-updated')); }
function iconoCarpeta(folder) { const n = (folder.nombre || '').toLowerCase(); if (n === 'inbox') return 'fa-inbox'; if (/sent|enviado/.test(n)) return 'fa-paper-plane'; if (/draft|borrador/.test(n)) return 'fa-file-alt'; if (/archive|archiv/.test(n)) return 'fa-archive'; if (/trash|papel/.test(n)) return 'fa-trash'; if (/spam/.test(n)) return 'fa-ban'; return 'fa-folder'; }
function formatearFecha(value) { if (!value) return ''; const date = new Date(value); return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }); }
function formatoTamano(bytes) { if (!bytes) return '0 B'; if (bytes < 1024) return bytes + ' B'; if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'; return (bytes / 1048576).toFixed(1) + ' MB'; }
