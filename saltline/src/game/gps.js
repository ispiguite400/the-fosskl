/* Routes along the road graph (A*), for the map waypoint, mission markers and police. */
export class GPS {
  constructor(world) { this.w = world; }
  nearestNode(x, z) {
    let best = null, bd = Infinity;
    for (const n of this.w.nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
  }
  // a polyline [[x, z], ...] from (x0, z0) to (x1, z1) along roads; step thins the points
  route(x0, z0, x1, z1, step = 1) {
    const a = this.nearestNode(x0, z0), b = this.nearestNode(x1, z1);
    if (!a || !b) return [[x1, z1]];
    const open = new Map([[a.id, { n: a, g: 0, f: 0, prev: null, via: null }]]), closed = new Map();
    const h = (n) => Math.hypot(n.x - b.x, n.z - b.z);
    let found = null, guard = 0;
    while (open.size && guard++ < 5000) {
      let cur = null;
      for (const o of open.values()) if (!cur || o.f < cur.f) cur = o;
      open.delete(cur.n.id); closed.set(cur.n.id, cur);
      if (cur.n === b) { found = cur; break; }
      for (const e of cur.n.edges) {
        const m = e.a === cur.n ? e.b : e.a;
        if (closed.has(m.id)) continue;
        const g = cur.g + e.len * (e.kind === 'highway' ? 0.8 : 1);
        const o = open.get(m.id);
        if (!o || g < o.g) open.set(m.id, { n: m, g, f: g + h(m), prev: cur, via: e });
      }
    }
    const pts = [];
    for (let c = found; c && c.prev; c = c.prev) {
      const e = c.via, fwd = e.a === c.prev.n;
      const seg = (fwd ? e.pts : e.pts.slice().reverse()).map((p) => [p[0], p[1]]);
      pts.unshift(...seg.slice(1));
    }
    pts.unshift([a.x, a.z]); pts.push([x1, z1]);
    if (step <= 1) return pts;
    const out = [pts[0]]; let acc = 0;
    for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc >= step || i === pts.length - 1) { out.push(pts[i]); acc = 0; } }
    return out;
  }
}
