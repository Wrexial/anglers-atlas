/* ============================================================
   ANGLER'S ATLAS — optional cloud save sync (Supabase-compatible)
   Local-first: localStorage stays the primary save offline. When configured
   and signed in, saves sync to the `anglers_atlas_saves` Postgres table
   (RLS-protected, one row per auth user). Zero dependencies, classic script.
   Uses the shared "Wrexial Game Cloud" Supabase project + Auth accounts
   (originally created for Raidbound TCG), with a separate table so each
   game's saves never collide.
   ============================================================ */
(function () {
  'use strict';

  const DEFAULT_URL = 'https://uyzycaxxpfjtcbebdrzs.supabase.co';
  // Public publishable/anon key — safe in the browser; row-level security protects saves.
  const DEFAULT_ANON_KEY = 'sb_publishable_eSJcyyFNvTWSw71YUURdMQ_xPR7x59E';
  const cfg = (typeof window !== 'undefined' && window.ANGLERS_SUPABASE) || {};
  const SUPABASE_URL = String(cfg.url || DEFAULT_URL || '').replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(cfg.anonKey || cfg.key || DEFAULT_ANON_KEY || '');

  const SYNC_TABLE = 'anglers_atlas_saves';
  const DERBY_TABLE = 'anglers_atlas_derby';
  const SYNC_META_KEY = 'anglers-atlas-sync-meta-v1';
  const SESSION_KEY = 'anglers-atlas-sync-auth-v1';

  function isConfigured() {
    return !!(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_ANON_KEY.indexOf('__') !== 0);
  }

  /* -------------------------------------------------------------------------
     Local sync metadata (mirrors Raidbound's sync-meta shape)
     ------------------------------------------------------------------------- */
  function readSyncMeta() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(SYNC_META_KEY);
      if (!raw) return null;
      const meta = JSON.parse(raw);
      if (!meta || typeof meta !== 'object') return null;
      return {
        userId: typeof meta.userId === 'string' ? meta.userId : '',
        lastCloudUpdatedAt: Number.isFinite(meta.lastCloudUpdatedAt) ? meta.lastCloudUpdatedAt : 0,
        lastSyncedAt: Number.isFinite(meta.lastSyncedAt) ? meta.lastSyncedAt : 0,
        dirty: !!meta.dirty,
      };
    } catch (e) {
      return null;
    }
  }

  function writeSyncMeta(meta) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
    } catch (e) { /* ignore storage failures */ }
  }

  function clearSyncMeta() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(SYNC_META_KEY);
    } catch (e) { /* ignore */ }
  }

  /**
   * Pure decision helper (same semantics as Raidbound):
   * - no cloud row -> upload local
   * - existing meta for this user: dirty local pushes, newer cloud pulls, both conflict
   * - no meta for this user (new device / old save) with a cloud row -> conflict prompt
   */
  function syncDecision({ hasCloud, cloudUpdatedAt = 0, meta, userId }) {
    if (!hasCloud) return 'push';
    if (!meta || meta.userId !== userId) return 'conflict';
    const remoteAt = Number(cloudUpdatedAt) || 0;
    const lastAt = Number(meta.lastCloudUpdatedAt) || 0;
    const remoteChanged = remoteAt > lastAt;
    if (meta.dirty && remoteChanged) return 'conflict';
    if (meta.dirty) return 'push';
    if (remoteChanged) return 'pull';
    return 'none';
  }

  /* -------------------------------------------------------------------------
     Auth session storage + JWT helpers
     ------------------------------------------------------------------------- */
  function decodeJwt(token) {
    try {
      const part = String(token || '').split('.')[1];
      if (!part) return null;
      const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const json = typeof atob === 'function' ? atob(pad) : Buffer.from(pad, 'base64').toString('utf8');
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }

  function normalizeSession(raw) {
    if (!raw || !raw.access_token || !raw.refresh_token) return null;
    let expiresAt = Number(raw.expires_at) || 0;
    const now = Date.now();
    if (expiresAt && expiresAt < 1e12) expiresAt *= 1000; // GoTrue returns seconds; we store ms
    if (!expiresAt) {
      const exp = Number(raw.expires_in) || 3600;
      expiresAt = now + exp * 1000;
    }
    const jwt = decodeJwt(raw.access_token) || {};
    let user = raw.user && typeof raw.user === 'object' ? raw.user : null;
    if (!user || (!user.id && !user.sub && !user.email)) {
      user = { id: jwt.sub || '', email: jwt.email || '', user_metadata: jwt.user_metadata || {} };
    }
    if (user && !user.id && user.sub) user.id = user.sub;
    if (!user || !user.id) return null;
    return {
      access_token: String(raw.access_token),
      refresh_token: String(raw.refresh_token),
      expires_at: expiresAt,
      expires_in: Number(raw.expires_in) || 3600,
      token_type: raw.token_type || 'bearer',
      user: {
        id: String(user.id),
        email: user.email || '',
        user_metadata: user.user_metadata || {},
      },
    };
  }

  function readSession() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return normalizeSession(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  function writeSession(session) {
    try {
      if (typeof localStorage === 'undefined') return;
      const normalized = normalizeSession(session);
      if (normalized) localStorage.setItem(SESSION_KEY, JSON.stringify(normalized));
    } catch (e) { /* ignore */ }
  }

  function clearSession() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* ignore */ }
  }

  function parseAuthParams(urlStr) {
    try {
      const u = new URL(String(urlStr || ''));
      const hp = new URLSearchParams(u.hash ? u.hash.replace(/^#/, '') : '');
      const sp = u.searchParams;
      const error = hp.get('error_description') || hp.get('error') || sp.get('error_description') || sp.get('error');
      if (error) return { error, tokens: null };
      const access = hp.get('access_token') || sp.get('access_token');
      const refresh = hp.get('refresh_token') || sp.get('refresh_token');
      if (!access || !refresh) return null;
      return {
        error: null,
        type: hp.get('type') || sp.get('type') || '',
        tokens: {
          access_token: access,
          refresh_token: refresh,
          expires_in: hp.get('expires_in') || sp.get('expires_in') || '3600',
          expires_at: hp.get('expires_at') || sp.get('expires_at') || '',
          token_type: hp.get('token_type') || sp.get('token_type') || 'bearer',
        },
      };
    } catch (e) {
      return null;
    }
  }

  function clearAuthFromUrl() {
    try {
      if (typeof window === 'undefined' || !window.location) return;
      const href = window.location.href.split('#')[0];
      const clean = href.split('?')[0];
      if (window.history && window.history.replaceState) window.history.replaceState(null, '', clean);
      else window.location.hash = '';
    } catch (e) {
      try { window.location.hash = ''; } catch (e2) { /* ignore */ }
    }
  }

  /** Reads auth tokens returned by magic-link / OAuth redirect (URL hash/query). */
  function captureAuthFromUrl() {
    if (typeof window === 'undefined' || !window.location) return null;
    const parsed = parseAuthParams(window.location.href);
    if (!parsed) return null;
    clearAuthFromUrl();
    if (parsed.error) return { error: parsed.error, session: null };
    const raw = Object.assign({}, parsed.tokens, {
      user: (() => {
        const jwt = decodeJwt(parsed.tokens.access_token) || {};
        return { id: jwt.sub || '', email: jwt.email || '', user_metadata: jwt.user_metadata || {} };
      })(),
    });
    const session = normalizeSession(raw);
    if (!session) return { error: 'Sign-in link returned an invalid session.', session: null };
    writeSession(session);
    return { error: null, session, type: parsed.type };
  }

  /* -------------------------------------------------------------------------
     HTTP helpers
     ------------------------------------------------------------------------- */
  function redirectUrl() {
    try {
      if (typeof window !== 'undefined' && window.location) {
        const loc = window.location;
        if (loc.protocol === 'http:' || loc.protocol === 'https:') {
          return loc.origin + loc.pathname;
        }
      }
    } catch (e) { /* ignore */ }
    // Cloud sign-in requires an http(s) URL allow-listed in Supabase Auth redirect URLs.
    return 'https://anglers-atlas.netlify.app/';
  }

  function errorMessage(data, fallback) {
    if (!data) return fallback;
    if (typeof data === 'string') return data;
    return data.error_description || data.msg || data.message || data.error || data.details || fallback;
  }

  async function request(path, opts = {}) {
    if (!isConfigured()) throw new Error('Cloud sync is not configured.');
    const fetchImpl = opts.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) throw new Error('Network requests are not available in this browser.');
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs || 10000) : 0;
    const headers = Object.assign({ apikey: SUPABASE_ANON_KEY }, opts.headers || {});
    if (!headers.Authorization) headers.Authorization = 'Bearer ' + SUPABASE_ANON_KEY;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    try {
      const res = await fetchImpl(SUPABASE_URL + path, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller ? controller.signal : undefined,
      });
      let data = null;
      const text = await res.text();
      if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
      if (!res.ok) {
        const fallback = `Cloud request failed (${res.status})`;
        const err = new Error(errorMessage(data, fallback));
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Cloud request timed out. Check your connection and try again.');
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* -------------------------------------------------------------------------
     Auth API (Supabase GoTrue REST)
     ------------------------------------------------------------------------- */
  async function signInWithMagicLink(email) {
    if (!isConfigured()) throw new Error('Cloud sync is not configured.');
    const trimmed = String(email || '').trim();
    if (!trimmed || trimmed.indexOf('@') < 1) throw new Error('Enter a valid email address.');
    await request('/auth/v1/otp?redirect_to=' + encodeURIComponent(redirectUrl()), {
      method: 'POST',
      body: {
        email: trimmed,
        data: {},
        create_user: true,
        gotrue_meta_security: {},
        code_challenge: null,
        code_challenge_method: null,
      },
    });
  }

  function oauthUrl(provider) {
    return SUPABASE_URL + '/auth/v1/authorize?provider=' + encodeURIComponent(provider || 'discord') +
      '&redirect_to=' + encodeURIComponent(redirectUrl());
  }

  async function signInWithOAuth(provider) {
    if (!isConfigured()) throw new Error('Cloud sync is not configured.');
    const url = oauthUrl(provider);
    if (typeof window !== 'undefined' && window.location) window.location.assign(url);
    return url;
  }

  async function refreshSession(refreshToken) {
    if (!isConfigured()) throw new Error('Cloud sync is not configured.');
    const token = refreshToken || (readSession() && readSession().refresh_token);
    if (!token) throw new Error('No sign-in session to refresh.');
    const data = await request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: token },
    });
    const session = normalizeSession(data);
    if (!session) throw new Error('Could not refresh the sign-in session.');
    writeSession(session);
    return session;
  }

  async function getSession() {
    const session = readSession();
    if (!session) return null;
    if (session.expires_at && session.expires_at - Date.now() < 60000) {
      try {
        return await refreshSession(session.refresh_token);
      } catch (e) {
        if (session.expires_at && session.expires_at > Date.now()) return session;
        clearSession();
        throw e;
      }
    }
    return session;
  }

  async function ensureFreshSession() {
    return getSession();
  }

  async function signOut() {
    const session = readSession();
    clearSession();
    clearSyncMeta();
    if (!session || !isConfigured()) return;
    try {
      await request('/auth/v1/logout?scope=local', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token },
        body: {},
        timeoutMs: 5000,
      });
    } catch (e) { /* local sign-out succeeds even if the server is unreachable */ }
  }

  /* -------------------------------------------------------------------------
     Save API (Supabase PostgREST)
     ------------------------------------------------------------------------- */
  async function fetchCloudSave(userId, accessToken) {
    if (!isConfigured()) return null;
    const token = accessToken || (readSession() && readSession().access_token);
    if (!token) throw new Error('You are not signed in.');
    const path = '/rest/v1/' + SYNC_TABLE +
      '?user_id=eq.' + encodeURIComponent(userId) +
      '&select=save_data,updated_at';
    const data = await request(path, {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (Array.isArray(data)) return data.length ? data[0] : null;
    return data || null;
  }

  async function pushCloudSave(userId, accessToken, saveData) {
    if (!isConfigured()) throw new Error('Cloud sync is not configured.');
    const token = accessToken || (readSession() && readSession().access_token);
    if (!token) throw new Error('You are not signed in.');
    const nowIso = new Date().toISOString();
    const data = await request('/rest/v1/' + SYNC_TABLE + '?on_conflict=user_id', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: { user_id: userId, save_data: saveData, updated_at: nowIso },
    });
    if (Array.isArray(data) && data.length) return data[0];
    return { updated_at: nowIso };
  }

  async function fetchDerbyBoard(day) {
    if (!isConfigured()) return [];
    const d = String(day || '');
    const path = '/rest/v1/' + DERBY_TABLE +
      '?day=eq.' + encodeURIComponent(d) +
      '&select=name,score,fish,updated_at&order=score.desc,updated_at.asc&limit=10';
    const data = await request(path);
    return Array.isArray(data) ? data : [];
  }

  async function submitDerbyScore(userId, accessToken, day, name, score, fish) {
    if (!isConfigured()) throw new Error('Cloud sync is not configured.');
    const token = accessToken || (readSession() && readSession().access_token);
    if (!token) throw new Error('You are not signed in.');
    const data = await request('/rest/v1/' + DERBY_TABLE + '?on_conflict=day,user_id', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: {
        day: String(day || ''), user_id: userId, name: String(name || 'Angler').slice(0, 24),
        score: Math.max(0, Math.round(Number(score) || 0)), fish: Math.max(0, Math.round(Number(fish) || 0)),
        updated_at: new Date().toISOString(),
      },
    });
    if (Array.isArray(data) && data.length) return data[0];
    return null;
  }

  window.Cloud = {
    SYNC_TABLE,
    DERBY_TABLE,
    SYNC_META_KEY,
    SESSION_KEY,
    redirectUrl,
    isConfigured,
    readSyncMeta,
    writeSyncMeta,
    clearSyncMeta,
    syncDecision,
    decodeJwt,
    parseAuthParams,
    normalizeSession,
    readSession,
    writeSession,
    clearSession,
    captureAuthFromUrl,
    signInWithMagicLink,
    oauthUrl,
    signInWithOAuth,
    refreshSession,
    getSession,
    ensureFreshSession,
    signOut,
    fetchCloudSave,
    pushCloudSave,
    fetchDerbyBoard,
    submitDerbyScore,
  };
})();
