import { useEffect, useRef } from "react";

/**
 * Overlay de fundido a negro para transiciones por ruta.
 *
 * Es un singleton que permanece montado (como el video de transicion).
 * Se controla mediante `fadeBus.fadeInThenOut()` que:
 *  1. Funda a negro durante 0.3s
 *  2. Resuelve para que el llamador monte la pagina de destino bajo el negro
 *  3. Funda desde negro durante 0.35s
 *  4. Resuelve de nuevo cuando el negro se ha retirado por completo
 *
 * Al terminar se emite `page-transition-done` y se establece
 * `data-transition="done"` en <html>, igual que hace el video del tren.
 */
export function FadeTransition() {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    overlay.style.opacity = "0";
  }, []);

  return (
    <div
      id="fade-transition-overlay"
      ref={overlayRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        background: "#000",
        opacity: "0",
        pointerEvents: "none",
        zIndex: 9998,
        transition: "opacity 0.35s linear",
      }}
    />
  );
}
