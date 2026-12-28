import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  brandMarks, lineStations, metroPalette, skillLines, skillStations, stationById,
  type SkillLineId, type SkillStation,
} from "../../config/skillMap";
import { atNode, createRouteGraph, findRoute, interpolatePosition, positionPoint, routePaths, type RoutePosition } from "../../config/skillRoutes";
import "./skills-metro.css";

const WIDTH = 2000;
const HEIGHT = 980;
const STICKER_HEIGHT = 136;
const HUB_HEIGHT = 220;
const routeGraph = createRouteGraph();
const INITIAL_STATION = "git-github";
const initialPoint = stationById.get(INITIAL_STATION)!.point;
const VAN_SCALE = 0.9;
const PALETTE = Object.fromEntries(
  Object.entries(metroPalette).map(([key, value]) => ["--metro-" + key, value]),
) as CSSProperties;

function svgIcon(icon: SkillStation["icon"]) {
  const [width, height, , , path] = icon.icon;
  return <svg width="22" height="22" viewBox={"0 0 " + width + " " + height} aria-hidden="true" focusable="false">
    {Array.isArray(path) ? path.map((d) => <path key={d} d={d} />) : <path d={path} />}
  </svg>;
}

function Van({ vanRef }: { vanRef: React.RefObject<SVGGElement | null> }) {
  return <g ref={vanRef} className="metro-van" transform={`translate(${initialPoint.x} ${initialPoint.y}) scale(${VAN_SCALE})`} aria-hidden="true">
    <g transform="translate(0 42)">
    <ellipse className="metro-van__shadow" cx="0" cy="21" rx="60" ry="8" />
    <path className="metro-van__shell" d="M-54 9v-30q0-8 9-8h13l13-19q4-6 12-6h38q9 0 13 8l9 17 12 6q6 3 6 10v22q0 7-7 7h-111q-7 0-7-7Z" />
    <path className="metro-van__window" d="M-17-49h25v25h-42l13-20q1-5 4-5Zm32 0h17q6 0 9 6l8 19H15Z" />
    <path className="metro-van__stripe" d="M-50-5H55v10H-50Z" />
    <path className="metro-van__shell" d="m-35-51-8-25 24 18Zm55-7 20-21-4 28Z" />
    <image href={import.meta.env.BASE_URL + "images/map/morgana.webp"} x="-24" y="-53" width="31" height="40" preserveAspectRatio="xMidYMid meet" />
    <g className="metro-van__wheel"><circle cx="-31" cy="11" r="11" /><circle cx="39" cy="11" r="11" /></g>
    <g className="metro-van__hub"><circle cx="-31" cy="11" r="4" /><circle cx="39" cy="11" r="4" /></g>
    </g>
  </g>;
}

function StickerLogo({ station, hub }: { station: SkillStation; hub: boolean }) {
  const size = hub ? 96 : 60;
  const marks = station.brands.map((key) => ({ key, mark: brandMarks[key] }));
  const widths = marks.map(({ mark }) => {
    const [, , w, h] = mark.viewBox.split(/\s+/).map(Number);
    return Math.min(size * 2.5, Math.max(size, size * w / h));
  });
  const total = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, marks.length - 1) * 8;
  const start = (station.sticker.width - (total || size)) / 2;
  return <g className="metro-sticker__logo">
    {marks.length ? marks.map(({ key, mark }, index) => {
      const width = widths[index];
      const units = width > size * 1.5 ? 48 : 24;
      const x = start + widths.slice(0, index).reduce((sum, w) => sum + w + 8, 0);
      return <svg key={key} x={x} y="4" width={width} height={size}
        viewBox={"0 0 " + units + " 24"} overflow="visible" aria-hidden="true">
        {key === "github" && <circle cx="12" cy="12.3" r="11.5" fill="var(--metro-ink)" />}
        {key === "git" && <path d="M12 1 23 12 12 23 1 12Z" fill="var(--metro-ink)" />}
        <g filter="url(#metro-sticker-outline)">
          <svg width={units} height="24" viewBox={mark.viewBox} overflow="visible">
            {mark.paths.map((path, i) => <path key={i} d={path.d} transform={path.transform} fillRule={path.rule}
              fill={path.tone === "ink" ? "var(--metro-ink)" : undefined} />)}
          </svg>
        </g>
      </svg>;
    }) : <g transform={"translate(" + start + " 4)"}>
      <svg width={size} height={size} viewBox={"0 0 " + station.icon.icon[0] + " " + station.icon.icon[1]}>
        {Array.isArray(station.icon.icon[4])
          ? station.icon.icon[4].map((d) => <path key={d} d={d} />)
          : <path d={station.icon.icon[4]} />}
      </svg>
    </g>}
  </g>;
}

