// ---------- triangles that fit any outline, and heat flow through them ----------
// For sections with sloping or curved edges. Coordinates are whole numbers of a small unit, so that the side of a line on which
// a point lies is exact and the net can never fold over.
// A half-edge e belongs to triangle floor(e / 3) and runs from corner[e] to corner[nextOf(e)], with the triangle on its left.
//   twin[e]     the same edge in the triangle on its other side, or -1
//   tags[e]     null, or for a fixed edge the numbers of the outlines that run along it an odd number of times
//   part[t], zone[t]   what a triangle holds. New triangles take them from the one they are cut from, so there has to be a
//                      fixed edge between unlike ones

const nextOf = e => (e % 3 === 2 ? e - 2 : e + 1);
const previousOf = e => (e % 3 === 0 ? e + 2 : e - 1);
const triangleOf = e => Math.floor(e / 3);
const toggled = (a, b) => [...a.filter(v => !b.includes(v)), ...b.filter(v => !a.includes(v))].sort((p, q) => p - q);

class TriangleNet {
  // Starts as a rectangle that holds everything to come. No point may lie on its border
  constructor([left, bottom, right, top]) {
    this.x = [left, right, right, left];
    this.y = [bottom, bottom, top, top];
    this.corner = [0, 1, 2, 0, 2, 3];
    this.twin = [-1, -1, 3, 2, -1, -1];
    this.tags = Array(6).fill(null);
    this.part = [null, null];
    this.zone = [0, 0];
    this.edgeFrom = [0, 1, 2, 5]; // a half-edge that starts at each point
    this.last = 0; // triangle where the last search ended
  }
  // Above 0 if the point (x, y) is to the left of the line from a to b
  side(a, b, x, y) {
    const { x: X, y: Y } = this;
    return (X[b] - X[a]) * (y - Y[a]) - (Y[b] - Y[a]) * (x - X[a]);
  }
  sideOf(a, b, c) {
    return this.side(a, b, this.x[c], this.y[c]);
  }
  lengthOf(e) {
    const [a, b] = this.ends(e);
    return Math.hypot(this.x[b] - this.x[a], this.y[b] - this.y[a]);
  }
  ends(e) {
    return [this.corner[e], this.corner[nextOf(e)]];
  }
  // Writes a triangle. outer: [twin, tags] of its three edges
  put(t, corners, outer) {
    for (let i = 0; i < 3; i++) {
      const e = 3 * t + i,
        [twin, tags] = outer[i];
      this.corner[e] = corners[i];
      this.edgeFrom[corners[i]] = e;
      this.twin[e] = twin;
      this.tags[e] = tags;
      if (twin >= 0) this.twin[twin] = e;
    }
  }
  outside(e) {
    return [this.twin[e], this.tags[e]];
  }
  setTags(e, tags) {
    this.tags[e] = tags;
    if (this.twin[e] >= 0) this.tags[this.twin[e]] = tags;
  }
  addTriangle(like) {
    this.part.push(this.part[like]);
    this.zone.push(this.zone[like]);
    return this.part.length - 1;
  }
  // Half-edges that start at a point inside the rectangle
  around(point) {
    const start = this.edgeFrom[point],
      list = [];
    let e = start;
    do {
      list.push(e);
      e = this.twin[previousOf(e)];
    } while (e >= 0 && e !== start);
    return list;
  }
  edgeBetween(a, b) {
    // the round of a corner of the rectangle is not closed, so look from the other end
    if (a < 4 && b >= 4) {
      const e = this.edgeBetween(b, a);
      return e < 0 ? -1 : this.twin[e];
    }
    return this.around(a).find(e => this.corner[nextOf(e)] === b) ?? -1;
  }

