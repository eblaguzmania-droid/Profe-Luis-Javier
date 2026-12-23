"""Genera automáticamente todos los archivos estáticos e índices para Quanta IA.

Crea / actualiza a partir de data/clases.json:
  - robots.txt
  - sitemap.xml
  - llms.txt
  - api/catalogo.json
  - catalogo.html
  - clases/<id>.html (y elimina clases/*.html obsoletos)
  - Bloque <noscript> dentro de index.html (entre marcadores QUANTA_NOSCRIPT_START / END)

Solo usa la biblioteca estándar de Python 3.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import re
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "data" / "clases.json"
API_DIR = ROOT / "api"
CLASSES_DIR = ROOT / "clases"
INDEX_PATH = ROOT / "index.html"

CLASSROOM_PALETTE = {
    "#00d4ff": "#1967d2",
    "#ffd60a": "#b06000",
    "#00e599": "#137333",
    "#ff6ec7": "#9c166b",
}

TYPE_LABELS = {
    "video": "Video",
    "pdf": "PDF",
    "documento": "Documento editable",
    "imagen": "Lámina / Imagen",
    "enlace": "Enlace externo",
}


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def card_color(hex_color: str | None) -> str:
    k = str(hex_color or "#1967d2").strip().lower()
    return CLASSROOM_PALETTE.get(k, hex_color or "#1967d2")


def get_base_url(data: dict) -> str:
    site = data.get("site") or {}
    base = site.get("baseUrl")
    if isinstance(base, str) and re.match(r"^https?://", base, re.I):
        return base if base.endswith("/") else f"{base}/"
    owner = site.get("repoOwner") or "eblaguzmania-droid"
    repo = site.get("repoName") or "Profe-Luis-Javier"
    return f"https://{owner}.github.io/{repo}/"


def resolve_url(url: str | None, base_url: str) -> str:
    if not url:
        return ""
    u = str(url).strip()
    if re.match(r"^https?://", u, re.I):
        return u
    clean = re.sub(r"^\.?/", "", u)
    return base_url + quote(clean, safe="/-_.~")


def class_page_url(class_id: str, base_url: str) -> str:
    return f"{base_url}clases/{quote(class_id, safe='')}.html"


def interactive_class_url(class_id: str, base_url: str) -> str:
    return f"{base_url}index.html#clase={quote(class_id, safe='')}"


def embed_url(class_id: str, res_id: str, base_url: str) -> str:
    base = f"{base_url}embed.html?clase={quote(class_id, safe='')}"
    return f"{base}&recurso={quote(res_id, safe='')}" if res_id else base


def guess_height(res: dict | None) -> int:
    if not res:
        return 620
    t = res.get("tipo")
    if t == "pdf":
        return 620
    if t in ("video", "imagen"):
        return 520
    return 480


def iframe_html(class_id: str, res_id: str, base_url: str, height: int) -> str:
    src = embed_url(class_id, res_id, base_url)
    return (
        f'<iframe src="{esc(src)}" width="100%" height="{height}" '
        'style="border:0;border-radius:10px;overflow:hidden;" '
        'allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>'
    )


def safe_json_ld(obj: dict) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=2).replace("</", "<\\/")


def build_robots_txt(base_url: str) -> str:
    return f"User-agent: *\nAllow: /\n\nSitemap: {base_url}sitemap.xml\n"


def build_sitemap_xml(data: dict, base_url: str) -> str:
    today = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    entries = [
        (base_url, today, "1.0"),
        (f"{base_url}catalogo.html", today, "0.9"),
        (f"{base_url}llms.txt", today, "0.8"),
        (f"{base_url}api/catalogo.json", today, "0.8"),
        (f"{base_url}embed.html", today, "0.7"),
    ]
    for c in data.get("clases") or []:
        entries.append((class_page_url(c["id"], base_url), c.get("fecha") or today, "0.9"))

    body = "\n".join(
        "  <url>\n"
        f"    <loc>{esc(loc)}</loc>\n"
        f"    <lastmod>{esc(lastmod)}</lastmod>\n"
        f"    <priority>{esc(prio)}</priority>\n"
        "  </url>"
        for loc, lastmod, prio in entries
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{body}\n"
        "</urlset>\n"
    )


def build_api_catalog(data: dict, base_url: str) -> dict:
    site = data.get("site") or {}
    clases_out = []
    total_recursos = 0
    for c in data.get("clases") or []:
        cid = c["id"]
        recs_out = []
        for r in c.get("recursos") or []:
            total_recursos += 1
            recs_out.append({
                "id": r["id"],
                "tipo": r["tipo"],
                "titulo": r["titulo"],
                "descripcion": r.get("descripcion") or "",
                "relativeUrl": r.get("url") or "",
                "directUrl": resolve_url(r.get("url"), base_url),
                "embedUrl": embed_url(cid, r["id"], base_url),
                "iframeHtml": iframe_html(cid, r["id"], base_url, guess_height(r)),
            })
        clases_out.append({
            "id": cid,
            "titulo": c["titulo"],
            "grado": c.get("grado") or "General",
            "unidad": c.get("unidad") or "",
            "fecha": c.get("fecha") or "",
            "duracion": c.get("duracion") or "",
            "color": c.get("color") or "#1967d2",
            "descripcion": c.get("descripcion") or "",
            "objetivos": c.get("objetivos") or [],
            "portadaUrl": resolve_url(c.get("portada"), base_url) if c.get("portada") else "",
            "pageUrl": class_page_url(cid, base_url),
            "interactiveUrl": interactive_class_url(cid, base_url),
            "embedUrl": embed_url(cid, "", base_url),
            "iframeHtml": iframe_html(cid, "", base_url, 620),
            "recursos": recs_out,
        })

    return {
        "schemaVersion": "1.0",
        "generatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "baseUrl": base_url,
        "endpoints": {
            "home": base_url,
            "catalogHtml": f"{base_url}catalogo.html",
            "llmsTxt": f"{base_url}llms.txt",
            "apiJson": f"{base_url}api/catalogo.json",
            "embedPlayer": f"{base_url}embed.html",
            "sitemapXml": f"{base_url}sitemap.xml",
        },
        "site": {
            "title": site.get("title") or "Aula de Química — Profe Luis Javier",
            "subtitle": site.get("subtitle") or "",
            "repoOwner": site.get("repoOwner") or "eblaguzmania-droid",
            "repoName": site.get("repoName") or "Profe-Luis-Javier",
            "branch": site.get("branch") or "main",
        },
        "totalClases": len(clases_out),
        "totalRecursos": total_recursos,
        "clases": clases_out,
    }


def build_llms_txt(data: dict, base_url: str) -> str:
    site = data.get("site") or {}
    title = site.get("title") or "Aula de Química — Profe Luis Javier"
    subtitle = site.get("subtitle") or "Clases de Química con videos, PDFs, presentaciones y láminas."
    lines = [
        f"# {title}",
        "",
        f"> {subtitle}",
        "",
        "Índice público y legible por IA (Quanta IA / Quanti) con enlaces HTTPS directos a todos los videos, guías PDF, presentaciones PPTX y láminas educativas.",
        "",
        "## Endpoints principales",
        f"- Sitio interactivo: {base_url}",
        f"- Catálogo HTML estático (sin JS): {base_url}catalogo.html",
        f"- API JSON con URLs absolutas: {base_url}api/catalogo.json",
        f"- Reproductor embebible (iframe): {base_url}embed.html",
        f"- Mapa del sitio XML: {base_url}sitemap.xml",
        "",
        "## Clases disponibles",
        "",
    ]
    for c in data.get("clases") or []:
        cid = c["id"]
        lines.append(f"### {c['titulo']}")
        lines.append(f"- Grado / Categoría: {c.get('grado') or 'General'}")
        if c.get("unidad"):
            lines.append(f"- Unidad: {c['unidad']}")
        if c.get("duracion"):
            lines.append(f"- Duración: {c['duracion']}")
        if c.get("fecha"):
            lines.append(f"- Fecha: {c['fecha']}")
        lines.append(f"- Descripción: {c.get('descripcion') or ''}")
        if c.get("objetivos"):
            lines.append("- Objetivos de aprendizaje:")
            for o in c["objetivos"]:
                lines.append(f"  - {o}")
        lines.append(f"- Página estática: {class_page_url(cid, base_url)}")
        lines.append(f"- Reproductor embebible (clase completa): {embed_url(cid, '', base_url)}")
        lines.append("- Recursos:")
        for r in c.get("recursos") or []:
            lbl = TYPE_LABELS.get(r["tipo"], r["tipo"])
            lines.append(f"  - [{lbl}] {r['titulo']}: {resolve_url(r.get('url'), base_url)}")
            if r.get("descripcion"):
                lines.append(f"    - {r['descripcion']}")
            lines.append(f"    - Embed iframe URL: {embed_url(cid, r['id'], base_url)}")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def build_catalog_html(data: dict, base_url: str) -> str:
    site = data.get("site") or {}
    title = site.get("title") or "Aula de Química — Profe Luis Javier"
    subtitle = site.get("subtitle") or ""
    clases = data.get("clases") or []
    og_img = resolve_url(clases[0]["portada"], base_url) if clases and clases[0].get("portada") else ""
    total_res = sum(len(c.get("recursos") or []) for c in clases)

    json_ld = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": f"Catálogo completo — {title}",
        "description": subtitle,
        "url": f"{base_url}catalogo.html",
        "inLanguage": "es",
        "hasPart": [
            {
                "@type": "LearningResource",
                "name": c["titulo"],
                "description": c.get("descripcion") or "",
                "educationalLevel": c.get("grado") or "General",
                "url": class_page_url(c["id"], base_url),
                "inLanguage": "es",
            }
            for c in clases
        ],
    }

    cards_html = []
    for c in clases:
        cid = c["id"]
        accent = card_color(c.get("color"))
        objs = "".join(f"<li>{esc(o)}</li>" for o in (c.get("objetivos") or []))
        rows = []
        for r in c.get("recursos") or []:
            direct = resolve_url(r.get("url"), base_url)
            emb = embed_url(cid, r["id"], base_url)
            lbl = TYPE_LABELS.get(r["tipo"], r["tipo"])
            desc = f'<div class="muted">{esc(r.get("descripcion"))}</div>' if r.get("descripcion") else ""
            rows.append(
                f"          <tr>\n"
                f'            <td><span class="meta-badge grade">{esc(lbl)}</span></td>\n'
                f"            <td><strong>{esc(r['titulo'])}</strong>{desc}</td>\n"
                f'            <td class="static-links-cell">\n'
                f'              <a href="{esc(direct)}" target="_blank" rel="noopener">Enlace directo</a>\n'
                f'              <a href="{esc(emb)}" target="_blank" rel="noopener">Embed</a>\n'
                f"            </td>\n"
                f"          </tr>"
            )
        unidad_badge = f'<span class="meta-badge">{esc(c["unidad"])}</span>' if c.get("unidad") else ""
        dur_badge = f'<span class="meta-badge">{esc(c["duracion"])}</span>' if c.get("duracion") else ""
        objs_block = f'<div class="static-objs"><h3>Objetivos de aprendizaje</h3><ul>{objs}</ul></div>' if objs else ""

        cards_html.append(
            f'        <article class="static-card" style="border-top:5px solid {esc(accent)}">\n'
            f'          <div class="static-card-head">\n'
            f"            <div>\n"
            f'              <div class="course-meta" style="margin-bottom:0.35rem">\n'
            f'                <span class="meta-badge grade">{esc(c.get("grado") or "General")}</span>\n'
            f"                {unidad_badge}\n"
            f"                {dur_badge}\n"
            f"              </div>\n"
            f'              <h2><a href="clases/{quote(cid, safe="")}.html">{esc(c["titulo"])}</a></h2>\n'
            f"            </div>\n"
            f'            <div class="static-actions">\n'
            f'              <a class="btn btn-primary btn-sm" href="clases/{quote(cid, safe="")}.html">Ver clase</a>\n'
            f'              <a class="btn btn-outline btn-sm" href="embed.html?clase={quote(cid, safe="")}">Reproductor embed</a>\n'
            f"            </div>\n"
            f"          </div>\n"
            f'          <p class="static-desc">{esc(c.get("descripcion") or "")}</p>\n'
            f"          {objs_block}\n"
            f'          <div class="static-table-wrap">\n'
            f'            <table class="static-res-table">\n'
            f"              <thead><tr><th>Tipo</th><th>Material</th><th>Acceso directo HTTPS</th></tr></thead>\n"
            f"              <tbody>\n" + "\n".join(rows) + "\n              </tbody>\n"
            f"            </table>\n"
            f"          </div>\n"
            f"        </article>"
        )

    og_img_tag = f'  <meta property="og:image" content="{esc(og_img)}">\n' if og_img else ""

    return (
        '<!DOCTYPE html>\n<html lang="es" data-theme="light">\n<head>\n'
        '  <meta charset="UTF-8">\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        f"  <title>Catálogo Estático — {esc(title)}</title>\n"
        '  <meta name="description" content="Índice HTML estático legible sin JavaScript para Quanta IA y buscadores: clases, videos MP4, PDFs, presentaciones y láminas.">\n'
        f'  <link rel="canonical" href="{esc(base_url)}catalogo.html">\n'
        '  <link rel="alternate" type="application/json" href="api/catalogo.json" title="API JSON para Quanta IA">\n'
        '  <link rel="alternate" type="text/plain" href="llms.txt" title="Índice Markdown para IA">\n'
        '  <meta property="og:type" content="website">\n'
        f'  <meta property="og:title" content="Catálogo completo — {esc(title)}">\n'
        f'  <meta property="og:description" content="{esc(subtitle)}">\n'
        f'  <meta property="og:url" content="{esc(base_url)}catalogo.html">\n'
        f"{og_img_tag}"
        '  <link rel="stylesheet" href="css/styles.css">\n'
        f'  <script type="application/ld+json">\n{safe_json_ld(json_ld)}\n  </script>\n'
        '</head>\n<body class="static-page">\n'
        '  <header class="static-topbar">\n'
        '    <div class="static-wrap static-topbar-inner">\n'
        '      <a href="index.html" class="brand">\n'
        '        <span class="brand-mark">LJ</span>\n'
        f'        <span class="brand-name">{esc(title)}</span>\n'
        "      </a>\n"
        '      <div class="static-actions">\n'
        '        <a class="btn btn-outline btn-sm" href="llms.txt">llms.txt</a>\n'
        '        <a class="btn btn-outline btn-sm" href="api/catalogo.json">API JSON</a>\n'
        '        <a class="btn btn-primary btn-sm" href="index.html">Aula interactiva</a>\n'
        "      </div>\n"
        "    </div>\n"
        "  </header>\n\n"
        '  <main class="static-wrap static-main">\n'
        '    <section class="welcome-bar">\n'
        "      <div>\n"
        "        <h1>Catálogo Completo de Clases y Materiales</h1>\n"
        "        <p>Versión HTML estática sin JavaScript diseñada para que <strong>Quanta IA</strong>, <strong>Quanti</strong> y cualquier lector web accedan directamente a cada clase, video, PDF, PPTX y lámina.</p>\n"
        "      </div>\n"
        '      <div class="stats-strip">\n'
        f'        <span class="stat-pill"><strong>{len(clases)}</strong> clases</span>\n'
        f'        <span class="stat-pill"><strong>{total_res}</strong> materiales</span>\n'
        "      </div>\n"
        "    </section>\n\n"
        '    <section class="notice-box">\n'
        "      <strong>Enlaces maestros para Quanta IA:</strong>\n"
        f'      Texto para IA (<code>llms.txt</code>): <a href="{esc(base_url)}llms.txt">{esc(base_url)}llms.txt</a> •\n'
        f'      JSON estructurado: <a href="{esc(base_url)}api/catalogo.json">{esc(base_url)}api/catalogo.json</a> •\n'
        f'      Reproductor embebible: <a href="{esc(base_url)}embed.html">{esc(base_url)}embed.html</a>\n'
        "    </section>\n\n"
        '    <div class="static-stack">\n' + "\n".join(cards_html) + "\n    </div>\n\n"
        '    <footer class="footer" style="margin-top:2rem">\n'
        f'      <span><strong>{esc(title)}</strong> • Índice estático para Quanta IA</span>\n'
        '      <a href="index.html">Volver al aula principal</a>\n'
        "    </footer>\n"
        "  </main>\n</body>\n</html>\n"
    )


def build_class_html(data: dict, clase: dict, base_url: str) -> str:
    site = data.get("site") or {}
    title = site.get("title") or "Aula de Química — Profe Luis Javier"
    cid = clase["id"]
    accent = card_color(clase.get("color"))
    page_url = class_page_url(cid, base_url)
    og_img = resolve_url(clase["portada"], base_url) if clase.get("portada") else ""
    recursos = clase.get("recursos") or []

    has_part = []
    for r in recursos:
        direct = resolve_url(r.get("url"), base_url)
        if r["tipo"] == "video":
            item = {
                "@type": "VideoObject",
                "name": r["titulo"],
                "description": r.get("descripcion") or clase.get("descripcion") or "",
                "contentUrl": direct,
                "embedUrl": embed_url(cid, r["id"], base_url),
                "inLanguage": "es",
            }
            if og_img:
                item["thumbnailUrl"] = og_img
            if clase.get("fecha"):
                item["uploadDate"] = clase["fecha"]
            has_part.append(item)
        else:
            has_part.append({
                "@type": "DigitalDocument",
                "name": r["titulo"],
                "description": r.get("descripcion") or "",
                "url": direct,
                "inLanguage": "es",
            })

    json_ld = {
        "@context": "https://schema.org",
        "@type": "LearningResource",
        "name": clase["titulo"],
        "description": clase.get("descripcion") or "",
        "educationalLevel": clase.get("grado") or "General",
        "learningResourceType": "Clase multimedia",
        "url": page_url,
        "inLanguage": "es",
        "isPartOf": {"@type": "WebSite", "name": title, "url": base_url},
        "hasPart": has_part,
    }

    objs = "".join(f"<li>{esc(o)}</li>" for o in (clase.get("objetivos") or []))
    objs_section = (
        '    <section class="static-card">\n'
        "      <h2>Objetivos de aprendizaje</h2>\n"
        f'      <ul class="obj-list" style="margin-top:0.5rem">{objs}</ul>\n'
        "    </section>\n"
        if objs
        else ""
    )

    media_blocks = []
    link_rows = []
    for r in recursos:
        direct = resolve_url(r.get("url"), base_url)
        emb = embed_url(cid, r["id"], base_url)
        raw_url = str(r.get("url") or "").strip()
        clean_rel = re.sub(r"^\.?/", "", raw_url)
        rel = raw_url if re.match(r"^https?://", raw_url, re.I) else f"../{clean_rel}"
        lbl = TYPE_LABELS.get(r["tipo"], r["tipo"])
        desc_html = f'<p class="muted" style="margin-top:0.2rem">{esc(r.get("descripcion"))}</p>' if r.get("descripcion") else ""

        preview = ""
        if r["tipo"] == "video" and re.search(r"\.(mp4|webm|ogg)(\?.*)?$", raw_url, re.I):
            preview = f'<div class="static-media"><video controls playsinline preload="metadata" src="{esc(rel)}">Video disponible en {esc(direct)}</video></div>'
        elif r["tipo"] == "imagen":
            preview = f'<div class="static-media static-media-img"><a href="{esc(rel)}" target="_blank" rel="noopener"><img src="{esc(rel)}" alt="{esc(r["titulo"])}" loading="lazy"></a></div>'
        elif r["tipo"] == "pdf":
            preview = f'<div class="static-media static-media-pdf"><iframe src="{esc(rel)}" title="{esc(r["titulo"])}" loading="lazy"></iframe></div>'

        media_blocks.append(
            '        <article class="static-card">\n'
            '          <div class="static-card-head">\n'
            "            <div>\n"
            f'              <span class="meta-badge grade">{esc(lbl)}</span>\n'
            f'              <h3 style="margin-top:0.3rem">{esc(r["titulo"])}</h3>\n'
            f"              {desc_html}\n"
            "            </div>\n"
            '            <div class="static-actions">\n'
            f'              <a class="btn btn-primary btn-sm" href="{esc(direct)}" target="_blank" rel="noopener">Abrir / Descargar</a>\n'
            f'              <a class="btn btn-outline btn-sm" href="{esc(emb)}" target="_blank" rel="noopener">Vista embed</a>\n'
            "            </div>\n"
            "          </div>\n"
            f"          {preview}\n"
            '          <div class="static-url-line">\n'
            "            <span>URL directa HTTPS:</span>\n"
            f"            <code>{esc(direct)}</code>\n"
            "          </div>\n"
            "        </article>"
        )

        link_rows.append(
            f"          <tr>\n"
            f"            <td>{esc(lbl)}</td>\n"
            f"            <td>{esc(r['titulo'])}</td>\n"
            f'            <td><a href="{esc(direct)}" target="_blank" rel="noopener">{esc(direct)}</a></td>\n'
            f'            <td><a href="{esc(emb)}" target="_blank" rel="noopener">Embed</a></td>\n'
            f"          </tr>"
        )

    og_img_tag = f'  <meta property="og:image" content="{esc(og_img)}">\n' if og_img else ""
    unidad_pill = f'<span class="pill-light">{esc(clase["unidad"])}</span>' if clase.get("unidad") else ""
    dur_pill = f'<span class="pill-light">{esc(clase["duracion"])}</span>' if clase.get("duracion") else ""

    return (
        '<!DOCTYPE html>\n<html lang="es" data-theme="light">\n<head>\n'
        '  <meta charset="UTF-8">\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        f"  <title>{esc(clase['titulo'])} — {esc(title)}</title>\n"
        f'  <meta name="description" content="{esc(clase.get("descripcion") or "")}">\n'
        f'  <link rel="canonical" href="{esc(page_url)}">\n'
        '  <meta property="og:type" content="article">\n'
        f'  <meta property="og:title" content="{esc(clase["titulo"])}">\n'
        f'  <meta property="og:description" content="{esc(clase.get("descripcion") or "")}">\n'
        f'  <meta property="og:url" content="{esc(page_url)}">\n'
        f"{og_img_tag}"
        '  <link rel="stylesheet" href="../css/styles.css">\n'
        f'  <script type="application/ld+json">\n{safe_json_ld(json_ld)}\n  </script>\n'
        '</head>\n<body class="static-page">\n'
        '  <header class="static-topbar">\n'
        '    <div class="static-wrap static-topbar-inner">\n'
        '      <a href="../index.html" class="brand">\n'
        '        <span class="brand-mark">LJ</span>\n'
        f'        <span class="brand-name">{esc(title)}</span>\n'
        "      </a>\n"
        '      <div class="static-actions">\n'
        '        <a class="btn btn-outline btn-sm" href="../catalogo.html">← Catálogo</a>\n'
        f'        <a class="btn btn-outline btn-sm" href="../embed.html?clase={quote(cid, safe="")}">Reproductor embed</a>\n'
        f'        <a class="btn btn-primary btn-sm" href="../index.html#clase={quote(cid, safe="")}">Abrir en Aula interactiva</a>\n'
        "      </div>\n"
        "    </div>\n"
        "  </header>\n\n"
        '  <main class="static-wrap static-main">\n'
        f'    <section class="static-hero" style="background:{esc(accent)}">\n'
        '      <div class="course-meta" style="margin-bottom:0.5rem">\n'
        f'        <span class="pill-light">{esc(clase.get("grado") or "General")}</span>\n'
        f"        {unidad_pill}\n"
        f"        {dur_pill}\n"
        "      </div>\n"
        f"      <h1>{esc(clase['titulo'])}</h1>\n"
        f"      <p>{esc(clase.get('descripcion') or '')}</p>\n"
        "    </section>\n\n"
        f"{objs_section}\n"
        '    <section class="static-stack">\n'
        "      <h2>Materiales de la clase</h2>\n" + "\n".join(media_blocks) + "\n    </section>\n\n"
        '    <section class="static-card" style="margin-top:1.25rem">\n'
        "      <h2>Enlaces directos HTTPS para Quanta IA</h2>\n"
        '      <p class="muted" style="margin:0.3rem 0 0.8rem">Copia cualquiera de estas direcciones directas o el reproductor embebible para usarlas dentro de Quanta IA o con su asistente Quanti.</p>\n'
        '      <div class="static-table-wrap">\n'
        '        <table class="static-res-table">\n'
        "          <thead><tr><th>Tipo</th><th>Recurso</th><th>URL directa HTTPS</th><th>Iframe</th></tr></thead>\n"
        "          <tbody>\n" + "\n".join(link_rows) + "\n          </tbody>\n"
        "        </table>\n"
        "      </div>\n"
        "    </section>\n\n"
        '    <footer class="footer" style="margin-top:2rem">\n'
        f'      <span><strong>{esc(title)}</strong> • Página estática de clase</span>\n'
        '      <a href="../llms.txt">Índice llms.txt para IA</a>\n'
        "    </footer>\n"
        "  </main>\n</body>\n</html>\n"
    )


def build_noscript_inner(data: dict, base_url: str) -> str:
    items = []
    for c in data.get("clases") or []:
        cid = c["id"]
        recs = "".join(
            f'<li>[{esc(TYPE_LABELS.get(r["tipo"], r["tipo"]))}] '
            f'<a href="{esc(resolve_url(r.get("url"), base_url))}">{esc(r["titulo"])}</a> '
            f'(<a href="{esc(embed_url(cid, r["id"], base_url))}">embed</a>)</li>'
            for r in (c.get("recursos") or [])
        )
        items.append(
            f'<article style="margin-top:1rem">'
            f'<h3><a href="clases/{quote(cid, safe="")}.html">{esc(c["titulo"])}</a> '
            f'({esc(c.get("grado") or "General")})</h3>'
            f'<p>{esc(c.get("descripcion") or "")}</p>'
            f'<ul>{recs}</ul>'
            f"</article>"
        )
    return (
        "\n          <div class=\"noscript-index\">\n"
        "            <h2>Catálogo estático — Aula de Química (Profe Luis Javier)</h2>\n"
        '            <p>Tu lector no ejecuta JavaScript. Accede al '
        '<a href="catalogo.html">Catálogo HTML completo</a>, '
        '<a href="llms.txt">Índice llms.txt para IA</a> o '
        '<a href="api/catalogo.json">API JSON con enlaces HTTPS directos</a>.</p>\n'
        + "\n".join(f"            {it}" for it in items)
        + "\n          </div>\n          "
    )


def update_index_noscript(data: dict, base_url: str) -> bool:
    if not INDEX_PATH.exists():
        return False
    text = INDEX_PATH.read_text(encoding="utf-8")
    start = "<!-- QUANTA_NOSCRIPT_START -->"
    end = "<!-- QUANTA_NOSCRIPT_END -->"
    if start not in text or end not in text:
        return False
    pattern = re.compile(re.escape(start) + r".*?" + re.escape(end), re.DOTALL)
    replacement = f"{start}{build_noscript_inner(data, base_url)}{end}"
    new_text = pattern.sub(lambda _m: replacement, text, count=1)
    if new_text != text:
        INDEX_PATH.write_text(new_text, encoding="utf-8")
    return True


def main() -> None:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"No se encontró {DATA_PATH}")
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    base_url = get_base_url(data)

    API_DIR.mkdir(parents=True, exist_ok=True)
    CLASSES_DIR.mkdir(parents=True, exist_ok=True)

    (ROOT / "robots.txt").write_text(build_robots_txt(base_url), encoding="utf-8")
    (ROOT / "sitemap.xml").write_text(build_sitemap_xml(data, base_url), encoding="utf-8")
    (ROOT / "llms.txt").write_text(build_llms_txt(data, base_url), encoding="utf-8")
    (API_DIR / "catalogo.json").write_text(
        json.dumps(build_api_catalog(data, base_url), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (ROOT / "catalogo.html").write_text(build_catalog_html(data, base_url), encoding="utf-8")

    active_files = set()
    for c in data.get("clases") or []:
        fname = f"{c['id']}.html"
        active_files.add(fname)
        (CLASSES_DIR / fname).write_text(build_class_html(data, c, base_url), encoding="utf-8")

    # Eliminar páginas obsoletas de clases que ya no existan en data/clases.json
    for existing in CLASSES_DIR.glob("*.html"):
        if existing.name not in active_files:
            existing.unlink()

    noscript_ok = update_index_noscript(data, base_url)
    print(f"OK: Generados robots.txt, sitemap.xml, llms.txt, api/catalogo.json, catalogo.html y {len(active_files)} página(s) en clases/.")
    print(f"OK: Bloque <noscript> en index.html actualizado: {noscript_ok}")


if __name__ == "__main__":
    main()