function MobileBrandLogo({ station }: { station: SkillStation }) {
  if (!station.brands.length) return svgIcon(station.icon);
  return <>{station.brands.map((key) => {
    const mark = brandMarks[key];
    return <svg key={key} viewBox={mark.viewBox} aria-hidden="true" focusable="false">
      {mark.paths.map((path, i) => <path key={i} d={path.d} transform={path.transform} fillRule={path.rule}
        fill={path.tone === "ink" ? "var(--metro-paper)" : undefined} />)}
    </svg>;
  })}</>;
}

function Station({
  station, selected, dimmed, onSelect, onHover,
}: {
  station: SkillStation; selected: boolean; dimmed: boolean;
  onSelect: (id: string) => void; onHover: (id: string | null) => void;
}) {
  const hub = station.id === "git-github";
  const { x, y, width, angle } = station.sticker;
  const height = hub ? HUB_HEIGHT : STICKER_HEIGHT;
  const plateY = hub ? 112 : 72;
  const nodeX = station.point.x, nodeY = station.point.y;
  const anchorX = Math.max(x + 12, Math.min(x + width - 12, nodeX));
  const anchorY = Math.max(y + 8, Math.min(y + height - 8, nodeY));
  const lines = station.lines.map((id) => skillLines.find((line) => line.id === id)!.name).join(", ");
  function move(event: KeyboardEvent<SVGGElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(station.id);
      return;
    }
    const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const order = lineStations[station.lines[0]];
    const next = order[(order.indexOf(station.id) + direction + order.length) % order.length];
    document.querySelector<SVGGElement>(".metro-station[data-station='" + next + "']")?.focus();
    onSelect(next);
  }
  return <g className={"metro-station" + (hub ? " is-hub" : "") + (selected ? " is-selected" : "") + (dimmed ? " is-dimmed" : "")}
    data-station={station.id} role="button" tabIndex={0}
    aria-label={station.name + ", líneas " + lines} aria-pressed={selected}
    onClick={() => onSelect(station.id)} onKeyDown={move}
    onPointerEnter={(event) => { if (event.pointerType === "mouse") onHover(station.id); }}
    onPointerLeave={() => onHover(null)} onFocus={() => onHover(station.id)} onBlur={() => onHover(null)}>
    {!hub && <path className="metro-station__leader" d={"M" + nodeX + " " + nodeY + " L" + anchorX + " " + anchorY} />}
    <circle className="metro-station__node" cx={nodeX} cy={nodeY} r={hub ? 15 : 8} />
    <g transform={"translate(" + x + " " + y + ") rotate(" + angle + " " + width / 2 + " " + height / 2 + ")"}>
      <g className="metro-sticker">
        <path className="metro-sticker__burst" d={"M-16 30 L" + (width * .22) + " 42 L" + (width * .37) + " -18 L" + (width * .49) + " 26 L" + (width * .76) + " -12 L" + (width * .73) + " 31 L" + (width + 18) + " 18 L" + (width - 1) + " 70 L" + (width + 12) + " " + (height - 10) + " L" + (width * .64) + " " + (height - 4) + " L" + (width * .31) + " " + (height + 12) + " L-12 " + (height - 1) + " L5 66Z"} />
        <path className="metro-sticker__paper" d={"M8 " + plateY + " L" + (width - 3) + " " + (plateY - 2) +
          " L" + (width - 8) + " " + height + " L0 " + (height - 2) + "Z"} />
        <StickerLogo station={station} hub={hub} />
        <path className="metro-sticker__nameplate" d={"M8 " + plateY + " L" + (width - 5) + " " + (plateY - 2) + " L" + (width - 9) + " " + (height - 31) + " L4 " + (height - 29) + "Z"} />
        <text className="metro-sticker__name" x={width / 2} y={plateY + (hub ? 49 : 32)} textAnchor="middle">{station.name}</text>
        <text className="metro-sticker__type" x={width / 2} y={height - 5} textAnchor="middle">{station.type.toLocaleUpperCase("es-ES")}</text>
      </g>
    </g>
  </g>;
}

