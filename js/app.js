// Aula de Química — Profe Luis Javier (UI estilo Google Classroom)
window.AulaState = {
  data: null,
  activeGrade: "Todos",
  activeType: "todos",
  search: "",
  currentClass: null,
  currentResource: null,
};

const TYPE_META = {
  video:     { short: "VID", cls: "ico-video" },
  pdf:       { short: "PDF", cls: "ico-pdf" },
  documento: { short: "DOC", cls: "ico-documento" },
  imagen:    { short: "IMG", cls: "ico-imagen" },
  enlace:    { short: "URL", cls: "ico-enlace" },
};

// Mapea colores neón antiguos a tonos limpios estilo Google Classroom
const CLASSROOM_PALETTE = {
  "#00d4ff": "#1967d2",
  "#ffd60a": "#b06000",
  "#00e599": "#137333",
  "#ff6ec7": "#9c166b",
};

function cardColor(hex) {
  const k = String(hex || "#1967d2").toLowerCase();
  return CLASSROOM_PALETTE[k] || hex || "#1967d2";
}

function showToast(msg, duration = 2900) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), duration);
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]
  ));
}

function getEmbedInfo(url) {
  if (!url) return null;
  const u = String(url).trim();
  const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/);
  if (yt) return { kind: "iframe", src: `https://www.youtube.com/embed/${yt[1]}?rel=0` };
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([A-Za-z0-9]+))?/);
  if (vm) return { kind: "iframe", src: `https://player.vimeo.com/video/${vm[1]}${vm[2] ? `?h=${vm[2]}` : ""}` };
  const gd = u.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (gd) return { kind: "iframe", src: `https://drive.google.com/file/d/${gd[1]}/preview` };
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(u)) return { kind: "video", src: u };
  return null;
}

function initials(title) {
  const words = String(title || "Q").trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function syncAuthUI() {
  const isAdmin = window.AulaAuth && window.AulaAuth.isAdmin();
  document.getElementById("btnOpenLogin").classList.toggle("hidden", isAdmin);
  document.getElementById("btnQuickNewClass").classList.toggle("hidden", !isAdmin);
  document.getElementById("btnAdmin").classList.toggle("hidden", !isAdmin);
  document.getElementById("btnLogout").classList.toggle("hidden", !isAdmin);
  document.getElementById("btnAddToThisClass").classList.toggle("hidden", !isAdmin);

  if (isAdmin) {
    const uname = window.AulaAuth.getUsername();
    document.getElementById("adminLabel").textContent = uname;
    document.getElementById("adminInitial").textContent = uname.charAt(0).toUpperCase();
    document.getElementById("sideAdminText").textContent = "Panel Docente";
  } else {
    document.getElementById("sideAdminText").textContent = "Acceso docente";
  }
  renderClasses();
}

function updateStats() {
  const clases = AulaState.data?.clases || [];
  let videos = 0, docs = 0, total = 0;
  clases.forEach((c) => {
    (c.recursos || []).forEach((r) => {
      total++;
      if (r.tipo === "video") videos++;
      if (r.tipo === "pdf" || r.tipo === "documento") docs++;
    });
  });
  document.getElementById("statClases").textContent = clases.length;
  document.getElementById("statVideos").textContent = videos;
  document.getElementById("statDocs").textContent = docs;
  document.getElementById("statRecursos").textContent = total;
}

function renderSidebar() {
  const wrap = document.getElementById("sidebarClasses");
  if (!wrap) return;
  const clases = AulaState.data?.clases || [];
  wrap.innerHTML = clases.map((c) => `
    <button type="button" class="nav-item" data-side-class="${escapeHtml(c.id)}">
      <span class="nav-dot" style="background:${escapeHtml(cardColor(c.color))}">${escapeHtml(initials(c.titulo))}</span>
      <span class="nav-text">${escapeHtml(c.titulo)}</span>
    </button>
  `).join("");
  wrap.querySelectorAll("[data-side-class]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeMobileSidebar();
      openClassModal(btn.dataset.sideClass);
    });
  });
}