  // The triangle that holds a point, and the edge that it lies on or -1
  locate(x, y) {
    let t = this.last;
    for (let steps = 0, from = 0; steps < 4 * this.part.length + 50; steps++) {
      let out = -1,
        on = -1;
      from = (from + 1) % 3; // another first edge each time, so that the search cannot go round in circles
      for (let i = 0; i < 3 && out < 0; i++) {
        const e = 3 * t + ((i + from) % 3),
          s = this.side(...this.ends(e), x, y);
        if (s < 0) out = e;
        else if (s === 0) on = e;
      }
      if (out < 0) {
        this.last = t;
        return { t, on };
      }
      if (this.twin[out] < 0) break;
      t = triangleOf(this.twin[out]);
    }
    throw new Error('These shapes are too intricate to calculate.');
  }
  insert(x, y) {
    const { t, on } = this.locate(x, y),
      own = [0, 1, 2].map(i => this.corner[3 * t + i]).find(c => this.x[c] === x && this.y[c] === y);
    if (own !== undefined) return own;
    if (on >= 0) return this.splitEdge(on, x, y);
    const n = this.addPoint(x, y),
      [a, b, c] = this.corner.slice(3 * t, 3 * t + 3),
      [ab, bc, ca] = [0, 1, 2].map(i => this.outside(3 * t + i)),
      [u, v] = [this.addTriangle(t), this.addTriangle(t)];
    this.put(t, [a, b, n], [ab, [3 * u + 2, null], [3 * v + 1, null]]);
    this.put(u, [b, c, n], [bc, [3 * v + 2, null], [3 * t + 1, null]]);
    this.put(v, [c, a, n], [ca, [3 * t + 2, null], [3 * u + 1, null]]);
    this.settle([3 * t, 3 * u, 3 * v]);
    return n;
  }
  addPoint(x, y) {
    this.x.push(x);
    this.y.push(y);
    return this.x.length - 1;
  }
  // Puts a point on an edge, or so close to it that all four new triangles keep their sense. Returns -1 if they would not
  splitEdge(e, x, y) {
    const f = this.twin[e],
      [t, u] = [triangleOf(e), triangleOf(f)],
      [a, b] = this.ends(e),
      [c, d] = [this.corner[previousOf(e)], this.corner[previousOf(f)]];
    if (![[b, c], [c, a], [a, d], [d, b]].every(([p, q]) => this.side(p, q, x, y) > 0)) return -1; // prettier-ignore
    const n = this.addPoint(x, y),
      tags = this.tags[e],
      [bc, ca, ad, db] = [nextOf(e), previousOf(e), nextOf(f), previousOf(f)].map(edge => this.outside(edge)),
      [v, w] = [this.addTriangle(t), this.addTriangle(u)];
    this.put(t, [a, n, c], [[3 * w + 1, tags], [3 * v + 2, null], ca]); // prettier-ignore
    this.put(v, [n, b, c], [[3 * u, tags], bc, [3 * t + 1, null]]); // prettier-ignore
    this.put(u, [b, n, d], [[3 * v, tags], [3 * w + 2, null], db]); // prettier-ignore
    this.put(w, [d, n, a], [[3 * u + 1, null], [3 * t, tags], ad]); // prettier-ignore
    this.settle([3 * t + 2, 3 * v + 1, 3 * u + 2, 3 * w + 2]);
    return n;
  }
  // The other diagonal of the two triangles beside an edge. Returns it, or -1 if they do not form a convex shape
  flip(e) {
    const f = this.twin[e],
      [t, u] = [triangleOf(e), triangleOf(f)],
      [a, b] = this.ends(e),
      [c, d] = [this.corner[previousOf(e)], this.corner[previousOf(f)]];
    if (!(this.sideOf(c, a, d) > 0 && this.sideOf(d, b, c) > 0)) return -1;
    const [bc, ca, ad, db] = [nextOf(e), previousOf(e), nextOf(f), previousOf(f)].map(edge => this.outside(edge));
    this.put(t, [c, a, d], [ca, ad, [3 * u + 2, null]]);
    this.put(u, [d, b, c], [db, bc, [3 * t + 2, null]]);
    return 3 * t + 2;
  }
  // Whether the point across an edge lies in the circle round its triangle
  isTooLong(e) {
    const f = this.twin[e],
      { x: X, y: Y } = this,
      d = this.corner[previousOf(f)],
      [a, b, c] = [e, nextOf(e), previousOf(e)].map(edge => [X[this.corner[edge]] - X[d], Y[this.corner[edge]] - Y[d]]),
      [aa, bb, cc] = [a, b, c].map(([x, y]) => x * x + y * y),
      terms = [aa * (b[0] * c[1] - b[1] * c[0]), bb * (c[0] * a[1] - c[1] * a[0]), cc * (a[0] * b[1] - a[1] * b[0])];
    return terms[0] + terms[1] + terms[2] > 1e-12 * (Math.abs(terms[0]) + Math.abs(terms[1]) + Math.abs(terms[2]));
  }
  // Flips edges until the triangles are as round as they can be (Delaunay)
  settle(stack) {
    while (stack.length) {
      const e = stack.pop(),
        f = this.twin[e];
      if (f < 0 || this.tags[e] || !this.isTooLong(e)) continue;
      const [t, u] = [triangleOf(e), triangleOf(f)];
      if (this.flip(e) >= 0) stack.push(3 * t, 3 * t + 1, 3 * u, 3 * u + 1);
    }
  }

