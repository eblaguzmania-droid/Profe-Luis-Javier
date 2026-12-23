// Reproductor embebible limpio para iframes en Quanta IA
(function () {
  const CLASSROOM_PALETTE = {
    "#00d4ff": "#1967d2",
    "#ffd60a": "#b06000",
    "#00e599": "#137333",
    "#ff6ec7": "#9c166b",
  };

  const TYPE_SHORT = {
    video: "VID",
    pdf: "PDF",
    documento: "DOC",
    imagen: "IMG",
    enlace: "URL",
  };

  function cardColor(hex) {
    const k = String(hex || "#1967d2").toLowerCase();
    return CLASSROOM_PALETTE[k] || hex || "#1967d2";
  }

  function esc(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]
    ));
  }

  function isExternal(url) {
    return /^https?:\/\//i.test(String(url || "").trim());
  }

  function absoluteUrl(url) {
    if (!url) return "";
    if (isExternal(url)) return String(url).trim();
    return new URL(String(url).replace(/^\.?\//, ""), window.location.href).href;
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

  function buildStageHtml(res) {
    if (!res) {
      return `<div class="viewer-placeholder"><p>No hay materiales cargados en esta clase.</p></div>`;
    }
    const u = res.url || "";
    const abs = absoluteUrl(u);
    if (res.tipo === "video") {
      const emb = getEmbedInfo(u);
      if (emb && emb.kind === "iframe") {
        return `<iframe src="${esc(emb.src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${esc(res.titulo)}"></iframe>`;
      }
      if (emb && emb.kind === "video") {
        return `<video controls playsinline preload="metadata" src="${esc(emb.src)}">Tu navegador no soporta video HTML5.</video>`;
      }
      return `<div class="viewer-placeholder"><p>Video disponible en enlace externo.</p><a class="btn btn-primary btn-sm" href="${esc(abs)}" target="_blank" rel="noopener">Abrir video</a></div>`;
    }
    if (res.tipo === "pdf") {
      return `
        <iframe src="${esc(u)}" title="${esc(res.titulo)}"></iframe>
        <div class="embed-pdf-fallback">
          <span>¿No se muestra el PDF en este visor?</span>
          <a href="${esc(abs)}" target="_blank" rel="noopener">Abrir PDF en nueva pestaña</a>
        </div>`;
    }
    if (res.tipo === "imagen") {
      return `<img src="${esc(u)}" alt="${esc(res.titulo)}">`;
    }
    if (res.tipo === "documento") {
      const isOffice = /\.(pptx?|docx?|xlsx?)(\?.*)?$/i.test(u);
      const officeUrl = isOffice ? `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(abs)}` : "";
      return `
        <div class="viewer-placeholder">
          <h3>Documento editable</h3>
          <p>${esc(res.titulo)}</p>
          <div style="display:flex;gap:.5rem;flex-wrap:wrap;justify-content:center">
            <a class="btn btn-primary btn-sm" href="${esc(u)}" download>Descargar archivo</a>
            ${officeUrl ? `<a class="btn btn-outline btn-sm" href="${esc(officeUrl)}" target="_blank" rel="noopener">Ver en Office Online</a>` : ""}
          </div>
        </div>`;
    }
    const emb = getEmbedInfo(u);
    if (emb && emb.kind === "iframe") {
      return `<iframe src="${esc(emb.src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${esc(res.titulo)}"></iframe>`;
    }
    return `
      <div class="viewer-placeholder">
        <h3>Enlace externo</h3>
        <p>${esc(res.titulo)}</p>
        <a class="btn btn-primary btn-sm" href="${esc(abs)}" target="_blank" rel="noopener">Abrir enlace</a>
      </div>`;
  }

  function renderSingleResource(root, clase, res, minimal) {
    document.title = `${res.titulo} — Embed`;
    const abs = absoluteUrl(res.url);
    const topbar = minimal ? "" : `
      <header class="embed-topbar">
        <div class="embed-title-wrap">
          <span class="meta-badge grade">${esc(TYPE_SHORT[res.tipo] || "REC")}</span>
          <strong class="embed-title">${esc(res.titulo)}</strong>
        </div>
        <div class="embed-actions">
          <a class="btn btn-outline btn-sm" href="${esc(abs)}" target="_blank" rel="noopener">Nueva pestaña</a>
          ${isExternal(res.url) ? "" : `<a class="btn btn-primary btn-sm" href="${esc(res.url)}" download>Descargar</a>`}
        </div>
      </header>`;

    root.className = `embed-root embed-single${minimal ? " embed-minimal" : ""}`;
    root.innerHTML = `
      ${topbar}
      <main class="embed-stage${res.tipo === "pdf" ? " pdf-mode" : ""}${res.tipo === "imagen" ? " img-mode" : ""}">
        ${buildStageHtml(res)}
      </main>
    `;
  }

  function renderFullClass(root, clase) {
    document.title = `${clase.titulo} — Aula de Química`;
    const recursos = clase.recursos || [];
    const accent = cardColor(clase.color);
    const objs = (clase.objetivos || []).map((o) => `<li>${esc(o)}</li>`).join("");

    root.className = "embed-root embed-class";
    root.innerHTML = `
      <header class="embed-class-banner" style="background:${esc(accent)}">
        <div>
          <div class="course-meta" style="margin-bottom:0.25rem">
            <span class="pill-light">${esc(clase.grado || "General")}</span>
            ${clase.unidad ? `<span class="pill-light">${esc(clase.unidad)}</span>` : ""}
            ${clase.duracion ? `<span class="pill-light">${esc(clase.duracion)}</span>` : ""}
          </div>
          <h1>${esc(clase.titulo)}</h1>
        </div>
        <a class="btn btn-outline btn-sm embed-banner-link" href="clases/${encodeURIComponent(clase.id)}.html" target="_blank" rel="noopener">Ver página</a>
      </header>

      <div class="embed-tabs" id="embedTabs">
        ${recursos.map((r, i) => `
          <button type="button" class="chip${i === 0 ? " active" : ""}" data-embed-res="${esc(r.id)}">
            ${esc(TYPE_SHORT[r.tipo] || "REC")} • ${esc(r.titulo)}
          </button>`).join("")}
      </div>

      <div class="embed-stage embed-class-stage" id="embedClassStage"></div>

      <div class="embed-class-meta" id="embedClassMeta"></div>

      <section class="embed-class-info">
        <p>${esc(clase.descripcion || "")}</p>
        ${objs ? `<ul class="obj-list">${objs}</ul>` : ""}
      </section>
    `;

    const stage = document.getElementById("embedClassStage");
    const meta = document.getElementById("embedClassMeta");

    function showRes(res) {
      stage.className = `embed-stage embed-class-stage${res && res.tipo === "pdf" ? " pdf-mode" : ""}${res && res.tipo === "imagen" ? " img-mode" : ""}`;
      stage.innerHTML = buildStageHtml(res);
      if (res) {
        const abs = absoluteUrl(res.url);
        meta.innerHTML = `
          <div>
            <strong>${esc(res.titulo)}</strong>
            ${res.descripcion ? `<div class="muted">${esc(res.descripcion)}</div>` : ""}
          </div>
          <div class="embed-actions">
            <a class="btn btn-outline btn-sm" href="${esc(abs)}" target="_blank" rel="noopener">Nueva pestaña</a>
            ${isExternal(res.url) ? "" : `<a class="btn btn-primary btn-sm" href="${esc(res.url)}" download>Descargar</a>`}
          </div>`;
      } else {
        meta.innerHTML = "";
      }
      document.querySelectorAll("#embedTabs [data-embed-res]").forEach((btn) => {
        btn.classList.toggle("active", res && btn.dataset.embedRes === res.id);
      });
    }

    document.querySelectorAll("#embedTabs [data-embed-res]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = recursos.find((r) => r.id === btn.dataset.embedRes);
        if (found) showRes(found);
      });
    });

    showRes(recursos[0] || null);
  }

  function renderDirectory(root, data) {
    const clases = data.clases || [];
    root.className = "embed-root embed-dir";
    root.innerHTML = `
      <header class="embed-topbar">
        <div class="embed-title-wrap">
          <span class="brand-mark" style="width:28px;height:28px;font-size:0.75rem">LJ</span>
          <strong class="embed-title">${esc(data.site?.title || "Aula de Química")} — Reproductor embebible</strong>
        </div>
        <a class="btn btn-outline btn-sm" href="catalogo.html" target="_blank" rel="noopener">Catálogo HTML</a>
      </header>
      <div class="embed-dir-grid">
        ${clases.map((c) => `
          <a class="embed-dir-card" href="?clase=${encodeURIComponent(c.id)}" style="border-left:5px solid ${esc(cardColor(c.color))}">
            <div class="course-meta">
              <span class="meta-badge grade">${esc(c.grado || "General")}</span>
              <span class="meta-badge">${(c.recursos || []).length} materiales</span>
            </div>
            <h3>${esc(c.titulo)}</h3>
            <p class="muted">${esc(c.descripcion || "")}</p>
          </a>`).join("")}
      </div>
    `;
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    const theme = params.get("theme") === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);

    const root = document.getElementById("embedRoot");
    try {
      const r = await fetch(`data/clases.json?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const classId = params.get("clase");
      const resId = params.get("recurso");
      const minimal = params.get("minimal") === "1";

      if (!classId) {
        renderDirectory(root, data);
        return;
      }

      const clase = (data.clases || []).find((c) => c.id === classId);
      if (!clase) {
        root.innerHTML = `<div class="viewer-placeholder" style="color:var(--text)"><h3>Clase no encontrada</h3><a class="btn btn-primary btn-sm" href="embed.html">Ver todas las clases</a></div>`;
        return;
      }

      if (resId) {
        const res = (clase.recursos || []).find((x) => x.id === resId);
        if (!res) {
          root.innerHTML = `<div class="viewer-placeholder" style="color:var(--text)"><h3>Recurso no encontrado</h3><a class="btn btn-primary btn-sm" href="?clase=${encodeURIComponent(clase.id)}">Ver clase completa</a></div>`;
          return;
        }
        renderSingleResource(root, clase, res, minimal);
      } else {
        renderFullClass(root, clase);
      }
    } catch (err) {
      root.innerHTML = `<div class="viewer-placeholder" style="color:var(--text)"><h3>No se pudo cargar el contenido</h3><p class="muted">${esc(err.message)}</p></div>`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