function setGradeFilter(grade) {
  AulaState.activeGrade = grade;
  document.querySelectorAll("#gradeFilters .chip").forEach((c) => c.classList.toggle("active", c.dataset.grade === grade));
  document.querySelectorAll("[data-side-grade]").forEach((c) => c.classList.toggle("active", c.dataset.sideGrade === grade));
  renderClasses();
}

function renderClasses() {
  const grid = document.getElementById("classesGrid");
  const empty = document.getElementById("emptyState");
  const q = AulaState.search.trim().toLowerCase();
  const grade = AulaState.activeGrade;
  const rtype = AulaState.activeType;
  const isAdmin = window.AulaAuth && window.AulaAuth.isAdmin();

  const filtered = (AulaState.data?.clases || []).filter((c) => {
    if (grade !== "Todos" && c.grado !== grade) return false;
    if (rtype !== "todos" && !(c.recursos || []).some((r) => r.tipo === rtype)) return false;
    if (q) {
      const blob = [
        c.titulo, c.grado, c.unidad, c.descripcion,
        ...(c.objetivos || []),
        ...(c.recursos || []).map((r) => `${r.titulo} ${r.descripcion || ""}`),
      ].join(" ").toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  grid.innerHTML = filtered.map((c) => {
    const counts = { video: 0, pdf: 0, documento: 0, imagen: 0, enlace: 0 };
    (c.recursos || []).forEach((r) => { counts[r.tipo] = (counts[r.tipo] || 0) + 1; });
    const tags = [];
    if (counts.video) tags.push(`${counts.video} video${counts.video > 1 ? "s" : ""}`);
    if (counts.pdf + counts.documento) tags.push(`${counts.pdf + counts.documento} doc${counts.pdf + counts.documento > 1 ? "s" : ""}`);
    if (counts.imagen) tags.push(`${counts.imagen} lámina${counts.imagen > 1 ? "s" : ""}`);
    if (counts.enlace) tags.push(`${counts.enlace} enlace${counts.enlace > 1 ? "s" : ""}`);

    const accent = cardColor(c.color);
    const bgStyle = c.portada ? `background-image:url('${escapeHtml(c.portada)}')` : "";
    return `
      <article class="course-card" style="--card-accent:${escapeHtml(accent)}" data-open-class="${escapeHtml(c.id)}">
        <div class="course-banner" style="${bgStyle}">
          <h3 class="course-title">${escapeHtml(c.titulo)}</h3>
          <span class="course-unit">${escapeHtml(c.unidad || "Clase")}</span>
          <span class="course-avatar">${escapeHtml(initials(c.titulo))}</span>
        </div>
        <div class="course-body">
          <div class="course-meta">
            <span class="meta-badge grade">${escapeHtml(c.grado || "General")}</span>
            ${c.duracion ? `<span class="meta-badge">${escapeHtml(c.duracion)}</span>` : ""}
          </div>
          <p class="course-desc">${escapeHtml(c.descripcion || "")}</p>
          <div class="course-tags">
            ${tags.map((t) => `<span class="tag-res">${escapeHtml(t)}</span>`).join("")}
          </div>
        </div>
        <div class="course-footer">
          <div class="admin-card-actions">
            ${isAdmin ? `
              <button type="button" class="btn btn-ghost btn-sm" data-card-add="${escapeHtml(c.id)}">+ Material</button>
              <button type="button" class="btn btn-ghost btn-sm" data-card-edit="${escapeHtml(c.id)}">Editar</button>
            ` : `<span class="muted">${(c.recursos || []).length} materiales</span>`}
          </div>
          <span class="btn btn-primary btn-sm">Abrir clase</span>
        </div>
      </article>
    `;
  }).join("");

  grid.querySelectorAll("[data-open-class]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("[data-card-add]") || e.target.closest("[data-card-edit]")) return;
      openClassModal(card.dataset.openClass);
    });
  });

  grid.querySelectorAll("[data-card-add]").forEach((btn) => {
    btn.addEventListener("click", () => window.openAdminForUpload && window.openAdminForUpload(btn.dataset.cardAdd));
  });
  grid.querySelectorAll("[data-card-edit]").forEach((btn) => {
    btn.addEventListener("click", () => window.openAdminForEdit && window.openAdminForEdit(btn.dataset.cardEdit));
  });
}

