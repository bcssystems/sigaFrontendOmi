let _sidebarDelegationReady = false;
let _dashboardEventsReady = false;

function tienePermisoDeModulo(permisoClave) {
  if (typeof Utils.tienePermisoDeModulo === 'function') {
    return Utils.tienePermisoDeModulo(permisoClave);
  }
  return Utils.hasPermiso(permisoClave);
}

function tienePermisoDeItem(link) {
  const permiso = link.getAttribute('data-permiso');
  if (!permiso) return true;
  if (link.getAttribute('data-permiso-exact') === 'true') {
    return Utils.hasPermiso(permiso);
  }
  return tienePermisoDeModulo(permiso);
}

function initSidebarDelegation() {
  if (_sidebarDelegationReady) return;
  _sidebarDelegationReady = true;

  document.addEventListener('click', (e) => {
    const toggle = e.target.closest('.sidebar-sub-toggle');
    if (toggle) {
      e.preventDefault();
      const targetId = toggle.dataset.target;
      const submenu = document.getElementById(targetId);
      if (submenu) {
        const isOpening = !submenu.classList.contains('open');
        document.querySelectorAll('.sidebar-submenu.open').forEach(sm => {
          sm.classList.remove('open');
          const prevToggle = document.querySelector('.sidebar-sub-toggle[aria-controls="' + sm.id + '"]');
          if (prevToggle) prevToggle.classList.remove('open');
          const prevToggleByTarget = document.querySelector('.sidebar-sub-toggle[data-target="' + sm.id + '"]');
          if (prevToggleByTarget) prevToggleByTarget.classList.remove('open');
        });
        document.querySelectorAll('.sidebar-sub-toggle.open').forEach(t => {
          if (t !== toggle) t.classList.remove('open');
        });
        if (isOpening) {
          submenu.classList.add('open');
          toggle.classList.add('open');
        }
      }
      return;
    }

    const link = e.target.closest('[data-view]');
    if (link) {
      e.preventDefault();

      const permiso = link.getAttribute('data-permiso');
      if (permiso && !tienePermisoDeItem(link)) {
        Utils.showToast('No tienes permiso para este módulo', 'warning');
        return;
      }

      const ruta = link.getAttribute('data-view');
      const modulo = link.getAttribute('data-module');

      Utils.cargarVista(ruta, modulo);

      document.querySelectorAll('.sidebar-item').forEach((l) => l.classList.remove('active'));
      link.classList.add('active');

      const sidebar = document.getElementById('sidebar');
      const overlay = document.getElementById('sidebarOverlay');
      if (window.innerWidth < 992 && sidebar) {
        sidebar.classList.remove('sidebar-open');
        if (overlay) overlay.classList.remove('active');
      }
    }
  });
}

