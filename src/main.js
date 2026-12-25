import { BUILDINGS, UNITS, WORLD_SIZE } from './config.js';
import { Simulation } from './simulation.js';
import { WorldRenderer } from './renderer.js';
import { UIController } from './ui.js';
import { SoundFX } from './audio.js';

const worldCanvas = document.getElementById('worldCanvas');
const minimapCanvas = document.getElementById('minimapCanvas');

const sound = new SoundFX();
const sim = new Simulation(sound);
const renderer = new WorldRenderer(worldCanvas, minimapCanvas);

const state = {
  inGame: false,
  camera: {
    x: WORLD_SIZE * 0.5,
    y: WORLD_SIZE * 0.5,
    zoom: 0.92,
  },
  keys: new Set(),
  buildMode: null,
  hoverWorld: null,
  selectionBox: null,
  panning: false,
  panStart: null,
  minimapDragging: false,
  neuralOpen: false,
  neuralTab: 'brain',
  inspectedKingdomId: null,
  followInspected: false,
  showNeuralOverlay: true,
};

function clampCamera() {
  state.camera.zoom = Math.max(0.3, Math.min(1.65, state.camera.zoom));
  state.camera.x = Math.max(80, Math.min(WORLD_SIZE - 80, state.camera.x));
  state.camera.y = Math.max(80, Math.min(WORLD_SIZE - 80, state.camera.y));
}

function focusKingdom(kingdomId) {
  const keep = sim.getKeep(kingdomId);
  if (keep) {
    state.camera.x = keep.x;
    state.camera.y = keep.y;
    clampCamera();
  }
}

function centerOnPlayerKeep() {
  const player = sim.getPlayerKingdom();
  if (player) {
    state.followInspected = false;
    focusKingdom(player.id);
  }
}

const ui = new UIController(sim, state, {
  onStartPlayer: (name, colorId) => {
    sound.unlock();
    const player = sim.startPlayerGame(name, colorId);
    state.inGame = true;
    state.buildMode = null;
    state.followInspected = false;
    focusKingdom(player.id);
    state.camera.zoom = 0.95;
    ui.enterGameHUD();
  },
  onStartSpectator: () => {
    sound.unlock();
    sim.startSpectatorMode();
    state.inGame = true;
    state.buildMode = null;
    const firstAi = sim.kingdoms.find((k) => !k.isPlayer && k.alive);
    if (firstAi) {
      state.inspectedKingdomId = firstAi.id;
      focusKingdom(firstAi.id);
    }
    state.camera.zoom = 0.62;
    ui.enterGameHUD();
  },
  onSelectBuild: (type) => {
    sound.unlock();
    state.buildMode = state.buildMode === type ? null : type;
  },
  onTrainUnit: (type) => {
    sound.unlock();
    const player = sim.getPlayerKingdom();
    if (player) sim.trainUnit(player, type);
  },
  onToggleMute: () => {
    sound.unlock();
    return sound.toggleMute();
  },
  onCenterKeep: centerOnPlayerKeep,
  onFocusKingdom: (id) => focusKingdom(id),
  onSelectArmy: () => {
    const player = sim.getPlayerKingdom();
    if (!player) return;
    for (const u of sim.units) {
      u.selected = u.kingdomId === player.id && UNITS[u.type].military;
    }
  },
});

function resizeAll() {
  renderer.resize();
}
window.addEventListener('resize', resizeAll);
resizeAll();

// Focus camera on a lively AI battle for the title backdrop
const initialAi = sim.kingdoms[0];
if (initialAi) {
  focusKingdom(initialAi.id);
  state.camera.zoom = 0.68;
}

// Mouse & Canvas Interactions
worldCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

