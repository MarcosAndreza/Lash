// Desenha o "mapeamento" de cílios de cada modelo: um olho com os fios em escala
// e o comprimento (mm) de cada zona, como a lash designer faz antes de aplicar.
(function () {
  const MAPS = {
    'volume-brasileiro': { zones: [9, 10, 11, 11, 11], tilt: 0.55, volume: true },
    esquilo: { zones: [8, 9, 11, 12, 10], tilt: 0.75 },
    boneca: { zones: [9, 11, 12, 11, 9], tilt: 0.45 },
    gatinho: { zones: [8, 9, 10, 11, 12], tilt: 0.95 },
    personalizado: { zones: [10, 10, 10, 10, 10], tilt: 0.6, unknown: true },
    manutencao: { zones: [9, 10, 11, 11, 10], tilt: 0.6, gaps: true },
    hero: { zones: [8, 9, 10, 11, 12, 13], tilt: 0.9 }
  };

  // olho: cantos e pálpebras (curvas de Bézier cúbicas)
  const P0 = [34, 120], C1 = [92, 60], C2 = [222, 52], P3 = [292, 108];
  const L1 = [104, 156], L2 = [232, 150];
  const bez = (a, b, c, d, t) => {
    const u = 1 - t;
    return [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
  };
  const dbez = (a, b, c, d, t) => {
    const u = 1 - t;
    return [0, 1].map(i => 3 * u * u * (b[i] - a[i]) + 6 * u * t * (c[i] - b[i]) + 3 * t * t * (d[i] - c[i]));
  };
  const rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  const f = n => n.toFixed(1);
  const T0 = 0.07, T1 = 0.97;

  function mmAt(zones, t) {
    const x = Math.min(Math.max((t - T0) / (T1 - T0), 0), 1) * (zones.length - 1);
    const i = Math.min(Math.floor(x), zones.length - 2);
    return zones[i] + (zones[i + 1] - zones[i]) * (x - i);
  }

  function lashMapSVG(id, opt = {}) {
    const m = MAPS[id] || MAPS.boneca;
    const scale = opt.scale || 4.1;
    const n = opt.count || (m.volume ? 22 : 28);
    const animate = !!opt.animate;
    const sw = opt.stroke || 1.7;
    const uid = 'e' + Math.random().toString(36).slice(2, 7);
    let lashes = '', lower = '', nums = '';

    for (let k = 0; k < n; k++) {
      if (m.gaps && [3, 4, 9, 13, 14, 19, 22, 23].includes(k)) continue;
      const t = T0 + (T1 - T0) * (k / (n - 1));
      const p = bez(P0, C1, C2, P3, t);
      const tg = dbez(P0, C1, C2, P3, t);
      const len = Math.hypot(tg[0], tg[1]);
      let d = [tg[1] / len, -tg[0] / len];           // normal para cima
      d = rot(d, m.tilt * (t - 0.32));                // abre para o canto externo
      const L = mmAt(m.zones, t) * scale;
      const tip = [p[0] + rot(d, 0.1)[0] * L, p[1] + rot(d, 0.1)[1] * L];
      const c = [p[0] + rot(d, -0.16)[0] * L * 0.55, p[1] + rot(d, -0.16)[1] * L * 0.55];
      const style = animate ? ` style="--len:${Math.ceil(L * 1.25)};--d:${(0.25 + k * 0.05).toFixed(2)}s"` : '';
      const dash = m.unknown ? ' stroke-dasharray="3 4"' : '';
      lashes += `<path class="lash" stroke-width="${sw}"${dash}${style} d="M${f(p[0])} ${f(p[1])}Q${f(c[0])} ${f(c[1])} ${f(tip[0])} ${f(tip[1])}"/>`;
      if (m.volume) {
        const q = [p[0] + d[0] * L * 0.38, p[1] + d[1] * L * 0.38];
        [-0.32, 0.32].forEach(a => {
          const b = rot(d, a);
          lashes += `<path class="lash" stroke-width="${(sw * 0.7).toFixed(2)}"${style} d="M${f(q[0])} ${f(q[1])}L${f(q[0] + b[0] * L * 0.5)} ${f(q[1] + b[1] * L * 0.5)}"/>`;
        });
      }
    }
    // cílios inferiores, discretos
    for (let k = 0; k < 12; k++) {
      const t = 0.18 + 0.72 * (k / 11);
      const p = bez(P0, L1, L2, P3, t);
      const tg = dbez(P0, L1, L2, P3, t);
      const len = Math.hypot(tg[0], tg[1]);
      const d = rot([-tg[1] / len, tg[0] / len], 0.35 * (t - 0.4));
      lower += `<path class="lash" stroke-width="1" opacity=".45" d="M${f(p[0])} ${f(p[1])}L${f(p[0] + d[0] * 7)} ${f(p[1] + d[1] * 7)}"/>`;
    }
    // números de cada zona (mm)
    if (opt.numbers !== false) {
      m.zones.forEach((z, i) => {
        const t = T0 + (T1 - T0) * (i / (m.zones.length - 1));
        const p = bez(P0, C1, C2, P3, t);
        const tg = dbez(P0, C1, C2, P3, t);
        const len = Math.hypot(tg[0], tg[1]);
        let d = rot([tg[1] / len, -tg[0] / len], m.tilt * (t - 0.32) + 0.1);
        const r = z * scale + 13;
        nums += `<text class="eye-num" text-anchor="middle" x="${f(Math.min(p[0] + d[0] * r, 334))}" y="${f(p[1] + d[1] * r + 4)}">${m.unknown ? '?' : z}</text>`;
      });
    }
    const eye = `M${P0}C${C1} ${C2} ${P3}C${L2} ${L1} ${P0}Z`;
    const label = opt.label || 'Mapeamento de cílios';
    return `<svg viewBox="-4 0 346 ${opt.tall ? 180 : 170}" role="img" aria-label="${label}">
      <defs><clipPath id="${uid}"><path d="${eye}"/></clipPath></defs>
      <g clip-path="url(#${uid})">
        <circle cx="166" cy="112" r="33" fill="currentColor" opacity=".16"/>
        <circle cx="166" cy="112" r="33" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".7"/>
        <circle cx="166" cy="112" r="14" fill="currentColor"/>
        <circle cx="176" cy="101" r="5" fill="#fff" opacity=".9"/>
      </g>
      <path class="eye-lid" d="M${P0}C${C1} ${C2} ${P3}"/>
      <path class="eye-lid" stroke-width="1.2" opacity=".6" d="M${P0}C${L1} ${L2} ${P3}"/>
      ${lower}${lashes}${nums}
    </svg>`;
  }

  window.lashMapSVG = lashMapSVG;
})();
