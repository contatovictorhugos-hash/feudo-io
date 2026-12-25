import { WORLD_SIZE, GRID_SIZE, CELL_SIZE, BUILDINGS, AGES } from './config.js';

function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export class World {
  constructor() {
    this.size = WORLD_SIZE;
    this.gridSize = GRID_SIZE;
    this.cellSize = CELL_SIZE;

    this.ownerGrid = new Int32Array(GRID_SIZE * GRID_SIZE);
    this.territoryCells = new Map();
    this.territoryEdges = new Map();
    this.territoryDirty = true;

    this.fertileZones = [];
    this.nodes = [];
    this.contours = [];
    this.meadowFlecks = [];
    this.nextNodeId = 1;

    this.generate();
  }

  generate() {
    this.fertileZones = [];
    this.nodes = [];
    this.contours = [];
    this.meadowFlecks = [];
    this.nextNodeId = 1;

    const center = this.size * 0.5;

    for (let i = 0; i < 16; i++) {
      this.contours.push({
        x: 350 + Math.random() * (this.size - 700),
        y: 350 + Math.random() * (this.size - 700),
        rx: 180 + Math.random() * 280,
        ry: 150 + Math.random() * 240,
        rot: Math.random() * Math.PI,
      });
    }

    for (let i = 0; i < 360; i++) {
      this.meadowFlecks.push({
        x: Math.random() * this.size,
        y: Math.random() * this.size,
        size: 2 + Math.random() * 4.5,
        kind: Math.random() < 0.16 ? 'flower' : 'grass',
        hue: Math.random() < 0.5 ? '#82a05b' : '#536f38',
      });
    }

    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const dist = 420 + Math.random() * 980;
      this.fertileZones.push({
        x: Math.max(240, Math.min(this.size - 240, center + Math.cos(angle) * dist)),
        y: Math.max(240, Math.min(this.size - 240, center + Math.sin(angle) * dist)),
        rx: 95 + Math.random() * 75,
        ry: 70 + Math.random() * 55,
        rot: Math.random() * Math.PI,
      });
    }

    // Contested golden heart at center of the valley
    this.spawnCluster(center, center, 'gold', 7, 130, 320);

    // Mid-ring gold veins
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.25;
      const dist = 700 + Math.random() * 420;
      this.spawnCluster(
        center + Math.cos(angle) * dist,
        center + Math.sin(angle) * dist,
        'gold',
        4,
        75,
        240
      );
    }

    // Outer-ring starter gold deposits
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2 + 0.35;
      const dist = 1140 + Math.random() * 140;
      this.spawnCluster(
        center + Math.cos(angle) * dist,
        center + Math.sin(angle) * dist,
        'gold',
        2,
        50,
        190
      );
    }

    for (let i = 0; i < 18; i++) {
      const px = 220 + Math.random() * (this.size - 440);
      const py = 220 + Math.random() * (this.size - 440);
      this.spawnCluster(px, py, 'stone', 3 + Math.floor(Math.random() * 3), 72, 220);
    }

    for (let i = 0; i < 36; i++) {
      const px = 160 + Math.random() * (this.size - 320);
      const py = 160 + Math.random() * (this.size - 320);
      if (Math.hypot(px - center, py - center) < 190) continue;
      this.spawnCluster(px, py, 'wood', 6 + Math.floor(Math.random() * 5), 110, 120);
    }

    for (let i = 0; i < 20; i++) {
      const px = 200 + Math.random() * (this.size - 400);
      const py = 200 + Math.random() * (this.size - 400);
      this.spawnCluster(px, py, 'food', 3 + Math.floor(Math.random() * 2), 62, 130);
    }
  }

  spawnCluster(cx, cy, type, count, spread, maxAmount, avoidPoint = null, avoidRadius = 0) {
    const avoidSq = avoidRadius * avoidRadius;
    for (let i = 0; i < count; i++) {
      let placed = false;
      for (let tries = 0; tries < 6 && !placed; tries++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * spread;
        const x = Math.max(90, Math.min(this.size - 90, cx + Math.cos(angle) * dist));
        const y = Math.max(90, Math.min(this.size - 90, cy + Math.sin(angle) * dist));
        if (avoidPoint && distSq(x, y, avoidPoint.x, avoidPoint.y) < avoidSq) continue;

        const radius = type === 'wood' ? 14 : type === 'stone' ? 16 : type === 'gold' ? 15 : 11;
        const minSpacing = radius * 1.95;

        let overlaps = false;
        for (const n of this.nodes) {
          if (distSq(x, y, n.x, n.y) < minSpacing * minSpacing) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        this.nodes.push({
          id: this.nextNodeId++,
          type,
          x,
          y,
          amount: maxAmount,
          maxAmount,
          radius,
          variant: Math.floor(Math.random() * 3),
          regrowTimer: 0,
        });
        placed = true;
      }
    }
  }

  ensureStarterResources(x, y) {
    // Clear pre-existing nodes sitting on top of the keep footprint first
    this.nodes = this.nodes.filter((n) => distSq(n.x, n.y, x, y) > 96 * 96);

    const ring = [
      { type: 'wood', dist: 165, angle: 0.4, count: 4, amount: 120 },
      { type: 'food', dist: 155, angle: 2.0, count: 3, amount: 130 },
      { type: 'stone', dist: 195, angle: 3.7, count: 2, amount: 220 },
      { type: 'gold', dist: 230, angle: 5.2, count: 2, amount: 190 },
    ];
    const keepPt = { x, y };
    for (const item of ring) {
      const existing = this.countNodesNear(x, y, item.type, item.dist + 130);
      if (existing < item.count) {
        const cx = Math.max(120, Math.min(this.size - 120, x + Math.cos(item.angle) * item.dist));
        const cy = Math.max(120, Math.min(this.size - 120, y + Math.sin(item.angle) * item.dist));
        this.spawnCluster(cx, cy, item.type, item.count - existing, 52, item.amount, keepPt, 102);
      }
    }
  }

  update(dt) {
    for (const node of this.nodes) {
      if (node.amount <= 0 && node.type === 'wood') {
        node.regrowTimer += dt;
        if (node.regrowTimer > 55) {
          node.amount = Math.round(node.maxAmount * 0.7);
          node.regrowTimer = 0;
        }
      } else if (node.amount <= 0 && node.type === 'food') {
        node.regrowTimer += dt;
        if (node.regrowTimer > 65) {
          node.amount = Math.round(node.maxAmount * 0.75);
          node.regrowTimer = 0;
        }
      }
    }
  }

  isFertile(x, y) {
    for (const z of this.fertileZones) {
      const dx = x - z.x;
      const dy = y - z.y;
      const cos = Math.cos(-z.rot);
      const sin = Math.sin(-z.rot);
      const lx = (dx * cos - dy * sin) / z.rx;
      const ly = (dx * sin + dy * cos) / z.ry;
      if (lx * lx + ly * ly <= 1) return true;
    }
    return false;
  }

  countNodesNear(x, y, type, radius) {
    const rSq = radius * radius;
    let count = 0;
    for (const n of this.nodes) {
      if (n.type === type && n.amount > 0 && distSq(x, y, n.x, n.y) <= rSq) {
        count += 1;
      }
    }
    return count;
  }

  findNearestNode(x, y, type = null, preferOwnerId = null) {
    let best = null;
    let bestScore = Infinity;

    for (const n of this.nodes) {
      if (n.amount <= 0) continue;
      if (type && n.type !== type) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      let score = d;
      if (preferOwnerId !== null) {
        const owner = this.getOwnerAt(n.x, n.y);
        if (owner === preferOwnerId) score *= 0.75;
        else if (owner !== 0) score *= 1.65;
      }
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  getOwnerAt(x, y) {
    const gx = Math.floor(x / this.cellSize);
    const gy = Math.floor(y / this.cellSize);
    if (gx < 0 || gy < 0 || gx >= this.gridSize || gy >= this.gridSize) return 0;
    return this.ownerGrid[gy * this.gridSize + gx];
  }

  isInsideTerritory(kingdomId, x, y, extraMargin = 0) {
    if (x < 40 || y < 40 || x > this.size - 40 || y > this.size - 40) return false;
    if (this.getOwnerAt(x, y) === kingdomId) return true;
    if (extraMargin <= 0) return false;

    const rCells = Math.ceil(extraMargin / this.cellSize);
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    const mSq = extraMargin * extraMargin;

    for (let dy = -rCells; dy <= rCells; dy++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx < 0 || gy < 0 || gx >= this.gridSize || gy >= this.gridSize) continue;
        if (this.ownerGrid[gy * this.gridSize + gx] === kingdomId) {
          const cellX = (gx + 0.5) * this.cellSize;
          const cellY = (gy + 0.5) * this.cellSize;
          if (distSq(x, y, cellX, cellY) <= mSq) return true;
        }
      }
    }
    return false;
  }

  markTerritoryDirty() {
    this.territoryDirty = true;
  }

  recomputeTerritory(kingdoms, buildings) {
    const livingIds = new Set();
    const kingdomMap = new Map();
    for (const k of kingdoms) {
      k.territoryCells = 0;
      if (k.alive) {
        livingIds.add(k.id);
        kingdomMap.set(k.id, k);
      }
    }

    const anchors = [];
    for (const b of buildings) {
      if (b.hp <= 0 || !livingIds.has(b.kingdomId)) continue;
      const def = BUILDINGS[b.type];
      if (!def.territoryRadius) continue;
      const k = kingdomMap.get(b.kingdomId);
      const radius = b.type === 'keep' && k && AGES[k.age || 1]
        ? AGES[k.age || 1].keepTerritoryRadius
        : def.territoryRadius;
      anchors.push({
        kingdomId: b.kingdomId,
        x: b.x,
        y: b.y,
        radius,
        radiusSq: radius * radius,
        weight: def.territoryWeight || 1.0,
      });
    }

    this.ownerGrid.fill(0);
    this.territoryCells = new Map();
    this.territoryEdges = new Map();

    for (const id of livingIds) {
      this.territoryCells.set(id, []);
      this.territoryEdges.set(id, []);
    }

    const gs = this.gridSize;
    const cs = this.cellSize;

    for (let gy = 0; gy < gs; gy++) {
      const cy = (gy + 0.5) * cs;
      for (let gx = 0; gx < gs; gx++) {
        const cx = (gx + 0.5) * cs;
        let bestOwner = 0;
        let bestScore = 0;

        for (let i = 0; i < anchors.length; i++) {
          const a = anchors[i];
          const dSq = distSq(cx, cy, a.x, a.y);
          if (dSq >= a.radiusSq) continue;
          const falloff = 1 - Math.sqrt(dSq) / a.radius;
          const score = falloff * a.weight;
          if (score > bestScore) {
            bestScore = score;
            bestOwner = a.kingdomId;
          }
        }

        if (bestOwner !== 0 && bestScore > 0.03) {
          this.ownerGrid[gy * gs + gx] = bestOwner;
          this.territoryCells.get(bestOwner).push({ gx, gy });
          const k = kingdomMap.get(bestOwner);
          k.territoryCells += 1;
          if (k.territoryCells > k.stats.maxTerritory) {
            k.stats.maxTerritory = k.territoryCells;
          }
        }
      }
    }

    for (let gy = 0; gy < gs; gy++) {
      for (let gx = 0; gx < gs; gx++) {
        const owner = this.ownerGrid[gy * gs + gx];
        if (owner === 0) continue;
        const edges = this.territoryEdges.get(owner);
        const x = gx * cs;
        const y = gy * cs;

        if (gy === 0 || this.ownerGrid[(gy - 1) * gs + gx] !== owner) {
          edges.push({ x1: x, y1: y, x2: x + cs, y2: y });
        }
        if (gy === gs - 1 || this.ownerGrid[(gy + 1) * gs + gx] !== owner) {
          edges.push({ x1: x, y1: y + cs, x2: x + cs, y2: y + cs });
        }
        if (gx === 0 || this.ownerGrid[gy * gs + (gx - 1)] !== owner) {
          edges.push({ x1: x, y1: y, x2: x, y2: y + cs });
        }
        if (gx === gs - 1 || this.ownerGrid[gy * gs + (gx + 1)] !== owner) {
          edges.push({ x1: x + cs, y1: y, x2: x + cs, y2: y + cs });
        }
      }
    }

    this.territoryDirty = false;
  }

  findBestSpawnPoint(existingKeeps = []) {
    const margin = 360;
    const center = this.size * 0.5;
    let bestPoint = { x: margin + 200, y: margin + 200 };
    let bestScore = -Infinity;

    for (let i = 0; i < 48; i++) {
      const x = margin + Math.random() * (this.size - margin * 2);
      const y = margin + Math.random() * (this.size - margin * 2);

      const dCenter = Math.hypot(x - center, y - center);
      if (dCenter < 520) continue;

      let minDist = Infinity;
      for (const keep of existingKeeps) {
        const d = Math.hypot(x - keep.x, y - keep.y);
        if (d < minDist) minDist = d;
      }
      if (existingKeeps.length === 0) {
        minDist = dCenter > 700 ? 1000 : dCenter;
      }

      const ringPref = 1 - Math.abs(dCenter - 1020) / 1100;
      const score = minDist + ringPref * 240;

      if (score > bestScore) {
        bestScore = score;
        bestPoint = { x, y };
      }
    }
    return bestPoint;
  }
}
