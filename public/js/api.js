(function (global) {
  async function request(url, options) {
    const opts = Object.assign({
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin'
    }, options || {});

    const res = await fetch(url, opts);
    let data = {};
    try {
      data = await res.json();
    } catch (e) {}

    if (!res.ok) {
      const err = new Error(data.error || data.message || 'Request failed (' + res.status + ')');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function navigate(targetUrl) {
    document.body.classList.add('page-leaving');
    setTimeout(function () {
      window.location.href = targetUrl;
    }, 100);
  }

  async function requireAuth() {
    try {
      const res = await request('/api/auth/me', { method: 'GET' });
      if (res && res.user) {
        return res.user;
      }
    } catch (e) {
      // Unauthorized -> redirect to Login
    }
    navigate('../login/Login.html');
    return null;
  }

  async function logout() {
    try {
      await request('/api/auth/logout', { method: 'POST', body: '{}' });
    } catch (e) {}
    try {
      localStorage.removeItem('scs_user_name');
      localStorage.removeItem('scs_user_email');
    } catch (e) {}
    navigate('../login/Login.html');
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' +
      d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function formatFullDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + ' • ' +
      d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  global.SCSApi = {
    get: function (url) { return request(url, { method: 'GET' }); },
    post: function (url, body) { return request(url, { method: 'POST', body: JSON.stringify(body || {}) }); },
    put: function (url, body) { return request(url, { method: 'PUT', body: JSON.stringify(body || {}) }); },
    del: function (url) { return request(url, { method: 'DELETE' }); },
    requireAuth: requireAuth,
    logout: logout,
    navigate: navigate,
    formatShortDate: formatShortDate,
    formatFullDate: formatFullDate
  };
})(window);
