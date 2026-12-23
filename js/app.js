// Aula de Química — Profe Luis Javier (Catalogo, filtros y visores multimedia)
window.AulaState = {
  data: null,
  activeGrade: "Todos",
  activeType: "todos",
  search: "",
  currentClass: null,
  currentResource: null,
};

const TYPE_META = {
  video:     { label: "VIDEO", short: "VID", cls: "ico-video" },
  pdf:       { label: "PDF",   short: "PDF", cls: "ico-pdf" },
  documento: { label: "DOC",   short: "DOC", cls: "ico-documento" },
  imagen:    { label: "IMAGEN",short: "IMG", cls: "ico-imagen" },
  enlace:    { label: "ENLACE",short: "URL", cls: "ico-enlace" },
};

function showToast(msg, duration = 2800) {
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
  // YouTube
  const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/);
  if (yt) return { kind: "iframe", src: `https://www.youtube.com/embed/${yt[1]}?rel=0` };
  // Vimeo (con o sin hash privado)
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([A-Za-z0-9]+))?/);
  if (vm) {
    const hash = vm[2] ? `?h=${vm[2]}` : "";
    return { kind: "iframe", src: `https://player.vimeo.com/video/${vm[1]}${hash}` };
  }
  // Google Drive preview
  const gd = u.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (gd) return { kind: "iframe", src: `https://drive.google.com/file/d/${gd[1]}/preview` };
  // Archivo MP4 / WebM directo
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(u)) return { kind: "video", src: u };
  return null;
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