function renderActiveResource(res) {
  AulaState.currentResource = res;
  const stage = document.getElementById("activeViewer");
  const meta = document.getElementById("activeViewerMeta");
  stage.classList.remove("pdf-mode");

  if (!res) {
    stage.innerHTML = `<div class="viewer-placeholder"><p>Esta clase aún no tiene materiales cargados.</p></div>`;
    meta.innerHTML = "";
    return;
  }

  const isExternal = /^https?:\/\//i.test(res.url || "");
  if (res.tipo === "video") {
    const emb = getEmbedInfo(res.url);
    if (emb && emb.kind === "iframe") {
      stage.innerHTML = `<iframe src="${escapeHtml(emb.src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${escapeHtml(res.titulo)}"></iframe>`;
    } else if (emb && emb.kind === "video") {
      stage.innerHTML = `<video controls preload="metadata" src="${escapeHtml(emb.src)}">Tu navegador no soporta video HTML5.</video>`;
    } else {
      stage.innerHTML = `<div class="viewer-placeholder"><p>Video disponible en enlace externo.</p><a class="btn btn-primary" href="${escapeHtml(res.url)}" target="_blank" rel="noopener">Abrir video</a></div>`;
    }
  } else if (res.tipo === "pdf") {
    stage.classList.add("pdf-mode");
    stage.innerHTML = `<iframe src="${escapeHtml(res.url)}" title="${escapeHtml(res.titulo)}"></iframe>`;
  } else if (res.tipo === "imagen") {
    stage.innerHTML = `<img src="${escapeHtml(res.url)}" alt="${escapeHtml(res.titulo)}" id="stageImgZoom">`;
    const im = document.getElementById("stageImgZoom");
    if (im) im.addEventListener("click", () => openLightbox(res.url, res.titulo, false));
  } else if (res.tipo === "documento") {
    stage.innerHTML = `
      <div class="viewer-placeholder">
        <h3>Documento editable listo para descargar</h3>
        <p>${escapeHtml(res.titulo)}</p>
        <a class="btn btn-primary" href="${escapeHtml(res.url)}" download>Descargar archivo</a>
      </div>`;
  } else {
    const emb = getEmbedInfo(res.url);
    if (emb && emb.kind === "iframe") {
      stage.innerHTML = `<iframe src="${escapeHtml(emb.src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${escapeHtml(res.titulo)}"></iframe>`;
    } else {
      stage.innerHTML = `
        <div class="viewer-placeholder">
          <h3>Enlace externo de la clase</h3>
          <p>${escapeHtml(res.url)}</p>
          <a class="btn btn-primary" href="${escapeHtml(res.url)}" target="_blank" rel="noopener">Abrir recurso</a>
        </div>`;
    }
  }

  meta.innerHTML = `
    <div>
      <strong>${escapeHtml(res.titulo)}</strong>
      ${res.descripcion ? `<div class="muted">${escapeHtml(res.descripcion)}</div>` : ""}
    </div>
    <div style="display:flex;gap:.45rem;flex-wrap:wrap">
      <button type="button" class="btn btn-outline btn-sm" id="btnResourceQuanta">Usar en Quanta IA</button>
      ${isExternal
        ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(res.url)}" target="_blank" rel="noopener">Abrir enlace</a>`
        : `<a class="btn btn-outline btn-sm" href="${escapeHtml(res.url)}" target="_blank" rel="noopener">Nueva pestaña</a>
           <a class="btn btn-primary btn-sm" href="${escapeHtml(res.url)}" download>Descargar</a>`}
    </div>
  `;

  const rqBtn = document.getElementById("btnResourceQuanta");
  if (rqBtn) {
    rqBtn.addEventListener("click", () => {
      if (window.QuantaBridge) {
        window.QuantaBridge.openQuantaModal({
          classId: AulaState.currentClass?.id,
          resId: res.id,
          tab: "qtabResource",
        });
      }
    });
  }

  document.querySelectorAll("#modalResourcesList .res-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.resId === res.id);
  });
}

function openClassModal(classId) {
  const c = (AulaState.data?.clases || []).find((item) => item.id === classId);
  if (!c) return;
  AulaState.currentClass = c;
  window.location.hash = `clase=${encodeURIComponent(c.id)}`;

  const hdr = document.getElementById("classModalHeader");
  hdr.style.setProperty("--modal-accent", cardColor(c.color));
  document.getElementById("modalTitle").textContent = c.titulo;
  document.getElementById("modalBadges").innerHTML = `
    <span class="pill-light">${escapeHtml(c.grado || "General")}</span>
    <span class="pill-light">${escapeHtml(c.unidad || "")}</span>
    ${c.duracion ? `<span class="pill-light">${escapeHtml(c.duracion)}</span>` : ""}
  `;
  document.getElementById("modalDesc").textContent = c.descripcion || "";
  const objs = c.objetivos || [];
  document.getElementById("modalObjetivosWrap").classList.toggle("hidden", objs.length === 0);
  document.getElementById("modalObjetivos").innerHTML = objs.map((o) => `<li>${escapeHtml(o)}</li>`).join("");

  const recursos = c.recursos || [];
  document.getElementById("modalResCount").textContent = `${recursos.length} item${recursos.length === 1 ? "" : "s"}`;
  const list = document.getElementById("modalResourcesList");
  list.innerHTML = recursos.map((r) => {
    const m = TYPE_META[r.tipo] || TYPE_META.enlace;
    return `
      <button type="button" class="res-item" data-res-id="${escapeHtml(r.id)}">
        <span class="res-ico ${m.cls}">${m.short}</span>
        <span>
          <span class="res-title">${escapeHtml(r.titulo)}</span>
          ${r.descripcion ? `<span class="res-desc">${escapeHtml(r.descripcion)}</span>` : ""}
        </span>
      </button>`;
  }).join("");

  list.querySelectorAll(".res-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = recursos.find((r) => r.id === btn.dataset.resId);
      if (found) renderActiveResource(found);
    });
  });

  renderActiveResource(recursos[0] || null);
  document.getElementById("classModal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function openLightbox(src, title, showIupacTabs = false) {
  document.getElementById("lightboxImg").src = src;
  document.getElementById("lightboxTitle").textContent = title || "Vista ampliada";
  document.getElementById("lightboxDownload").href = src;
  document.getElementById("iupacTabs").classList.toggle("hidden", !showIupacTabs);
  document.getElementById("lightboxModal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("hidden");
  if (id === "classModal") {
    const stage = document.getElementById("activeViewer");
    if (stage) stage.innerHTML = "";
    if (window.location.hash.startsWith("#clase=")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }
  if (!document.querySelector(".modal:not(.hidden)")) document.body.style.overflow = "";
}

function closeMobileSidebar() {
  document.getElementById("appShell").classList.remove("mobile-open");
  document.getElementById("sidebarBackdrop").classList.add("hidden");
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.getElementById("themeIcon").textContent = theme === "dark" ? "☀️" : "🌙";
  localStorage.setItem("aula_theme_v2", theme);
}

window.refreshAulaUI = function () {
  updateStats();
  renderSidebar();
  renderClasses();
  if (typeof window.refreshAdminLists === "function") window.refreshAdminLists();
};

async function loadData() {
  try {
    const res = await fetch(`data/clases.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    AulaState.data = await res.json();
    if (AulaState.data?.site?.subtitle) {
      document.getElementById("siteSubtitle").textContent = AulaState.data.site.subtitle;
    }
    window.refreshAulaUI();
    syncAuthUI();
    const m = window.location.hash.match(/#clase=([^&]+)/);
    if (m) openClassModal(decodeURIComponent(m[1]));
  } catch (err) {
    console.error("Error cargando clases.json:", err);
    showToast("No se pudo cargar data/clases.json", 4000);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  applyTheme(localStorage.getItem("aula_theme_v2") || "light");

  document.getElementById("btnTheme").addEventListener("click", () => {
    applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });

  document.getElementById("btnSidebar").addEventListener("click", () => {
    const shell = document.getElementById("appShell");
    if (window.innerWidth <= 960) {
      const open = shell.classList.toggle("mobile-open");
      document.getElementById("sidebarBackdrop").classList.toggle("hidden", !open);
    } else {
      shell.classList.toggle("sidebar-collapsed");
    }
  });
  document.getElementById("sidebarBackdrop").addEventListener("click", closeMobileSidebar);

  const openIupac = () => {
    closeMobileSidebar();
    openLightbox("media/images/01_Tabla_Prioridad_IUPAC.png", "Tabla de Prioridad IUPAC (1–16)", true);
  };
  document.getElementById("btnIupac").addEventListener("click", openIupac);
  document.getElementById("sideBtnIupac").addEventListener("click", openIupac);

  const openQuantaCatalog = () => {
    closeMobileSidebar();
    if (window.QuantaBridge) window.QuantaBridge.openQuantaModal({ tab: "qtabCatalog" });
  };
  document.getElementById("btnQuantaGlobal").addEventListener("click", openQuantaCatalog);
  document.getElementById("sideBtnQuanta").addEventListener("click", openQuantaCatalog);
  document.getElementById("btnClassQuanta").addEventListener("click", () => {
    if (window.QuantaBridge) {
      window.QuantaBridge.openQuantaModal({
        classId: AulaState.currentClass?.id,
        resId: AulaState.currentResource?.id,
        tab: "qtabClass",
      });
    }
  });

  document.querySelectorAll("#iupacTabs .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#iupacTabs .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      document.getElementById("lightboxImg").src = chip.dataset.src;
      document.getElementById("lightboxTitle").textContent = chip.dataset.title;
      document.getElementById("lightboxDownload").href = chip.dataset.src;
    });
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    AulaState.search = e.target.value;
    renderClasses();
  });

  document.querySelectorAll("#gradeFilters .chip").forEach((chip) => {
    chip.addEventListener("click", () => setGradeFilter(chip.dataset.grade));
  });
  document.querySelectorAll("[data-side-grade]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeMobileSidebar();
      setGradeFilter(btn.dataset.sideGrade);
    });
  });

  document.getElementById("typeFilter").addEventListener("change", (e) => {
    AulaState.activeType = e.target.value;
    renderClasses();
  });

  document.getElementById("btnResetFilters").addEventListener("click", () => {
    AulaState.search = "";
    AulaState.activeType = "todos";
    document.getElementById("searchInput").value = "";
    document.getElementById("typeFilter").value = "todos";
    setGradeFilter("Todos");
  });

  document.getElementById("btnCopyLink").addEventListener("click", async () => {
    if (!AulaState.currentClass) return;
    const url = `${window.location.origin}${window.location.pathname}#clase=${encodeURIComponent(AulaState.currentClass.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Enlace de la clase copiado");
    } catch {
      prompt("Copia este enlace:", url);
    }
  });

  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => closeModal(el.dataset.close));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      ["quantaModal", "lightboxModal", "adminModal", "loginModal", "classModal"].forEach((id) => {
        if (!document.getElementById(id).classList.contains("hidden")) closeModal(id);
      });
    }
  });

  window.addEventListener("aula:authchange", syncAuthUI);
  loadData();
});