worldCanvas.addEventListener('mousedown', (e) => {
  sound.unlock();
  if (!state.inGame) return;

  const rect = worldCanvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const worldPos = renderer.screenToWorld(sx, sy, state.camera);

  // Middle click pans camera; in spectator mode left-drag pans too
  if (e.button === 1 || (sim.spectatorMode && e.button === 0)) {
    state.panning = true;
    state.panStart = { sx, sy, cx: state.camera.x, cy: state.camera.y };
    state.followInspected = false;
    return;
  }

  if (e.button === 0) {
    if (state.buildMode && !sim.spectatorMode) {
      const player = sim.getPlayerKingdom();
      if (player) {
        const placed = sim.placeBuilding(player, state.buildMode, worldPos.x, worldPos.y);
        if (placed && !e.shiftKey) {
          state.buildMode = null;
        }
      }
      return;
    }
    state.selectionBox = { x1: sx, y1: sy, x2: sx, y2: sy };
  }

  if (e.button === 2) {
    if (state.buildMode) {
      state.buildMode = null;
      return;
    }
    const player = sim.getPlayerKingdom();
    if (!player) return;

    const selected = sim.units.filter((u) => u.selected && u.kingdomId === player.id);
    if (selected.length === 0) {
      // Allow panning with right drag if no units selected
      state.panning = true;
      state.panStart = { sx, sy, cx: state.camera.x, cy: state.camera.y };
      return;
    }

    // Check if player right-clicked an enemy unit or building for focused attack
    const enemyUnit = sim.units.find(
      (u) => u.hp > 0 && u.kingdomId !== player.id && Math.hypot(u.x - worldPos.x, u.y - worldPos.y) <= u.radius + 12
    );
    const enemyBuilding = !enemyUnit
      ? sim.buildings.find(
          (b) => b.hp > 0 && b.kingdomId !== player.id && Math.hypot(b.x - worldPos.x, b.y - worldPos.y) <= b.radius + 12
        )
      : null;

    // Check if player right-clicked a resource node for villagers
    const clickedNode = sim.world.nodes.find(
      (n) => n.amount > 0 && Math.hypot(n.x - worldPos.x, n.y - worldPos.y) <= n.radius + 14
    );

    const villagerIds = selected.filter((u) => u.type === 'villager').map((u) => u.id);
    const militaryIds = selected.filter((u) => UNITS[u.type].military).map((u) => u.id);

    if (clickedNode && villagerIds.length > 0) {
      sim.orderUnits(villagerIds, { type: 'gather', nodeId: clickedNode.id });
    } else if (villagerIds.length > 0) {
      sim.orderUnits(villagerIds, { type: 'move', x: worldPos.x, y: worldPos.y });
    }

    if (militaryIds.length > 0) {
      if (enemyUnit) {
        sim.orderUnits(militaryIds, { type: 'attackTarget', targetId: enemyUnit.id, isBuilding: false });
        sim.addRallyMarker(enemyUnit.x, enemyUnit.y, 'attack');
      } else if (enemyBuilding) {
        sim.orderUnits(militaryIds, { type: 'attackTarget', targetId: enemyBuilding.id, isBuilding: true });
        sim.addRallyMarker(enemyBuilding.x, enemyBuilding.y, 'attack');
      } else {
        sim.orderUnits(militaryIds, { type: 'attackMove', x: worldPos.x, y: worldPos.y });
        sim.addRallyMarker(worldPos.x, worldPos.y, 'move');
      }
    } else {
      sim.addRallyMarker(worldPos.x, worldPos.y, 'move');
    }

    sim.spawnParticles(worldPos.x, worldPos.y, enemyUnit || enemyBuilding ? '#ff6a5c' : '#e6c264', 5, 38);
  }
});

window.addEventListener('mousemove', (e) => {
  const rect = worldCanvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  state.hoverWorld = renderer.screenToWorld(sx, sy, state.camera);

  if (state.panning && state.panStart) {
    state.camera.x = state.panStart.cx - (sx - state.panStart.sx) / state.camera.zoom;
    state.camera.y = state.panStart.cy - (sy - state.panStart.sy) / state.camera.zoom;
    clampCamera();
  }

  if (state.selectionBox) {
    state.selectionBox.x2 = sx;
    state.selectionBox.y2 = sy;
  }
});

window.addEventListener('mouseup', (e) => {
  state.panning = false;
  state.panStart = null;
  state.minimapDragging = false;

  if (state.selectionBox) {
    const b = state.selectionBox;
    state.selectionBox = null;
    const player = sim.getPlayerKingdom();
    if (!player) return;

    const minSX = Math.min(b.x1, b.x2);
    const maxSX = Math.max(b.x1, b.x2);
    const minSY = Math.min(b.y1, b.y2);
    const maxSY = Math.max(b.y1, b.y2);
    const isClick = maxSX - minSX < 6 && maxSY - minSY < 6;

    if (!e.shiftKey) {
      for (const u of sim.units) u.selected = false;
    }

    if (isClick) {
      const wp = renderer.screenToWorld(b.x2, b.y2, state.camera);
      // Clicking an enemy keep while neutral opens its Neural Network!
      const clickedEnemyKeep = sim.buildings.find(
        (bld) => bld.type === 'keep' && bld.kingdomId !== player.id && Math.hypot(bld.x - wp.x, bld.y - wp.y) <= bld.radius + 14
      );
      if (clickedEnemyKeep) {
        state.inspectedKingdomId = clickedEnemyKeep.kingdomId;
        ui.toggleNeuralDrawer(true);
        return;
      }

      const unit = sim.units.find(
        (u) => u.kingdomId === player.id && Math.hypot(u.x - wp.x, u.y - wp.y) <= u.radius + 10
      );
      if (unit) unit.selected = true;
    } else {
      const p1 = renderer.screenToWorld(minSX, minSY, state.camera);
      const p2 = renderer.screenToWorld(maxSX, maxSY, state.camera);
      for (const u of sim.units) {
        if (u.kingdomId !== player.id) continue;
        if (u.x >= p1.x && u.x <= p2.x && u.y >= p1.y && u.y <= p2.y) {
          u.selected = true;
        }
      }
    }
  }
});