const Dashboard = {
  init() {
    const session = API.getSession() || {};
    const username = session.nombre || session.usuario || 'Usuario';
    const displayName = document.getElementById('display-name');
    if (displayName) displayName.textContent = username;

    const avatar = document.getElementById('topbar-avatar');
    if (avatar) avatar.textContent = (session.usuario || 'U').charAt(0).toUpperCase();

    const versionEl = document.getElementById('sidebar-version');
    if (versionEl && typeof PAYLOAD_VERSION !== 'undefined') versionEl.textContent = 'v' + PAYLOAD_VERSION;

    this.filtrarSidebar();
    this.bindEvents();
    this.checkListaNegra();
    this.actualizarNotificacionesMaker();
    this.actualizarNotificacionesCorreo();
    if (!window._correoNotificationTimer) {
      window._correoNotificationTimer = window.setInterval(() => this.actualizarNotificacionesCorreo(), 120000);
    }
  },

  filtrarSidebar() {
    const links = document.querySelectorAll('.sidebar-item[data-permiso]');
    links.forEach(link => {
      const permiso = link.dataset.permiso;
      const li = link.closest('li');
      if (!li) return;
      if (permiso && !tienePermisoDeItem(link)) {
        li.style.display = 'none';
      } else {
        li.style.display = '';
      }
    });

    document.querySelectorAll('ul.sidebar-submenu').forEach(sub => {
      const hasVisible = Array.from(sub.children).some(li => li.style.display !== 'none');
      const toggle = document.querySelector('[data-target="' + sub.id + '"]');
      const parentLi = toggle ? toggle.closest('li') : null;
      if (parentLi) parentLi.style.display = hasVisible ? '' : 'none';
    });
  },

  async checkListaNegra() {
    try {
      const lista = await API.get('/clientes/lista-negra');
      if (lista && lista.length > 0) {
        Utils.showToast(lista.length + ' cliente(s) en lista negra', 'warning');
        const welcome = document.querySelector('.welcome-container .welcome-card');
        if (welcome) {
          const alert = document.createElement('div');
          alert.className = 'alert alert-warning d-flex align-items-center justify-content-between mb-3';
          alert.style.maxWidth = '420px';
          alert.style.margin = '0 auto 16px auto';
          alert.innerHTML =
            '<div><i class="fas fa-ban me-2"></i><strong>' + lista.length + '</strong> cliente(s) en lista negra</div>' +
            '<a href="#" class="btn btn-sm btn-outline-danger" onclick="event.preventDefault();document.querySelector(\'[data-view=&quot;pages/clientes.html&quot;][data-module=&quot;clientes&quot;]\').click();">Ver</a>';
          welcome.prepend(alert);
        }
      }
    } catch (_) {}
  },

  bindEvents() {
    if (_dashboardEventsReady) return;
    _dashboardEventsReady = true;

    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => Auth.logout());
    }

    const reloadBtn = document.getElementById('btn-reload');
    if (reloadBtn) {
      reloadBtn.addEventListener('click', () => Utils.recargarModulo());
    }

    const makerNotifications = document.getElementById('btn-maker-notifications');
    if (makerNotifications) {
      makerNotifications.addEventListener('click', () => {
        const makerLink = document.querySelector('[data-view="pages/maker.html"]');
        if (!makerLink) return;
        makerLink.click();
        window.setTimeout(() => document.querySelector('[data-maker-tab="notifications"]')?.click(), 350);
      });
    }

    const correoNotifications = document.getElementById('btn-correo-notifications');
    if (correoNotifications) {
      correoNotifications.addEventListener('click', () => {
        const correoLink = document.querySelector('[data-view="pages/correo.html"]');
        if (correoLink) correoLink.click();
      });
    }
    window.addEventListener('siga:correo-updated', () => this.actualizarNotificacionesCorreo());

    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');

    if (sidebarToggle && sidebar) {
      sidebarToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        sidebar.classList.toggle('sidebar-open');
        if (overlay) overlay.classList.toggle('active');
      });

      if (overlay) {
        overlay.addEventListener('click', () => {
          sidebar.classList.remove('sidebar-open');
          overlay.classList.remove('active');
        });
      }

      document.addEventListener('click', (e) => {
        if (window.innerWidth < 992 &&
            sidebar.classList.contains('sidebar-open') &&
            !sidebar.contains(e.target) &&
            !sidebarToggle.contains(e.target)) {
          sidebar.classList.remove('sidebar-open');
          if (overlay) overlay.classList.remove('active');
        }
      });
    }
  },

  async actualizarNotificacionesMaker() {
    const button = document.getElementById('btn-maker-notifications');
    const badge = document.getElementById('maker-notification-count');
    if (!button || !badge || !Utils.hasPermiso('MAKER_NOTIFICACIONES_VER')) {
      if (button) button.classList.add('d-none');
      return;
    }
    try {
      const count = Number(await API.get('/maker/notificaciones/no-leidas')) || 0;
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.toggle('d-none', count === 0);
    } catch (_) {}
  },

  async actualizarNotificacionesCorreo() {
    const button = document.getElementById('btn-correo-notifications');
    const badge = document.getElementById('correo-notification-count');
    if (!button || !badge || !Utils.hasPermiso('CORREOS_VER')) {
      if (button) button.classList.add('d-none');
      return;
    }
    try {
      const summary = await API.get('/correo/resumen');
      const count = Number(summary?.pendientes) || 0;
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.toggle('d-none', count === 0);
      button.title = count ? count + ' correo(s) pendiente(s)' : 'Sin correos pendientes';
    } catch (_) {
      button.classList.add('d-none');
    }
  },
};