  // Fixes the straight line between two points, as part of these outlines. Where it crosses a fixed edge a point is added
  fix(a, b, tags, depth = 0) {
    if (a === b) return;
    if (depth > 400) throw new Error('These shapes are too intricate to calculate.');
    const via = c => {
      this.fix(a, c, tags, depth + 1);
      this.fix(c, b, tags, depth + 1);
    };
    const own = this.edgeBetween(a, b);
    if (own >= 0) return this.setTags(own, toggled(this.tags[own] ?? [], tags));
    let e = -1;
    for (const start of this.around(a)) {
      const [right, left] = [this.corner[nextOf(start)], this.corner[previousOf(start)]],
        [r, l] = [this.sideOf(a, b, right), this.sideOf(a, b, left)],
        isAhead = c => (this.x[c] - this.x[a]) * (this.x[b] - this.x[a]) + (this.y[c] - this.y[a]) * (this.y[b] - this.y[a]) > 0; // prettier-ignore
      if (r === 0 && isAhead(right)) return via(right);
      if (r < 0 && l > 0) e = nextOf(start);
    }
    const crossed = [];
    for (;;) {
      if (this.tags[e]) {
        const c = this.crossing(a, b, e);
        return c === a || c === b ? this.fix(a, b, tags, depth + 1) : via(c);
      }
      crossed.push(this.ends(e));
      const f = this.twin[e],
        d = this.corner[previousOf(f)];
      if (d === b) break;
      const s = this.sideOf(a, b, d);
      if (s === 0) return via(d);
      e = s > 0 ? nextOf(f) : previousOf(f); // e always runs from the right of the line to its left
    }
    const fresh = [];
    for (let left = 200 + 20 * crossed.length ** 2; crossed.length; left--) {
      if (!left) throw new Error('These shapes are too intricate to calculate.');
      const [p, q] = crossed.shift(),
        edge = this.flip(this.edgeBetween(p, q));
      if (edge < 0) crossed.push([p, q]);
      else {
        const [c, d] = this.ends(edge),
          isAcross = ![a, b].includes(c) && ![a, b].includes(d) && this.sideOf(a, b, c) > 0 !== this.sideOf(a, b, d) > 0; // prettier-ignore
        (isAcross ? crossed : fresh).push([c, d]);
      }
    }
    this.setTags(this.edgeBetween(a, b), tags);
    for (const [c, d] of fresh) {
      const edge = this.edgeBetween(c, d);
      if (edge >= 0) this.settle([edge]);
    }
  }
  // The point where the line from a to b crosses a fixed edge. If there is one close by already, both go through that
  crossing(a, b, e) {
    const [c, d] = this.ends(e),
      [s, t] = [Math.abs(this.sideOf(a, b, c)), Math.abs(this.sideOf(a, b, d))],
      share = s / (s + t),
      [x, y] = [this.x, this.y].map(axis => Math.round(axis[c] + share * (axis[d] - axis[c]))),
      distance = v => Math.hypot(this.x[v] - x, this.y[v] - y),
      beside = [this.corner[previousOf(e)], this.corner[previousOf(this.twin[e])]],
      nearest = [a, b, c, d, ...beside].reduce((v, w) => (distance(w) < distance(v) ? w : v)),
      n = distance(nearest) < SAME_POINT ? -1 : this.splitEdge(e, x, y);
    if (n >= 0) return n;
    if (nearest !== c && nearest !== d) {
      const own = this.tags[e];
      this.setTags(e, null);
      this.fix(c, nearest, own);
      this.fix(nearest, d, own);
    }
    return nearest;
  }

