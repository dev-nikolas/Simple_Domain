# MOBILE_RULES (RELIC / Simple Domain Frontend)

Reglas de implementación móvil para evitar regresiones. Aplican a chat, shells y modales.
Owner por defecto: F1 (layout/shell/drawer) y F2 (chat/modales de contenido) según propiedad de archivos.

## M1 — Drawer móvil (off-canvas) y navegación
- El drawer móvil vive fuera del flujo del header y se monta como overlay (`fixed inset-0`).
- Estructura: overlay + panel deslizante; cerrar al navegar, al hacer click en overlay y con `Escape`.
- El botón hamburguesa solo en móvil (`md:hidden`) con target táctil >= 44px.
- No usar `100vw` para el panel; usar `w-[min(20rem,calc(100vw-2rem))]` o equivalente.

```tsx
{/* TopBar (F1) */}
<button
  type="button"
  className="md:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center ..."
  aria-label="Abrir menú"
  aria-controls="mobile-nav-drawer"
  aria-expanded={open}
  onClick={() => setOpen(true)}
>
  <Menu className="h-5 w-5" />
</button>

{/* MobileOffcanvasDrawer (F1) */}
{open && (
  <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
    <button className="absolute inset-0 bg-black/60" aria-label="Cerrar menú" onClick={close} />
    <aside id="mobile-nav-drawer" className="absolute inset-y-0 left-0 w-[min(20rem,calc(100vw-2rem))] bg-[#0b0d14] overflow-y-auto">
      {/* nav */}
    </aside>
  </div>
)}
```

## M2 — Z-index y coordinación drawer/modal
- Escala: contenido/base `z-0..z-20`, drawer móvil `z-50`, modales superiores `z-[60]`.
- Usar **`z-[60]`** (clase arbitraria Tailwind). **No** usar `z-60` (no existe en la escala por defecto).
- Todo modal/overlay real debe emitir eventos de coordinación para que F1 cierre/suspenda focus trap del drawer:
  - al abrir/montar: `window.dispatchEvent(new CustomEvent('relic:modal-open'))`
  - al cerrar/unmount: `window.dispatchEvent(new CustomEvent('relic:modal-close'))`

```tsx
useEffect(() => {
  if (!isOpen) return;
  window.dispatchEvent(new CustomEvent('relic:modal-open'));
  return () => {
    window.dispatchEvent(new CustomEvent('relic:modal-close'));
  };
}, [isOpen]);

return (
  <div role="dialog" aria-modal="true" className="fixed inset-0 z-[60] ...">
    {/* modal */}
  </div>
);
```

Aplicado en: `RelicFileExplorerModal`, `EpisodicMemoryDrawer` (overlays reales).

## M3 — Scroll lock / inert / focus trap (drawer)
- Cuando el drawer móvil está abierto: bloquear scroll del body (`overflow: hidden`) y marcar el contenido principal como inert/aria-hidden.
- Focus trap dentro del drawer (Tab/Shift+Tab cíclico), foco inicial al primer control, restaurar foco al trigger al cerrar.
- `Escape` cierra el drawer. Cerrar también en cambio de ruta / click en item de navegación.
- Si llega `relic:modal-open`, el drawer debe cerrar o suspender su trap para no pelear por el foco.

```ts
// F1 (drawer/shell)
useEffect(() => {
  if (!open) return;
  const prev = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
  window.addEventListener('keydown', onKey);
  return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
}, [open]);

useEffect(() => {
  const close = () => setOpen(false);
  window.addEventListener('relic:modal-open', close);
  return () => window.removeEventListener('relic:modal-open', close);
}, []);
```

## M4 — Viewport dinámico y teclado virtual (chat)
- Usar `dvh` en vez de `h-screen`/`100vh` para layouts que deben responder al teclado virtual.
- Base global: `html, body, #root { min-height: 100dvh; }` con fallback `100vh`.
- El input de chat respeta safe-area inferior: `pb-[max(0.5rem,env(safe-area-inset-bottom))]`.
- Inputs/textarea del chat en móvil con `text-[16px]` (o >=16px) para evitar auto-zoom en iOS; en desktop `md:text-sm`.

```css
html, body, #root { min-height: 100dvh; }
@supports not (height: 100dvh) { html, body, #root { min-height: 100vh; } }
```

```tsx
<div className="... pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
  <textarea className="... text-[16px] md:text-sm min-h-[44px] ..." />
</div>
```

Nota HUD: mantener la consola limpia; no reintroducir etiquetas repetitivas tipo `/// SESIÓN_ACTIVA //` o `/// RELIC_CMD_CONSOLE // CHAT`.

## M5 — Ergonomía táctil y cero desborde
- Controles interactivos clave en móvil: `min-h-[44px] min-w-[44px]` (enviar, detener, adjuntar/toggle, cerrar modal, acciones de lista).
- Contenedores flex/grid propensos a overflow: `min-w-0`.
- Bloques de código, tablas GFM y ecuaciones KaTeX: envolver/forzar `overflow-x-auto max-w-full`; contenedor con `min-w-0`.
- Media (img/video/iframe/svg): `max-w-full h-auto`.
- Evitar `100vw` en paneles; preferir `100%`/`min-w-0`.

```tsx
<button className="min-h-[44px] min-w-[44px] ...">Enviar</button>

<div className="overflow-x-auto max-w-full min-w-0">
  <table className="w-full min-w-[320px] ...">...</table>
</div>

<div className="markdown-renderer min-w-0 max-w-full [&_.katex-display]:overflow-x-auto [&_.katex-display]:max-w-full">
  {/* ReactMarkdown */}
</div>
```

```css
.markdown-renderer img,
.markdown-renderer video,
.markdown-renderer iframe,
.markdown-renderer svg { max-width: 100%; height: auto; }
```

## M6 — Gestos / cierre esperado
- `Escape` cierra drawer y modales.
- Swipe-to-close opcional solo en drawer móvil (umbral claro, no interferir con scroll vertical).
- Click/tap en overlay cierra el overlay (cuando sea seguro).
- No bloquear el scroll interno de contenido largo (listas de chat, directorios, tablas) al aplicar scroll lock: el lock aplica al body, no a los contenedores internos con `overflow-y-auto`.

## Checklist rápida
- [ ] Sin `h-screen/100vh` para el viewport principal del chat (usar `dvh`).
- [ ] Input chat con `text-[16px]` en móvil y safe-area bottom.
- [ ] Botones clave >= 44x44 en móvil.
- [ ] Tablas/código/KaTeX con `overflow-x-auto max-w-full`.
- [ ] Modales reales en `z-[60]` + eventos `relic:modal-open/close`.
- [ ] Drawer cierra con overlay, Escape, navegación y evento modal-open.
