export const INPUT_SIZE = 14;
export const HIDDEN_SIZE = 12;
export const OUTPUT_SIZE = 9;

function randNormal() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function sigmoid(x) {
  const c = clamp(x, -12, 12);
  return 1 / (1 + Math.exp(-c));
}

function xavierInit(fanIn, fanOut) {
  const std = Math.sqrt(2 / (fanIn + fanOut));
  return Array.from({ length: fanOut }, () =>
    Array.from({ length: fanIn }, () => randNormal() * std)
  );
}

export const ARCHETYPES = {
  warlord: {
    id: 'warlord',
    name: 'Senhor da Guerra',
    icon: '⚔️',
    color: '#d9534f',
    description: 'Prioriza exércitos ofensivos, ataques precoces e cerco.',
    outputBias: [-0.2, 0.2, 0.0, 0.65, 0.85, 0.85, -0.1, 0.1, 0.55],
  },
  merchant: {
    id: 'merchant',
    name: 'Barão Mercador',
    icon: '💰',
    color: '#d9a441',
    description: 'Constrói economia robusta e avança eras para abrir Mercados.',
    outputBias: [0.9, 0.15, 0.65, 0.0, -0.1, -0.3, 0.25, 0.35, 0.65],
  },
  colonizer: {
    id: 'colonizer',
    name: 'Colonizador',
    icon: '🏰',
    color: '#4c9f70',
    description: 'Expande fronteiras rapidamente com torres estratégicas.',
    outputBias: [0.35, 0.95, 0.45, 0.1, 0.15, -0.05, 0.35, 0.1, 0.25],
  },
  guardian: {
    id: 'guardian',
    name: 'Guardião de Ferro',
    icon: '🛡️',
    color: '#5b8cc4',
    description: 'Fortalece defesas, muralhas e contra-ataques.',
    outputBias: [0.25, 0.55, 0.2, 0.35, 0.45, -0.35, 0.95, 0.45, 0.2],
  },
  artificer: {
    id: 'artificer',
    name: 'Mestre Artífice',
    icon: '🔨',
    color: '#a36fd1',
    description: 'Busca superioridade tecnológica, Era III e Catapultas.',
    outputBias: [0.55, 0.1, 0.35, 0.25, 0.15, -0.1, 0.2, 0.95, 0.9],
  },
  strategist: {
    id: 'strategist',
    name: 'Estrategista',
    icon: '♟️',
    color: '#54aeb8',
    description: 'Equilibra economia, expansão, eras, defesa e ataque.',
    outputBias: [0.3, 0.3, 0.3, 0.3, 0.35, 0.2, 0.3, 0.35, 0.35],
  },
};

export const ARCHETYPE_LIST = Object.values(ARCHETYPES);

export class NeuralNetwork {
  constructor(archetypeId = null) {
    this.inputSize = INPUT_SIZE;
    this.hiddenSize = HIDDEN_SIZE;
    this.outputSize = OUTPUT_SIZE;

    this.wIH = xavierInit(INPUT_SIZE, HIDDEN_SIZE);
    this.bH = Array.from({ length: HIDDEN_SIZE }, () => randNormal() * 0.25);

    this.wHO = xavierInit(HIDDEN_SIZE, OUTPUT_SIZE);
    this.bO = Array.from({ length: OUTPUT_SIZE }, () => randNormal() * 0.25);

    if (archetypeId && ARCHETYPES[archetypeId]) {
      const bias = ARCHETYPES[archetypeId].outputBias;
      for (let o = 0; o < OUTPUT_SIZE; o++) {
        this.bO[o] += (bias[o] || 0) * 0.65;
      }
    }

    // Domain semantic nudges so early generations make purposeful decisions
    // Inputs: 0:wood, 1:stone, 2:food, 3:gold, 4:popRatio, 5:armyPower,
    //         6:threat, 7:enemyDist, 8:territory, 9:keepHp, 10:enemyStrength,
    //         11:progress, 12:age, 13:enemyFortification
    this.seedHint(0, [4, 2, 0], 0.32);
    this.seedHint(1, [11, 12, 13], 0.28);

    this.lastInputs = new Array(INPUT_SIZE).fill(0);
    this.lastHidden = new Array(HIDDEN_SIZE).fill(0);
    this.lastOutputs = new Array(OUTPUT_SIZE).fill(0.5);
    this.outputEMA = new Array(OUTPUT_SIZE).fill(0.5);
  }