  // Fixes closed outlines, [[x, y], ...] each, with their numbers from first on. Points closer than reach are one point, and an
  // edge goes through every point that it passes as closely
  addOutlines(outlines, first, reach) {
    const known = [],
      pointAt = ([x, y]) => {
        const own = known.find(n => Math.hypot(this.x[n] - x, this.y[n] - y) <= reach);
        if (own !== undefined) return own;
        const n = this.insert(Math.round(x), Math.round(y));
        known.push(n);
        return n;
      },
      loops = outlines.map(points => points.map(pointAt));
    loops.forEach((loop, n) =>
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length];
        if (a === b) return;
        const [ax, ay] = [this.x[a], this.y[a]],
          [dx, dy] = [this.x[b] - ax, this.y[b] - ay],
          length = Math.hypot(dx, dy),
          passed = [];
        for (const c of known) {
          const [px, py] = [this.x[c] - ax, this.y[c] - ay],
            along = (px * dx + py * dy) / length;
          if (c !== a && c !== b && along > 0 && along < length && Math.abs(px * dy - py * dx) <= reach * length) passed.push({ c, along }); // prettier-ignore
        }
        passed.sort((p, q) => p.along - q.along);
        [a, ...passed.map(({ c }) => c)].forEach((c, k, chain) => this.fix(c, chain[k + 1] ?? b, [first + n]));
      }),
    );
  }

  // The point there, a new one if there is none within reach. One that is as close to a fixed edge comes to lie on that
  pointNear(x, y, reach) {
    let best = null;
    this.tags.forEach((tags, e) => {
      if (!tags || this.twin[e] < e) return;
      const [a, b] = this.ends(e),
        [dx, dy] = [this.x[b] - this.x[a], this.y[b] - this.y[a]],
        share = clamp(((x - this.x[a]) * dx + (y - this.y[a]) * dy) / (dx * dx + dy * dy), 0, 1),
        spot = [this.x[a] + share * dx, this.y[a] + share * dy],
        far = Math.hypot(spot[0] - x, spot[1] - y);
      if (far <= reach && (!best || far < best.far)) best = { e, far, spot };
    });
    if (!best) return this.insert(Math.round(x), Math.round(y));
    const isClose = c => Math.hypot(this.x[c] - x, this.y[c] - y) <= reach,
      [a, b] = this.ends(best.e);
    if (isClose(a) || isClose(b)) return isClose(a) ? a : b;
    const n = this.splitEdge(best.e, ...best.spot.map(Math.round));
    return n >= 0 ? n : this.insert(Math.round(x), Math.round(y));
  }

  // Gives every triangle what the outlines round it say. partFor(numbers of the outlines that it is in)
  fill(partFor) {
    const inside = Array(this.part.length).fill(null),
      queue = [triangleOf(this.edgeFrom[0])]; // at a corner of the rectangle
    inside[queue[0]] = [];
    for (const t of queue)
      for (let e = 3 * t; e < 3 * t + 3; e++) {
        const next = triangleOf(this.twin[e]);
        if (this.twin[e] < 0 || inside[next]) continue;
        inside[next] = this.tags[e] ? toggled(inside[t], this.tags[e]) : inside[t];
        queue.push(next);
      }
    inside.forEach((list, t) => (this.part[t] = partFor(list)));
  }
  // Triangles that hang together without a fixed edge between them, from one on. isIn: whether another belongs to them too
  flood(start, isIn, stopsAt = e => !!this.tags[e]) {
    const seen = new Set([start]);
    for (const t of seen)
      for (let e = 3 * t; e < 3 * t + 3; e++) {
        const next = triangleOf(this.twin[e]);
        if (this.twin[e] >= 0 && !stopsAt(e) && !seen.has(next) && isIn(next)) seen.add(next);
      }
    return [...seen];
  }
  middleOf(t) {
    const corners = this.corner.slice(3 * t, 3 * t + 3);
    return [this.x, this.y].map(axis => (axis[corners[0]] + axis[corners[1]] + axis[corners[2]]) / 3);
  }
  areaOf(t) {
    return this.sideOf(this.corner[3 * t], this.corner[3 * t + 1], this.corner[3 * t + 2]) / 2;
  }

  // Cuts the edges of some triangles until none is longer than size(x, y) there. A thin layer is only cut across, because
  // quadratic elements do not mind long triangles
  refine(isIn, size) {
    const stack = this.part.flatMap((_, t) => (isIn(t) ? [t] : []));
    while (stack.length) {
      const t = stack.pop();
      let worst = 1,
        at = -1;
      for (let e = 3 * t; e < 3 * t + 3; e++) {
        const [a, b] = this.ends(e),
          tooLong = this.lengthOf(e) / size((this.x[a] + this.x[b]) / 2, (this.y[a] + this.y[b]) / 2) / (this.tags[e] ? 1 : FREE_EDGE); // prettier-ignore
        // a fixed edge goes first
        if (tooLong > 1 && (at < 0 || (this.tags[e] && !this.tags[at]) || (tooLong > worst && !this.tags[e] === !this.tags[at]))) [worst, at] = [tooLong, e]; // prettier-ignore
      }
      if (at < 0) continue;
      const [a, b] = this.ends(at),
        n = this.splitEdge(at, Math.round((this.x[a] + this.x[b]) / 2), Math.round((this.y[a] + this.y[b]) / 2));
      if (n < 0) continue;
      for (const e of this.around(n)) if (isIn(triangleOf(e))) stack.push(triangleOf(e));
    }
  }
}
const SAME_POINT = 20; // units, a crossing this close to a point is that point
const FREE_EDGE = 1.4; // by how much an edge inside a material may be longer than one that is fixed