function renderClasses() {
  const grid = document.getElementById("classesGrid");
  const empty = document.getElementById("emptyState");
  const q = AulaState.search.trim().toLowerCase();
  const grade = AulaState.activeGrade;
  const rtype = AulaState.activeType;

  const filtered = (AulaState.data?.clases || []).filter((c) => {
    if (grade !== "Todos" && c.grado !== grade) return false;
    if (rtype !== "todos") {
      const hasType = (c.recursos || []).some((r) => r.tipo === rtype);
      if (!hasType) return false;
    }
    if (q) {
      const blob = [
        c.titulo, c.grado, c.unidad, c.descripcion,
        ...(c.objetivos || []),
        ...(c.recursos || []).map((r) => `${r.titulo} ${r.descripcion || ""}`)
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

    const cover = c.portada || "media/covers/cover_polaridad.png";
    const accent = c.color || "#00d4ff";
    return `
      <article class="class-card" style="--card-accent:${escapeHtml(accent)}" data-open-class="${escapeHtml(c.id)}">
        <div class="card-cover">
          <img src="${escapeHtml(cover)}" alt="${escapeHtml(c.titulo)}" loading="lazy">
          <span class="card-grade">${escapeHtml(c.grado || "General")}</span>
          ${c.duracion ? `<span class="card-dur">${escapeHtml(c.duracion)}</span>` : ""}
        </div>
        <div class="card-body">
          <span class="card-unit">${escapeHtml(c.unidad || "Clase")}</span>
          <h3 class="card-title">${escapeHtml(c.titulo)}</h3>
          <p class="card-desc">${escapeHtml(c.descripcion || "")}</p>
          <div class="card-footer">
            <div class="card-tags">
              ${tags.map((t) => `<span class="tag-mini">${escapeHtml(t)}</span>`).join("")}
            </div>
            <span class="btn btn-sm btn-primary">Abrir</span>
          </div>
        </div>
      </article>
    `;
  }).join("");

  grid.querySelectorAll("[data-open-class]").forEach((card) => {
    card.addEventListener("click", () => openClassModal(card.dataset.openClass));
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
    const imgEl = document.getElementById("stageImgZoom");
    if (imgEl) imgEl.addEventListener("click", () => openLightbox(res.url, res.titulo, false));
  } else if (res.tipo === "documento") {
    stage.innerHTML = `
      <div class="viewer-placeholder">
        <h3>Documento editable listo para descargar</h3>
        <p class="muted">${escapeHtml(res.titulo)}</p>
        <a class="btn btn-accent" href="${escapeHtml(res.url)}" download>Descargar archivo</a>
      </div>`;
  } else {
    const emb = getEmbedInfo(res.url);
    if (emb && emb.kind === "iframe") {
      stage.innerHTML = `<iframe src="${escapeHtml(emb.src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${escapeHtml(res.titulo)}"></iframe>`;
    } else {
      stage.innerHTML = `
        <div class="viewer-placeholder">
          <h3>Enlace externo de la clase</h3>
          <p class="muted">${escapeHtml(res.url)}</p>
          <a class="btn btn-primary" href="${escapeHtml(res.url)}" target="_blank" rel="noopener">Abrir recurso</a>
        </div>`;
    }
  }

  meta.innerHTML = `
    <div>
      <strong>${escapeHtml(res.titulo)}</strong>
      ${res.descripcion ? `<div class="muted">${escapeHtml(res.descripcion)}</div>` : ""}
    </div>
    <div style="display:flex;gap:.5rem;flex-wrap:wrap">
      ${isExternal
        ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(res.url)}" target="_blank" rel="noopener">Abrir afuera</a>`
        : `<a class="btn btn-ghost btn-sm" href="${escapeHtml(res.url)}" target="_blank" rel="noopener">Nueva pestaña</a>
           <a class="btn btn-primary btn-sm" href="${escapeHtml(res.url)}" download>Descargar</a>`
      }
    </div>
  `;

  document.querySelectorAll("#modalResourcesList .res-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.resId === res.id);
  });
}

function openClassModal(classId) {
  const c = (AulaState.data?.clases || []).find((item) => item.id === classId);
  if (!c) return;
  AulaState.currentClass = c;
  window.location.hash = `clase=${encodeURIComponent(c.id)}`;

  document.getElementById("modalTitle").textContent = c.titulo;
  document.getElementById("modalBadges").innerHTML = `
    <span class="pill pill-sm" style="background:${escapeHtml(c.color || "#00d4ff")};color:#0b132b;border-color:#fff">${escapeHtml(c.grado || "General")}</span>
    <span class="pill pill-sm">${escapeHtml(c.unidad || "")}</span>
    ${c.duracion ? `<span class="pill pill-sm">${escapeHtml(c.duracion)}</span>` : ""}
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
  const anyOpen = document.querySelector(".modal:not(.hidden)");
  if (!anyOpen) document.body.style.overflow = "";
}

window.refreshAulaUI = function () {
  updateStats();
  renderClasses();
  if (typeof window.refreshAdminLists === "function") window.refreshAdminLists();
};

async function loadData() {
  try {
    const res = await fetch(`data/clases.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    AulaState.data = await res.json();
    if (AulaState.data?.site?.title) {
      document.title = AulaState.data.site.title;
      document.getElementById("siteSubtitle").textContent = AulaState.data.site.subtitle || "";
    }
    window.refreshAulaUI();
    // Abrir clase compartida por hash (#clase=...)
    const m = window.location.hash.match(/#clase=([^&]+)/);
    if (m) openClassModal(decodeURIComponent(m[1]));
  } catch (err) {
    console.error("Error cargando clases.json:", err);
    showToast("No se pudo cargar data/clases.json", 4000);
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.getElementById("themeIcon").textContent = theme === "light" ? "🌙" : "☀️";
  localStorage.setItem("aula_theme", theme);
}

document.addEventListener("DOMContentLoaded", () => {
  applyTheme(localStorage.getItem("aula_theme") || "dark");

  document.getElementById("btnTheme").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "light" ? "dark" : "light");
  });

  document.getElementById("btnIupac").addEventListener("click", () => {
    openLightbox("media/images/01_Tabla_Prioridad_IUPAC.png", "Tabla de Prioridad IUPAC (1–16)", true);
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
    chip.addEventListener("click", () => {
      document.querySelectorAll("#gradeFilters .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      AulaState.activeGrade = chip.dataset.grade;
      renderClasses();
    });
  });

  document.getElementById("typeFilter").addEventListener("change", (e) => {
    AulaState.activeType = e.target.value;
    renderClasses();
  });

  document.getElementById("btnResetFilters").addEventListener("click", () => {
    AulaState.search = "";
    AulaState.activeGrade = "Todos";
    AulaState.activeType = "todos";
    document.getElementById("searchInput").value = "";
    document.getElementById("typeFilter").value = "todos";
    document.querySelectorAll("#gradeFilters .chip").forEach((c) => c.classList.toggle("active", c.dataset.grade === "Todos"));
    renderClasses();
  });

  document.getElementById("btnCopyLink").addEventListener("click", async () => {
    if (!AulaState.currentClass) return;
    const url = `${window.location.origin}${window.location.pathname}#clase=${encodeURIComponent(AulaState.currentClass.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Enlace de la clase copiado al portapapeles");
    } catch {
      prompt("Copia este enlace:", url);
    }
  });

  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => closeModal(el.dataset.close));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      ["lightboxModal", "adminModal", "classModal"].forEach((id) => {
        if (!document.getElementById(id).classList.contains("hidden")) closeModal(id);
      });
    }
  });

  loadData();
});
