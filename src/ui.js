import {
  AGES,
  ALLIANCE_COST_GOLD,
  BUILDINGS,
  BUILDABLE_ORDER,
  UNITS,
  UNIT_ORDER,
  UPGRADES,
  UPGRADE_ORDER,
  BANNER_COLORS,
  canAfford,
  getUpgradeCost,
  formatCost,
} from './config.js';
import { NeuralNetwork } from './nn.js';
import { NeuralVisualizer } from './nnVisualizer.js';

export class UIController {
  constructor(sim, state, callbacks) {
    this.sim = sim;
    this.state = state;
    this.callbacks = callbacks;

    this.selectedColorId = BANNER_COLORS[0].id;
    this.upgradeOpen = false;
    this.onboardingDismissed = false;
    this.openedNeuralOnce = false;
    this.helpOpen = false;
    this.lastUIUpdate = 0;

    this.el = {
      titleOverlay: document.getElementById('titleOverlay'),
      titleLiveBadge: document.getElementById('titleLiveBadge'),
      lordNameInput: document.getElementById('lordNameInput'),
      colorPicker: document.getElementById('colorPicker'),
      playBtn: document.getElementById('playBtn'),
      spectateBtn: document.getElementById('spectateBtn'),

      hudLayer: document.getElementById('hudLayer'),
      resourceBar: document.getElementById('resourceBar'),
      resWood: document.getElementById('resWood'),
      rateWood: document.getElementById('rateWood'),
      resStone: document.getElementById('resStone'),
      rateStone: document.getElementById('rateStone'),
      resFood: document.getElementById('resFood'),
      rateFood: document.getElementById('rateFood'),
      foodItem: document.getElementById('foodItem'),
      resGold: document.getElementById('resGold'),
      rateGold: document.getElementById('rateGold'),
      resPop: document.getElementById('resPop'),
      popItem: document.getElementById('popItem'),
      resArmy: document.getElementById('resArmy'),
      resTerritory: document.getElementById('resTerritory'),
      resGenBadge: document.getElementById('resGenBadge'),
      seasonIcon: document.getElementById('seasonIcon'),
      seasonName: document.getElementById('seasonName'),
      shieldBadge: document.getElementById('shieldBadge'),
      seasonItem: document.getElementById('seasonItem'),

      chronicleFeed: document.getElementById('chronicleFeed'),
      speedIndicator: document.getElementById('speedIndicator'),

      toggleNeuralBtn: document.getElementById('toggleNeuralBtn'),
      helpBtn: document.getElementById('helpBtn'),
      helpOverlay: document.getElementById('helpOverlay'),
      closeHelpBtn: document.getElementById('closeHelpBtn'),
      muteBtn: document.getElementById('muteBtn'),
      centerBtn: document.getElementById('centerBtn'),
      onboardingCard: document.getElementById('onboardingCard'),
      onboardingList: document.getElementById('onboardingList'),
      dismissOnboardingBtn: document.getElementById('dismissOnboardingBtn'),
      contextBanner: document.getElementById('contextBanner'),
      hudTooltip: document.getElementById('hudTooltip'),
      aliveCount: document.getElementById('aliveCount'),
      leaderboardList: document.getElementById('leaderboardList'),

      commandDock: document.getElementById('commandDock'),
      buildButtons: document.getElementById('buildButtons'),
      unitButtons: document.getElementById('unitButtons'),
      advanceAgeBtn: document.getElementById('advanceAgeBtn'),
      advanceAgeLabel: document.getElementById('advanceAgeLabel'),
      upgradeToggleBtn: document.getElementById('upgradeToggleBtn'),
      selectArmyBtn: document.getElementById('selectArmyBtn'),
      attackNearestBtn: document.getElementById('attackNearestBtn'),
      defendKeepBtn: document.getElementById('defendKeepBtn'),
      repairBtn: document.getElementById('repairBtn'),
      autoVillagerBtn: document.getElementById('autoVillagerBtn'),

      upgradePopover: document.getElementById('upgradePopover'),
      closeUpgradeBtn: document.getElementById('closeUpgradeBtn'),
      upgradeNote: document.getElementById('upgradeNote'),
      upgradeList: document.getElementById('upgradeList'),

      neuralDrawer: document.getElementById('neuralDrawer'),
      closeNeuralBtn: document.getElementById('closeNeuralBtn'),
      tabBrain: document.getElementById('tabBrain'),
      tabEvo: document.getElementById('tabEvo'),
      tabDiag: document.getElementById('tabDiag'),
      paneBrain: document.getElementById('paneBrain'),
      paneEvo: document.getElementById('paneEvo'),
      paneDiag: document.getElementById('paneDiag'),

      aiSelect: document.getElementById('aiSelect'),
      followAiBtn: document.getElementById('followAiBtn'),
      overlayToggleBtn: document.getElementById('overlayToggleBtn'),
      aiColorDot: document.getElementById('aiColorDot'),
      aiNameHeading: document.getElementById('aiNameHeading'),
      allianceBtn: document.getElementById('allianceBtn'),
      aiArchetypeBadge: document.getElementById('aiArchetypeBadge'),
      aiGenBadge: document.getElementById('aiGenBadge'),
      aiLineageText: document.getElementById('aiLineageText'),
      aiFitness: document.getElementById('aiFitness'),
      aiKills: document.getElementById('aiKills'),
      aiTerritory: document.getElementById('aiTerritory'),
      aiAction: document.getElementById('aiAction'),
      tendencyBars: document.getElementById('tendencyBars'),
      decisionLog: document.getElementById('decisionLog'),

      compareSelectA: document.getElementById('compareSelectA'),
      compareSelectB: document.getElementById('compareSelectB'),
      compareResult: document.getElementById('compareResult'),
      liveDiagnosticsList: document.getElementById('liveDiagnosticsList'),

      evoGen: document.getElementById('evoGen'),
      evoRenewals: document.getElementById('evoRenewals'),
      evoBestFit: document.getElementById('evoBestFit'),
      mutationSlider: document.getElementById('mutationSlider'),
      mutationVal: document.getElementById('mutationVal'),
      onlineLearningBtn: document.getElementById('onlineLearningBtn'),
      forceRenewalBtn: document.getElementById('forceRenewalBtn'),
      resetLineageBtn: document.getElementById('resetLineageBtn'),
      exportLogBtn: document.getElementById('exportLogBtn'),
      archetypeMetaList: document.getElementById('archetypeMetaList'),
      hallOfFameList: document.getElementById('hallOfFameList'),

      endOverlay: document.getElementById('endOverlay'),
      endIcon: document.getElementById('endIcon'),
      endTitle: document.getElementById('endTitle'),
      endSubtitle: document.getElementById('endSubtitle'),
      endStats: document.getElementById('endStats'),
      restartBtn: document.getElementById('restartBtn'),
      endExportLogBtn: document.getElementById('endExportLogBtn'),
      endSpectateBtn: document.getElementById('endSpectateBtn'),
    };

    this.visualizer = new NeuralVisualizer(
      document.getElementById('nnCanvas'),
      document.getElementById('evoChartCanvas')
    );

    this.buildStaticUI();
    this.bindEvents();
  }

