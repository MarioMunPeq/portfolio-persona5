import { lineStations, routeStops, skillLines, skillStations, stationById, type MapPoint, type SkillLineId } from "./skillMap";

type RouteNode = { point: MapPoint; station: boolean; edges: Map<string, number> };
export type RouteGraph = Map<string, RouteNode>;
export type RoutePosition = { from: string; to: string; t: number };
type LineGeometry = { path: string; nodes: { id: string; point: MapPoint; station: boolean }[] };

const distance = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a: MapPoint, b: MapPoint, t: number): MapPoint =>
  ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function lineGeometry(line: SkillLineId): LineGeometry {
  const stops = routeStops[line].map((stop) => {
    if (typeof stop !== "string") return { point: stop, id: null };
    const station = stationById.get(stop);
    if (!station) throw new Error(`Unknown station: ${stop}`);
    return { point: station.point, id: stop };
  });
  let serial = 0;
  const nodes: LineGeometry["nodes"] = [];
  const add = (point: MapPoint, id: string | null = null) =>
    nodes.push({ point, id: id ?? `${line}:${serial++}`, station: id !== null });
  const first = stops[0];
  add(first.point, first.id);
  let path = `M ${first.point.x} ${first.point.y}`;
  for (let i = 1; i < stops.length; i++) {
    const current = stops[i], previous = stops[i - 1], next = stops[i + 1];
    if (!current.id && next) {
      const before = distance(previous.point, current.point), after = distance(current.point, next.point);
      const radius = Math.min(20, before / 3, after / 3);
      const entry = mix(current.point, previous.point, radius / before);
      const exit = mix(current.point, next.point, radius / after);
      path += ` L ${entry.x} ${entry.y} Q ${current.point.x} ${current.point.y} ${exit.x} ${exit.y}`;
      add(entry);
      for (let step = 1; step <= 12; step++) {
        const t = step / 12;
        add(mix(mix(entry, current.point, t), mix(current.point, exit, t), t));
      }
    } else {
      path += ` L ${current.point.x} ${current.point.y}`;
      add(current.point, current.id);
    }
  }
  return { path, nodes };
}

const geometry = Object.fromEntries(skillLines.map(({ id }) => [id, lineGeometry(id)])) as Record<SkillLineId, LineGeometry>;
export const routePaths = Object.fromEntries(skillLines.map(({ id }) => [id, geometry[id].path])) as Record<SkillLineId, string>;

export function createRouteGraph(): RouteGraph {
  const graph: RouteGraph = new Map();
  for (const { id } of skillLines) {
    const nodes = geometry[id].nodes;
    for (const node of nodes) {
      if (!graph.has(node.id)) graph.set(node.id, { point: node.point, station: node.station, edges: new Map() });
    }
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i], length = distance(a.point, b.point);
      graph.get(a.id)!.edges.set(b.id, length);
      graph.get(b.id)!.edges.set(a.id, length);
    }
  }
  for (const { id } of skillLines) {
    const actual = geometry[id].nodes.filter((node) => node.station).map((node) => node.id);
    if (actual.join() !== lineStations[id].join()) throw new Error(`Invalid station order: ${id}`);
  }
  return graph;
}

export const atNode = (id: string): RoutePosition => ({ from: id, to: id, t: 0 });

export function positionPoint(graph: RouteGraph, position: RoutePosition): MapPoint {
  return mix(graph.get(position.from)!.point, graph.get(position.to)!.point, position.t);
}

// Interpola sobre una arista existente, incluso si el viaje se interrumpió a mitad.
export function interpolatePosition(a: RoutePosition, b: RoutePosition, t: number): RoutePosition {
  if (t <= 0) return a;
  if (t >= 1) return b;
  if (a.from !== a.to) {
    const end = b.from === a.to ? 1 : 0;
    return { from: a.from, to: a.to, t: a.t + (end - a.t) * t };
  }
  return { from: a.from, to: b.from, t };
}

export function findRoute(graph: RouteGraph, start: RoutePosition, destination: string): RoutePosition[] {
  if (!graph.get(destination)?.station) throw new Error(`Unknown destination: ${destination}`);
  if (start.from !== start.to && start.t <= 1e-10) start = atNode(start.from);
  else if (start.from !== start.to && start.t >= 1 - 1e-10) start = atNode(start.to);
  const distances = new Map<string, number>();
  const previous = new Map<string, string>();
  const pending = new Set(graph.keys());
  const edgeLength = start.from === start.to ? 0 : graph.get(start.from)!.edges.get(start.to)!;
  distances.set(start.from, edgeLength * start.t);
  if (start.from !== start.to) {
    distances.set(start.to, edgeLength * (1 - start.t));
  }
  while (pending.size) {
    let current: string | undefined, best = Infinity;
    for (const id of pending) {
      const value = distances.get(id) ?? Infinity;
      if (value < best) { best = value; current = id; }
    }
    if (!current) throw new Error(`Disconnected destination: ${destination}`);
    if (current === destination) break;
    pending.delete(current);
    for (const [next, length] of graph.get(current)!.edges) {
      if (pending.has(next) && best + length < (distances.get(next) ?? Infinity)) {
        distances.set(next, best + length);
        previous.set(next, current);
      }
    }
  }
  const ids = [destination];
  while (previous.has(ids[0])) ids.unshift(previous.get(ids[0])!);
  const route = [start, ...ids.map(atNode)];
  return route.filter((position, i) => i === 0 || distance(positionPoint(graph, route[i - 1]), positionPoint(graph, position)) > 1e-8);
}

export function validateStationCoordinates(graph: RouteGraph) {
  for (const station of skillStations) {
    const node = graph.get(station.id);
    if (!node?.station || distance(node.point, station.point) > 1e-8) {
      throw new Error(`Station is not on its route: ${station.id}`);
    }
  }
}
