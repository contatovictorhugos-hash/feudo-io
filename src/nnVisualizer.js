import { NN_INPUT_LABELS, NN_OUTPUT_LABELS } from './config.js';

export class NeuralVisualizer {
  constructor(networkCanvas, chartCanvas) {
    this.networkCanvas = networkCanvas;
    this.chartCanvas = chartCanvas;
  }

  prepareCanvas(canvas, defaultH = 270) {
    if (!canvas) return null;
    const parent = canvas.parentElement;
    const cssW = parent ? Math.max(240, parent.clientWidth) : 340;
    const cssH = defaultH;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: cssW, h: cssH };
  }

  drawNetwork(brain) {
    const prep = this.prepareCanvas(this.networkCanvas, 320);
    if (!prep || !brain) return;
    const { ctx, w, h } = prep;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(13, 16, 19, 0.72)';
    ctx.fillRect(0, 0, w, h);

    const xInput = 104;
    const xHidden = w * 0.47;
    const xOutput = w - 122;

    const getLayerY = (count, idx) => {
      const padTop = 26;
      const padBottom = 18;
      if (count <= 1) return h * 0.5;
      return padTop + ((h - padTop - padBottom) * idx) / (count - 1);
    };

    const inputs = brain.lastInputs;
    const hidden = brain.lastHidden;
    const outputs = brain.lastOutputs;

    // Input -> Hidden weighted edges
    for (let hi = 0; hi < brain.hiddenSize; hi++) {
      const hy = getLayerY(brain.hiddenSize, hi);
      for (let ii = 0; ii < brain.inputSize; ii++) {
        const weight = brain.wIH[hi][ii];
        const signal = weight * (inputs[ii] || 0);
        const mag = Math.min(1, Math.abs(weight) / 1.8);
        const sigBoost = Math.min(0.65, Math.abs(signal) * 0.8);
        if (mag < 0.14 && sigBoost < 0.12) continue;
        ctx.strokeStyle = weight >= 0
          ? `rgba(110, 196, 126, ${0.08 + sigBoost * 0.7})`
          : `rgba(218, 92, 82, ${0.08 + sigBoost * 0.7})`;
        ctx.lineWidth = 0.6 + Math.min(2.2, Math.abs(signal) * 2.2);
        ctx.beginPath();
        ctx.moveTo(xInput, getLayerY(brain.inputSize, ii));
        ctx.lineTo(xHidden, hy);
        ctx.stroke();
      }
    }

    // Hidden -> Output weighted edges
    for (let oi = 0; oi < brain.outputSize; oi++) {
      const oy = getLayerY(brain.outputSize, oi);
      for (let hi = 0; hi < brain.hiddenSize; hi++) {
        const weight = brain.wHO[oi][hi];
        const signal = weight * (hidden[hi] || 0);
        const sigBoost = Math.min(0.85, Math.abs(signal) * 0.9);
        ctx.strokeStyle = weight >= 0
          ? `rgba(232, 194, 92, ${0.08 + sigBoost * 0.75})`
          : `rgba(218, 92, 82, ${0.08 + sigBoost * 0.75})`;
        ctx.lineWidth = 0.7 + Math.min(2.5, Math.abs(signal) * 2.4);
        ctx.beginPath();
        ctx.moveTo(xHidden, getLayerY(brain.hiddenSize, hi));
        ctx.lineTo(xOutput, oy);
        ctx.stroke();
      }
    }

    // Input nodes & labels
    ctx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
    for (let ii = 0; ii < brain.inputSize; ii++) {
      const y = getLayerY(brain.inputSize, ii);
      const val = inputs[ii] || 0;
      const intensity = Math.max(0.15, Math.min(1, val));
      ctx.fillStyle = `rgba(92, 168, 224, ${intensity})`;
      ctx.strokeStyle = '#d4cbb5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(xInput, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#c8c0ac';
      ctx.fillText(NN_INPUT_LABELS[ii], xInput - 9, y + 3);
    }

    // Hidden nodes
    for (let hi = 0; hi < brain.hiddenSize; hi++) {
      const y = getLayerY(brain.hiddenSize, hi);
      const val = hidden[hi] || 0;
      const alpha = 0.25 + Math.min(0.75, Math.abs(val));
      ctx.fillStyle = val >= 0
        ? `rgba(232, 194, 92, ${alpha})`
        : `rgba(212, 92, 82, ${alpha})`;
      ctx.strokeStyle = '#3b3528';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(xHidden, y, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Output nodes, labels & mini activation bars
    let topIdx = 0;
    for (let i = 1; i < outputs.length; i++) {
      if (outputs[i] > outputs[topIdx]) topIdx = i;
    }

    for (let oi = 0; oi < brain.outputSize; oi++) {
      const y = getLayerY(brain.outputSize, oi);
      const val = outputs[oi] || 0;
      const isTop = oi === topIdx;

      ctx.fillStyle = isTop ? '#f2cc62' : `rgba(110, 196, 126, ${0.25 + val * 0.75})`;
      ctx.strokeStyle = isTop ? '#fff1c1' : '#303b31';
      ctx.lineWidth = isTop ? 1.8 : 1;
      ctx.beginPath();
      ctx.arc(xOutput, y, isTop ? 6.8 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.textAlign = 'left';
      ctx.fillStyle = isTop ? '#f5dca0' : '#cfc7b4';
      ctx.font = isTop ? '700 9.5px "Plus Jakarta Sans", sans-serif' : '500 9.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(NN_OUTPUT_LABELS[oi], xOutput + 10, y + 2);

      // Tiny horizontal bar below text
      const barW = 78;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(xOutput + 10, y + 5, barW, 3);
      ctx.fillStyle = isTop ? '#f0c756' : '#57a86b';
      ctx.fillRect(xOutput + 10, y + 5, barW * val, 3);
    }

    // Layer captions (spaced cleanly with zero horizontal overlap)
    ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(201, 162, 75, 0.8)';
    ctx.textAlign = 'right';
    ctx.fillText(`Entradas (${brain.inputSize})`, xInput + 8, 12);
    ctx.textAlign = 'center';
    ctx.fillText(`Oculta (${brain.hiddenSize})`, xHidden, 12);
    ctx.textAlign = 'left';
    ctx.fillText(`Decisões (${brain.outputSize})`, xOutput + 6, 12);
  }

  drawFitnessChart(history) {
    const prep = this.prepareCanvas(this.chartCanvas, 170);
    if (!prep) return;
    const { ctx, w, h } = prep;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(13, 16, 19, 0.72)';
    ctx.fillRect(0, 0, w, h);

    const padL = 40;
    const padR = 14;
    const padT = 18;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    if (!history || history.length === 0) {
      ctx.fillStyle = '#a9a18e';
      ctx.textAlign = 'center';
      ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Aguardando primeira geração ou clique em', w * 0.5, h * 0.45);
      ctx.fillStyle = '#e6c264';
      ctx.fillText('“Renovar Pior IA” para registrar evolução', w * 0.5, h * 0.58);
      return;
    }

    let maxFit = 200;
    for (const pt of history) {
      if (pt.bestFitness > maxFit) maxFit = pt.bestFitness;
      if (pt.avgFitness > maxFit) maxFit = pt.avgFitness;
    }
    maxFit = Math.ceil(maxFit * 1.15);

    // Grid lines
    ctx.strokeStyle = 'rgba(235, 227, 208, 0.1)';
    ctx.lineWidth = 1;
    ctx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9a9280';

    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      const val = Math.round(maxFit * (1 - i / 3));
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(String(val), padL - 6, y + 3);
    }

    const toX = (i) =>
      history.length === 1 ? padL + plotW * 0.5 : padL + (plotW * i) / (history.length - 1);
    const toY = (val) => padT + plotH * (1 - val / maxFit);

    // Average Fitness line (sage green)
    ctx.strokeStyle = '#55a66a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    history.forEach((pt, i) => {
      const x = toX(i);
      const y = toY(pt.avgFitness);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Best Fitness line (brass gold)
    ctx.strokeStyle = '#e5bd5a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    history.forEach((pt, i) => {
      const x = toX(i);
      const y = toY(pt.bestFitness);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Dots on points
    history.forEach((pt, i) => {
      const x = toX(i);
      ctx.fillStyle = '#e5bd5a';
      ctx.beginPath();
      ctx.arc(x, toY(pt.bestFitness), 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#55a66a';
      ctx.beginPath();
      ctx.arc(x, toY(pt.avgFitness), 2.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // X-axis labels
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9a9280';
    const first = history[0];
    const last = history[history.length - 1];
    ctx.fillText(`Gen ${first.gen}`, toX(0), h - 8);
    if (history.length > 1) {
      ctx.fillText(`Gen ${last.gen}`, toX(history.length - 1), h - 8);
    }

    // Legend top-left
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e5bd5a';
    ctx.fillRect(padL + 6, 5, 10, 3);
    ctx.fillStyle = '#ebe3d0';
    ctx.fillText(`Melhor (${last.bestFitness})`, padL + 20, 10);

    ctx.fillStyle = '#55a66a';
    ctx.fillRect(padL + 115, 5, 10, 3);
    ctx.fillStyle = '#ebe3d0';
    ctx.fillText(`Média (${last.avgFitness})`, padL + 129, 10);
  }
}