  buildStaticUI() {
    // Banner color swatches
    this.el.colorPicker.innerHTML = '';
    for (const c of BANNER_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `color-swatch${c.id === this.selectedColorId ? ' selected' : ''}`;
      btn.style.background = c.primary;
      btn.title = c.name;
      btn.addEventListener('click', () => {
        this.selectedColorId = c.id;
        this.el.colorPicker.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('selected'));
        btn.classList.add('selected');
      });
      this.el.colorPicker.appendChild(btn);
    }

    // Build buttons with instant rich hover tooltips
    this.el.buildButtons.innerHTML = '';
    for (const type of BUILDABLE_ORDER) {
      const def = BUILDINGS[type];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-btn';
      btn.dataset.buildType = type;
      btn.innerHTML = `<span class="dock-icon">${def.icon}</span><span class="dock-label">${def.shortName}</span><kbd>${def.hotkey}</kbd>`;
      btn.addEventListener('click', () => {
        this.hideTooltip();
        this.callbacks.onSelectBuild(type);
      });
      btn.addEventListener('mouseenter', () => this.showBuildingTooltip(type));
      btn.addEventListener('mouseleave', () => this.hideTooltip());
      btn.addEventListener('focus', () => this.showBuildingTooltip(type));
      btn.addEventListener('blur', () => this.hideTooltip());
      this.el.buildButtons.appendChild(btn);
    }

    // Unit buttons with instant rich hover tooltips
    this.el.unitButtons.innerHTML = '';
    for (const type of UNIT_ORDER) {
      const def = UNITS[type];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-btn';
      btn.dataset.unitType = type;
      btn.innerHTML = `<span class="dock-icon">${def.icon}</span><span class="dock-label">${def.name}</span><kbd>${def.hotkey}</kbd>`;
      btn.addEventListener('click', () => this.callbacks.onTrainUnit(type));
      btn.addEventListener('mouseenter', () => this.showUnitTooltip(type));
      btn.addEventListener('mouseleave', () => this.hideTooltip());
      btn.addEventListener('focus', () => this.showUnitTooltip(type));
      btn.addEventListener('blur', () => this.hideTooltip());
      this.el.unitButtons.appendChild(btn);
    }

