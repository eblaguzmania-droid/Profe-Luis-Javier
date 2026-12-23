// Autenticacion Admin multidispositivo usando Web Crypto (PBKDF2-SHA256 + AES-256-GCM)
// El token de GitHub NUNCA se guarda en texto plano en el repositorio.
window.AulaAuth = (function () {
  const SESSION_KEY = "aula_admin_session";
  const VAULT_PATH = "data/admin_vault.json";
  const DEFAULT_ITERS = 250000;

  let _state = { token: "", username: "", isAdmin: false, mode: "offline" };

  function repoCfg() {
    const s = window.AulaState?.data?.site || {};
    return {
      owner: s.repoOwner || "eblaguzmania-droid",
      repo: s.repoName || "Profe-Luis-Javier",
      branch: s.branch || "main",
    };
  }

  function bytesToB64(bytes) {
    let bin = "";
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    arr.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function utf8ToB64(str) {
    return bytesToB64(new TextEncoder().encode(str));
  }

  async function deriveKey(password, saltBytes, iterations = DEFAULT_ITERS) {
    const baseKey = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptVault(username, password, token) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, DEFAULT_ITERS);
    const ct = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(token)
    );
    return {
      version: 1,
      username: username.trim(),
      iterations: DEFAULT_ITERS,
      salt: bytesToB64(salt),
      iv: bytesToB64(iv),
      ciphertext: bytesToB64(new Uint8Array(ct)),
    };
  }

  async function decryptVault(vault, username, password) {
    if (!vault || !vault.ciphertext || !vault.salt || !vault.iv) {
      throw new Error("Bóveda de administrador inválida.");
    }
    if ((vault.username || "").trim().toLowerCase() !== username.trim().toLowerCase()) {
      throw new Error("Usuario o contraseña incorrectos.");
    }
    const salt = b64ToBytes(vault.salt);
    const iv = b64ToBytes(vault.iv);
    const ct = b64ToBytes(vault.ciphertext);
    const key = await deriveKey(password, salt, vault.iterations || DEFAULT_ITERS);
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
      return new TextDecoder().decode(pt);
    } catch {
      throw new Error("Usuario o contraseña incorrectos.");
    }
  }

  async function fetchVault() {
    try {
      const r = await fetch(`${VAULT_PATH}?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  async function verifyGitHubToken(token) {
    const { owner, repo } = repoCfg();
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    });
    if (!r.ok) throw new Error("El token de GitHub no es válido o no tiene acceso al repositorio.");
    const info = await r.json();
    if (!info.permissions || info.permissions.push !== true) {
      throw new Error("El token necesita permiso de escritura (Contents: Read and write).");
    }
    return true;
  }

  async function ghGetSha(path, token) {
    const { owner, repo, branch } = repoCfg();
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${encodeURI(path)}?ref=${branch}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GitHub GET ${r.status}`);
    const j = await r.json();
    return j.sha || null;
  }

  async function ghPutContent(path, base64Content, message, token) {
    const { owner, repo, branch } = repoCfg();
    const sha = await ghGetSha(path, token);
    const body = { message, content: base64Content, branch };
    if (sha) body.sha = sha;
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${encodeURI(path)}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const txt = await r.text();
      throw new Error(`Error GitHub (${r.status}): ${txt.slice(0, 160)}`);
    }
    return r.json();
  }

  function persistSession(data, remember) {
    const raw = JSON.stringify(data);
    sessionStorage.setItem(SESSION_KEY, raw);
    if (remember) {
      localStorage.setItem(SESSION_KEY, raw);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  function emitChange() {
    window.dispatchEvent(new CustomEvent("aula:authchange", { detail: { ..._state } }));
  }

  function restoreSession() {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token) {
        _state = {
          token: parsed.token,
          username: parsed.username || "Admin",
          isAdmin: true,
          mode: parsed.mode || "vault",
        };
      }
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    }
  }

  restoreSession();

  return {
    isAdmin: () => _state.isAdmin,
    getToken: () => _state.token,
    getUsername: () => _state.username || "Admin",
    getMode: () => _state.mode,
    hasVault: async () => (await fetchVault()) !== null,
    ghPutContent,
    utf8ToB64,

    async setupAdminVault(username, password, token, remember = true) {
      if (!window.crypto || !crypto.subtle) {
        throw new Error("Tu navegador no soporta cifrado Web Crypto (usa HTTPS o localhost).");
      }
      const u = username.trim();
      if (u.length < 3) throw new Error("El usuario debe tener al menos 3 caracteres.");
      if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
      const t = token.trim();
      await verifyGitHubToken(t);
      const vault = await encryptVault(u, password, t);
      await ghPutContent(
        VAULT_PATH,
        utf8ToB64(JSON.stringify(vault, null, 2) + "\n"),
        "Configurar bóveda cifrada de administrador",
        t
      );
      _state = { token: t, username: u, isAdmin: true, mode: "vault" };
      persistSession(_state, remember);
      emitChange();
      return _state;
    },

    async loginWithPassword(username, password, remember = false) {
      if (!window.crypto || !crypto.subtle) {
        throw new Error("Tu navegador requiere HTTPS para iniciar sesión de forma segura.");
      }
      const vault = await fetchVault();
      if (!vault) {
        throw new Error("NO_VAULT");
      }
      const token = await decryptVault(vault, username, password);
      await verifyGitHubToken(token);
      _state = { token, username: vault.username, isAdmin: true, mode: "vault" };
      persistSession(_state, remember);
      emitChange();
      return _state;
    },

    async loginWithToken(token, remember = false) {
      const t = token.trim();
      if (!t) throw new Error("Ingresa un token válido.");
      await verifyGitHubToken(t);
      _state = { token: t, username: "Admin", isAdmin: true, mode: "token" };
      persistSession(_state, remember);
      emitChange();
      return _state;
    },

    logout() {
      _state = { token: "", username: "", isAdmin: false, mode: "offline" };
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      emitChange();
    },
  };
})();
