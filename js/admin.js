// Panel Docente — Gestion de clases y subida directa a GitHub via Contents API
(function () {
  const TOKEN_KEY = "aula_gh_pat";

  function repoCfg() {
    const s = window.AulaState.data?.site || {};
    return {
      owner: s.repoOwner || "eblaguzmania-droid",
      repo: s.repoName || "Profe-Luis-Javier",
      branch: s.branch || "main",
    };
  }

  function getToken() {
    return (localStorage.getItem(TOKEN_KEY) || "").trim();
  }

  function setStatus(elId, msg, isErr = false) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("err", isErr);
  }

  function updateTokenUI() {
    const tok = getToken();
    const badge = document.getElementById("tokenBadge");
    const txt = document.getElementById("tokenStatusText");
    if (tok) {
      badge.textContent = "Conectado";
      badge.className = "status-dot online";
      txt.textContent = "Token guardado en tu navegador. Los archivos y cambios se publican directo en GitHub.";
    } else {
      badge.textContent = "Modo local";
      badge.className = "status-dot offline";
      txt.textContent = "Sin token configurado — puedes editar localmente y descargar clases.json, o conectar un token para subir desde la web.";
    }
  }

  function slugify(str) {
    return String(str || "archivo")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "clase";
  }

  function safeFilename(name) {
    const parts = name.split(".");
    const ext = parts.length > 1 ? "." + parts.pop().toLowerCase().replace(/[^a-z0-9]/g, "") : "";
    const base = slugify(parts.join("."));
    return `${base}${ext}`;
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(",")[1] || "");
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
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
      const errTxt = await r.text();
      throw new Error(`Error GitHub (${r.status}): ${errTxt.slice(0, 180)}`);
    }
    return r.json();
  }

  async function commitClasesJson(commitMsg) {
    const tok = getToken();
    if (!tok) {
      window.refreshAulaUI();
      showToast("Guardado en memoria local. Descarga clases.json o conecta un token para subir.");
      return false;
    }
    const jsonStr = JSON.stringify(window.AulaState.data, null, 2) + "\n";
    await ghPutContent("data/clases.json", utf8ToBase64(jsonStr), commitMsg, tok);
    window.refreshAulaUI();
    showToast("Publicado en GitHub. Pages se actualizará en 1–2 min.");
    return true;
  }

  window.refreshAdminLists = function () {
    const clases = window.AulaState.data?.clases || [];
    const sel = document.getElementById("upClaseSelect");
    if (sel) {
      const prev = sel.value;
      sel.innerHTML = clases.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.titulo)}</option>`).join("");
      if (prev && clases.some((c) => c.id === prev)) sel.value = prev;
    }

    const mlist = document.getElementById("manageList");
    if (!mlist) return;
    mlist.innerHTML = clases.map((c) => `
      <div class="manage-card">
        <div class="manage-head">
          <div>
            <strong>${escapeHtml(c.titulo)}</strong>
            <div class="muted">${escapeHtml(c.grado)} • ${escapeHtml(c.unidad)} • ${(c.recursos || []).length} recursos</div>
          </div>
          <div style="display:flex;gap:.45rem">
            <button type="button" class="btn btn-ghost btn-sm" data-edit-class="${escapeHtml(c.id)}">Editar</button>
            <button type="button" class="btn btn-danger btn-sm" data-del-class="${escapeHtml(c.id)}">Eliminar</button>
          </div>
        </div>
        ${(c.recursos || []).map((r) => `
          <div class="manage-res-row">
            <span><strong>[${escapeHtml(r.tipo.toUpperCase())}]</strong> ${escapeHtml(r.titulo)}</span>
            <button type="button" class="btn btn-danger btn-sm" data-del-res="${escapeHtml(c.id)}::${escapeHtml(r.id)}">Quitar</button>
          </div>
        `).join("")}
      </div>
    `).join("");

    mlist.querySelectorAll("[data-edit-class]").forEach((btn) => {
      btn.addEventListener("click", () => startEditClass(btn.dataset.editClass));
    });
    mlist.querySelectorAll("[data-del-class]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cid = btn.dataset.delClass;
        if (!confirm("¿Eliminar esta clase del catálogo?")) return;
        window.AulaState.data.clases = window.AulaState.data.clases.filter((c) => c.id !== cid);
        try {
          await commitClasesJson(`Eliminar clase ${cid}`);
        } catch (err) {
          showToast(err.message, 4500);
        }
      });
    });
    mlist.querySelectorAll("[data-del-res]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const [cid, rid] = btn.dataset.delRes.split("::");
        const c = window.AulaState.data.clases.find((x) => x.id === cid);
        if (!c || !confirm("¿Quitar este recurso de la clase?")) return;
        c.recursos = (c.recursos || []).filter((r) => r.id !== rid);
        try {
          await commitClasesJson(`Quitar recurso ${rid} de ${cid}`);
        } catch (err) {
          showToast(err.message, 4500);
        }
      });
    });
  };

  function switchAdminTab(tabId) {
    document.querySelectorAll(".admin-tabs .chip").forEach((ch) => {
      ch.classList.toggle("active", ch.dataset.tab === tabId);
    });
    document.querySelectorAll(".admin-tab-panel").forEach((p) => {
      p.classList.toggle("hidden", p.id !== tabId);
    });
  }

  function startEditClass(cid) {
    const c = (window.AulaState.data?.clases || []).find((x) => x.id === cid);
    if (!c) return;
    document.getElementById("cfEditId").value = c.id;
    document.getElementById("cfTitulo").value = c.titulo || "";
    document.getElementById("cfGrado").value = c.grado || "5to Año";
    document.getElementById("cfUnidad").value = c.unidad || "";
    document.getElementById("cfDuracion").value = c.duracion || "";
    document.getElementById("cfColor").value = c.color || "#00d4ff";
    document.getElementById("cfDesc").value = c.descripcion || "";
    document.getElementById("cfObjetivos").value = (c.objetivos || []).join("\n");
    document.getElementById("btnCancelEdit").classList.remove("hidden");
    switchAdminTab("tabNewClass");
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("btnAdmin").addEventListener("click", () => {
      updateTokenUI();
      window.refreshAdminLists();
      document.getElementById("adminModal").classList.remove("hidden");
      document.body.style.overflow = "hidden";
    });

    document.getElementById("btnSaveToken").addEventListener("click", () => {
      const val = document.getElementById("ghTokenInput").value.trim();
      if (!val) return showToast("Pega un token válido primero.");
      localStorage.setItem(TOKEN_KEY, val);
      document.getElementById("ghTokenInput").value = "";
      updateTokenUI();
      showToast("Token conectado correctamente (guardado solo en este navegador).");
    });

    document.getElementById("btnClearToken").addEventListener("click", () => {
      localStorage.removeItem(TOKEN_KEY);
      updateTokenUI();
      showToast("Token desconectado.");
    });

    document.querySelectorAll(".admin-tabs .chip").forEach((ch) => {
      ch.addEventListener("click", () => switchAdminTab(ch.dataset.tab));
    });

    document.querySelectorAll("input[name='upSource']").forEach((rd) => {
      rd.addEventListener("change", () => {
        const isFile = rd.value === "file" && rd.checked;
        document.getElementById("upFileBox").classList.toggle("hidden", !isFile);
        document.getElementById("upUrlBox").classList.toggle("hidden", isFile);
      });
    });

    document.getElementById("upFileInput").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const mb = (f.size / (1024 * 1024)).toFixed(2);
      document.getElementById("upFileInfo").textContent = `Seleccionado: ${f.name} (${mb} MB)`;
      if (!document.getElementById("upTitulo").value.trim()) {
        document.getElementById("upTitulo").value = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      }
    });

    // Subir material o enlace
    document.getElementById("uploadForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const cid = document.getElementById("upClaseSelect").value;
      const tipo = document.getElementById("upTipoSelect").value;
      const titulo = document.getElementById("upTitulo").value.trim();
      const desc = document.getElementById("upDesc").value.trim();
      const source = document.querySelector("input[name='upSource']:checked").value;
      const clase = (window.AulaState.data?.clases || []).find((x) => x.id === cid);
      if (!clase) return setStatus("upProgress", "Selecciona una clase válida.", true);

      try {
        let finalUrl = "";
        if (source === "url") {
          finalUrl = document.getElementById("upUrlInput").value.trim();
          if (!/^https?:\/\//i.test(finalUrl)) return setStatus("upProgress", "Ingresa una URL válida (https://...).", true);
        } else {
          const f = document.getElementById("upFileInput").files?.[0];
          if (!f) return setStatus("upProgress", "Selecciona un archivo para subir.", true);
          if (f.size > 25 * 1024 * 1024) {
            return setStatus("upProgress", "El archivo supera 25 MB. Comprímelo o usa un enlace de YouTube/Vimeo/Drive.", true);
          }
          const folderMap = { video: "videos", pdf: "docs", documento: "docs", imagen: "images", enlace: "docs" };
          const relPath = `media/${folderMap[tipo] || "docs"}/${safeFilename(f.name)}`;
          const tok = getToken();
          if (!tok) {
            finalUrl = relPath;
            setStatus("upProgress", "Sin token: registrado en modo local. Sube el archivo a " + relPath + " o conecta un token.");
          } else {
            setStatus("upProgress", `Subiendo ${f.name} a GitHub...`);
            const b64 = await fileToBase64(f);
            await ghPutContent(relPath, b64, `Subir material ${f.name} para ${clase.titulo}`, tok);
            finalUrl = relPath;
          }
        }

        clase.recursos = clase.recursos || [];
        clase.recursos.push({
          id: `rec-${Date.now()}`,
          tipo,
          titulo,
          url: finalUrl,
          descripcion: desc,
        });

        setStatus("upProgress", "Actualizando data/clases.json...");
        await commitClasesJson(`Agregar material "${titulo}" a ${clase.titulo}`);
        setStatus("upProgress", "¡Material agregado con éxito!");
        e.target.reset();
        document.getElementById("upFileInfo").textContent = "Formatos: MP4, PDF, PPTX, DOCX, PNG, JPG • Límite recomendado en GitHub API: 25 MB";
      } catch (err) {
        setStatus("upProgress", err.message, true);
      }
    });

    // Crear / editar clase
    document.getElementById("classForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const editId = document.getElementById("cfEditId").value;
      const titulo = document.getElementById("cfTitulo").value.trim();
      const grado = document.getElementById("cfGrado").value;
      const unidad = document.getElementById("cfUnidad").value.trim();
      const duracion = document.getElementById("cfDuracion").value.trim();
      const color = document.getElementById("cfColor").value;
      const descripcion = document.getElementById("cfDesc").value.trim();
      const objetivos = document.getElementById("cfObjetivos").value
        .split("\n").map((s) => s.trim()).filter(Boolean);

      try {
        let portadaPath = null;
        const coverFile = document.getElementById("cfCoverFile").files?.[0];
        if (coverFile) {
          portadaPath = `media/covers/${safeFilename(coverFile.name)}`;
          const tok = getToken();
          if (tok) {
            setStatus("cfStatus", "Subiendo portada a GitHub...");
            const b64 = await fileToBase64(coverFile);
            await ghPutContent(portadaPath, b64, `Subir portada ${coverFile.name}`, tok);
          }
        }

        if (editId) {
          const c = window.AulaState.data.clases.find((x) => x.id === editId);
          if (c) {
            Object.assign(c, { titulo, grado, unidad, duracion, color, descripcion, objetivos });
            if (portadaPath) c.portada = portadaPath;
          }
          await commitClasesJson(`Editar clase "${titulo}"`);
          setStatus("cfStatus", "Clase actualizada.");
        } else {
          const id = `${slugify(titulo)}-${Date.now().toString().slice(-4)}`;
          window.AulaState.data.clases.unshift({
            id,
            titulo,
            grado,
            unidad,
            fecha: new Date().toISOString().slice(0, 10),
            duracion,
            destacada: false,
            color,
            portada: portadaPath || "media/covers/cover_polaridad.png",
            descripcion,
            objetivos,
            recursos: [],
          });
          await commitClasesJson(`Crear nueva clase "${titulo}"`);
          setStatus("cfStatus", "¡Clase creada! Ahora puedes subirle videos y documentos.");
        }
        document.getElementById("cfEditId").value = "";
        document.getElementById("btnCancelEdit").classList.add("hidden");
        e.target.reset();
      } catch (err) {
        setStatus("cfStatus", err.message, true);
      }
    });

    document.getElementById("btnCancelEdit").addEventListener("click", () => {
      document.getElementById("cfEditId").value = "";
      document.getElementById("classForm").reset();
      document.getElementById("btnCancelEdit").classList.add("hidden");
    });

    document.getElementById("btnDownloadJson").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(window.AulaState.data, null, 2) + "\n"], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "clases.json";
      a.click();
      URL.revokeObjectURL(a.href);
    });
  });
})();
