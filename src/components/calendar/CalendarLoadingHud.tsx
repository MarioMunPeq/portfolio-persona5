import { forwardRef, useImperativeHandle, useRef } from "react";
import "./calendar-loading-hud.css";

export interface CalendarLoadingHudHandle {
  setProgress: (value: number) => void;
}

type CalendarLoadingHudProps = { date?: never };

export const CalendarLoadingHud = forwardRef<CalendarLoadingHudHandle, CalendarLoadingHudProps>(
  function CalendarLoadingHud(_props, ref) {
    const progressRef = useRef<HTMLDivElement>(null);
    const valueRef = useRef<HTMLSpanElement>(null);
    const hudRef = useRef<HTMLElement>(null);

    useImperativeHandle(ref, () => ({
      setProgress(value: number) {
        if (!Number.isFinite(value)) return;
        const progress = Math.max(0, Math.min(100, Math.round(value)));
        if (valueRef.current) valueRef.current.textContent = `${progress}%`;
        progressRef.current?.setAttribute("aria-valuenow", String(progress));
        progressRef.current?.style.setProperty("--calendar-progress", `${Math.max(0, Math.min(100, value))}%`);
        hudRef.current?.classList.toggle("is-complete", progress === 100);
      },
    }), []);

    return (
      <aside ref={hudRef} className="calendar-loading-hud" aria-label="Progreso de carga del calendario">
        <div className="calendar-loading-hud__plate">
          <h2 className="calendar-loading-hud__caption" aria-label="CAMBIANDO DE DÍA">
            {["CAMBIANDO", "DE", "DÍA"].map((word) => (
              <span className="calendar-loading-hud__word" key={word} aria-hidden="true">
                {Array.from(word, (letter, index) => <span className="calendar-loading-hud__letter" key={index}>{letter}</span>)}
              </span>
            ))}
          </h2>
          <div className="calendar-loading-hud__readout">
            <div className="calendar-loading-hud__meter" role="progressbar" aria-label="Carga del calendario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} ref={progressRef}>
              <span className="calendar-loading-hud__track" aria-hidden="true">
                <span className="calendar-loading-hud__fill" />
              </span>
            </div>
            <span className="calendar-loading-hud__percent" ref={valueRef} aria-hidden="true">0%</span>
          </div>
          <span className="calendar-loading-hud__flash" aria-hidden="true" />
        </div>
      </aside>
    );
  },
);

CalendarLoadingHud.displayName = "CalendarLoadingHud";