// Conductance between the six nodes of a triangle with quadratic temperatures: its corners, and then the middles of the edges
// 0 to 1, 1 to 2 and 2 to 0. Exact with the three points in the middles of the edges
const MIDDLES = [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]; // prettier-ignore
const SHAPE_SLOPES = MIDDLES.map(L => [
  ...[0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? 4 * L[i] - 1 : 0))),
  ...[[0, 1], [1, 2], [2, 0]].map(([i, j]) => [0, 1, 2].map(n => 4 * ((n === i ? L[j] : 0) + (n === j ? L[i] : 0)))), // prettier-ignore
]);
function triangleMatrix(X, Y) {
  const area = ((X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])) / 2,
    gx = [Y[1] - Y[2], Y[2] - Y[0], Y[0] - Y[1]],
    gy = [X[2] - X[1], X[0] - X[2], X[1] - X[0]],
    K = Array.from({ length: 6 }, () => new Float64Array(6)),
    dot = (d, g) => d[0] * g[0] + d[1] * g[1] + d[2] * g[2];
  for (const slopes of SHAPE_SLOPES) {
    const along = slopes.map(d => [dot(d, gx), dot(d, gy)]);
    for (let a = 0; a < 6; a++) for (let b = 0; b <= a; b++) K[a][b] += (along[a][0] * along[b][0] + along[a][1] * along[b][1]) / (12 * area); // prettier-ignore
  }
  return K;
}
// Numbers the nodes so that those which share a triangle are close together (Cuthill and McKee, reversed)
function closeNumbers(count, elements) {
  const beside = Array.from({ length: count }, () => new Set());
  for (const nodes of elements) for (const a of nodes) for (const b of nodes) if (a !== b) beside[a].add(b);
  const order = [],
    seen = new Uint8Array(count),
    // everything that hangs together with a node, layer by layer
    walk = (start, seen) => {
      const list = [start];
      seen[start] = 1;
      for (const n of list)
        for (const next of [...beside[n]].filter(m => !seen[m]).sort((a, b) => beside[a].size - beside[b].size)) {
          seen[next] = 1;
          list.push(next);
        }
      return list;
    };
  for (let n = 0; n < count; n++) {
    if (seen[n]) continue;
    let start = n;
    for (let i = 0; i < 2; i++) start = walk(start, Uint8Array.from(seen)).at(-1); // begin at a far end
    order.push(...walk(start, seen));
  }
  const number = new Int32Array(count);
  order.reverse().forEach((n, at) => (number[n] = at));
  return number;
}

