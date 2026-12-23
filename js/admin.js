// Panel Docente y flujos de cuenta Admin (conectado con AulaAuth)
(function () {
  function setStatus(id, msg, isErr = false) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("err", isErr);
  }

  function slugify(str) {
    return String(str || "archivo")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "clase";
  }

  function safeFilename(name) {
    const parts = name.split(".");
    const ext = parts.length > 1 ? "." + parts.pop().toLowerCase().replace(/[^a-z0-9]/g, "") : "";
    return `${slugify(parts.join("."))}${ext}`;
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(",")[1] || "");
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
  }

  function switchLoginTab(tabId) {
    document.querySelectorAll("[data-ltab]").forEach((b) => b.classList.toggle("active", b.dataset.ltab === tabId));
    document.querySelectorAll(".ltab-panel").forEach((p) => p.classList.toggle("hidden", p.id !== tabId));
  }

  function switchAdminTab(tabId) {
    document.querySelectorAll("#adminModal [data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
    document.querySelectorAll(".admin-tab-panel").forEach((p) => p.classList.toggle("hidden", p.id !== tabId));
  }

  async function openLoginModal(defaultTab = "ltabSignIn") {
    switchLoginTab(defaultTab);
    document.getElementById("loginModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    const exists = await window.AulaAuth.hasVault();
    document.getElementById("vaultMissingNotice").classList.toggle("hidden", exists);
  }

  function openAdminModal(defaultTab = "tabUpload") {
    const isAdmin = window.AulaAuth.isAdmin();
    const badge = document.getElementById("adminModeBadge");
    badge.textContent = isAdmin ? `CONECTADO: ${window.AulaAuth.getUsername().toUpperCase()}` : "MODO LOCAL";
    document.getElementById("accountSummary").textContent = isAdmin
      ? `Sesión activa como "${window.AulaAuth.getUsername()}" (modo: ${window.AulaAuth.getMode() === "vault" ? "bóveda cifrada multidispositivo" : "token temporal"}). Todos los cambios se publican directamente en GitHub.`
      : "No has iniciado sesión como administrador. Los cambios se guardan solo en esta pestaña y puedes descargar clases.json para subirlo manualmente con git.";
    window.refreshAdminLists();
    switchAdminTab(defaultTab);
    document.getElementById("adminModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  window.openAdminForUpload = function (classId) {
    openAdminModal("tabUpload");
    if (classId) document.getElementById("upClaseSelect").value = classId;
  };

  window.openAdminForEdit = function (classId) {
    openAdminModal("tabNewClass");
    startEditClass(classId);
  };

  async function syncQuantaArtifacts(tok, changedClassId, baseMsg) {
    if (!tok || !window.QuantaBridge) return true;
    const data = window.AulaState.data;
    const b64 = window.AulaAuth.utf8ToB64;
    try {
      // Secuencial con await para evitar conflictos HTTP 409 en la rama main
      await window.AulaAuth.ghPutContent(
        "api/catalogo.json",
        b64(window.QuantaBridge.buildApiCatalogJson(data)),
        `Sincronizar API Quanta IA: ${baseMsg}`,
        tok
      );
      await window.AulaAuth.ghPutContent(
        "llms.txt",
        b64(window.QuantaBridge.buildLlmsTxt(data)),
        `Sincronizar llms.txt: ${baseMsg}`,
        tok
      );
      await window.AulaAuth.ghPutContent(
        "catalogo.html",
        b64(window.QuantaBridge.buildCatalogHtml(data)),
        `Sincronizar catalogo.html: ${baseMsg}`,
        tok
      );
      await window.AulaAuth.ghPutContent(
        "sitemap.xml",
        b64(window.QuantaBridge.buildSitemapXml(data)),
        `Sincronizar sitemap.xml: ${baseMsg}`,
        tok
      );
      if (changedClassId) {
        const cls = (data.clases || []).find((c) => c.id === changedClassId);
        if (cls) {
          await window.AulaAuth.ghPutContent(
            `clases/${cls.id}.html`,
            b64(window.QuantaBridge.buildClassHtml(data, cls)),
            `Sincronizar página estática ${cls.id}: ${baseMsg}`,
            tok
          );
        }
      }
      return true;
    } catch (err) {
      console.warn("Advertencia sincronizando índices Quanta IA:", err);
      return false;
    }
  }

  async function commitClasesJson(msg, changedClassId = "") {
    const tok = window.AulaAuth.getToken();
    if (!tok) {
      window.refreshAulaUI();
      showToast("Guardado en modo local. Descarga clases.json o inicia sesión Admin.");
      return false;
    }
    const jsonStr = JSON.stringify(window.AulaState.data, null, 2) + "\n";
    await window.AulaAuth.ghPutContent("data/clases.json", window.AulaAuth.utf8ToB64(jsonStr), msg, tok);
    const synced = await syncQuantaArtifacts(tok, changedClassId, msg);
    window.refreshAulaUI();
    if (synced) {
      showToast("Publicado en GitHub e índices Quanta IA actualizados (1–2 min en vivo).");
    } else {
      showToast("clases.json publicado, pero no se pudo sincronizar un índice secundario de Quanta IA.", 5000);
    }
    return true;
  }

  function startEditClass(cid) {
    const c = (window.AulaState.data?.clases || []).find((x) => x.id === cid);
    if (!c) return;
    document.getElementById("cfEditId").value = c.id;
    document.getElementById("cfTitulo").value = c.titulo || "";
    document.getElementById("cfGrado").value = c.grado || "5to Año";
    document.getElementById("cfUnidad").value = c.unidad || "";
    document.getElementById("cfDuracion").value = c.duracion || "";
    document.getElementById("cfColor").value = c.color || "#1967d2";
    document.getElementById("cfDesc").value = c.descripcion || "";
    document.getElementById("cfObjetivos").value = (c.objetivos || []).join("\n");
    document.getElementById("btnCancelEdit").classList.remove("hidden");
    switchAdminTab("tabNewClass");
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
            <div class="muted">${escapeHtml(c.grado)} • ${escapeHtml(c.unidad)} • ${(c.recursos || []).length} materiales</div>
          </div>
          <div style="display:flex;gap:.4rem">
            <button type="button" class="btn btn-outline btn-sm" data-edit-class="${escapeHtml(c.id)}">Editar</button>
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

    mlist.querySelectorAll("[data-edit-class]").forEach((b) => b.addEventListener("click", () => startEditClass(b.dataset.editClass)));
    mlist.querySelectorAll("[data-del-class]").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("¿Eliminar esta clase?")) return;
        window.AulaState.data.clases = window.AulaState.data.clases.filter((c) => c.id !== b.dataset.delClass);
        try { await commitClasesJson(`Eliminar clase ${b.dataset.delClass}`); }
        catch (err) { showToast(err.message, 4500); }
      });
    });
    mlist.querySelectorAll("[data-del-res]").forEach((b) => {
      b.addEventListener("click", async () => {
        const [cid, rid] = b.dataset.delRes.split("::");
        const c = window.AulaState.data.clases.find((x) => x.id === cid);
        if (!c || !confirm("¿Quitar este material?")) return;
        c.recursos = (c.recursos || []).filter((r) => r.id !== rid);
        try { await commitClasesJson(`Quitar recurso ${rid}`, cid); }
        catch (err) { showToast(err.message, 4500); }
      });
    });
  };

  document.addEventListener("DOMContentLoaded", () => {
    // Botones de cabecera y sidebar
    document.getElementById("btnOpenLogin").addEventListener("click", () => openLoginModal("ltabSignIn"));
    document.getElementById("btnAdmin").addEventListener("click", () => openAdminModal("tabUpload"));
    document.getElementById("btnQuickNewClass").addEventListener("click", () => openAdminModal("tabNewClass"));
    document.getElementById("sideBtnAdmin").addEventListener("click", () => {
      if (window.AulaAuth.isAdmin()) openAdminModal("tabUpload");
      else openLoginModal("ltabSignIn");
    });

    const doLogout = () => {
      window.AulaAuth.logout();
      document.getElementById("adminModal").classList.add("hidden");
      showToast("Sesión cerrada.");
    };
    document.getElementById("btnLogout").addEventListener("click", doLogout);
    document.getElementById("btnAccountLogout").addEventListener("click", doLogout);
    document.getElementById("btnOpenVaultSetup").addEventListener("click", () => {
      document.getElementById("adminModal").classList.add("hidden");
      openLoginModal("ltabSetup");
    });

    document.getElementById("btnAddToThisClass").addEventListener("click", () => {
      if (window.AulaState.currentClass) window.openAdminForUpload(window.AulaState.currentClass.id);
    });

    // Tabs de login y admin
    document.querySelectorAll("[data-ltab]").forEach((b) => b.addEventListener("click", () => switchLoginTab(b.dataset.ltab)));
    document.querySelectorAll("#adminModal [data-tab]").forEach((b) => b.addEventListener("click", () => switchAdminTab(b.dataset.tab)));

    // Login con Usuario + Contraseña (bóveda cifrada)
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const u = document.getElementById("lgUser").value.trim();
      const p = document.getElementById("lgPass").value;
      const rem = document.getElementById("lgRemember").checked;
      setStatus("lgStatus", "Verificando credenciales...");
      try {
        await window.AulaAuth.loginWithPassword(u, p, rem);
        document.getElementById("loginModal").classList.add("hidden");
        document.body.style.overflow = "";
        e.target.reset();
        setStatus("lgStatus", "");
        showToast(`¡Bienvenido, ${window.AulaAuth.getUsername()}!`);
      } catch (err) {
        if (err.message === "NO_VAULT") {
          setStatus("lgStatus", "Primero activa tu cuenta en la pestaña 'Activar / cambiar cuenta'.", true);
          document.getElementById("vaultMissingNotice").classList.remove("hidden");
        } else {
          setStatus("lgStatus", err.message, true);
        }
      }
    });

    // Activar / actualizar bóveda cifrada
    document.getElementById("setupVaultForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const u = document.getElementById("svUser").value.trim();
      const p1 = document.getElementById("svPass").value;
      const p2 = document.getElementById("svPass2").value;
      const tok = document.getElementById("svToken").value.trim();
      if (p1 !== p2) return setStatus("svStatus", "Las contraseñas no coinciden.", true);
      setStatus("svStatus", "Cifrando y verificando permisos en GitHub...");
      try {
        await window.AulaAuth.setupAdminVault(u, p1, tok, true);
        document.getElementById("loginModal").classList.add("hidden");
        document.body.style.overflow = "";
        e.target.reset();
        setStatus("svStatus", "");
        showToast("Cuenta Admin cifrada y activada. Ya puedes entrar desde cualquier dispositivo.");
      } catch (err) {
        setStatus("svStatus", err.message, true);
      }
    });

    // Token temporal / modo local
    document.getElementById("tempTokenForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      setStatus("tmpStatus", "Validando token...");
      try {
        await window.AulaAuth.loginWithToken(document.getElementById("tmpToken").value, false);
        document.getElementById("loginModal").classList.add("hidden");
        e.target.reset();
        setStatus("tmpStatus", "");
        openAdminModal("tabUpload");
      } catch (err) {
        setStatus("tmpStatus", err.message, true);
      }
    });
    document.getElementById("btnEnterLocalMode").addEventListener("click", () => {
      document.getElementById("loginModal").classList.add("hidden");
      openAdminModal("tabUpload");
    });

    // Subida de materiales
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
      document.getElementById("upFileInfo").textContent = `Seleccionado: ${f.name} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`;
      if (!document.getElementById("upTitulo").value.trim()) {
        document.getElementById("upTitulo").value = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      }
    });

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
          if (!/^https?:\/\//i.test(finalUrl)) return setStatus("upProgress", "URL inválida (usa https://...).", true);
        } else {
          const f = document.getElementById("upFileInput").files?.[0];
          if (!f) return setStatus("upProgress", "Selecciona un archivo.", true);
          if (f.size > 25 * 1024 * 1024) return setStatus("upProgress", "Supera 25 MB. Comprímelo o usa un enlace externo.", true);
          const fm = { video: "videos", pdf: "docs", documento: "docs", imagen: "images", enlace: "docs" };
          const relPath = `media/${fm[tipo] || "docs"}/${safeFilename(f.name)}`;
          const tok = window.AulaAuth.getToken();
          if (!tok) {
            finalUrl = relPath;
          } else {
            setStatus("upProgress", `Subiendo ${f.name} a GitHub...`);
            await window.AulaAuth.ghPutContent(relPath, await fileToBase64(f), `Subir ${f.name}`, tok);
            finalUrl = relPath;
          }
        }
        clase.recursos = clase.recursos || [];
        clase.recursos.push({ id: `rec-${Date.now()}`, tipo, titulo, url: finalUrl, descripcion: desc });
        setStatus("upProgress", "Actualizando clases.json e índices Quanta IA...");
        await commitClasesJson(`Agregar "${titulo}" a ${clase.titulo}`, clase.id);
        setStatus("upProgress", "¡Material publicado!");
        e.target.reset();
        document.getElementById("upFileInfo").textContent = "MP4, PDF, PPTX, DOCX, PNG, JPG • Límite recomendado: 25 MB";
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
      const objetivos = document.getElementById("cfObjetivos").value.split("\n").map((s) => s.trim()).filter(Boolean);

      try {
        let portada = null;
        const cf = document.getElementById("cfCoverFile").files?.[0];
        if (cf) {
          portada = `media/covers/${safeFilename(cf.name)}`;
          const tok = window.AulaAuth.getToken();
          if (tok) {
            setStatus("cfStatus", "Subiendo portada...");
            await window.AulaAuth.ghPutContent(portada, await fileToBase64(cf), `Subir portada ${cf.name}`, tok);
          }
        }
        if (editId) {
          const c = window.AulaState.data.clases.find((x) => x.id === editId);
          if (c) {
            Object.assign(c, { titulo, grado, unidad, duracion, color, descripcion, objetivos });
            if (portada) c.portada = portada;
          }
          await commitClasesJson(`Editar clase "${titulo}"`, editId);
          setStatus("cfStatus", "Clase actualizada.");
        } else {
          const newId = `${slugify(titulo)}-${Date.now().toString().slice(-4)}`;
          window.AulaState.data.clases.unshift({
            id: newId,
            titulo, grado, unidad,
            fecha: new Date().toISOString().slice(0, 10),
            duracion, destacada: false, color,
            portada: portada || "media/covers/cover_polaridad.png",
            descripcion, objetivos, recursos: [],
          });
          await commitClasesJson(`Crear clase "${titulo}"`, newId);
          setStatus("cfStatus", "¡Clase creada!");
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