  seedHint(hiddenIdx, inputIndices, strength = 0.25) {
    if (hiddenIdx >= this.hiddenSize) return;
    for (const i of inputIndices) {
      if (i < this.inputSize) {
        this.wIH[hiddenIdx][i] += strength;
      }
    }
  }

  forward(inputs) {
    const inp = new Array(this.inputSize);
    for (let i = 0; i < this.inputSize; i++) {
      inp[i] = clamp(Number.isFinite(inputs[i]) ? inputs[i] : 0, -1, 1);
    }

    const hid = new Array(this.hiddenSize);
    for (let h = 0; h < this.hiddenSize; h++) {
      let sum = this.bH[h];
      const row = this.wIH[h];
      for (let i = 0; i < this.inputSize; i++) {
        sum += row[i] * inp[i];
      }
      hid[h] = Math.tanh(sum);
    }

    const out = new Array(this.outputSize);
    for (let o = 0; o < this.outputSize; o++) {
      let sum = this.bO[o];
      const row = this.wHO[o];
      for (let h = 0; h < this.hiddenSize; h++) {
        sum += row[h] * hid[h];
      }
      const act = sigmoid(sum);
      out[o] = act;
      this.outputEMA[o] = this.outputEMA[o] * 0.92 + act * 0.08;
    }

    this.lastInputs = inp;
    this.lastHidden = hid;
    this.lastOutputs = out;
    return out;
  }

  reinforce(outputDeltas, lr = 0.04) {
    for (let o = 0; o < this.outputSize; o++) {
      const delta = clamp(outputDeltas[o] || 0, -1, 1);
      if (delta === 0) continue;
      this.bO[o] = clamp(this.bO[o] + delta * lr * 0.4, -3.5, 3.5);
      for (let h = 0; h < this.hiddenSize; h++) {
        this.wHO[o][h] = clamp(
          this.wHO[o][h] + delta * this.lastHidden[h] * lr,
          -3.5,
          3.5
        );
      }
    }
  }

  clone() {
    const copy = new NeuralNetwork();
    copy.wIH = this.wIH.map((r) => r.slice());
    copy.bH = this.bH.slice();
    copy.wHO = this.wHO.map((r) => r.slice());
    copy.bO = this.bO.slice();
    copy.lastInputs = this.lastInputs.slice();
    copy.lastHidden = this.lastHidden.slice();
    copy.lastOutputs = this.lastOutputs.slice();
    copy.outputEMA = this.outputEMA.slice();
    return copy;
  }

  mutate(rate = 0.16, strength = 0.42) {
    const mutateVal = (v) => {
      if (Math.random() < rate) {
        return clamp(v + randNormal() * strength, -3.5, 3.5);
      }
      return v;
    };

    for (let h = 0; h < this.hiddenSize; h++) {
      this.bH[h] = mutateVal(this.bH[h]);
      for (let i = 0; i < this.inputSize; i++) {
        this.wIH[h][i] = mutateVal(this.wIH[h][i]);
      }
    }
    for (let o = 0; o < this.outputSize; o++) {
      this.bO[o] = mutateVal(this.bO[o]);
      for (let h = 0; h < this.hiddenSize; h++) {
        this.wHO[o][h] = mutateVal(this.wHO[o][h]);
      }
    }
    return this;
  }

  static crossover(parentA, parentB) {
    const child = new NeuralNetwork();
    const pick = (a, b) => {
      const r = Math.random();
      if (r < 0.45) return a;
      if (r < 0.9) return b;
      return (a + b) * 0.5;
    };

    for (let h = 0; h < HIDDEN_SIZE; h++) {
      child.bH[h] = pick(parentA.bH[h], parentB.bH[h]);
      for (let i = 0; i < INPUT_SIZE; i++) {
        child.wIH[h][i] = pick(parentA.wIH[h][i], parentB.wIH[h][i]);
      }
    }
    for (let o = 0; o < OUTPUT_SIZE; o++) {
      child.bO[o] = pick(parentA.bO[o], parentB.bO[o]);
      for (let h = 0; h < HIDDEN_SIZE; h++) {
        child.wHO[o][h] = pick(parentA.wHO[o][h], parentB.wHO[o][h]);
      }
    }
    return child;
  }

