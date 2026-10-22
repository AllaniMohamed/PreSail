import { useEffect, useRef } from 'react';

/**
 * TelemetryCanvas — PreSail's animated hero background.
 * Sailing telemetry channels drift left while a wind-vane needle sweeps a
 * circular compass bezel, with a small sloop bobbing at its centre and a
 * swell running along the bottom edge. Pure canvas, no deps.
 * Respects prefers-reduced-motion. Props are unchanged from the flight version.
 */

const PALETTES = {
  dark: {
    grid: 'rgba(255,255,255,0.055)',
    stamp: 'rgba(135,148,174,0.52)',
    gaugeRing: 'rgba(135,148,174,0.10)',
    tickMajor: 'rgba(135,148,174,0.20)',
    tickMinor: 'rgba(135,148,174,0.12)',
    channelLabel: 'rgba(135,148,174,0.82)',
    bezelLabel: 'rgba(135,148,174,0.62)',
    cardinal: 'rgba(135,148,174,0.50)',

    telemetryAlpha: 0.34,
    accentStartAlpha: 0.16,
    accentEndAlpha: 0.92,
    needleGlowAlpha: 0.68,
    hullAlpha: 0.85,
    sailAlpha: 0.16,
    seaAlpha: [0.3, 0.18],

    eventOk: '62,207,142',
    eventCheck: '245,166,35',
    eventDanger: '242,95,92',
  },

  light: {
    grid: 'rgba(12,15,20,0.15)',
    stamp: 'rgba(55,62,80,0.72)',
    gaugeRing: 'rgba(35,39,51,0.25)',
    tickMajor: 'rgba(35,39,51,0.40)',
    tickMinor: 'rgba(35,39,51,0.28)',
    channelLabel: 'rgba(55,62,80,0.90)',
    bezelLabel: 'rgba(55,62,80,0.80)',
    cardinal: 'rgba(55,62,80,0.70)',

    telemetryAlpha: 0.5,
    accentStartAlpha: 0.22,
    accentEndAlpha: 0.95,
    needleGlowAlpha: 0.52,
    hullAlpha: 0.9,
    sailAlpha: 0.22,
    seaAlpha: [0.45, 0.28],

    eventOk: '20,145,91',
    eventCheck: '194,113,18',
    eventDanger: '205,55,55',
  },
};

// Named after the channels on a sailing instrument bus:
// speed over ground, apparent wind angle, true wind speed, heading, depth, heel
const CHANNELS = ['SOG', 'AWA', 'TWS', 'HDG', 'DPT', 'HEL'];
const EVENT_TYPES = {
  ok: { key: 'eventOk', label: 'OK' },
  check: { key: 'eventCheck', label: 'CHK' },
  danger: { key: 'eventDanger', label: 'ERR' },
};
const FONT = '"JetBrains Mono", monospace';
const DEG = Math.PI / 180;
const SPACING = 6;