function LineLegend({ active, onSelect }: { active: SkillLineId | null; onSelect: (id: SkillLineId) => void }) {
  return <div className="metro-legend" role="group" aria-label="Filtrar por líneas">
    {skillLines.map((line) => <button key={line.id} type="button" className="metro-legend__item"
      style={{ "--line-color": line.color } as CSSProperties} aria-pressed={active === line.id}
      onClick={() => onSelect(line.id)}>
      <span className="metro-legend__mark" aria-hidden="true">{line.badge}</span>{line.name}
    </button>)}
  </div>;
}

function MobileMap({ active, selected, onSelect }: {
  active: SkillLineId | null; selected: string; onSelect: (id: string) => void;
}) {
  return <div className="metro-mobile-map" aria-label="Estaciones por línea">
    {skillLines.filter((line) => !active || active === line.id).map((line) =>
      <section key={line.id} className="metro-mobile-line" style={{ "--line-color": line.color } as CSSProperties}>
        <h3><span>{line.badge}</span>{line.name}</h3>
        <ol>{lineStations[line.id].map((id) => {
          const station = stationById.get(id)!;
          return <li key={id}><button type="button" aria-pressed={selected === id} onClick={() => onSelect(id)}>
            <i aria-hidden="true" />
            <b className="metro-mobile-sticker__logo" aria-hidden="true">
              <MobileBrandLogo station={station} />
            </b>
            <span className="metro-mobile-sticker__name">{station.name}<small>{station.type}</small></span>
          </button></li>;
        })}</ol>
      </section>)}
  </div>;
}