    // Tendency bars skeleton
    const tendDefs = [
      { key: 'militarismo', label: 'Militarismo', color: '#d9534f' },
      { key: 'economia', label: 'Economia', color: '#e6c264' },
      { key: 'expansao', label: 'Expansão', color: '#4c9f70' },
      { key: 'defesa', label: 'Defesa', color: '#5b8cc4' },
      { key: 'tecnologia', label: 'Tecnologia', color: '#a36fd1' },
    ];
    this.el.tendencyBars.innerHTML = '';
    for (const t of tendDefs) {
      const row = document.createElement('div');
      row.className = 'tend-row';
      row.innerHTML = `
        <span>${t.label}</span>
        <div class="tend-track"><div class="tend-fill" data-tend="${t.key}" style="width:50%; background:${t.color}"></div></div>
        <strong data-tend-val="${t.key}">50%</strong>
      `;
      this.el.tendencyBars.appendChild(row);
    }
  }

  bindEvents() {
    this.el.playBtn.addEventListener('click', () => {
      const name = this.el.lordNameInput.value.trim() || 'Lorde Valdemar';
      this.callbacks.onStartPlayer(name, this.selectedColorId);
    });

    this.el.lordNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const name = this.el.lordNameInput.value.trim() || 'Lorde Valdemar';
        this.callbacks.onStartPlayer(name, this.selectedColorId);
      }
    });

    this.el.spectateBtn.addEventListener('click', () => {
      this.callbacks.onStartSpectator();
    });

    this.el.toggleNeuralBtn.addEventListener('click', () => this.toggleNeuralDrawer());
    this.el.closeNeuralBtn.addEventListener('click', () => this.toggleNeuralDrawer(false));

    this.el.helpBtn.addEventListener('click', () => this.toggleHelpModal());
    this.el.closeHelpBtn.addEventListener('click', () => this.toggleHelpModal(false));
    this.el.helpOverlay.addEventListener('click', (e) => {
      if (e.target === this.el.helpOverlay) this.toggleHelpModal(false);
    });
    this.el.dismissOnboardingBtn.addEventListener('click', () => {
      this.onboardingDismissed = true;
      this.el.onboardingCard.classList.add('hidden');
    });

    // Rich tooltips on utility dock buttons
    const utilTips = [
      { el: this.el.advanceAgeBtn, fn: () => this.showAgeTooltip() },
      { el: this.el.upgradeToggleBtn, title: 'Aprimoramentos', key: 'U', desc: 'Abre o painel de upgrades do Ferreiro (ataque, armadura, ferramentas e muralhas).' },
      { el: this.el.selectArmyBtn, title: 'Selecionar Exército', key: 'F', desc: 'Seleciona todas as suas tropas militares de uma só vez.' },
      { el: this.el.attackNearestBtn, title: 'Atacar Inimigo Próximo', key: 'G', desc: 'Ordena todo o exército a marchar contra o feudo inimigo mais próximo.' },
      { el: this.el.defendKeepBtn, title: 'Defender Castelo', key: 'H', desc: 'Recua todo o exército para proteger o seu Castelo.' },
      { el: this.el.repairBtn, title: 'Reparar Estruturas', key: 'K', desc: 'Restaura todas as estruturas danificadas gastando pouca madeira e pedra.' },
      { el: this.el.autoVillagerBtn, title: 'Aldeões Automáticos', key: '', desc: 'Treina novos aldeões automaticamente quando há comida e moradia disponíveis.' },
    ];
    for (const tip of utilTips) {
      if (!tip.el) continue;
      tip.el.addEventListener('mouseenter', () => tip.fn ? tip.fn() : this.showSimpleTooltip(tip.title, tip.key, tip.desc));
      tip.el.addEventListener('mouseleave', () => this.hideTooltip());
    }

    this.el.muteBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.el.muteBtn.textContent = muted ? '🔇' : '🔊';
    });

    this.el.centerBtn.addEventListener('click', () => this.callbacks.onCenterKeep());

    this.el.advanceAgeBtn.addEventListener('click', () => {
      const p = this.sim.getPlayerKingdom();
      if (p) this.sim.advanceAge(p);
    });

    this.el.upgradeToggleBtn.addEventListener('click', () => this.toggleUpgradePopover());
    this.el.closeUpgradeBtn.addEventListener('click', () => this.toggleUpgradePopover(false));

    this.el.selectArmyBtn.addEventListener('click', () => this.callbacks.onSelectArmy());
    this.el.attackNearestBtn.addEventListener('click', () => this.sim.commandPlayerAttackNearest());
    this.el.defendKeepBtn.addEventListener('click', () => this.sim.commandPlayerDefendKeep());
    this.el.repairBtn.addEventListener('click', () => this.sim.repairPlayerBuildings());

    this.el.autoVillagerBtn.addEventListener('click', () => {
      const p = this.sim.getPlayerKingdom();
      if (!p) return;
      p.autoVillagers = !p.autoVillagers;
      this.el.autoVillagerBtn.classList.toggle('active', p.autoVillagers);
    });

    // Drawer tabs
    this.el.tabBrain.addEventListener('click', () => this.switchDrawerTab('brain'));
    this.el.tabEvo.addEventListener('click', () => this.switchDrawerTab('evo'));
    this.el.tabDiag.addEventListener('click', () => this.switchDrawerTab('diag'));

    this.el.allianceBtn.addEventListener('click', () => {
      const player = this.sim.getPlayerKingdom();
      const targetId = this.state.inspectedKingdomId;
      if (!player || !targetId) return;
      if (this.sim.areAllied(player.id, targetId)) {
        this.sim.breakAlliance(player.id, targetId);
      } else {
        const res = this.sim.proposeAlliance(player.id, targetId);
        if (!res.ok) this.sim.pushChronicle(`Aliança: ${res.reason}.`, 'info');
      }
      this.updateNeuralDrawer();
    });

    this.el.compareSelectA.addEventListener('change', () => this.updateNeuralDrawer());
    this.el.compareSelectB.addEventListener('change', () => this.updateNeuralDrawer());

    this.el.aiSelect.addEventListener('change', () => {
      const id = Number(this.el.aiSelect.value);
      this.state.inspectedKingdomId = id;
      if (this.state.followInspected) {
        this.callbacks.onFocusKingdom(id);
      }
      this.updateNeuralDrawer();
    });

    this.el.followAiBtn.addEventListener('click', () => {
      this.state.followInspected = !this.state.followInspected;
      this.el.followAiBtn.classList.toggle('active', this.state.followInspected);
      if (this.state.followInspected) {
        this.callbacks.onFocusKingdom(this.state.inspectedKingdomId);
      }
    });

    this.el.overlayToggleBtn.addEventListener('click', () => {
      this.state.showNeuralOverlay = !this.state.showNeuralOverlay;
      this.el.overlayToggleBtn.classList.toggle('active', this.state.showNeuralOverlay);
    });

    // Speed buttons
    document.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sp = Number(btn.dataset.speed);
        if (sp === 0) {
          this.sim.paused = true;
        } else {
          this.sim.paused = false;
          this.sim.speedMultiplier = sp;
        }
        document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateSpeedIndicator();
      });
    });

    this.el.mutationSlider.addEventListener('input', () => {
      const val = Number(this.el.mutationSlider.value);
      this.sim.evolution.mutationRate = val / 100;
      this.el.mutationVal.textContent = `${val}%`;
      this.sim.evolution.save();
    });

    this.el.onlineLearningBtn.addEventListener('click', () => {
      const evo = this.sim.evolution;
      evo.onlineLearning = !evo.onlineLearning;
      this.el.onlineLearningBtn.classList.toggle('active', evo.onlineLearning);
      this.el.onlineLearningBtn.textContent = evo.onlineLearning ? 'Ativo' : 'Pausado';
      evo.save();
    });

    this.el.forceRenewalBtn.addEventListener('click', () => {
      const res = this.sim.forceRenewal();
      if (res && res.heir) {
        this.state.inspectedKingdomId = res.heir.id;
        this.callbacks.onFocusKingdom(res.heir.id);
      }
      this.updateNeuralDrawer();
    });

    this.el.resetLineageBtn.addEventListener('click', () => {
      this.sim.evolution.resetLineage();
      this.sim.pushChronicle('Linhagem neural resetada para a Geração 1.', 'evolution');
      this.updateNeuralDrawer();
    });

    const handleExportLog = async () => {
      const res = await this.sim.logger.saveToServer(this.sim);
      this.sim.logger.downloadJSON(this.sim);
      if (res && res.file) {
        this.sim.pushChronicle(`Log salvo em ${res.file} e baixado (.json).`, 'evolution');
      } else {
        this.sim.pushChronicle('Log da partida baixado em formato .json.', 'evolution');
      }
      this.update(true);
    };
    this.el.exportLogBtn.addEventListener('click', handleExportLog);
    this.el.endExportLogBtn.addEventListener('click', handleExportLog);

    this.el.restartBtn.addEventListener('click', () => {
      this.el.endOverlay.classList.add('hidden');
      const name = this.el.lordNameInput.value.trim() || 'Lorde Valdemar';
      this.callbacks.onStartPlayer(name, this.selectedColorId);
    });

    this.el.endSpectateBtn.addEventListener('click', () => {
      this.el.endOverlay.classList.add('hidden');
      this.callbacks.onStartSpectator();
    });
  }

  enterGameHUD() {
    this.el.titleOverlay.classList.add('hidden');
    this.el.endOverlay.classList.add('hidden');
    this.el.hudLayer.classList.remove('hidden');

    const isSpec = this.sim.spectatorMode;
    this.el.commandDock.classList.toggle('hidden', isSpec);
    this.el.resourceBar.classList.toggle('hidden', isSpec);
    if (isSpec) {
      this.upgradeOpen = false;
      this.el.upgradePopover.classList.add('hidden');
      this.toggleNeuralDrawer(true);
    }

    // Sync mutation slider with persisted value
    const mutPct = Math.round(this.sim.evolution.mutationRate * 100);
    this.el.mutationSlider.value = String(mutPct);
    this.el.mutationVal.textContent = `${mutPct}%`;
    this.el.onlineLearningBtn.classList.toggle('active', this.sim.evolution.onlineLearning);
    this.el.onlineLearningBtn.textContent = this.sim.evolution.onlineLearning ? 'Ativo' : 'Pausado';

    this.updateSpeedIndicator();
    this.update(true);
  }

  toggleHelpModal(force = null) {
    this.helpOpen = force === null ? !this.helpOpen : force;
    this.el.helpOverlay.classList.toggle('hidden', !this.helpOpen);
  }

  hideTooltip() {
    this.el.hudTooltip.classList.add('hidden');
  }

  renderCostChips(cost, resources) {
    const icons = { wood: '🪵', stone: '🪨', food: '🌾', gold: '🪙' };
    return Object.entries(cost || {})
      .map(([res, val]) => {
        const ok = (resources[res] || 0) >= val;
        return `<span class="tt-chip ${ok ? 'ok' : 'missing'}">${icons[res] || ''}${val}</span>`;
      })
      .join('');
  }

  showSimpleTooltip(title, key, desc) {
    this.el.hudTooltip.innerHTML = `
      <div class="tt-head"><strong>${title}</strong>${key ? `<kbd>${key}</kbd>` : ''}</div>
      <div class="tt-desc">${desc}</div>
    `;
    this.el.hudTooltip.classList.remove('hidden');
  }

  showBuildingTooltip(type) {
    const def = BUILDINGS[type];
    const p = this.sim.getPlayerKingdom();
    if (!def || !p) return;
    let req = '';
    if (def.minAge && (p.age || 1) < def.minAge) {
      req = `Requer Era ${AGES[def.minAge].roman}`;
    }
    this.el.hudTooltip.innerHTML = `
      <div class="tt-head"><strong>${def.icon} ${def.name}</strong><kbd>${def.hotkey}</kbd></div>
      <div class="tt-desc">${def.desc}</div>
      <div class="tt-costs">${this.renderCostChips(def.cost, p.resources)}</div>
      ${req ? `<div class="tt-req">🔒 ${req}</div>` : ''}
    `;
    this.el.hudTooltip.classList.remove('hidden');
  }

  showUnitTooltip(type) {
    const def = UNITS[type];
    const p = this.sim.getPlayerKingdom();
    if (!def || !p) return;
    const sum = this.sim.getKingdomSummary(p.id);
    const reqs = [];
    if (def.minAge && (p.age || 1) < def.minAge) reqs.push(`Era ${AGES[def.minAge].roman}`);
    if (def.requires === 'barracks' && sum.barracks === 0) reqs.push('Quartel [6]');
    if (sum.pop >= sum.popCap) reqs.push('Mais Casas [1]');
    this.el.hudTooltip.innerHTML = `
      <div class="tt-head"><strong>${def.icon} ${def.name}</strong><kbd>${def.hotkey}</kbd></div>
      <div class="tt-desc">${def.desc}</div>
      <div class="tt-costs">${this.renderCostChips(def.cost, p.resources)}</div>
      ${reqs.length ? `<div class="tt-req">🔒 Requer: ${reqs.join(' · ')}</div>` : ''}
    `;
    this.el.hudTooltip.classList.remove('hidden');
  }

  showAgeTooltip() {
    const p = this.sim.getPlayerKingdom();
    if (!p) return;
    const nextAge = (p.age || 1) + 1;
    const def = AGES[nextAge];
    if (!def) {
      this.showSimpleTooltip('👑 Era III — Reino Imperial', 'T', 'Era máxima atingida!');
      return;
    }
    const check = this.sim.canAdvanceAge(p);
    this.el.hudTooltip.innerHTML = `
      <div class="tt-head"><strong>👑 Era ${def.roman} — ${def.name}</strong><kbd>T</kbd></div>
      <div class="tt-desc">${def.desc}</div>
      <div class="tt-costs">${this.renderCostChips(def.cost, p.resources)}</div>
      ${!check.ok ? `<div class="tt-req">🔒 ${check.reason}</div>` : '<div class="tt-req" style="color:#a9e6b6">✓ Pronto para avançar!</div>'}
    `;
    this.el.hudTooltip.classList.remove('hidden');
  }

  toggleNeuralDrawer(force = null) {
    const next = force === null ? !this.state.neuralOpen : force;
    this.state.neuralOpen = next;
    if (next) this.openedNeuralOnce = true;
    document.body.classList.toggle('neural-open', next);
    this.el.neuralDrawer.classList.toggle('hidden', !next);
    this.el.toggleNeuralBtn.classList.toggle('active', next);

    if (next) {
      this.ensureValidInspectedAI();
      this.updateNeuralDrawer();
    }
  }

  switchDrawerTab(tab) {
    this.state.neuralTab = tab;
    this.el.tabBrain.classList.toggle('active', tab === 'brain');
    this.el.tabEvo.classList.toggle('active', tab === 'evo');
    this.el.tabDiag.classList.toggle('active', tab === 'diag');
    this.el.paneBrain.classList.toggle('hidden', tab !== 'brain');
    this.el.paneEvo.classList.toggle('hidden', tab !== 'evo');
    this.el.paneDiag.classList.toggle('hidden', tab !== 'diag');
    this.updateNeuralDrawer();
  }

  toggleUpgradePopover(force = null) {
    if (this.sim.spectatorMode) return;
    this.upgradeOpen = force === null ? !this.upgradeOpen : force;
    this.el.upgradePopover.classList.toggle('hidden', !this.upgradeOpen);
    if (this.upgradeOpen) this.renderUpgrades();
  }

  updateSpeedIndicator() {
    if (this.sim.paused) {
      this.el.speedIndicator.textContent = '⏸ Pausado';
      this.el.speedIndicator.classList.remove('hidden');
    } else if (this.sim.speedMultiplier > 1) {
      this.el.speedIndicator.textContent = `⏩ Velocidade ${this.sim.speedMultiplier}x`;
      this.el.speedIndicator.classList.remove('hidden');
    } else {
      this.el.speedIndicator.classList.add('hidden');
    }
  }

  ensureValidInspectedAI() {
    const ais = this.sim.kingdoms.filter((k) => !k.isPlayer && k.alive);
    if (ais.length === 0) {
      this.state.inspectedKingdomId = null;
      return null;
    }
    const found = ais.find((k) => k.id === this.state.inspectedKingdomId);
    if (found) return found;
    this.state.inspectedKingdomId = ais[0].id;
    return ais[0];
  }

  renderUpgrades() {
    const player = this.sim.getPlayerKingdom();
    if (!player) return;
    const hasSmith = this.sim.buildings.some(
      (b) => b.kingdomId === player.id && b.type === 'blacksmith' && b.hp > 0
    );
    this.el.upgradeNote.textContent = hasSmith
      ? 'Invista recursos para fortalecer seu reino:'
      : 'Construa um Ferreiro [8] para desbloquear aprimoramentos.';

    this.el.upgradeList.innerHTML = '';
    for (const id of UPGRADE_ORDER) {
      const def = UPGRADES[id];
      const tier = player.upgrades[id] || 0;
      const maxed = tier >= def.maxTier;
      const cost = maxed ? {} : getUpgradeCost(id, tier);
      const affordable = hasSmith && !maxed && canAfford(player.resources, cost);

      const item = document.createElement('div');
      item.className = 'upgrade-item';
      item.innerHTML = `
        <div>
          <strong>${def.icon} ${def.name} (${tier}/${def.maxTier})</strong>
          <small>${def.desc}</small>
        </div>
        <button type="button" class="upgrade-buy-btn" ${affordable ? '' : 'disabled'}>
          ${maxed ? 'Máx.' : formatCost(cost)}
        </button>
      `;
      const btn = item.querySelector('button');
      btn.addEventListener('click', () => {
        this.sim.buyUpgrade(player, id);
        this.renderUpgrades();
      });
      this.el.upgradeList.appendChild(item);
    }
  }

  update(force = false) {
    const now = performance.now();
    if (!force && now - this.lastUIUpdate < 160) return;
    this.lastUIUpdate = now;

    if (this.el.hudLayer.classList.contains('hidden')) return;

    // 1. Player resource ledger & dock highlights
    const player = this.sim.getPlayerKingdom();
    const totalCells = this.sim.world.gridSize * this.sim.world.gridSize;

    if (player && !this.sim.spectatorMode) {
      this.el.resWood.textContent = Math.floor(player.resources.wood);
      this.el.rateWood.textContent = `+${player.rates.wood.toFixed(1)}/s`;
      this.el.resStone.textContent = Math.floor(player.resources.stone);
      this.el.rateStone.textContent = `+${player.rates.stone.toFixed(1)}/s`;
      this.el.resFood.textContent = Math.floor(player.resources.food);
      const foodRate = player.rates.food;
      this.el.rateFood.textContent = `${foodRate >= 0 ? '+' : ''}${foodRate.toFixed(1)}/s`;
      this.el.rateFood.classList.toggle('negative-rate', foodRate < 0);
      this.el.resGold.textContent = Math.floor(player.resources.gold);
      this.el.rateGold.textContent = `+${player.rates.gold.toFixed(1)}/s`;

      const sum = this.sim.getKingdomSummary(player.id);
      this.el.resPop.textContent = `${sum.pop}/${sum.popCap}`;
      this.el.resArmy.textContent = `${sum.military} ${sum.military === 1 ? 'tropa' : 'tropas'}`;
      this.el.resTerritory.textContent = `${((player.territoryCells / totalCells) * 100).toFixed(1)}%`;
      const eraRoman = AGES[player.age || 1]?.roman || 'I';
      this.el.resGenBadge.textContent = `Era ${eraRoman} · Gen ${this.sim.evolution.generation}`;

      const season = this.sim.getCurrentSeason();
      this.el.seasonIcon.textContent = season.icon;
      this.el.seasonName.textContent = season.name;
      this.el.seasonItem.title = `${season.name}: ${season.desc}`;
      if (player.spawnShieldTimer > 0) {
        this.el.shieldBadge.textContent = `🛡️ ${Math.ceil(player.spawnShieldTimer)}s`;
      } else {
        this.el.shieldBadge.textContent = player.shrinesOwned > 0 ? `✦ ${player.shrinesOwned} relíq.` : 'Sem escudo';
      }

      this.el.popItem.classList.toggle('alert-warn', sum.pop >= sum.popCap);
      this.el.foodItem.classList.toggle('alert-danger', player.resources.food <= 15);
      const underAttack = this.sim.buildings.some(
        (b) => b.kingdomId === player.id && b.hp > 0 && this.sim.elapsedTime - (b.lastDamagedAt ?? -999) < 5
      );
      this.el.centerBtn.classList.toggle('under-attack', underAttack);

      // Advance Age button state & golden ready pulse
      const ageCheck = this.sim.canAdvanceAge(player);
      const nextAge = (player.age || 1) + 1;
      if (AGES[nextAge]) {
        this.el.advanceAgeLabel.textContent = `Era ${AGES[nextAge].roman}`;
        this.el.advanceAgeBtn.classList.toggle('disabled', !ageCheck.ok);
        this.el.advanceAgeBtn.classList.toggle('pulse-ready', ageCheck.ok);
      } else {
        this.el.advanceAgeLabel.textContent = 'Era III';
        this.el.advanceAgeBtn.classList.add('disabled');
        this.el.advanceAgeBtn.classList.remove('pulse-ready');
      }

      // Contextual Build Mode / Unit Selection banner
      if (this.state.buildMode && BUILDINGS[this.state.buildMode]) {
        const bDef = BUILDINGS[this.state.buildMode];
        this.el.contextBanner.innerHTML = `
          <span>${bDef.icon} Construindo <strong>${bDef.name}</strong> · Clique para erguer · <kbd>Shift</kbd> múltiplos</span>
          <button type="button" class="btn-mini" id="ctxCancelBtn">Cancelar (Esc)</button>
        `;
        this.el.contextBanner.classList.remove('hidden');
        document.body.classList.add('has-context-banner');
        const cBtn = document.getElementById('ctxCancelBtn');
        if (cBtn) cBtn.addEventListener('click', () => { this.state.buildMode = null; });
      } else {
        const sel = this.sim.units.filter((u) => u.selected && u.kingdomId === player.id && u.hp > 0);
        if (sel.length > 0) {
          const counts = {};
          for (const u of sel) counts[u.type] = (counts[u.type] || 0) + 1;
          const summary = Object.entries(counts)
            .map(([t, n]) => `${UNITS[t].icon} ${n}`)
            .join('  ');
          this.el.contextBanner.innerHTML = `
            <span>Selecionados: <strong>${summary}</strong> · Clique direito para mover/atacar</span>
            <button type="button" class="btn-mini" id="ctxClearSelBtn">Limpar</button>
          `;
          this.el.contextBanner.classList.remove('hidden');
          document.body.classList.add('has-context-banner');
          const clBtn = document.getElementById('ctxClearSelBtn');
          if (clBtn) clBtn.addEventListener('click', () => { sel.forEach((u) => { u.selected = false; }); });
        } else {
          this.el.contextBanner.classList.add('hidden');
          document.body.classList.remove('has-context-banner');
        }
      }

      // Dismissible Onboarding Checklist
      const milestones = [
        { done: sum.lumbers + sum.farms >= 1, text: 'Erguer Serraria [2] ou Fazenda [3]' },
        { done: sum.barracks >= 1 && sum.military >= 4, text: 'Quartel [6] e treinar tropa' },
        { done: (player.age || 1) >= 2, text: 'Avançar para a Era II [T]' },
        { done: this.openedNeuralOnce, text: 'Abrir Observatório Neural [N]' },
      ];
      const allDone = milestones.every((m) => m.done);
      if (this.onboardingDismissed || allDone) {
        this.el.onboardingCard.classList.add('hidden');
      } else {
        this.el.onboardingCard.classList.remove('hidden');
        this.el.onboardingList.innerHTML = milestones
          .map((m) => `<li class="${m.done ? 'done' : ''}">${m.done ? '✅' : '⬜'} <span>${m.text}</span></li>`)
          .join('');
      }

      // Highlight build buttons & affordability
      this.el.buildButtons.querySelectorAll('.dock-btn').forEach((btn) => {
        const type = btn.dataset.buildType;
        const def = BUILDINGS[type];
        const eraOk = !def.minAge || (player.age || 1) >= def.minAge;
        btn.classList.toggle('active', this.state.buildMode === type);
        btn.classList.toggle('disabled', !eraOk || !canAfford(player.resources, def.cost));
      });
      this.el.unitButtons.querySelectorAll('.dock-btn').forEach((btn) => {
        const type = btn.dataset.unitType;
        const def = UNITS[type];
        const eraOk = !def.minAge || (player.age || 1) >= def.minAge;
        const hasReq = def.requires === 'keep' || sum.barracks > 0;
        const ok = eraOk && hasReq && sum.pop < sum.popCap && canAfford(player.resources, def.cost);
        btn.classList.toggle('disabled', !ok);
      });

      if (this.upgradeOpen) this.renderUpgrades();
    }

    // 2. Chronicle feed (latest 2 events)
    this.el.chronicleFeed.innerHTML = '';
    for (const entry of this.sim.chronicle.slice(0, 2)) {
      const div = document.createElement('div');
      div.className = `chronicle-toast ${entry.kind}`;
      div.textContent = entry.text;
      this.el.chronicleFeed.appendChild(div);
    }

    // 3. Leaderboard
    const lb = this.sim.getLeaderboard();
    this.el.aliveCount.textContent = `${lb.length} ativos`;
    this.el.leaderboardList.innerHTML = '';
    for (const row of lb.slice(0, 8)) {
      const k = row.kingdom;
      const el = document.createElement('div');
      el.className = `lb-row${k.isPlayer ? ' is-player' : ''}${this.state.neuralOpen && this.state.inspectedKingdomId === k.id ? ' is-inspected' : ''}`;
      el.innerHTML = `
        <div class="lb-left">
          <span class="lb-dot" style="background:${k.color.primary}"></span>
          <span class="lb-name">${k.name}</span>
        </div>
        <span class="lb-meta">${k.isPlayer ? '👑' : `${this.sim.areAllied(this.sim.playerKingdomId, k.id) ? '🤝' : ''}${row.archetype.icon}G${k.generation}`} · ${row.territoryPct}%</span>
      `;
      el.addEventListener('click', () => {
        if (!k.isPlayer) {
          this.state.inspectedKingdomId = k.id;
          this.toggleNeuralDrawer(true);
          this.callbacks.onFocusKingdom(k.id);
        } else {
          this.callbacks.onCenterKeep();
        }
      });
      this.el.leaderboardList.appendChild(el);
    }

    // 4. Neural Observatory Drawer
    if (this.state.neuralOpen) {
      this.updateNeuralDrawer();
    }

    // 5. Game Over / Victory check
    if (this.sim.gameOver && this.el.endOverlay.classList.contains('hidden')) {
      this.showEndOverlay();
    }
  }

  updateNeuralDrawer() {
    const evo = this.sim.evolution;
    const ais = this.sim.kingdoms.filter((k) => !k.isPlayer && k.alive);

    // Populate AI selector dropdown safely
    const currentOpts = Array.from(this.el.aiSelect.options).map((o) => Number(o.value));
    const nextIds = ais.map((a) => a.id);
    if (currentOpts.length !== nextIds.length || currentOpts.some((id, idx) => id !== nextIds[idx])) {
      this.el.aiSelect.innerHTML = '';
      for (const ai of ais) {
        const opt = document.createElement('option');
        opt.value = String(ai.id);
        opt.textContent = `${ai.name} (Gen ${ai.generation})`;
        this.el.aiSelect.appendChild(opt);
      }
    }

    const ai = this.ensureValidInspectedAI();
    if (ai) {
      this.el.aiSelect.value = String(ai.id);
    }

    if (this.state.neuralTab === 'brain' && ai && ai.brain) {
      const arch = ai.brain.classifyArchetype();
      const totalCells = this.sim.world.gridSize * this.sim.world.gridSize;
      const eraRoman = AGES[ai.age || 1]?.roman || 'I';
      const player = this.sim.getPlayerKingdom();

      this.el.aiColorDot.style.background = ai.color.primary;
      this.el.aiNameHeading.textContent = `${ai.name} — ${ai.realmName} (Era ${eraRoman})`;
      if (player && player.alive && !this.sim.spectatorMode) {
        this.el.allianceBtn.classList.remove('hidden');
        const allied = this.sim.areAllied(player.id, ai.id);
        this.el.allianceBtn.textContent = allied ? '💔 Romper' : `🤝 Aliança (${ALLIANCE_COST_GOLD}🪙)`;
        this.el.allianceBtn.classList.toggle('active', allied);
      } else {
        this.el.allianceBtn.classList.add('hidden');
      }

      this.el.aiArchetypeBadge.textContent = `${arch.icon} ${arch.name}`;
      this.el.aiArchetypeBadge.style.color = arch.color;
      this.el.aiGenBadge.textContent = ai.spawnShieldTimer > 0
        ? `🛡️ ${Math.ceil(ai.spawnShieldTimer)}s · Gen ${ai.generation}`
        : `Gen ${ai.generation}`;
      this.el.aiLineageText.textContent = `Linhagem: ${ai.lineage}`;
      this.el.aiFitness.textContent = String(ai.fitness);
      this.el.aiKills.textContent = String(ai.stats.kills);
      this.el.aiTerritory.textContent = `${((ai.territoryCells / totalCells) * 100).toFixed(1)}%`;
      this.el.aiAction.textContent = ai.aiState.topAction.replace(/^[^\s]+\s/, '');

      // Tendencies
      const tend = ai.brain.computeTendencies();
      for (const [key, val] of Object.entries(tend)) {
        const fill = this.el.tendencyBars.querySelector(`[data-tend="${key}"]`);
        const lbl = this.el.tendencyBars.querySelector(`[data-tend-val="${key}"]`);
        if (fill) fill.style.width = `${val}%`;
        if (lbl) lbl.textContent = `${val}%`;
      }

      // Decision log
      this.el.decisionLog.innerHTML = '';
      const logs = ai.aiState.decisionLog.slice(0, 5);
      if (logs.length === 0) {
        const li = document.createElement('li');
        li.textContent = 'Observando recursos e fronteiras iniciais...';
        this.el.decisionLog.appendChild(li);
      } else {
        for (const item of logs) {
          const li = document.createElement('li');
          li.textContent = `${item.text}${item.count > 1 ? ` (×${item.count})` : ''}`;
          this.el.decisionLog.appendChild(li);
        }
      }

      // Live Neural Network Canvas
      this.visualizer.drawNetwork(ai.brain);
    }

    if (this.state.neuralTab === 'evo') {
      this.el.evoGen.textContent = String(evo.generation);
      this.el.evoRenewals.textContent = String(evo.totalRenewals);
      const bestLiving = ais.reduce((m, k) => Math.max(m, k.fitness), 0);
      const bestHof = evo.hallOfFame.length > 0 ? evo.hallOfFame[0].fitness : 0;
      this.el.evoBestFit.textContent = String(Math.max(bestLiving, bestHof));

      this.visualizer.drawFitnessChart(evo.history);

      // Archetype Meta Table
      this.el.archetypeMetaList.innerHTML = '';
      const archStats = evo.getArchetypeStats(this.sim.kingdoms);
      if (archStats.length === 0) {
        const emptyMeta = document.createElement('div');
        emptyMeta.className = 'muted-note';
        emptyMeta.textContent = 'Coletando desempenho dos arquétipos...';
        this.el.archetypeMetaList.appendChild(emptyMeta);
      } else {
        for (const stat of archStats) {
          const row = document.createElement('div');
          row.className = 'hof-row';
          row.innerHTML = `
            <div>
              <strong style="color:${stat.color}">${stat.icon} ${stat.name}</strong>
              <small>${stat.aliveCount} vivos · ${stat.count} no total · ${stat.totalKills} abates</small>
            </div>
            <strong>méd. ${stat.avgFitness}</strong>
          `;
          this.el.archetypeMetaList.appendChild(row);
        }
      }

      this.el.hallOfFameList.innerHTML = '';
      const hof = evo.hallOfFame.slice(0, 6);
      if (hof.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'muted-note';
        empty.textContent = 'Nenhuma IA caiu ainda. Clique em “Renovar Pior IA Agora” para testar a evolução imediata.';
        this.el.hallOfFameList.appendChild(empty);
      } else {
        hof.forEach((entry, idx) => {
          const row = document.createElement('div');
          row.className = 'hof-row';
          row.innerHTML = `
            <div>
              <strong>#${idx + 1} ${entry.archetypeIcon} ${entry.name}</strong>
              <small>${entry.archetypeName} · Gen ${entry.generation} · ${entry.kills} abates</small>
            </div>
            <strong>${entry.fitness} pts</strong>
          `;
          this.el.hallOfFameList.appendChild(row);
        });
      }
    }

    if (this.state.neuralTab === 'diag') {
      // Populate Brain Comparator dropdowns
      const syncSelect = (sel, fallbackIdx) => {
        const cur = Array.from(sel.options).map((o) => Number(o.value));
        const ids = ais.map((a) => a.id);
        if (cur.length !== ids.length || cur.some((id, i) => id !== ids[i])) {
          const prevVal = Number(sel.value);
          sel.innerHTML = '';
          ais.forEach((a) => {
            const opt = document.createElement('option');
            opt.value = String(a.id);
            opt.textContent = `${a.name} (G${a.generation})`;
            sel.appendChild(opt);
          });
          if (ids.includes(prevVal)) sel.value = String(prevVal);
          else if (ais[fallbackIdx]) sel.value = String(ais[fallbackIdx].id);
        }
      };
      syncSelect(this.el.compareSelectA, 0);
      syncSelect(this.el.compareSelectB, Math.min(1, ais.length - 1));

      const aiA = ais.find((a) => a.id === Number(this.el.compareSelectA.value));
      const aiB = ais.find((a) => a.id === Number(this.el.compareSelectB.value));
      if (aiA && aiB && aiA.brain && aiB.brain) {
        const dist = NeuralNetwork.geneticDistance(aiA.brain, aiB.brain);
        const tA = aiA.brain.computeTendencies();
        const tB = aiB.brain.computeTendencies();
        this.el.compareResult.innerHTML = `
          <div class="compare-dist-badge">Divergência Genética: ${dist}%</div>
          <div class="compare-grid">
            <strong style="color:${aiA.color.light}">${aiA.name}</strong>
            <span class="lbl">IA</span>
            <strong style="color:${aiB.color.light}">${aiB.name}</strong>
            <span>${aiA.fitness}</span><span class="lbl">Aptidão</span><span>${aiB.fitness}</span>
            <span>Era ${AGES[aiA.age || 1]?.roman}</span><span class="lbl">Era</span><span>Era ${AGES[aiB.age || 1]?.roman}</span>
            <span>${tA.militarismo}%</span><span class="lbl">Militarismo</span><span>${tB.militarismo}%</span>
            <span>${tA.economia}%</span><span class="lbl">Economia</span><span>${tB.economia}%</span>
            <span>${tA.expansao}%</span><span class="lbl">Expansão</span><span>${tB.expansao}%</span>
            <span>${tA.defesa}%</span><span class="lbl">Defesa</span><span>${tB.defesa}%</span>
            <span>${tA.tecnologia}%</span><span class="lbl">Tecnologia</span><span>${tB.tecnologia}%</span>
          </div>
        `;
      } else {
        this.el.compareResult.textContent = 'Aguardando pelo menos 2 IAs vivas para comparar.';
      }

      // Live diagnostics summary
      const diag = this.sim.logger.computeDiagnostics(this.sim);
      const season = this.sim.getCurrentSeason();
      const rows = [
        { k: 'Estação Atual', v: `${season.icon} ${season.name}` },
        { k: 'Sobrevivência Média IA', v: `${diag.averageAiSurvivalSeconds}s` },
        { k: 'Alianças Ativas', v: String(diag.activeAlliances) },
        { k: 'IAs Estagnadas (>50s, ≤2 edif.)', v: String(diag.stalledAIs.length) },
        { k: 'Renovações Globais', v: String(diag.totalRenewalsGlobal) },
      ];
      this.el.liveDiagnosticsList.innerHTML = '';
      for (const r of rows) {
        const div = document.createElement('div');
        div.className = 'hof-row';
        div.innerHTML = `<span>${r.k}</span><strong>${r.v}</strong>`;
        this.el.liveDiagnosticsList.appendChild(div);
      }
      if (diag.balanceWarnings.length > 0) {
        for (const w of diag.balanceWarnings) {
          const warn = document.createElement('div');
          warn.className = 'hof-row';
          warn.style.borderColor = '#c94e45';
          warn.innerHTML = `<small style="color:#ffc2bd">⚠️ ${w}</small>`;
          this.el.liveDiagnosticsList.appendChild(warn);
        }
      }
    }
  }

  showEndOverlay() {
    const player = this.sim.getPlayerKingdom();
    const victory = this.sim.gameResult === 'victory';
    this.el.endIcon.textContent = victory ? '👑' : '⚔️';
    this.el.endTitle.textContent = victory ? 'Vitória Imperial!' : 'Feudo Conquistado';
    this.el.endSubtitle.textContent = victory
      ? 'Seu estandarte domina o vale sobre os reinos neurais.'
      : 'Seu castelo caiu, mas as IAs continuarão evoluindo a cada geração.';

    const totalCells = this.sim.world.gridSize * this.sim.world.gridSize;
    const maxPct = player ? ((player.stats.maxTerritory / totalCells) * 100).toFixed(1) : '0';
    this.el.endStats.innerHTML = `
      <div class="end-stat"><span>Pontuação</span><strong>${player ? player.fitness : 0}</strong></div>
      <div class="end-stat"><span>Território Máx.</span><strong>${maxPct}%</strong></div>
      <div class="end-stat"><span>Abates</span><strong>${player ? player.stats.kills : 0}</strong></div>
      <div class="end-stat"><span>Geração das IAs</span><strong>Gen ${this.sim.evolution.generation}</strong></div>
    `;
    this.el.endOverlay.classList.remove('hidden');
  }
}