export default function TelemetryCanvas({ accent = '#0b82f9', speed = 1, className = '', theme = 'dark' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const palette = PALETTES[theme] || PALETTES.dark;

    let W = 0, H = 0, raf = 0, t = 0;

    const hex = accent.replace('#', '');
    const n = parseInt(hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex, 16);
    const ar = (n >> 16) & 255, ag = (n >> 8) & 255, ab = n & 255;
    const acc = (a) => `rgba(${ar},${ag},${ab},${a})`;

    const chans = CHANNELS.map((label) => ({
      label,
      pts: [],
      y: 0,
      phase: Math.random() * 1000,
      amp: 14 + Math.random() * 14,
      stepEvery: 3 + Math.floor(Math.random() * 3),
      tick: 0,
      last: 0,
      event: null,
      nextEvent: 200 + Math.random() * 500,
    }));

    const drawGrid = () => {
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      const gridGap = 120;
      const offset = (t * 0.6) % gridGap;
      for (let x = W + gridGap; x > -gridGap; x -= gridGap) {
        const gx = Math.round(x - offset) + 0.5;
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
      }
      // countdown stamps along the time axis (a race-start clock)
      ctx.font = `10px ${FONT}`;
      ctx.fillStyle = palette.stamp;
      const stamp = Math.floor((t * 0.6) / gridGap);
      for (let x = W + gridGap; x > -gridGap; x -= gridGap) {
        const gx = Math.round(x - offset);
        const s = stamp + Math.round((W - x) / gridGap);
        const sec = (s * 2) % 60, min = Math.floor((s * 2) / 60) % 60;
        ctx.fillText('T-' + String(14 - (min % 15)).padStart(2, '0') + ':' + String(59 - sec).padStart(2, '0'), gx + 6, H - 14);
      }
    };

    const drawSea = () => {
      palette.seaAlpha.forEach((alpha, l) => {
        ctx.beginPath();
        const base = H - 40 - l * 24;
        for (let x = 0; x <= W; x += 8) {
          const y = base
            + Math.sin(x * (l ? 0.009 : 0.012) + t * (l ? 0.014 : 0.02)) * 8
            + Math.sin(x * 0.031 + t * 0.03 + l) * 2.5;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = acc(alpha);
        ctx.lineWidth = l ? 1.25 : 1.5;
        ctx.stroke();
      });
    };

    const drawCompass = () => {
      const cx = W / 2, cy = H * 0.52, R = Math.min(W, H) * 0.46, s = R / 290;

      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = palette.gaugeRing;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.setLineDash([2, 8]);
      ctx.arc(cx, cy, R * 0.62, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      // full circular tick ring: every 5°, major every 30°
      for (let i = 0; i < 72; i++) {
        const a = (i * 5 - 90) * DEG;
        const major = i % 6 === 0;
        const r1 = R - (major ? 18 : 9), r2 = R - 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.strokeStyle = major ? palette.tickMajor : palette.tickMinor;
        ctx.lineWidth = major ? 2 : 1;
        ctx.stroke();
      }

      // bezel degrees outside the ring, cardinals inside it
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `10px ${FONT}`;
      ctx.fillStyle = palette.bezelLabel;
      for (let d = 0; d < 360; d += 30) {
        const a = (d - 90) * DEG;
        ctx.fillText(String(d).padStart(3, '0') + '°', cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18));
      }
      ctx.font = `11px ${FONT}`;
      ctx.fillStyle = palette.cardinal;
      [['N', -90], ['E', 0], ['S', 90], ['W', 180]].forEach(([c, d]) => {
        ctx.fillText(c, cx + Math.cos(d * DEG) * (R - 38), cy + Math.sin(d * DEG) * (R - 38));
      });
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';

      // wind-vane needle sweeping either side of north
      const flutter = Math.sin(t * 0.045) * 0.35 + Math.sin(t * 0.11) * 0.18;
      const na = (-90 + Math.sin(t * 0.0035) * 62 + flutter) * DEG;
      const nx = Math.cos(na), ny = Math.sin(na);
      const x0 = cx - nx * R * 0.18, y0 = cy - ny * R * 0.18;
      const x1 = cx + nx * R * 0.82, y1 = cy + ny * R * 0.82;
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, acc(palette.accentStartAlpha));
      grad.addColorStop(1, acc(palette.accentEndAlpha));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.shadowColor = acc(palette.needleGlowAlpha);
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = acc(0.95);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x1, y1, 8, 0, Math.PI * 2);
      ctx.strokeStyle = acc(0.3);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // sloop at the centre, riding the local swell drawn below it
      const sw = (x, l) => Math.sin(x * 0.05 + t * 0.03 + l * 1.3) * 2.5 * s;
      ctx.save();
      ctx.translate(cx, cy + sw(cx, 0));
      ctx.scale(s, s);
      ctx.translate(0, 30);
      ctx.rotate(Math.cos(cx * 0.05 + t * 0.03) * 0.04);
      ctx.translate(0, -30);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      const poly = (pts, fillA, strokeA, w) => {
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath();
        if (fillA) { ctx.fillStyle = acc(fillA); ctx.fill(); }
        ctx.strokeStyle = acc(strokeA);
        ctx.lineWidth = w / s;
        ctx.stroke();
      };
      poly([[-52, 10], [52, 10], [36, 30], [-34, 30]], 0, palette.hullAlpha, 2);
      poly([[5, -66], [5, 4], [48, 4]], palette.sailAlpha, palette.hullAlpha - 0.05, 1.5);
      poly([[-5, -60], [-5, 4], [-44, 4]], palette.sailAlpha * 0.65, palette.hullAlpha - 0.15, 1.5);
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(0, -72);
      ctx.strokeStyle = acc(palette.hullAlpha);
      ctx.lineWidth = 2 / s;
      ctx.stroke();
      ctx.restore();
      ctx.lineCap = 'butt';

      // local water under the hull, fading out sideways; drawn last so the hull sits in it
      const hw = 130 * s;
      for (let l = 0; l < 3; l++) {
        const g = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
        g.addColorStop(0, acc(0));
        g.addColorStop(0.5, acc(Math.min(1, palette.seaAlpha[0] * 2) * (1 - l * 0.25)));
        g.addColorStop(1, acc(0));
        ctx.beginPath();
        for (let x = cx - hw; x <= cx + hw; x += 6) {
          const y = cy + (27 + l * 7) * s + sw(x, l);
          if (x === cx - hw) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    };

    const drawChannels = () => {
      const bandH = H / (chans.length + 1);
      chans.forEach((ch, i) => {
        ch.y = bandH * (i + 0.9);
        ch.tick++;
        if (ch.tick % ch.stepEvery === 0) {
          const target = Math.sin((t + ch.phase) * 0.01) * ch.amp;
          ch.last += (target - ch.last) * 0.3 + (Math.random() - 0.5) * ch.amp * 0.7;
          ch.last = Math.max(-ch.amp * 1.6, Math.min(ch.amp * 1.6, ch.last));
          ch.pts.push(ch.last);
          const maxPts = Math.ceil(W / SPACING) + 4;
          if (ch.pts.length > maxPts) ch.pts.splice(0, ch.pts.length - maxPts);
        }
        const shift = ((ch.tick % ch.stepEvery) / ch.stepEvery) * SPACING * speed;

        ctx.beginPath();
        for (let p = 0; p < ch.pts.length; p++) {
          const x = W - (ch.pts.length - 1 - p) * SPACING - shift;
          const y = ch.y + ch.pts[p];
          if (p === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = acc(palette.telemetryAlpha);
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.font = `10px ${FONT}`;
        ctx.fillStyle = palette.channelLabel;
        ctx.fillText(ch.label, 24, ch.y - ch.amp - 10);

        ch.nextEvent--;
        if (ch.nextEvent <= 0 && !ch.event) {
          const roll = Math.random();
          ch.event = {
            x: W - 60 - Math.random() * (W * 0.3),
            age: 0,
            // 80% OK, 17.5% CHK, 2.5% ERR
            type: roll < 0.025 ? 'danger' : roll < 0.2 ? 'check' : 'ok',
          };
          ch.nextEvent = 400 + Math.random() * 700;
        }
        if (ch.event) {
          const ev = ch.event;
          ev.age++;
          ev.x -= speed;
          const a = Math.max(0, 1 - ev.age / 180);
          const cfg = EVENT_TYPES[ev.type];
          const col = palette[cfg.key];
          ctx.beginPath();
          ctx.arc(ev.x, ch.y, 3, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${col},${0.9 * a})`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ev.x, ch.y, 3 + ev.age * 0.25, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${col},${0.35 * a})`;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.font = `9px ${FONT}`;
          ctx.fillStyle = `rgba(${col},${0.8 * a})`;
          ctx.fillText(cfg.label, ev.x + 10, ch.y - 6);
          if (ev.age > 220 || ev.x < -40) ch.event = null;
        }
      });
    };

    const draw = () => {
      t += speed;
      ctx.clearRect(0, 0, W, H);
      drawGrid();
      drawChannels();
      drawCompass();
      drawSea();
      if (!reduced) raf = requestAnimationFrame(draw);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduced) draw();
    };

    // reduced motion: render a single static frame with some history pre-filled
    resize();
    if (reduced) {
      for (let k = 0; k < 400; k++) {
        t += speed;
        chans.forEach((ch) => {
          ch.tick++;
          if (ch.tick % ch.stepEvery === 0) {
            const target = Math.sin((t + ch.phase) * 0.01) * ch.amp;
            ch.last += (target - ch.last) * 0.3 + (Math.random() - 0.5) * ch.amp * 0.7;
            ch.pts.push(ch.last);
          }
        });
      }
    }
    window.addEventListener('resize', resize);
    draw();

    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [accent, speed, theme]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}