worldCanvas.addEventListener(
  'wheel',
  (e) => {
    if (!state.inGame) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.11;
    state.camera.zoom *= factor;
    clampCamera();
  },
  { passive: false }
);

// Minimap Click/Drag
function moveCameraFromMinimap(e) {
  const rect = minimapCanvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) / rect.width;
  const my = (e.clientY - rect.top) / rect.height;
  state.followInspected = false;
  state.camera.x = mx * WORLD_SIZE;
  state.camera.y = my * WORLD_SIZE;
  clampCamera();
}

minimapCanvas.addEventListener('mousedown', (e) => {
  state.minimapDragging = true;
  moveCameraFromMinimap(e);
});
minimapCanvas.addEventListener('mousemove', (e) => {
  if (state.minimapDragging) moveCameraFromMinimap(e);
});

// Keyboard Shortcuts (Safely ignored when typing in input fields)
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement ? document.activeElement.tagName : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const key = e.key.toLowerCase();
  state.keys.add(key);

  if (key === 'n') {
    if (!state.inGame) return;
    e.preventDefault();
    ui.toggleNeuralDrawer();
    return;
  }

  if (!state.inGame) return;

  if (key === 'escape') {
    state.buildMode = null;
    ui.toggleUpgradePopover(false);
    ui.toggleHelpModal(false);
    return;
  }

  if (key === '?') {
    ui.toggleHelpModal();
    return;
  }

  if (key === ' ') {
    e.preventDefault();
    if (!sim.spectatorMode) centerOnPlayerKeep();
    else if (state.inspectedKingdomId) focusKingdom(state.inspectedKingdomId);
    return;
  }

  if (sim.spectatorMode) return;

  // Build hotkeys 1-9
  for (const [type, def] of Object.entries(BUILDINGS)) {
    if (def.hotkey && key === def.hotkey) {
      state.buildMode = state.buildMode === type ? null : type;
      return;
    }
  }

  // Unit hotkeys Z/X/C/V/B (zero conflict with WASD camera!)
  const player = sim.getPlayerKingdom();
  if (!player) return;

  for (const [type, def] of Object.entries(UNITS)) {
    if (def.hotkey && key === def.hotkey.toLowerCase()) {
      sim.trainUnit(player, type);
      return;
    }
  }

  if (key === 't') {
    sim.advanceAge(player);
  } else if (key === 'u') {
    ui.toggleUpgradePopover();
  } else if (key === 'f') {
    for (const u of sim.units) {
      u.selected = u.kingdomId === player.id && UNITS[u.type].military;
    }
  } else if (key === 'g') {
    sim.commandPlayerAttackNearest();
  } else if (key === 'h') {
    sim.commandPlayerDefendKeep();
  } else if (key === 'k') {
    sim.repairPlayerBuildings();
  }
});

// Auto-save match telemetry log when user closes/reloads tab
window.addEventListener('pagehide', () => {
  if (state.inGame) {
    sim.logger.saveToServer(sim, { useBeacon: true });
  }
});

window.addEventListener('keyup', (e) => {
  state.keys.delete(e.key.toLowerCase());
});

// Main Animation Loop
let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;

  // Smooth camera panning with WASD / Arrows
  if (state.inGame) {
    const panSpeed = 540 / state.camera.zoom;
    let moved = false;
    if (state.keys.has('w') || state.keys.has('arrowup')) {
      state.camera.y -= panSpeed * dt;
      moved = true;
    }
    if (state.keys.has('s') || state.keys.has('arrowdown')) {
      state.camera.y += panSpeed * dt;
      moved = true;
    }
    if (state.keys.has('a') || state.keys.has('arrowleft')) {
      state.camera.x -= panSpeed * dt;
      moved = true;
    }
    if (state.keys.has('d') || state.keys.has('arrowright')) {
      state.camera.x += panSpeed * dt;
      moved = true;
    }
    if (moved) {
      state.followInspected = false;
      clampCamera();
    } else if (state.followInspected && state.inspectedKingdomId) {
      const targetKeep = sim.getKeep(state.inspectedKingdomId);
      if (targetKeep) {
        state.camera.x += (targetKeep.x - state.camera.x) * Math.min(1, dt * 5);
        state.camera.y += (targetKeep.y - state.camera.y) * Math.min(1, dt * 5);
      }
    }
  } else {
    // Gentle scenic orbit over the live AI-vs-AI battle on title screen
    state.camera.x = WORLD_SIZE * 0.5 + Math.cos(now * 0.00008) * 620;
    state.camera.y = WORLD_SIZE * 0.5 + Math.sin(now * 0.00008) * 520;
    clampCamera();
    if (ui.el.titleLiveBadge) {
      const alive = sim.kingdoms.filter((k) => k.alive).length;
      ui.el.titleLiveBadge.textContent = `🧠 Batalha IA ao Vivo · Geração ${sim.evolution.generation} · ${alive} Feudos`;
    }
  }

  sim.step(dt);
  renderer.render(sim, state, dt);
  if (state.inGame) {
    ui.update(false);
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
