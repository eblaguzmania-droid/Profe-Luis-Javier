# Aula de Química — Profe Luis Javier

Plataforma web educativa publicada con **GitHub Pages** para organizar y compartir clases de Química con videos, presentaciones, guías PDF, láminas interactivas y enlaces externos.

**Sitio en vivo:** https://eblaguzmania-droid.github.io/Profe-Luis-Javier/

## Estructura del repositorio
- `index.html`, `css/styles.css`, `js/app.js` — Catálogo interactivo, buscador, filtros por grado/tipo, reproductor de video HTML5/YouTube/Vimeo/Drive, visor PDF y lightbox de láminas.
- `js/admin.js` — **Panel Docente** integrado para crear/editar/eliminar clases y subir archivos directamente desde el navegador usando la API de GitHub (requiere un *Fine-Grained Personal Access Token* guardado solo en `localStorage`).
- `data/clases.json` — Base de datos JSON de las clases y sus recursos.
- `media/` — Archivos multimedia organizados en `videos/`, `docs/`, `images/` y `covers/`.
- `scripts/publicar.ps1` — Script rápido en PowerShell para subir cambios desde tu PC con `git`.

## Cómo subir cambios desde tu PC
```powershell
.\scripts\publicar.ps1 -Mensaje "Nueva clase de Hidrocarburos"
```

## Cómo subir archivos desde el navegador (Panel Docente)
1. Abre la página web y pulsa **Panel Docente**.
2. Pega un *Fine-Grained Personal Access Token* de GitHub con permiso `Contents: Read and write` sobre `eblaguzmania-droid/Profe-Luis-Javier` (se guarda únicamente en tu navegador).
3. Crea o selecciona una clase y arrastra tus archivos (`.mp4`, `.pdf`, `.pptx`, `.docx`, `.png`, `.jpg`, recomendado ≤ 25 MB) o pega un enlace de YouTube/Vimeo/Google Drive.
4. Al guardar, el sitio actualiza automáticamente `media/` y `data/clases.json` en GitHub y Pages publica los cambios en 1–2 minutos.