// Gets the materials of a net ready to be solved. unit: metres for each unit of length
// airAt(e): the air on the other side of a half-edge of a material, or null where no heat enters
// Returns { xy of the nodes in m, elements: [{ t, nodes }], surfaces, solve(filmOf) }. solve returns { T, surfaces } as solvePlane() does
function heatNet(net, unit, airAt) {
  const pointNode = new Map(),
    middleNode = new Map(),
    xy = [],
    elements = [],
    surfaces = [],
    add = (x, y) => xy.push([x * unit, y * unit]) - 1,
    nodeOf = c => {
      if (!pointNode.has(c)) pointNode.set(c, add(net.x[c], net.y[c]));
      return pointNode.get(c);
    },
    middleOf = e => {
      const key = Math.max(e, net.twin[e]),
        [a, b] = net.ends(e);
      if (!middleNode.has(key)) middleNode.set(key, add((net.x[a] + net.x[b]) / 2, (net.y[a] + net.y[b]) / 2));
      return middleNode.get(key);
    };
  net.part.forEach((part, t) => {
    if (!(part?.k > 0)) return;
    const edges = [3 * t, 3 * t + 1, 3 * t + 2],
      nodes = [...edges.map(e => nodeOf(net.corner[e])), ...edges.map(middleOf)];
    elements.push({ t, nodes });
    edges.forEach((e, i) => {
      const other = net.twin[e] < 0 ? null : net.part[triangleOf(net.twin[e])];
      if (other?.k > 0) return;
      const air = airAt(e);
      if (!air) return;
      const [a, b] = net.ends(e),
        length = net.lengthOf(e);
      surfaces.push({ air, solid: part, nodes: [nodes[i], nodes[3 + i], nodes[(i + 1) % 3]], length: length * unit, normal: [(net.y[b] - net.y[a]) / length, (net.x[a] - net.x[b]) / length] }); // prettier-ignore
    });
  });
  const number = closeNumbers(xy.length, elements.map(({ nodes }) => nodes)), // prettier-ignore
    first = Array.from(xy, (_, r) => r);
  for (const { nodes } of elements) {
    const rows = nodes.map(n => number[n]),
      least = Math.min(...rows);
    for (const r of rows) first[r] = Math.min(first[r], least);
  }
  function solve(filmOf) {
    const A = new Skyline(first),
      q = new Float64Array(xy.length),
      add = (a, b, value) => A.add(Math.max(number[a], number[b]), Math.min(number[a], number[b]), value);
    for (const { t, nodes } of elements) {
      const K = triangleMatrix(...[0, 1].map(axis => nodes.slice(0, 3).map(n => xy[n][axis])));
      for (let a = 0; a < 6; a++) for (let b = 0; b <= a; b++) add(nodes[a], nodes[b], K[a][b] * net.part[t].k);
    }
    const films = surfaces.map(({ air, solid, normal }) => filmOf(air, solid, normal));
    surfaces.forEach(({ air, nodes: [a, m, b], length }, n) => {
      const g = length / films[n] / 30;
      for (const [p, r, share] of [[a, a, 4], [b, b, 4], [m, m, 16], [a, m, 2], [b, m, 2], [a, b, -1]]) add(p, r, share * g); // prettier-ignore
      for (const [p, share] of [[a, 5], [m, 20], [b, 5]]) q[number[p]] += share * g * air.air; // prettier-ignore
    });
    A.solve(q);
    const T = Float64Array.from(number, r => q[r]);
    return {
      T,
      xy,
      surfaces: surfaces.map((s, n) => ({ ...s, R: films[n], flow: (s.length / films[n]) * (s.air.air - (T[s.nodes[0]] + 4 * T[s.nodes[1]] + T[s.nodes[2]]) / 6) })), // prettier-ignore
    };
  }
  return { xy, elements, surfaces, solve };
}
