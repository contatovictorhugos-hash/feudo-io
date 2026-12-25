import { BUILDINGS, WORLD_SIZE } from './config.js';

export class WorldRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.time = 0;

    this.cachedTerritoryVersion = -1;
    this.cachedLoops = new Map();

    this.weatherParticles = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      speedX: (Math.random() - 0.5) * 0.025,
      speedY: 0.03 + Math.random() * 0.055,
      size: 1.4 + Math.random() * 2.4,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  ensureTerritoryLoops(world) {
    if (this.cachedTerritoryVersion === world.territoryVersion) return;
    this.cachedTerritoryVersion = world.territoryVersion;
    this.cachedLoops = new Map();

    const key = (x, y) => `${Math.round(x)},${Math.round(y)}`;
    for (const [kingdomId, edges] of world.territoryEdges.entries()) {
      const adj = new Map();
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const k1 = key(e.x1, e.y1);
        const k2 = key(e.x2, e.y2);
        if (!adj.has(k1)) adj.set(k1, []);
        if (!adj.has(k2)) adj.set(k2, []);
        adj.get(k1).push({ x: e.x2, y: e.y2, idx: i });
        adj.get(k2).push({ x: e.x1, y: e.y1, idx: i });
      }

      const used = new Uint8Array(edges.length);
      const loops = [];
      for (let i = 0; i < edges.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        const e = edges[i];
        const pts = [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
        let curX = e.x2;
        let curY = e.y2;

        let guard = 0;
        while (guard++ < 4000) {
          const list = adj.get(key(curX, curY));
          if (!list) break;
          let next = null;
          for (const cand of list) {
            if (!used[cand.idx]) {
              next = cand;
              break;
            }
          }
          if (!next) break;
          used[next.idx] = 1;
          pts.push({ x: next.x, y: next.y });
          curX = next.x;
          curY = next.y;
          if (Math.hypot(curX - e.x1, curY - e.y1) < 1) break;
        }
        if (pts.length >= 4) loops.push(pts);
      }
      this.cachedLoops.set(kingdomId, loops);
    }
  }

  traceChamferedLoop(ctx, pts, chamfer = 18) {
    const n = pts.length;
    if (n < 3) return;
    const isClosed = Math.hypot(pts[0].x - pts[n - 1].x, pts[0].y - pts[n - 1].y) < 2;
    const count = isClosed ? n - 1 : n;

    const simp = [];
    for (let i = 0; i < count; i++) {
      const prev = pts[(i - 1 + count) % count];
      const curr = pts[i];
      const next = pts[(i + 1) % count];
      const dx1 = curr.x - prev.x;
      const dy1 = curr.y - prev.y;
      const dx2 = next.x - curr.x;
      const dy2 = next.y - curr.y;
      if (!isClosed && (i === 0 || i === count - 1)) {
        simp.push(curr);
        continue;
      }
      if (Math.abs(dx1 * dy2 - dy1 * dx2) > 1) simp.push(curr);
    }
    const m = simp.length;
    if (m < 3) return;

    for (let i = 0; i < m; i++) {
      const prev = simp[(i - 1 + m) % m];
      const curr = simp[i];
      const next = simp[(i + 1) % m];
      const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
      const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
      const r = Math.min(chamfer, d1 * 0.42, d2 * 0.42);
      const p1x = curr.x - ((curr.x - prev.x) / (d1 || 1)) * r;
      const p1y = curr.y - ((curr.y - prev.y) / (d1 || 1)) * r;
      const p2x = curr.x + ((next.x - curr.x) / (d2 || 1)) * r;
      const p2y = curr.y + ((next.y - curr.y) / (d2 || 1)) * r;

      if (i === 0) ctx.moveTo(p1x, p1y);
      else ctx.lineTo(p1x, p1y);
      ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
    }
    if (isClosed) ctx.closePath();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  screenToWorld(sx, sy, camera) {
    return {
      x: (sx - this.width * 0.5) / camera.zoom + camera.x,
      y: (sy - this.height * 0.5) / camera.zoom + camera.y,
    };
  }

  worldToScreen(wx, wy, camera) {
    return {
      x: (wx - camera.x) * camera.zoom + this.width * 0.5,
      y: (wy - camera.y) * camera.zoom + this.height * 0.5,
    };
  }

  render(sim, state, dt = 0.016) {
    this.time += dt;
    const ctx = this.ctx;
    const cam = state.camera;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Outer parchment-stone abyss beyond map borders
    ctx.fillStyle = '#334029';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.translate(this.width * 0.5, this.height * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    const viewHalfW = (this.width * 0.5) / cam.zoom + 120;
    const viewHalfH = (this.height * 0.5) / cam.zoom + 120;
    const minX = cam.x - viewHalfW;
    const maxX = cam.x + viewHalfW;
    const minY = cam.y - viewHalfH;
    const maxY = cam.y + viewHalfH;

    // 1. Meadow base
    ctx.fillStyle = '#68874b';
    ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

    // Subtle sunlit gradient across the valley
    const grad = ctx.createRadialGradient(
      WORLD_SIZE * 0.5,
      WORLD_SIZE * 0.5,
      200,
      WORLD_SIZE * 0.5,
      WORLD_SIZE * 0.5,
      WORLD_SIZE * 0.68
    );
    grad.addColorStop(0, 'rgba(205, 198, 128, 0.14)');
    grad.addColorStop(0.55, 'rgba(104, 135, 75, 0)');
    grad.addColorStop(1, 'rgba(42, 62, 34, 0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

    // 2. Topographic contour rings
    this.drawContours(ctx, sim.world);

    // 3. Fertile soil patches
    this.drawFertileZones(ctx, sim.world);

    // 4. Meadow grass flecks & wildflowers
    this.drawMeadowFlecks(ctx, sim.world, minX, maxX, minY, maxY);

    // 5. Kingdom territory fills & crisp Manor-Lords-style borders
    this.drawTerritories(ctx, sim, state);

    // 6. Subtle world edge border frame
    ctx.strokeStyle = '#3b2f21';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, WORLD_SIZE - 10, WORLD_SIZE - 10);
    ctx.strokeStyle = '#a88a4c';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, WORLD_SIZE - 24, WORLD_SIZE - 24);

    // 7. Dirt footpaths connecting buildings to keep
    this.drawFootpaths(ctx, sim);

    // 8. Resource nodes (forests, berries, stone, gold)
    this.drawResourceNodes(ctx, sim.world, minX, maxX, minY, maxY);

    // 8b. Neutral / Captured Relic Shrines
    this.drawShrines(ctx, sim);

    // 8c. Golden dashed Allied Trade Routes
    this.drawAllianceRoutes(ctx, sim);

    // 9. Buildings
    const visibleBuildings = sim.buildings.filter(
      (b) => b.hp > 0 && b.x >= minX && b.x <= maxX && b.y >= minY && b.y <= maxY
    );
    visibleBuildings.sort((a, b) => a.y - b.y);
    for (const b of visibleBuildings) {
      const k = sim.getKingdom(b.kingdomId);
      if (k) this.drawBuilding(ctx, b, k, sim);
    }

    // 9b. Spawn Protection Shield Domes
    this.drawSpawnShields(ctx, sim);

    // 10. Units
    const visibleUnits = sim.units.filter(
      (u) => u.hp > 0 && u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY
    );
    visibleUnits.sort((a, b) => a.y - b.y);
    for (const u of visibleUnits) {
      const k = sim.getKingdom(u.kingdomId);
      if (k) this.drawUnit(ctx, u, k);
    }

    // 11. Projectiles (arrows & siege boulders)
    this.drawProjectiles(ctx, sim.projectiles);

    // 11a. Melee combat slash arcs
    for (const s of sim.slashArcs || []) {
      const pct = 1 - s.life / s.maxLife;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = Math.max(0, (1 - pct) * 0.85);
      ctx.strokeStyle = '#fff0b8';
      ctx.lineWidth = 3 * (1 - pct * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, -1.0 + pct * 0.35, 1.0 - pct * 0.2);
      ctx.stroke();
      ctx.restore();
    }

    // 11b. Rally/attack markers
    for (const m of sim.rallyMarkers || []) {
      const pct = 1 - m.life / m.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pct);
      ctx.strokeStyle = m.kind === 'attack' ? '#ff6a5c' : m.kind === 'defend' ? '#6ca8e6' : '#f2d06b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 10 + pct * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 12. Particles
    for (const p of sim.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 13. Floating popups
    ctx.textAlign = 'center';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    for (const f of sim.floatingTexts) {
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(18, 20, 22, 0.72)';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    // 14. Build placement ghost preview
    if (state.buildMode && state.hoverWorld && !sim.spectatorMode) {
      this.drawBuildGhost(ctx, sim, state.buildMode, state.hoverWorld);
    }

    // 14b. Permanent crisp Nameplates above every Keep (always shows AI Name!)
    this.drawKeepNameplates(ctx, sim, state);

    // 15. Neural Network Map Overlay (visible when inspector open & overlay enabled)
    if (state.showNeuralOverlay && state.neuralOpen) {
      this.drawNeuralOverlay(ctx, sim, state.inspectedKingdomId);
    }

    // 16. Restore to screen-space for seasonal atmosphere, vignette & selection box
    ctx.restore();

    this.drawAtmosphere(ctx, sim, dt);

    if (state.selectionBox) {
      const b = state.selectionBox;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const x = Math.min(b.x1, b.x2);
      const y = Math.min(b.y1, b.y2);
      const w = Math.abs(b.x2 - b.x1);
      const h = Math.abs(b.y2 - b.y1);
      ctx.fillStyle = 'rgba(201, 162, 75, 0.16)';
      ctx.strokeStyle = '#e6c873';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    // 17. Minimap
    this.renderMinimap(sim, state);
  }

  drawContours(ctx, world) {
    ctx.strokeStyle = 'rgba(48, 68, 36, 0.16)';
    ctx.lineWidth = 2;
    for (const c of world.contours) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, c.rx * 0.65, c.ry * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawFertileZones(ctx, world) {
    for (const z of world.fertileZones) {
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.rotate(z.rot);
      ctx.fillStyle = 'rgba(116, 98, 56, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(168, 146, 78, 0.28)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawMeadowFlecks(ctx, world, minX, maxX, minY, maxY) {
    for (const f of world.meadowFlecks) {
      if (f.x < minX || f.x > maxX || f.y < minY || f.y > maxY) continue;
      if (f.kind === 'flower') {
        ctx.fillStyle = '#e7db9e';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = f.hue;
        ctx.globalAlpha = 0.42;
        ctx.fillRect(f.x, f.y, f.size, 2);
        ctx.globalAlpha = 1;
      }
    }
  }

  drawAtmosphere(ctx, sim, dt) {
    const season = sim.getCurrentSeason ? sim.getCurrentSeason() : { id: 'spring' };
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (season.id === 'winter') {
      ctx.fillStyle = 'rgba(140, 175, 210, 0.08)';
      ctx.fillRect(0, 0, this.width, this.height);
    } else if (season.id === 'harvest') {
      ctx.fillStyle = 'rgba(235, 185, 78, 0.055)';
      ctx.fillRect(0, 0, this.width, this.height);
    } else if (season.id === 'goldrush') {
      ctx.fillStyle = 'rgba(245, 200, 66, 0.06)';
      ctx.fillRect(0, 0, this.width, this.height);
    }

    const count = season.id === 'winter' ? 46 : season.id === 'spring' ? 18 : 26;
    const pColor = season.id === 'winter'
      ? 'rgba(235, 244, 255, 0.52)'
      : season.id === 'goldrush' || season.id === 'harvest'
        ? 'rgba(248, 222, 126, 0.34)'
        : 'rgba(245, 240, 210, 0.24)';
    ctx.fillStyle = pColor;

    for (let i = 0; i < count; i++) {
      const p = this.weatherParticles[i];
      p.x += (p.speedX + Math.sin(this.time * 0.8 + p.phase) * 0.008) * dt;
      p.y += p.speedY * (season.id === 'winter' ? 1.15 : 0.42) * dt;
      if (p.y > 1.02) {
        p.y = -0.02;
        p.x = Math.random();
      }
      if (p.x < -0.02) p.x = 1.02;
      if (p.x > 1.02) p.x = -0.02;
      ctx.beginPath();
      ctx.arc(p.x * this.width, p.y * this.height, p.size * (season.id === 'winter' ? 1.05 : 0.8), 0, Math.PI * 2);
      ctx.fill();
    }

    const vig = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.5,
      Math.min(this.width, this.height) * 0.34,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(14, 18, 12, 0.32)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.restore();
  }

  drawTerritories(ctx, sim, state) {
    this.ensureTerritoryLoops(sim.world);
    for (const k of sim.kingdoms) {
      if (!k.alive) continue;
      const loops = this.cachedLoops.get(k.id);
      if (!loops || loops.length === 0) continue;

      const isInspected = state.neuralOpen && state.inspectedKingdomId === k.id;

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const pts of loops) {
        this.traceChamferedLoop(ctx, pts, 24);
      }

      ctx.fillStyle = k.color.primary;
      ctx.globalAlpha = isInspected ? 0.23 : 0.14;
      ctx.fill('evenodd');

      ctx.globalAlpha = isInspected ? 0.96 : 0.82;
      ctx.strokeStyle = k.color.dark;
      ctx.lineWidth = isInspected ? 6.5 : 4.5;
      ctx.stroke();

      ctx.strokeStyle = k.color.light;
      ctx.lineWidth = isInspected ? 2.6 : 1.9;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawShrines(ctx, sim) {
    for (const s of sim.world.shrines || []) {
      const owner = s.ownerId ? sim.getKingdom(s.ownerId) : null;
      const ringColor = owner ? owner.color.light : '#f2c744';
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 2.8 + s.id);

      // Outer rune aura
      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = 0.45 * pulse;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 44 + Math.sin(this.time * 2 + s.id) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Pedestal
      ctx.fillStyle = '#5f615d';
      ctx.strokeStyle = '#252623';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing obelisk diamond
      ctx.fillStyle = ringColor;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 26);
      ctx.lineTo(s.x + 11, s.y - 6);
      ctx.lineTo(s.x, s.y + 8);
      ctx.lineTo(s.x - 11, s.y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Shrine label
      ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(18, 20, 22, 0.82)';
      const lbl = owner ? `✦ ${s.name} (${owner.name})` : `✦ ${s.name}`;
      const tw = ctx.measureText(lbl).width + 12;
      ctx.beginPath();
      ctx.roundRect(s.x - tw * 0.5, s.y + 24, tw, 18, 9);
      ctx.fill();
      ctx.fillStyle = owner ? owner.color.light : '#f5d77f';
      ctx.fillText(lbl, s.x, s.y + 36);
      ctx.restore();
    }
  }

  drawAllianceRoutes(ctx, sim) {
    for (const a of sim.alliances || []) {
      if (a.remaining <= 0) continue;
      const keepA = sim.getKeep(a.idA);
      const keepB = sim.getKeep(a.idB);
      if (!keepA || !keepB) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 208, 107, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 10]);
      ctx.lineDashOffset = this.time * 24;
      ctx.beginPath();
      ctx.moveTo(keepA.x, keepA.y);
      ctx.lineTo(keepB.x, keepB.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawSpawnShields(ctx, sim) {
    for (const k of sim.kingdoms) {
      if (!k.alive || k.spawnShieldTimer <= 0) continue;
      const keep = sim.getKeep(k.id);
      if (!keep) continue;
      const pulse = 0.72 + 0.28 * Math.sin(this.time * 3 + k.id);
      ctx.save();
      ctx.strokeStyle = `rgba(115, 214, 240, ${0.65 * pulse})`;
      ctx.fillStyle = `rgba(115, 214, 240, ${0.08 * pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(keep.x, keep.y, 128, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawKeepNameplates(ctx, sim, state) {
    for (const k of sim.kingdoms) {
      if (!k.alive) continue;
      const keep = sim.getKeep(k.id);
      if (!keep) continue;
      const eraRoman = k.age === 3 ? 'III' : k.age === 2 ? 'II' : 'I';
      const arch = k.brain ? k.brain.classifyArchetype() : null;
      const isInspected = state.neuralOpen && state.inspectedKingdomId === k.id;
      const shieldTxt = k.spawnShieldTimer > 0 ? ` · 🛡️${Math.ceil(k.spawnShieldTimer)}s` : '';
      const label = k.isPlayer
        ? `👑 ${k.name} · Era ${eraRoman}${shieldTxt}`
        : `${arch.icon} ${k.name} · Gen ${k.generation} · Era ${eraRoman}${shieldTxt}`;

      ctx.save();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(label).width + 20;
      const bx = keep.x;
      const by = keep.y - 62;

      ctx.fillStyle = isInspected ? 'rgba(32, 26, 14, 0.94)' : 'rgba(16, 19, 22, 0.9)';
      ctx.strokeStyle = isInspected ? '#f0d072' : k.color.light;
      ctx.lineWidth = isInspected ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.roundRect(bx - tw * 0.5, by - 12, tw, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = k.isPlayer ? '#fff2cc' : '#ebe3d0';
      ctx.textAlign = 'center';
      ctx.fillText(label, bx, by + 4);
      ctx.restore();
    }
  }

  drawFootpaths(ctx, sim) {
    ctx.strokeStyle = 'rgba(154, 129, 88, 0.36)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;

    for (const k of sim.kingdoms) {
      if (!k.alive) continue;
      const keep = sim.getKeep(k.id);
      if (!keep) continue;
      ctx.beginPath();
      for (const b of sim.buildings) {
        if (b.hp <= 0 || b.kingdomId !== k.id || b.type === 'keep') continue;
        if (Math.hypot(b.x - keep.x, b.y - keep.y) > 460) continue;
        ctx.moveTo(keep.x, keep.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
  }

  drawResourceNodes(ctx, world, minX, maxX, minY, maxY) {
    for (const n of world.nodes) {
      if (n.amount <= 0) continue;
      if (n.x < minX || n.x > maxX || n.y < minY || n.y > maxY) continue;
      const ratio = Math.max(0.45, n.amount / n.maxAmount);

      if (n.type === 'wood') {
        const r = n.radius * ratio;
        // Shadow
        ctx.fillStyle = 'rgba(20, 32, 16, 0.28)';
        ctx.beginPath();
        ctx.ellipse(n.x + 4, n.y + 7, r * 1.05, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        // Trunk
        ctx.fillStyle = '#5c4028';
        ctx.fillRect(n.x - 2.5, n.y - 2, 5, 10);
        // Layered foliage
        ctx.fillStyle = n.variant === 0 ? '#2f5728' : n.variant === 1 ? '#39662d' : '#437033';
        ctx.beginPath();
        ctx.arc(n.x, n.y - 4, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = n.variant === 0 ? '#467839' : '#528741';
        ctx.beginPath();
        ctx.arc(n.x - 3, n.y - 7, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (n.type === 'food') {
        const r = n.radius * ratio;
        ctx.fillStyle = 'rgba(20, 32, 16, 0.22)';
        ctx.beginPath();
        ctx.ellipse(n.x + 2, n.y + 5, r, r * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3f6e33';
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
        // Crimson berries
        ctx.fillStyle = '#c94343';
        for (let i = 0; i < 4; i++) {
          const a = i * 1.55 + n.variant;
          ctx.beginPath();
          ctx.arc(n.x + Math.cos(a) * r * 0.45, n.y + Math.sin(a) * r * 0.45, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (n.type === 'stone') {
        const r = n.radius * ratio;
        ctx.fillStyle = 'rgba(20, 24, 20, 0.26)';
        ctx.beginPath();
        ctx.ellipse(n.x + 4, n.y + 6, r * 1.05, r * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7e817d';
        ctx.beginPath();
        ctx.moveTo(n.x - r, n.y + 4);
        ctx.lineTo(n.x - r * 0.55, n.y - r * 0.78);
        ctx.lineTo(n.x + r * 0.45, n.y - r * 0.85);
        ctx.lineTo(n.x + r, n.y + 2);
        ctx.lineTo(n.x + r * 0.35, n.y + r * 0.68);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#a7aaa4';
        ctx.beginPath();
        ctx.moveTo(n.x - r * 0.5, n.y - r * 0.65);
        ctx.lineTo(n.x + r * 0.35, n.y - r * 0.7);
        ctx.lineTo(n.x + r * 0.2, n.y - 1);
        ctx.lineTo(n.x - r * 0.65, n.y);
        ctx.closePath();
        ctx.fill();
      } else if (n.type === 'gold') {
        const r = n.radius * ratio;
        ctx.fillStyle = 'rgba(28, 22, 12, 0.3)';
        ctx.beginPath();
        ctx.ellipse(n.x + 4, n.y + 6, r * 1.1, r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5e5645';
        ctx.beginPath();
        ctx.moveTo(n.x - r, n.y + 4);
        ctx.lineTo(n.x - r * 0.4, n.y - r * 0.85);
        ctx.lineTo(n.x + r * 0.55, n.y - r * 0.7);
        ctx.lineTo(n.x + r, n.y + 4);
        ctx.closePath();
        ctx.fill();
        // Shimmering gold vein flecks
        const pulse = 0.82 + 0.18 * Math.sin(this.time * 3.5 + n.id);
        ctx.fillStyle = `rgba(244, 199, 68, ${pulse})`;
        ctx.beginPath();
        ctx.arc(n.x - 4, n.y - 2, r * 0.34, 0, Math.PI * 2);
        ctx.arc(n.x + 4, n.y + 1, r * 0.28, 0, Math.PI * 2);
        ctx.arc(n.x + 1, n.y - 6, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawBuilding(ctx, b, kingdom) {
    const x = b.x;
    const y = b.y;
    const r = b.radius;
    const c = kingdom.color;

    // Ground shadow
    ctx.fillStyle = 'rgba(16, 20, 14, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x + 5, y + 8, r * 1.08, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    if (b.type === 'keep') {
      const age = kingdom.age || 1;

      if (age >= 2) {
        ctx.fillStyle = 'rgba(130, 128, 118, 0.42)';
        ctx.strokeStyle = age >= 3 ? '#d7b157' : '#57554d';
        ctx.lineWidth = age >= 3 ? 2.8 : 2.2;
        ctx.beginPath();
        ctx.arc(x, y, r + 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = age >= 3 ? '#9f9d94' : '#8b8a82';
      ctx.strokeStyle = age >= 3 ? '#6b5322' : '#3b3831';
      ctx.lineWidth = 2;
      ctx.fillRect(x - r, y - r * 0.85, r * 2, r * 1.7);
      ctx.strokeRect(x - r, y - r * 0.85, r * 2, r * 1.7);

      const corners = [
        [-r, -r * 0.85],
        [r, -r * 0.85],
        [-r, r * 0.85],
        [r, r * 0.85],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillStyle = '#a4a298';
        ctx.beginPath();
        ctx.arc(x + cx, y + cy, age >= 3 ? 12.5 : 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = age >= 2 ? '#c9a24b' : c.dark;
        ctx.beginPath();
        ctx.arc(x + cx, y + cy, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = c.primary;
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 16);
      ctx.lineTo(x, y - (age >= 3 ? 33 : 28));
      ctx.lineTo(x + 18, y - 16);
      ctx.lineTo(x + 18, y + 14);
      ctx.lineTo(x - 18, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const wave = Math.sin(this.time * 4 + b.id) * 3;
      ctx.strokeStyle = age >= 3 ? '#e6c264' : '#3d3020';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 26);
      ctx.lineTo(x, y - (age >= 3 ? 52 : 48));
      ctx.stroke();
      ctx.fillStyle = c.light;
      ctx.beginPath();
      ctx.moveTo(x, y - (age >= 3 ? 52 : 48));
      ctx.lineTo(x + 18, y - (age >= 3 ? 48 : 44) + wave);
      ctx.lineTo(x, y - (age >= 3 ? 41 : 37));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 1;
      ctx.stroke();
      if (age >= 3) {
        ctx.fillStyle = '#f2d06b';
        ctx.beginPath();
        ctx.arc(x, y - 53, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.type === 'house') {
      // Timber walls
      ctx.fillStyle = '#dfd4b8';
      ctx.strokeStyle = '#473624';
      ctx.lineWidth = 1.6;
      ctx.fillRect(x - 14, y - 9, 28, 22);
      ctx.strokeRect(x - 14, y - 9, 28, 22);
      // Terracotta pitched roof
      ctx.fillStyle = c.primary;
      ctx.beginPath();
      ctx.moveTo(x - 17, y - 8);
      ctx.lineTo(x, y - 22);
      ctx.lineTo(x + 17, y - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Door
      ctx.fillStyle = '#5c3c20';
      ctx.fillRect(x - 4, y + 3, 8, 10);
    } else if (b.type === 'lumber') {
      ctx.fillStyle = '#7e5531';
      ctx.strokeStyle = '#3b2615';
      ctx.lineWidth = 1.6;
      ctx.fillRect(x - 17, y - 10, 34, 22);
      ctx.strokeRect(x - 17, y - 10, 34, 22);
      // Stacked logs
      ctx.fillStyle = '#a37144';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x - 10 + i * 7, y + 10, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Roof
      ctx.fillStyle = '#5c462e';
      ctx.fillRect(x - 19, y - 16, 38, 10);
      ctx.strokeRect(x - 19, y - 16, 38, 10);
    } else if (b.type === 'farm') {
      // Golden wheat field plot
      ctx.fillStyle = '#6f5333';
      ctx.strokeStyle = '#3d2c19';
      ctx.lineWidth = 1.4;
      ctx.fillRect(x - 24, y - 18, 48, 36);
      ctx.strokeRect(x - 24, y - 18, 48, 36);
      ctx.strokeStyle = '#d9b54c';
      ctx.lineWidth = 3;
      for (let row = -12; row <= 12; row += 8) {
        ctx.beginPath();
        ctx.moveTo(x - 20, y + row);
        ctx.lineTo(x + 20, y + row);
        ctx.stroke();
      }
      // Mini windmill
      ctx.fillStyle = '#dfd4b8';
      ctx.beginPath();
      ctx.arc(x + 14, y - 12, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#473624';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.save();
      ctx.translate(x + 14, y - 12);
      ctx.rotate(this.time * 1.6 + b.id);
      ctx.strokeStyle = '#f2ead4';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 12);
      ctx.stroke();
      ctx.restore();
    } else if (b.type === 'quarry') {
      ctx.fillStyle = '#6d706b';
      ctx.strokeStyle = '#313330';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9aa09a';
      ctx.fillRect(x - 10, y - 8, 12, 10);
      ctx.fillRect(x + 2, y - 2, 10, 10);
      // Timber crane
      ctx.strokeStyle = '#5c3c20';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 14, y + 12);
      ctx.lineTo(x - 6, y - 18);
      ctx.lineTo(x + 12, y - 10);
      ctx.stroke();
    } else if (b.type === 'mine') {
      ctx.fillStyle = '#4b4539';
      ctx.strokeStyle = '#29241b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 20, Math.PI, 0);
      ctx.lineTo(x + 20, y + 14);
      ctx.lineTo(x - 20, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Mine tunnel arch
      ctx.fillStyle = '#1b1712';
      ctx.fillRect(x - 8, y - 2, 16, 16);
      // Timber beams
      ctx.strokeStyle = '#9c6e3b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x - 9, y - 3, 18, 17);
      // Gold cart gleam
      ctx.fillStyle = '#f2c744';
      ctx.beginPath();
      ctx.arc(x + 12, y + 9, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'barracks') {
      ctx.fillStyle = '#75746c';
      ctx.strokeStyle = '#33312b';
      ctx.lineWidth = 1.8;
      ctx.fillRect(x - 24, y - 16, 48, 34);
      ctx.strokeRect(x - 24, y - 16, 48, 34);
      // Banner roof stripe
      ctx.fillStyle = c.primary;
      ctx.fillRect(x - 24, y - 16, 48, 12);
      ctx.strokeRect(x - 24, y - 16, 48, 12);
      // Crossed swords emblem
      ctx.strokeStyle = '#f0e7d0';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 10);
      ctx.lineTo(x + 9, y - 2);
      ctx.moveTo(x + 9, y + 10);
      ctx.lineTo(x - 9, y - 2);
      ctx.stroke();
    } else if (b.type === 'tower') {
      ctx.fillStyle = '#96948a';
      ctx.strokeStyle = '#3b3831';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.primary;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
      // Crenellations
      ctx.fillStyle = '#bdb9ae';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        ctx.fillRect(x + Math.cos(a) * 14 - 3, y + Math.sin(a) * 14 - 3, 6, 6);
      }
    } else if (b.type === 'blacksmith') {
      ctx.fillStyle = '#5c5a55';
      ctx.strokeStyle = '#262420';
      ctx.lineWidth = 1.8;
      ctx.fillRect(x - 20, y - 14, 40, 28);
      ctx.strokeRect(x - 20, y - 14, 40, 28);
      const glow = 0.72 + 0.28 * Math.sin(this.time * 7 + b.id);
      ctx.fillStyle = `rgba(240, 120, 38, ${glow})`;
      ctx.beginPath();
      ctx.arc(x + 8, y + 2, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5d061';
      ctx.beginPath();
      ctx.arc(x + 8, y + 2, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d3b37';
      ctx.fillRect(x - 16, y - 22, 10, 12);
    } else if (b.type === 'market') {
      // Cobblestone plaza
      ctx.fillStyle = '#9c927d';
      ctx.strokeStyle = '#4a4235';
      ctx.lineWidth = 1.6;
      ctx.fillRect(x - 23, y - 17, 46, 34);
      ctx.strokeRect(x - 23, y - 17, 46, 34);
      // Striped merchant awnings
      ctx.fillStyle = c.primary;
      ctx.fillRect(x - 19, y - 14, 17, 12);
      ctx.fillStyle = '#e8c458';
      ctx.fillRect(x + 2, y - 14, 17, 12);
      ctx.fillStyle = '#ebe3d0';
      ctx.fillRect(x - 12, y + 3, 24, 10);
      ctx.strokeStyle = '#5c4028';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x - 19, y - 14, 17, 12);
      ctx.strokeRect(x + 2, y - 14, 17, 12);
      // Gold coin emblem
      ctx.fillStyle = '#f2c744';
      ctx.beginPath();
      ctx.arc(x, y + 8, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Damage HP bar
    if (b.hp < b.maxHp) {
      const w = Math.max(28, r * 1.6);
      const pct = Math.max(0, b.hp / b.maxHp);
      ctx.fillStyle = 'rgba(18, 20, 22, 0.8)';
      ctx.fillRect(x - w * 0.5, y - r - 12, w, 5);
      ctx.fillStyle = pct > 0.5 ? '#4c9f5b' : pct > 0.25 ? '#d9a441' : '#c9433d';
      ctx.fillRect(x - w * 0.5 + 1, y - r - 11, (w - 2) * pct, 3);
    }
  }

  drawUnit(ctx, u, kingdom) {
    const x = u.x;
    const y = u.y;
    const r = u.radius;
    const c = kingdom.color;

    if (u.selected) {
      ctx.strokeStyle = '#f0d275';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, r + 5, (r + 5) * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Shadow
    ctx.fillStyle = 'rgba(12, 16, 10, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.75, r * 0.9, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (u.type === 'catapult') {
      // Wooden siege frame + wheels
      ctx.fillStyle = '#6e4929';
      ctx.strokeStyle = '#291a0d';
      ctx.lineWidth = 1.6;
      ctx.fillRect(x - 11, y - 7, 22, 14);
      ctx.strokeRect(x - 11, y - 7, 22, 14);
      // Throwing arm & boulder
      ctx.strokeStyle = '#a37144';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y);
      ctx.lineTo(x + 9, y - 8);
      ctx.stroke();
      ctx.fillStyle = '#e89038';
      ctx.beginPath();
      ctx.arc(x + 9, y - 8, 4.2, 0, Math.PI * 2);
      ctx.fill();
      // Wheels
      ctx.fillStyle = '#332215';
      ctx.beginPath();
      ctx.arc(x - 8, y + 7, 4, 0, Math.PI * 2);
      ctx.arc(x + 8, y + 7, 4, 0, Math.PI * 2);
      ctx.fill();
      // Team pennant
      ctx.fillStyle = c.primary;
      ctx.fillRect(x - 11, y - 13, 8, 6);
    } else if (u.type === 'knight') {
      // Horse body
      ctx.fillStyle = '#6b472b';
      ctx.strokeStyle = '#291a0e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, r * 1.05, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Armored rider
      ctx.fillStyle = c.primary;
      ctx.beginPath();
      ctx.arc(x, y - 4, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dce0e6';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      ctx.fillStyle = u.type === 'villager' ? c.light : c.primary;
      ctx.strokeStyle = '#211c16';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (u.type === 'swordsman') {
        // Shield + blade gleam
        ctx.fillStyle = '#d8dce0';
        ctx.fillRect(x + r - 1, y - 7, 2.5, 11);
      } else if (u.type === 'archer') {
        ctx.strokeStyle = '#5c3c20';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + 3, y, r + 1, -0.9, 0.9);
        ctx.stroke();
      } else if (u.type === 'villager' && u.carryAmount > 1) {
        const carryColor =
          u.carryType === 'wood' ? '#7e522d' :
          u.carryType === 'stone' ? '#b0b5ae' :
          u.carryType === 'gold' ? '#f2c744' : '#d6b449';
        ctx.fillStyle = carryColor;
        ctx.beginPath();
        ctx.arc(x, y - r - 2, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (u.hp < u.maxHp) {
      const w = 18;
      const pct = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = 'rgba(18, 20, 22, 0.8)';
      ctx.fillRect(x - w * 0.5, y - r - 9, w, 3.5);
      ctx.fillStyle = pct > 0.45 ? '#55a864' : '#d44942';
      ctx.fillRect(x - w * 0.5, y - r - 9, w * pct, 3.5);
    }
  }

  drawProjectiles(ctx, projectiles) {
    for (const p of projectiles) {
      if (p.kind === 'boulder') {
        ctx.save();
        ctx.fillStyle = 'rgba(240, 120, 38, 0.45)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#47423c';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      const angle = Math.atan2(p.ty - p.y, p.tx - p.x);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#f2e8cf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.fillStyle = '#d9b54c';
      ctx.fillRect(4, -1.5, 3, 3);
      ctx.restore();
    }
  }

  drawBuildGhost(ctx, sim, type, pos) {
    const def = BUILDINGS[type];
    const player = sim.getPlayerKingdom();
    if (!def || !player) return;

    const check = sim.canPlaceBuilding(player, type, pos.x, pos.y);
    const yld = sim.estimateBuildingYield(type, pos.x, pos.y, player);

    // Extraction or territory expansion preview ring
    if (def.territoryRadius) {
      ctx.fillStyle = check.ok ? 'rgba(105, 191, 144, 0.14)' : 'rgba(200, 75, 62, 0.1)';
      ctx.strokeStyle = check.ok ? '#69bf90' : '#c84b3e';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, def.territoryRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (def.extractRadius) {
      ctx.strokeStyle = check.ok ? 'rgba(235, 210, 115, 0.7)' : 'rgba(200, 75, 62, 0.55)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, def.extractRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Building footprint circle
    ctx.fillStyle = check.ok ? 'rgba(76, 159, 98, 0.45)' : 'rgba(200, 75, 62, 0.45)';
    ctx.strokeStyle = check.ok ? '#a8f0bc' : '#ff9990';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, def.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Label tooltip above ghost
    let label = check.ok ? `${def.shortName}` : check.reason;
    if (check.ok && yld) {
      const icons = { wood: '🪵', stone: '🪨', food: '🌾', gold: '🪙' };
      label = `${icons[yld.resource]} +${yld.rate.toFixed(1)}/s${yld.fertile ? ' (Fértil!)' : ''}`;
    }

    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(20, 23, 27, 0.9)';
    ctx.strokeStyle = check.ok ? '#c9a24b' : '#b93c34';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(pos.x - tw * 0.5, pos.y - def.radius - 32, tw, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = check.ok ? '#ebe3d0' : '#ffb8b2';
    ctx.textAlign = 'center';
    ctx.fillText(label, pos.x, pos.y - def.radius - 17);
  }

  drawNeuralOverlay(ctx, sim, inspectedId) {
    // Draw attack target vector arrows for AI kingdoms
    for (const k of sim.kingdoms) {
      if (!k.alive || k.isPlayer || !k.brain) continue;
      const keep = sim.getKeep(k.id);
      if (!keep) continue;

      if (k.aiState.targetKingdomId) {
        const targetKeep = sim.getKeep(k.aiState.targetKingdomId);
        if (targetKeep) {
          ctx.save();
          ctx.strokeStyle = k.color.light;
          ctx.lineWidth = k.id === inspectedId ? 4 : 2.5;
          ctx.setLineDash([12, 8]);
          ctx.lineDashOffset = -this.time * 42;
          ctx.beginPath();
          ctx.moveTo(keep.x, keep.y);
          ctx.lineTo(targetKeep.x, targetKeep.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Highlight halo around inspected AI kingdom
      if (k.id === inspectedId) {
        ctx.save();
        ctx.strokeStyle = '#f0d072';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(keep.x, keep.y, 76 + Math.sin(this.time * 4) * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Floating Neural Intent Badge stacked ABOVE Keep Nameplate
      const arch = k.brain.classifyArchetype();
      const text = `${k.aiState.topAction}`;
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(text).width + 18;
      const bx = keep.x;
      const by = keep.y - 90;

      ctx.fillStyle = k.id === inspectedId ? 'rgba(34, 28, 16, 0.94)' : 'rgba(20, 23, 27, 0.88)';
      ctx.strokeStyle = k.id === inspectedId ? '#f0d072' : arch.color;
      ctx.lineWidth = k.id === inspectedId ? 2 : 1.4;
      ctx.beginPath();
      ctx.roundRect(bx - tw * 0.5, by - 11, tw, 21, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ebe3d0';
      ctx.textAlign = 'center';
      ctx.fillText(text, bx, by + 3);
    }
  }

  renderMinimap(sim, state) {
    if (!this.minimapCtx || !this.minimapCanvas) return;
    const mctx = this.minimapCtx;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const scale = mw / WORLD_SIZE;

    mctx.fillStyle = '#4e6939';
    mctx.fillRect(0, 0, mw, mh);

    // Territories
    const cs = sim.world.cellSize * scale;
    for (const k of sim.kingdoms) {
      if (!k.alive) continue;
      const cells = sim.world.territoryCells.get(k.id);
      if (!cells) continue;
      mctx.fillStyle = k.color.primary;
      mctx.globalAlpha = 0.62;
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        mctx.fillRect(c.gx * cs, c.gy * cs, cs + 0.5, cs + 0.5);
      }
    }
    mctx.globalAlpha = 1;

    // Gold veins
    mctx.fillStyle = '#f2c744';
    for (const n of sim.world.nodes) {
      if (n.type !== 'gold' || n.amount <= 0) continue;
      mctx.fillRect(n.x * scale - 1, n.y * scale - 1, 2.2, 2.2);
    }

    // Relic Shrines (bright diamond beacons)
    for (const s of sim.world.shrines || []) {
      const owner = s.ownerId ? sim.getKingdom(s.ownerId) : null;
      mctx.fillStyle = owner ? owner.color.light : '#ffffff';
      mctx.fillRect(s.x * scale - 2.5, s.y * scale - 2.5, 5, 5);
    }

    // Keeps & under-attack pulsing beacons for player
    for (const b of sim.buildings) {
      if (b.hp <= 0) continue;
      if (b.type === 'keep') {
        const k = sim.getKingdom(b.kingdomId);
        if (!k) continue;
        mctx.fillStyle = k.isPlayer ? '#fff4d2' : k.color.light;
        mctx.strokeStyle = '#1b1610';
        mctx.lineWidth = 1.2;
        mctx.beginPath();
        mctx.arc(b.x * scale, b.y * scale, k.isPlayer ? 4.2 : 3.2, 0, Math.PI * 2);
        mctx.fill();
        mctx.stroke();
      }
      if (b.kingdomId === sim.playerKingdomId && sim.elapsedTime - (b.lastDamagedAt ?? -999) < 5) {
        const pulse = (Math.sin(this.time * 10) + 1) * 0.5;
        mctx.strokeStyle = `rgba(255, 82, 70, ${0.5 + pulse * 0.5})`;
        mctx.lineWidth = 2;
        mctx.beginPath();
        mctx.arc(b.x * scale, b.y * scale, 5 + pulse * 6, 0, Math.PI * 2);
        mctx.stroke();
      }
    }

    // Camera viewport box
    const cam = state.camera;
    const vw = (this.width / cam.zoom) * scale;
    const vh = (this.height / cam.zoom) * scale;
    const vx = cam.x * scale - vw * 0.5;
    const vy = cam.y * scale - vh * 0.5;
    mctx.strokeStyle = '#ebe3d0';
    mctx.lineWidth = 1.4;
    mctx.strokeRect(vx, vy, vw, vh);
  }
}