  computeTendencies() {
    const raw = new Array(this.outputSize);
    for (let o = 0; o < this.outputSize; o++) {
      const weightMag =
        this.wHO[o].reduce((acc, w) => acc + Math.abs(w), 0) / this.hiddenSize;
      const biasSig = sigmoid(this.bO[o] * 0.9);
      const ema = this.outputEMA[o] ?? 0.5;
      raw[o] = clamp(biasSig * 0.42 + ema * 0.46 + clamp(weightMag / 2.2, 0, 1) * 0.12, 0.05, 0.99);
    }

    const toPct = (v) => Math.round(clamp(v * 100, 5, 100));

    return {
      militarismo: toPct(raw[3] * 0.2 + raw[4] * 0.3 + raw[5] * 0.38 + raw[8] * 0.12),
      economia: toPct(raw[0] * 0.56 + raw[2] * 0.3 + raw[8] * 0.14),
      expansao: toPct(raw[1] * 0.72 + raw[2] * 0.15 + raw[5] * 0.13),
      defesa: toPct(raw[6] * 0.68 + raw[1] * 0.2 + raw[7] * 0.12),
      tecnologia: toPct(raw[7] * 0.54 + raw[8] * 0.32 + raw[0] * 0.14),
    };
  }

  classifyArchetype() {
    const t = this.computeTendencies();
    const values = [t.militarismo, t.economia, t.expansao, t.defesa, t.tecnologia];
    const max = Math.max(...values);
    const min = Math.min(...values);

    if (max - min <= 9) {
      return ARCHETYPES.strategist;
    }
    if (t.militarismo === max) return ARCHETYPES.warlord;
    if (t.economia === max) return ARCHETYPES.merchant;
    if (t.expansao === max) return ARCHETYPES.colonizer;
    if (t.defesa === max) return ARCHETYPES.guardian;
    return ARCHETYPES.artificer;
  }

  toJSON() {
    return {
      inputSize: this.inputSize,
      hiddenSize: this.hiddenSize,
      outputSize: this.outputSize,
      wIH: this.wIH.map((r) => r.slice()),
      bH: this.bH.slice(),
      wHO: this.wHO.map((r) => r.slice()),
      bO: this.bO.slice(),
      outputEMA: this.outputEMA.slice(),
    };
  }

  static fromJSON(data) {
    const nn = new NeuralNetwork();
    if (!data || data.inputSize !== INPUT_SIZE || data.hiddenSize !== HIDDEN_SIZE || data.outputSize !== OUTPUT_SIZE) {
      return nn;
    }
    nn.wIH = data.wIH.map((r) => r.slice());
    nn.bH = data.bH.slice();
    nn.wHO = data.wHO.map((r) => r.slice());
    nn.bO = data.bO.slice();
    if (Array.isArray(data.outputEMA) && data.outputEMA.length === OUTPUT_SIZE) {
      nn.outputEMA = data.outputEMA.slice();
    }
    return nn;
  }

  static geneticDistance(nnA, nnB) {
    if (!nnA || !nnB) return 0;
    let sumDiff = 0;
    let count = 0;
    for (let h = 0; h < HIDDEN_SIZE; h++) {
      sumDiff += Math.abs(nnA.bH[h] - nnB.bH[h]);
      count += 1;
      for (let i = 0; i < INPUT_SIZE; i++) {
        sumDiff += Math.abs(nnA.wIH[h][i] - nnB.wIH[h][i]);
        count += 1;
      }
    }
    for (let o = 0; o < OUTPUT_SIZE; o++) {
      sumDiff += Math.abs(nnA.bO[o] - nnB.bO[o]);
      count += 1;
      for (let h = 0; h < HIDDEN_SIZE; h++) {
        sumDiff += Math.abs(nnA.wHO[o][h] - nnB.wHO[o][h]);
        count += 1;
      }
    }
    // Normalized L1 mean divergence scaled cleanly to 0..100%
    const meanAbs = sumDiff / Math.max(1, count);
    return Math.round(clamp((meanAbs / 1.4) * 100, 0, 100));
  }
}
