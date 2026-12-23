# Aula de Química — Profe Luis Javier

Plataforma web educativa clara estilo **Google Classroom**, publicada con **GitHub Pages**, para organizar clases de Química con videos, presentaciones, guías PDF, láminas y enlaces externos, e incluye una **cuenta de Administrador cifrada** para gestionar y subir contenido desde cualquier dispositivo.

**Sitio en vivo:** https://eblaguzmania-droid.github.io/Profe-Luis-Javier/

## Características principales
- **Diseño claro estilo Google Classroom** (fondos blancos/grises limpios, barra superior con buscador, menú lateral colapsable de cursos y tarjetas con banner colorido + opción de modo oscuro).
- **Cuenta Admin multidispositivo segura (Web Crypto):** tu token de GitHub se cifra en el navegador con **PBKDF2-SHA256 (250,000 iteraciones) + AES-256-GCM** y se almacena cifrado en `data/admin_vault.json`. Nunca se expone en texto plano.
- **Visores integrados:** videos MP4 HTML5, **YouTube**, **Vimeo**, **Google Drive**, visor PDF, descarga de PPTX/DOCX y *lightbox* con acceso rápido a la **Tabla IUPAC**.

## Cómo activar tu cuenta Admin una sola vez
1. Abre la página y pulsa **Iniciar sesión**.
2. Ve a la pestaña **Activar / cambiar cuenta**.
3. Define tu **usuario** y **contraseña** (mínimo 8 caracteres) y pega un *Fine-Grained Personal Access Token* de GitHub con permiso `Contents: Read and write` sobre `Profe-Luis-Javier`.
4. Pulsa **Guardar cuenta cifrada**. Desde ese momento podrás entrar con **Usuario + Contraseña** desde cualquier celular, tablet o computadora para crear clases y subir videos/documentos.

## Cómo publicar cambios desde tu PC con Git
```powershell
.\scripts\publicar.ps1 -Mensaje "Nueva clase de Hidrocarburos"
```