export function SkillsMetroMap() {
  const svgRef = useRef<SVGSVGElement>(null);
  const vanRef = useRef<SVGGElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const vanPosition = useRef<RoutePosition>(atNode(INITIAL_STATION));
  const currentStationId = useRef<string | null>(INITIAL_STATION);
  const [activeLine, setActiveLine] = useState<SkillLineId | null>(null);
  const [pinned, setPinned] = useState("git-github");
  const [hovered, setHovered] = useState<string | null>(null);
  const selectedId = hovered ?? pinned;
  const selected = stationById.get(selectedId)!;

  useEffect(() => {
    const van = vanRef.current;
    if (!van) return;
    const start = currentStationId.current ? atNode(currentStationId.current) : vanPosition.current;
    const route = findRoute(routeGraph, start, selected.id);
    const lengths = [0];
    const points = route.map((position) => positionPoint(routeGraph, position));
    points.slice(1).forEach((point, index) => {
      const prev = points[index];
      lengths.push(lengths[index] + Math.hypot(point.x - prev.x, point.y - prev.y));
    });
    const total = lengths[lengths.length - 1];
    const place = (position: RoutePosition, flip = false) => {
      vanPosition.current = position;
      currentStationId.current = position.from === position.to && routeGraph.get(position.from)?.station
        ? position.from : null;
      const point = positionPoint(routeGraph, position);
      van.setAttribute("transform", `translate(${point.x} ${point.y}) scale(${flip ? -VAN_SCALE : VAN_SCALE} ${VAN_SCALE})`);
    };
    if (total < 1e-8 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      place(atNode(selected.id));
      return;
    }
    let frame = 0, started: number | null = null;
    const duration = Math.min(1100, Math.max(220, total * 0.65));
    const animate = (time: number) => {
      started ??= time;
      const progress = Math.min(1, (time - started) / duration);
      if (progress === 1) {
        const last = points[points.length - 1], previous = points[points.length - 2];
        place(atNode(selected.id), last.x < previous.x);
        return;
      }
      const distance = total * (progress * progress * (3 - 2 * progress));
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < distance) i++;
      const span = lengths[i] - lengths[i - 1];
      const t = span ? (distance - lengths[i - 1]) / span : 0;
      place(interpolatePosition(route[i - 1], route[i], t), points[i].x < points[i - 1].x);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [selected.id]);

  function selectStation(id: string) {
    setPinned(id);
    setHovered(null);
  }
  function selectMobile(id: string) {
    selectStation(id);
    requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    });
  }
  function selectLine(id: SkillLineId) {
    const next = activeLine === id ? null : id;
    setActiveLine(next);
    setHovered(null);
    if (next && !stationById.get(pinned)?.lines.includes(next)) setPinned(lineStations[next][0]);
  }

  return <section className="skills-metro" style={PALETTE} aria-labelledby="skills-metro-title" data-map-section>
    <div className="skills-metro__inner">
      <header className="skills-metro__heading">
        <div className="skills-metro__title"><span className="skills-metro__mark" aria-hidden="true">✦</span>
          <h2 id="skills-metro-title">Habilidades</h2></div>
        <LineLegend active={activeLine} onSelect={selectLine} />
      </header>
      <div className="skills-metro__workspace">
      <div className="metro-map">
        <svg ref={svgRef} className="metro-map__svg" viewBox={"0 0 " + WIDTH + " " + HEIGHT}
          preserveAspectRatio="xMidYMid meet" aria-labelledby="metro-title metro-description">
          <title id="metro-title">Mapa de habilidades de Mementos</title>
          <desc id="metro-description">Siete líneas conectan diecinueve estaciones. Git/GitHub es el transbordo central.</desc>
          <defs>
            <filter id="metro-sticker-outline" x="-25%" y="-30%" width="150%" height="160%">
              <feMorphology in="SourceAlpha" operator="dilate" radius=".65" result="expanded" />
              <feFlood floodColor="var(--metro-paper)" result="paper" />
              <feComposite in="paper" in2="expanded" operator="in" result="outline" />
              <feMorphology in="SourceAlpha" operator="dilate" radius=".25" result="inner" />
              <feFlood floodColor="var(--metro-ink)" result="ink" />
              <feComposite in="ink" in2="inner" operator="in" result="keyline" />
              <feMerge><feMergeNode in="outline" /><feMergeNode in="keyline" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <rect className="metro-map__ground" width={WIDTH} height={HEIGHT} />
          <g className="metro-map__districts" aria-hidden="true">
            <path d="M66 197 490 170 699 326 622 579 110 604 35 449Z" />
            <path d="M63 694 472 648 821 681 1022 571 1111 756 864 943 111 942Z" />
            <path d="M1060 117 1518 72 1940 118 1966 623 1822 896 1460 826 1102 567Z" />
          </g>
          {skillLines.map((line) => <g key={line.id} className={"metro-route" + (activeLine && activeLine !== line.id ? " is-dimmed" : "")}
            style={{ "--line-color": line.color } as CSSProperties}>
            <path className="metro-route__edge" d={routePaths[line.id]} />
            <path className="metro-route__sleeve" d={routePaths[line.id]} />
            <path className="metro-route__ink" data-track={line.id} d={routePaths[line.id]} />

          </g>)}
          <Van vanRef={vanRef} />
          {skillStations.map((station) => <Station key={station.id} station={station}
            selected={selectedId === station.id} dimmed={Boolean(activeLine && !station.lines.includes(activeLine))}
            onSelect={selectStation} onHover={setHovered} />)}
        </svg>
      </div>
      <div className="metro-detail-wrap" ref={detailRef} tabIndex={-1}>
        <DetailPanel station={selected} />
      </div>
      </div>
      <MobileMap active={activeLine} selected={selectedId} onSelect={selectMobile} />
      <div className="metro-sr-only" aria-live="polite" aria-atomic="true">
        {selected.name}. {selected.lines.map((id) => skillLines.find((line) => line.id === id)!.name).join(", ")}.
      </div>
    </div>
  </section>;
}

