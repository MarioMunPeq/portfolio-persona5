import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
after(() => server.close());
const config = await server.ssrLoadModule("/src/config/skillMap.ts");
const routes = await server.ssrLoadModule("/src/config/skillRoutes.ts");
const graph = routes.createRouteGraph();
const stations = config.skillStations;
const point = (position) => routes.positionPoint(graph, position);
const close = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-7;

test("las estaciones coinciden con los nodos y el orden de cada vía", () => {
  routes.validateStationCoordinates(graph);
  for (const { id } of config.skillLines) {
    assert.deepEqual(config.routeStops[id].filter((stop) => typeof stop === "string"), config.lineStations[id]);
    for (const stationId of config.lineStations[id]) {
      assert.ok(config.stationById.get(stationId).lines.includes(id));
    }
  }
});

test("todos los pares llegan exactamente al nodo seleccionado", () => {
  for (const from of stations) for (const to of stations) {
    const route = routes.findRoute(graph, routes.atNode(from.id), to.id);
    assert.ok(close(point(route[0]), from.point), from.id);
    assert.ok(close(point(route.at(-1)), to.point), from.id + " → " + to.id);
    assert.equal(route.at(-1).from, to.id);
    for (let i = 1; i < route.length; i++) {
      assert.ok(graph.get(route[i - 1].from).edges.has(route[i].from));
    }
  }
});

test("cambiar de destino durante cualquier tramo conserva la posición", () => {
  for (const from of stations) for (const to of stations) {
    const route = routes.findRoute(graph, routes.atNode(from.id), to.id);
    for (let i = 1; i < route.length; i++) {
      const cursor = routes.interpolatePosition(route[i - 1], route[i], .37);
      for (const target of stations) {
        const redirected = routes.findRoute(graph, cursor, target.id);
        assert.ok(close(point(redirected[0]), point(cursor)));
        assert.ok(close(point(redirected.at(-1)), target.point));
        const firstStep = redirected[1];
        if (firstStep) {
          const advanced = routes.interpolatePosition(redirected[0], firstStep, .001);
          assert.ok(Math.hypot(point(advanced).x - point(cursor).x, point(advanced).y - point(cursor).y) < 1);
        }
      }
    }
  }
});
