// Puente de integración con Quanta IA (y su asistente Quanti)
// Provee URLs absolutas HTTPS, códigos iframe, generadores estáticos sincronizados y controlador del modal.
window.QuantaBridge = (function () {
  const DEFAULT_OWNER = "eblaguzmania-droid";
  const DEFAULT_REPO = "Profe-Luis-Javier";

  const CLASSROOM_PALETTE = {
    "#00d4ff": "#1967d2",
    "#ffd60a": "#b06000",
    "#00e599": "#137333",
    "#ff6ec7": "#9c166b",
  };

  const TYPE_LABELS = {
    video: "Video",
    pdf: "PDF",
    documento: "Documento editable",
    imagen: "Lámina / Imagen",
    enlace: "Enlace externo",
  };

  function cardColor(hex) {
    const k = String(hex || "#1967d2").toLowerCase();
    return CLASSROOM_PALETTE[k] || hex || "#1967d2";
  }

  function escHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]
    ));
  }

  function escXml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[m]
    ));
  }

  function safeJsonLd(obj) {
    return JSON.stringify(obj, null, 2).replace(/<\//g, "<\\/");
  }

  function getBaseUrl(data) {
    const site = data?.site || (window.AulaState && window.AulaState.data?.site) || {};
    if (site.baseUrl && /^https?:\/\//i.test(site.baseUrl)) {
      return site.baseUrl.endsWith("/") ? site.baseUrl : `${site.baseUrl}/`;
    }
    const owner = site.repoOwner || DEFAULT_OWNER;
    const repo = site.repoName || DEFAULT_REPO;
    return `https://${owner}.github.io/${repo}/`;
  }

  function resolveUrl(url, data) {
    if (!url) return "";
    const u = String(url).trim();
    if (/^https?:\/\//i.test(u)) return u;
    const clean = u.replace(/^\.?\//, "");
    return getBaseUrl(data) + encodeURI(clean);
  }

  function classPageUrl(classId, data) {
    return `${getBaseUrl(data)}clases/${encodeURIComponent(classId)}.html`;
  }

  function interactiveClassUrl(classId, data) {
    return `${getBaseUrl(data)}index.html#clase=${encodeURIComponent(classId)}`;
  }

  function embedUrl(classId, resId, data) {
    const base = `${getBaseUrl(data)}embed.html?clase=${encodeURIComponent(classId)}`;
    return resId ? `${base}&recurso=${encodeURIComponent(resId)}` : base;
  }

  function iframeHtml(classId, resId, data, height) {
    const h = Number(height) || (resId ? 520 : 620);
    const src = embedUrl(classId, resId, data);
    return `<iframe src="${escHtml(src)}" width="100%" height="${h}" style="border:0;border-radius:10px;overflow:hidden;" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  }

  function guessResourceHeight(res) {
    if (!res) return 620;
    if (res.tipo === "pdf") return 620;
    if (res.tipo === "video" || res.tipo === "imagen") return 520;
    return 480;
  }

  function buildClassPackageText(clase, data) {
    if (!clase) return "";
    const lines = [];
    lines.push(`# ${clase.titulo}`);
    lines.push(`Grado / Categoría: ${clase.grado || "General"}`);
    if (clase.unidad) lines.push(`Unidad: ${clase.unidad}`);
    if (clase.duracion) lines.push(`Duración estimada: ${clase.duracion}`);
    if (clase.fecha) lines.push(`Fecha: ${clase.fecha}`);
    lines.push("");
    lines.push("Descripción:");
    lines.push(clase.descripcion || "Sin descripción.");
    const objs = clase.objetivos || [];
    if (objs.length) {
      lines.push("");
      lines.push("Objetivos de aprendizaje:");
      objs.forEach((o) => lines.push(`- ${o}`));
    }
    lines.push("");
    lines.push("Enlaces de la clase:");
    lines.push(`- Página estática (ideal para IA / Quanti): ${classPageUrl(clase.id, data)}`);
    lines.push(`- Vista interactiva: ${interactiveClassUrl(clase.id, data)}`);
    lines.push(`- Reproductor embebible (iframe): ${embedUrl(clase.id, "", data)}`);
    lines.push("");
    lines.push("Materiales y enlaces directos HTTPS:");
    (clase.recursos || []).forEach((r, idx) => {
      const lbl = TYPE_LABELS[r.tipo] || r.tipo;
      lines.push(`${idx + 1}. [${lbl}] ${r.titulo}`);
      if (r.descripcion) lines.push(`   Detalle: ${r.descripcion}`);
      lines.push(`   Enlace directo: ${resolveUrl(r.url, data)}`);
      lines.push(`   Enlace embebible: ${embedUrl(clase.id, r.id, data)}`);
    });
    return lines.join("\n");
  }

  function buildApiCatalogObject(data) {
    const src = data || (window.AulaState && window.AulaState.data) || { site: {}, clases: [] };
    const base = getBaseUrl(src);
    const clasesRaw = src.clases || [];
    let totalRecursos = 0;

    const clases = clasesRaw.map((c) => {
      const recursos = (c.recursos || []).map((r) => {
        totalRecursos++;
        return {
          id: r.id,
          tipo: r.tipo,
          titulo: r.titulo,
          descripcion: r.descripcion || "",
          relativeUrl: r.url || "",
          directUrl: resolveUrl(r.url, src),
          embedUrl: embedUrl(c.id, r.id, src),
          iframeHtml: iframeHtml(c.id, r.id, src, guessResourceHeight(r)),
        };
      });
      return {
        id: c.id,
        titulo: c.titulo,
        grado: c.grado || "General",
        unidad: c.unidad || "",
        fecha: c.fecha || "",
        duracion: c.duracion || "",
        color: c.color || "#1967d2",
        descripcion: c.descripcion || "",
        objetivos: c.objetivos || [],
        portadaUrl: c.portada ? resolveUrl(c.portada, src) : "",
        pageUrl: classPageUrl(c.id, src),
        interactiveUrl: interactiveClassUrl(c.id, src),
        embedUrl: embedUrl(c.id, "", src),
        iframeHtml: iframeHtml(c.id, "", src, 620),
        recursos,
      };
    });

    return {
      schemaVersion: "1.0",
      generatedAt: new Date().toISOString(),
      baseUrl: base,
      endpoints: {
        home: base,
        catalogHtml: `${base}catalogo.html`,
        llmsTxt: `${base}llms.txt`,
        apiJson: `${base}api/catalogo.json`,
        embedPlayer: `${base}embed.html`,
        sitemapXml: `${base}sitemap.xml`,
      },
      site: {
        title: src.site?.title || "Aula de Química — Profe Luis Javier",
        subtitle: src.site?.subtitle || "",
        repoOwner: src.site?.repoOwner || DEFAULT_OWNER,
        repoName: src.site?.repoName || DEFAULT_REPO,
        branch: src.site?.branch || "main",
      },
      totalClases: clases.length,
      totalRecursos,
      clases,
    };
  }

  function buildApiCatalogJson(data) {
    return JSON.stringify(buildApiCatalogObject(data), null, 2) + "\n";
  }

  function buildLlmsTxt(data) {
    const src = data || (window.AulaState && window.AulaState.data) || { site: {}, clases: [] };
    const base = getBaseUrl(src);
    const title = src.site?.title || "Aula de Química — Profe Luis Javier";
    const subtitle = src.site?.subtitle || "Clases de Química con videos, PDFs, presentaciones y láminas.";
    const lines = [];
    lines.push(`# ${title}`);
    lines.push("");
    lines.push(`> ${subtitle}`);
    lines.push("");
    lines.push("Índice público y legible por IA (Quanta IA / Quanti) con enlaces HTTPS directos a todos los videos, guías PDF, presentaciones PPTX y láminas educativas.");
    lines.push("");
    lines.push("## Endpoints principales");
    lines.push(`- Sitio interactivo: ${base}`);
    lines.push(`- Catálogo HTML estático (sin JS): ${base}catalogo.html`);
    lines.push(`- API JSON con URLs absolutas: ${base}api/catalogo.json`);
    lines.push(`- Reproductor embebible (iframe): ${base}embed.html`);
    lines.push(`- Mapa del sitio XML: ${base}sitemap.xml`);
    lines.push("");
    lines.push("## Clases disponibles");
    lines.push("");

    (src.clases || []).forEach((c) => {
      lines.push(`### ${c.titulo}`);
      lines.push(`- Grado / Categoría: ${c.grado || "General"}`);
      if (c.unidad) lines.push(`- Unidad: ${c.unidad}`);
      if (c.duracion) lines.push(`- Duración: ${c.duracion}`);
      if (c.fecha) lines.push(`- Fecha: ${c.fecha}`);
      lines.push(`- Descripción: ${c.descripcion || ""}`);
      if ((c.objetivos || []).length) {
        lines.push("- Objetivos de aprendizaje:");
        c.objetivos.forEach((o) => lines.push(`  - ${o}`));
      }
      lines.push(`- Página estática: ${classPageUrl(c.id, src)}`);
      lines.push(`- Reproductor embebible (clase completa): ${embedUrl(c.id, "", src)}`);
      lines.push("- Recursos:");
      (c.recursos || []).forEach((r) => {
        const lbl = TYPE_LABELS[r.tipo] || r.tipo;
        lines.push(`  - [${lbl}] ${r.titulo}: ${resolveUrl(r.url, src)}`);
        if (r.descripcion) lines.push(`    - ${r.descripcion}`);
        lines.push(`    - Embed iframe URL: ${embedUrl(c.id, r.id, src)}`);
      });
      lines.push("");
    });

    return lines.join("\n").trimEnd() + "\n";
  }

  function buildSitemapXml(data) {
    const src = data || (window.AulaState && window.AulaState.data) || { site: {}, clases: [] };
    const base = getBaseUrl(src);
    const today = new Date().toISOString().slice(0, 10);
    const urls = [
      { loc: base, priority: "1.0", lastmod: today },
      { loc: `${base}catalogo.html`, priority: "0.9", lastmod: today },
      { loc: `${base}llms.txt`, priority: "0.8", lastmod: today },
      { loc: `${base}api/catalogo.json`, priority: "0.8", lastmod: today },
      { loc: `${base}embed.html`, priority: "0.7", lastmod: today },
    ];
    (src.clases || []).forEach((c) => {
      urls.push({
        loc: classPageUrl(c.id, src),
        priority: "0.9",
        lastmod: c.fecha || today,
      });
    });

    const entries = urls.map((u) => (
      `  <url>\n` +
      `    <loc>${escXml(u.loc)}</loc>\n` +
      `    <lastmod>${escXml(u.lastmod)}</lastmod>\n` +
      `    <priority>${escXml(u.priority)}</priority>\n` +
      `  </url>`
    )).join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
  }

  function buildCatalogHtml(data) {
    const src = data || (window.AulaState && window.AulaState.data) || { site: {}, clases: [] };
    const base = getBaseUrl(src);
    const title = src.site?.title || "Aula de Química — Profe Luis Javier";
    const subtitle = src.site?.subtitle || "";
    const clases = src.clases || [];
    const ogImg = clases[0]?.portada ? resolveUrl(clases[0].portada, src) : "";

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `Catálogo completo — ${title}`,
      description: subtitle,
      url: `${base}catalogo.html`,
      inLanguage: "es",
      hasPart: clases.map((c) => ({
        "@type": "LearningResource",
        name: c.titulo,
        description: c.descripcion || "",
        educationalLevel: c.grado || "General",
        url: classPageUrl(c.id, src),
        inLanguage: "es",
      })),
    };

    const cards = clases.map((c) => {
      const accent = cardColor(c.color);
      const objs = (c.objetivos || []).map((o) => `<li>${escHtml(o)}</li>`).join("");
      const rows = (c.recursos || []).map((r) => {
        const direct = resolveUrl(r.url, src);
        const emb = embedUrl(c.id, r.id, src);
        const lbl = TYPE_LABELS[r.tipo] || r.tipo;
        return `
          <tr>
            <td><span class="meta-badge grade">${escHtml(lbl)}</span></td>
            <td>
              <strong>${escHtml(r.titulo)}</strong>
              ${r.descripcion ? `<div class="muted">${escHtml(r.descripcion)}</div>` : ""}
            </td>
            <td class="static-links-cell">
              <a href="${escHtml(direct)}" target="_blank" rel="noopener">Enlace directo</a>
              <a href="${escHtml(emb)}" target="_blank" rel="noopener">Embed</a>
            </td>
          </tr>`;
      }).join("");

      return `
        <article class="static-card" style="border-top:5px solid ${escHtml(accent)}">
          <div class="static-card-head">
            <div>
              <div class="course-meta" style="margin-bottom:0.35rem">
                <span class="meta-badge grade">${escHtml(c.grado || "General")}</span>
                ${c.unidad ? `<span class="meta-badge">${escHtml(c.unidad)}</span>` : ""}
                ${c.duracion ? `<span class="meta-badge">${escHtml(c.duracion)}</span>` : ""}
              </div>
              <h2><a href="clases/${encodeURIComponent(c.id)}.html">${escHtml(c.titulo)}</a></h2>
            </div>
            <div class="static-actions">
              <a class="btn btn-primary btn-sm" href="clases/${encodeURIComponent(c.id)}.html">Ver clase</a>
              <a class="btn btn-outline btn-sm" href="embed.html?clase=${encodeURIComponent(c.id)}">Reproductor embed</a>
            </div>
          </div>
          <p class="static-desc">${escHtml(c.descripcion || "")}</p>
          ${objs ? `<div class="static-objs"><h3>Objetivos de aprendizaje</h3><ul>${objs}</ul></div>` : ""}
          <div class="static-table-wrap">
            <table class="static-res-table">
              <thead><tr><th>Tipo</th><th>Material</th><th>Acceso directo HTTPS</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </article>`;
    }).join("\n");

    return `<!DOCTYPE html>
<html lang="es" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Catálogo Estático — ${escHtml(title)}</title>
  <meta name="description" content="Índice HTML estático legible sin JavaScript para Quanta IA y buscadores: clases, videos MP4, PDFs, presentaciones y láminas.">
  <link rel="canonical" href="${escHtml(base)}catalogo.html">
  <link rel="alternate" type="application/json" href="api/catalogo.json" title="API JSON para Quanta IA">
  <link rel="alternate" type="text/plain" href="llms.txt" title="Índice Markdown para IA">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Catálogo completo — ${escHtml(title)}">
  <meta property="og:description" content="${escHtml(subtitle)}">
  <meta property="og:url" content="${escHtml(base)}catalogo.html">
  ${ogImg ? `<meta property="og:image" content="${escHtml(ogImg)}">` : ""}
  <link rel="stylesheet" href="css/styles.css">
  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  <\/script>
</head>
<body class="static-page">
  <header class="static-topbar">
    <div class="static-wrap static-topbar-inner">
      <a href="index.html" class="brand">
        <span class="brand-mark">LJ</span>
        <span class="brand-name">${escHtml(title)}</span>
      </a>
      <div class="static-actions">
        <a class="btn btn-outline btn-sm" href="llms.txt">llms.txt</a>
        <a class="btn btn-outline btn-sm" href="api/catalogo.json">API JSON</a>
        <a class="btn btn-primary btn-sm" href="index.html">Aula interactiva</a>
      </div>
    </div>
  </header>

  <main class="static-wrap static-main">
    <section class="welcome-bar">
      <div>
        <h1>Catálogo Completo de Clases y Materiales</h1>
        <p>Versión HTML estática sin JavaScript diseñada para que <strong>Quanta IA</strong>, <strong>Quanti</strong> y cualquier lector web accedan directamente a cada clase, video, PDF, PPTX y lámina.</p>
      </div>
      <div class="stats-strip">
        <span class="stat-pill"><strong>${clases.length}</strong> clases</span>
        <span class="stat-pill"><strong>${clases.reduce((n, c) => n + (c.recursos || []).length, 0)}</strong> materiales</span>
      </div>
    </section>

    <section class="notice-box">
      <strong>Enlaces maestros para Quanta IA:</strong>
      Texto para IA (<code>llms.txt</code>): <a href="${escHtml(base)}llms.txt">${escHtml(base)}llms.txt</a> •
      JSON estructurado: <a href="${escHtml(base)}api/catalogo.json">${escHtml(base)}api/catalogo.json</a> •
      Reproductor embebible: <a href="${escHtml(base)}embed.html">${escHtml(base)}embed.html</a>
    </section>

    <div class="static-stack">
      ${cards}
    </div>

    <footer class="footer" style="margin-top:2rem">
      <span><strong>${escHtml(title)}</strong> • Índice estático para Quanta IA</span>
      <a href="index.html">Volver al aula principal</a>
    </footer>
  </main>
</body>
</html>
`;
  }

  function buildClassHtml(data, clase) {
    const src = data || (window.AulaState && window.AulaState.data) || { site: {}, clases: [] };
    const base = getBaseUrl(src);
    const title = src.site?.title || "Aula de Química — Profe Luis Javier";
    const accent = cardColor(clase.color);
    const pageUrl = classPageUrl(clase.id, src);
    const ogImg = clase.portada ? resolveUrl(clase.portada, src) : "";
    const recursos = clase.recursos || [];

    const hasPart = recursos.map((r) => {
      const direct = resolveUrl(r.url, src);
      if (r.tipo === "video") {
        return {
          "@type": "VideoObject",
          name: r.titulo,
          description: r.descripcion || clase.descripcion || "",
          contentUrl: direct,
          embedUrl: embedUrl(clase.id, r.id, src),
          thumbnailUrl: ogImg || undefined,
          uploadDate: clase.fecha || undefined,
          inLanguage: "es",
        };
      }
      return {
        "@type": "DigitalDocument",
        name: r.titulo,
        description: r.descripcion || "",
        url: direct,
        inLanguage: "es",
      };
    });

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "LearningResource",
      name: clase.titulo,
      description: clase.descripcion || "",
      educationalLevel: clase.grado || "General",
      learningResourceType: "Clase multimedia",
      url: pageUrl,
      inLanguage: "es",
      isPartOf: { "@type": "WebSite", name: title, url: base },
      hasPart,
    };

    const objs = (clase.objetivos || []).map((o) => `<li>${escHtml(o)}</li>`).join("");

    const mediaBlocks = recursos.map((r) => {
      const direct = resolveUrl(r.url, src);
      const emb = embedUrl(clase.id, r.id, src);
      const rel = !/^https?:\/\//i.test(r.url || "") ? `../${String(r.url || "").replace(/^\.?\//, "")}` : r.url;
      const lbl = TYPE_LABELS[r.tipo] || r.tipo;
      let preview = "";
      if (r.tipo === "video" && /\.(mp4|webm|ogg)(\?.*)?$/i.test(r.url || "")) {
        preview = `<div class="static-media"><video controls playsinline preload="metadata" src="${escHtml(rel)}">Video disponible en ${escHtml(direct)}</video></div>`;
      } else if (r.tipo === "imagen") {
        preview = `<div class="static-media static-media-img"><a href="${escHtml(rel)}" target="_blank" rel="noopener"><img src="${escHtml(rel)}" alt="${escHtml(r.titulo)}" loading="lazy"></a></div>`;
      } else if (r.tipo === "pdf") {
        preview = `<div class="static-media static-media-pdf"><iframe src="${escHtml(rel)}" title="${escHtml(r.titulo)}" loading="lazy"></iframe></div>`;
      }
      return `
        <article class="static-card">
          <div class="static-card-head">
            <div>
              <span class="meta-badge grade">${escHtml(lbl)}</span>
              <h3 style="margin-top:0.3rem">${escHtml(r.titulo)}</h3>
              ${r.descripcion ? `<p class="muted" style="margin-top:0.2rem">${escHtml(r.descripcion)}</p>` : ""}
            </div>
            <div class="static-actions">
              <a class="btn btn-primary btn-sm" href="${escHtml(direct)}" target="_blank" rel="noopener">Abrir / Descargar</a>
              <a class="btn btn-outline btn-sm" href="${escHtml(emb)}" target="_blank" rel="noopener">Vista embed</a>
            </div>
          </div>
          ${preview}
          <div class="static-url-line">
            <span>URL directa HTTPS:</span>
            <code>${escHtml(direct)}</code>
          </div>
        </article>`;
    }).join("\n");

    const linkRows = recursos.map((r) => {
      const direct = resolveUrl(r.url, src);
      const emb = embedUrl(clase.id, r.id, src);
      return `
        <tr>
          <td>${escHtml(TYPE_LABELS[r.tipo] || r.tipo)}</td>
          <td>${escHtml(r.titulo)}</td>
          <td><a href="${escHtml(direct)}" target="_blank" rel="noopener">${escHtml(direct)}</a></td>
          <td><a href="${escHtml(emb)}" target="_blank" rel="noopener">Embed</a></td>
        </tr>`;
    }).join("");

    return `<!DOCTYPE html>
<html lang="es" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(clase.titulo)} — ${escHtml(title)}</title>
  <meta name="description" content="${escHtml(clase.descripcion || "")}">
  <link rel="canonical" href="${escHtml(pageUrl)}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escHtml(clase.titulo)}">
  <meta property="og:description" content="${escHtml(clase.descripcion || "")}">
  <meta property="og:url" content="${escHtml(pageUrl)}">
  ${ogImg ? `<meta property="og:image" content="${escHtml(ogImg)}">` : ""}
  <link rel="stylesheet" href="../css/styles.css">
  <script type="application/ld+json">
${safeJsonLd(jsonLd)}
  <\/script>
</head>
<body class="static-page">
  <header class="static-topbar">
    <div class="static-wrap static-topbar-inner">
      <a href="../index.html" class="brand">
        <span class="brand-mark">LJ</span>
        <span class="brand-name">${escHtml(title)}</span>
      </a>
      <div class="static-actions">
        <a class="btn btn-outline btn-sm" href="../catalogo.html">← Catálogo</a>
        <a class="btn btn-outline btn-sm" href="../embed.html?clase=${encodeURIComponent(clase.id)}">Reproductor embed</a>
        <a class="btn btn-primary btn-sm" href="../index.html#clase=${encodeURIComponent(clase.id)}">Abrir en Aula interactiva</a>
      </div>
    </div>
  </header>

  <main class="static-wrap static-main">
    <section class="static-hero" style="background:${escHtml(accent)}">
      <div class="course-meta" style="margin-bottom:0.5rem">
        <span class="pill-light">${escHtml(clase.grado || "General")}</span>
        ${clase.unidad ? `<span class="pill-light">${escHtml(clase.unidad)}</span>` : ""}
        ${clase.duracion ? `<span class="pill-light">${escHtml(clase.duracion)}</span>` : ""}
      </div>
      <h1>${escHtml(clase.titulo)}</h1>
      <p>${escHtml(clase.descripcion || "")}</p>
    </section>

    ${objs ? `
    <section class="static-card">
      <h2>Objetivos de aprendizaje</h2>
      <ul class="obj-list" style="margin-top:0.5rem">${objs}</ul>
    </section>` : ""}

    <section class="static-stack">
      <h2>Materiales de la clase</h2>
      ${mediaBlocks}
    </section>

    <section class="static-card" style="margin-top:1.25rem">
      <h2>Enlaces directos HTTPS para Quanta IA</h2>
      <p class="muted" style="margin:0.3rem 0 0.8rem">Copia cualquiera de estas direcciones directas o el reproductor embebible para usarlas dentro de Quanta IA o con su asistente Quanti.</p>
      <div class="static-table-wrap">
        <table class="static-res-table">
          <thead><tr><th>Tipo</th><th>Recurso</th><th>URL directa HTTPS</th><th>Iframe</th></tr></thead>
          <tbody>${linkRows}</tbody>
        </table>
      </div>
    </section>

    <footer class="footer" style="margin-top:2rem">
      <span><strong>${escHtml(title)}</strong> • Página estática de clase</span>
      <a href="../llms.txt">Índice llms.txt para IA</a>
    </footer>
  </main>
</body>
</html>
`;
  }

  // ── Controlador del Modal "Usar en Quanta IA" ──────────────────────────────
  let _initialized = false;

  async function copyText(text, label = "Enlace") {
    try {
      await navigator.clipboard.writeText(text);
      if (typeof window.showToast === "function") window.showToast(`${label} copiado al portapapeles`);
    } catch {
      window.prompt(`Copia este ${label.toLowerCase()}:`, text);
    }
  }

  function switchQuantaTab(tabId) {
    document.querySelectorAll("#quantaModal [data-qtab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.qtab === tabId);
    });
    document.querySelectorAll("#quantaModal .qtab-panel").forEach((p) => {
      p.classList.toggle("hidden", p.id !== tabId);
    });
  }

  function getSelectedClass() {
    const sel = document.getElementById("qClassSelect");
    const clases = window.AulaState?.data?.clases || [];
    if (!clases.length) return null;
    const id = sel ? sel.value : "";
    return clases.find((c) => c.id === id) || clases[0];
  }

  function populateResourceOptions(clase, preferResId) {
    const rSel = document.getElementById("qResSelect");
    if (!rSel) return;
    const recursos = clase?.recursos || [];
    if (!recursos.length) {
      rSel.innerHTML = `<option value="">(Esta clase aún no tiene materiales)</option>`;
      return;
    }
    rSel.innerHTML = recursos.map((r) => (
      `<option value="${escHtml(r.id)}">[${escHtml(TYPE_LABELS[r.tipo] || r.tipo)}] ${escHtml(r.titulo)}</option>`
    )).join("");
    if (preferResId && recursos.some((r) => r.id === preferResId)) {
      rSel.value = preferResId;
    }
  }

  function refreshModalOutputs() {
    const data = window.AulaState?.data;
    if (!data) return;
    const base = getBaseUrl(data);
    const clase = getSelectedClass();
    const rSel = document.getElementById("qResSelect");
    const res = clase ? (clase.recursos || []).find((r) => r.id === (rSel ? rSel.value : "")) || (clase.recursos || [])[0] : null;

    // Tab 1: Video / Material individual
    const directUrl = res ? resolveUrl(res.url, data) : "";
    const resEmbedUrl = clase && res ? embedUrl(clase.id, res.id, data) : "";
    const resIframe = clase && res ? iframeHtml(clase.id, res.id, data, guessResourceHeight(res)) : "";
    setVal("qResDirectUrl", directUrl);
    setHref("qResDirectOpen", directUrl);
    setVal("qResEmbedUrl", resEmbedUrl);
    setHref("qResEmbedOpen", resEmbedUrl);
    setVal("qResIframe", resIframe);

    // Tab 2: Clase completa
    const clsStaticUrl = clase ? classPageUrl(clase.id, data) : "";
    const clsEmbedUrl = clase ? embedUrl(clase.id, "", data) : "";
    const clsIframe = clase ? iframeHtml(clase.id, "", data, 620) : "";
    const clsPkg = clase ? buildClassPackageText(clase, data) : "";
    setVal("qClassPageUrl", clsStaticUrl);
    setHref("qClassPageOpen", clsStaticUrl);
    setVal("qClassEmbedUrl", clsEmbedUrl);
    setVal("qClassIframe", clsIframe);
    setVal("qClassPackage", clsPkg);

    // Tab 3: Catálogo maestro para IA
    const llms = `${base}llms.txt`;
    const cat = `${base}catalogo.html`;
    const api = `${base}api/catalogo.json`;
    setVal("qCatLlmsUrl", llms);
    setHref("qCatLlmsOpen", llms);
    setVal("qCatHtmlUrl", cat);
    setHref("qCatHtmlOpen", cat);
    setVal("qCatApiUrl", api);
    setHref("qCatApiOpen", api);
  }

  function setVal(id, v) {
    const el = document.getElementById(id);
    if (el) el.value = v || "";
  }

  function setHref(id, v) {
    const el = document.getElementById(id);
    if (!el) return;
    if (v) {
      el.href = v;
      el.classList.remove("disabled");
    } else {
      el.href = "#";
      el.classList.add("disabled");
    }
  }

  function bindModalEvents() {
    if (_initialized) return;
    const modal = document.getElementById("quantaModal");
    if (!modal) return;
    _initialized = true;

    modal.querySelectorAll("[data-qtab]").forEach((btn) => {
      btn.addEventListener("click", () => switchQuantaTab(btn.dataset.qtab));
    });

    const cSel = document.getElementById("qClassSelect");
    const rSel = document.getElementById("qResSelect");
    if (cSel) {
      cSel.addEventListener("change", () => {
        populateResourceOptions(getSelectedClass(), "");
        refreshModalOutputs();
      });
    }
    if (rSel) {
      rSel.addEventListener("change", refreshModalOutputs);
    }

    modal.querySelectorAll("[data-copy-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.dataset.copyTarget);
        if (!target || !target.value) return;
        copyText(target.value, btn.dataset.copyLabel || "Contenido");
      });
    });
  }

  function openQuantaModal(opts = {}) {
    bindModalEvents();
    const modal = document.getElementById("quantaModal");
    if (!modal) return;

    const clases = window.AulaState?.data?.clases || [];
    const cSel = document.getElementById("qClassSelect");
    if (cSel) {
      cSel.innerHTML = clases.map((c) => `<option value="${escHtml(c.id)}">${escHtml(c.titulo)} (${escHtml(c.grado || "General")})</option>`).join("");
      const preferClass = opts.classId || window.AulaState?.currentClass?.id || (clases[0] && clases[0].id);
      if (preferClass && clases.some((c) => c.id === preferClass)) {
        cSel.value = preferClass;
      }
    }

    populateResourceOptions(getSelectedClass(), opts.resId || window.AulaState?.currentResource?.id || "");
    refreshModalOutputs();
    switchQuantaTab(opts.tab || "qtabResource");

    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  return {
    getBaseUrl,
    resolveUrl,
    classPageUrl,
    interactiveClassUrl,
    embedUrl,
    iframeHtml,
    buildClassPackageText,
    buildApiCatalogObject,
    buildApiCatalogJson,
    buildLlmsTxt,
    buildSitemapXml,
    buildCatalogHtml,
    buildClassHtml,
    openQuantaModal,
    copyText,
  };
})();