function ProjectThumbnail({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(!src);
  return (
    <span className={`metro-project__thumb${failed ? " is-fallback" : ""}`} aria-hidden="true">
      {src && !failed
        ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
        : <i>↗</i>}
    </span>
  );
}

function ProjectLink({ project, index }: { project: SkillStation["projects"][number]; index: number }) {
  return (
    <li>
      <a href={`/proyectos/${project.slug}`} className="metro-project" aria-label={`Abrir proyecto ${project.name}`}>
        <ProjectThumbnail src={project.image} />
        <span className="metro-project__number">{String(index + 1).padStart(2, "0")}</span>
        <span className="metro-project__copy">
          <span className="metro-project__name">{project.name}</span>
          <span className="metro-project__summary">{project.summary}</span>
        </span>
        <span className="metro-project__arrow" aria-hidden="true">↗</span>
      </a>
    </li>
  );
}

function DetailPanel({ station }: { station: SkillStation }) {
  const titles: Record<string, string> = {
    "Git/GitHub": "GITHUB",
    "HTML/CSS": "HTML·CSS",
    "Unity/Godot": "UNITY·GODOT",
  };
  const title = titles[station.name] ?? station.name.toUpperCase();

  return (
    <aside className="metro-detail" aria-label={`Detalle de ${station.name}`} data-detail-station={station.id}>
      <div className="metro-detail__eyebrow">
        <span><i />DOSIER DE ESTACIÓN</span>
        <b>#{String(skillStations.indexOf(station) + 1).padStart(2, "0")}</b>
      </div>
      <header className="metro-detail__title">
        <span className="metro-detail__icon"><MobileBrandLogo station={station} /></span>
        <h3 data-panel-name={station.id}>{title}</h3>
      </header>
      <div className="metro-detail__lines" aria-label="Líneas conectadas">
        {station.lines.map((id) => {
          const line = skillLines.find((item) => item.id === id)!;
          return (
            <span key={id} className={`metro-detail__line metro-detail__line--${id}`}
              style={{ "--detail-line": line.color } as CSSProperties} data-line-color={line.color}>
              <b>{line.badge}</b>{line.name}
            </span>
          );
        })}
      </div>
      <section className="metro-detail__projects" aria-labelledby="metro-projects-heading">
        <div className="metro-detail__section-title">
          <h4 id="metro-projects-heading">Proyectos</h4>
          <span>{String(station.projects.length).padStart(2, "0")} VÍNCULOS</span>
        </div>
        {station.projects.length
          ? <ul>{station.projects.map((project, index) => <ProjectLink key={project.slug} project={project} index={index} />)}</ul>
          : <p className="metro-detail__empty">No hay proyectos asociados a esta estación.</p>}
      </section>
      {station.level && <p className="metro-detail__level">NIVEL <b>{station.level}</b></p>}
      <span className="metro-detail__corner metro-detail__corner--tl" aria-hidden="true" />
      <span className="metro-detail__corner metro-detail__corner--br" aria-hidden="true" />
    </aside>
  );
}
