import { useEffect, useRef } from 'react';

/**
 * TelemetryCanvas — the animated hero background.
 * Flight-recorder channels (named after the actual inspection categories)
 * drift left while a gauge needle — an echo of the logo's dial — sweeps.
 * Pure canvas, no deps. Respects prefers-reduced-motion.
 */
export default function TelemetryCanvas({ accent = '#0b82f9', speed = 1, className = '', theme = 'dark' }) {
  const ref = useRef(null);
  const PALETTES = {
    dark: {
      // Slightly lighter / more visible than before
      grid: 'rgba(255,255,255,0.055)',
      stamp: 'rgba(135,148,174,0.52)',
      gaugeRing: 'rgba(135,148,174,0.10)',
      tickMajor: 'rgba(135,148,174,0.20)',
      tickMinor: 'rgba(135,148,174,0.12)',
      channelLabel: 'rgba(135,148,174,0.82)',

      telemetryAlpha: 0.34,
      accentStartAlpha: 0.16,
      accentEndAlpha: 0.92,
      needleGlowAlpha: 0.68,

      eventOk: '62,207,142',
      eventCheck: '245,166,35',
      eventDanger: '242,95,92',
    },

    light: {
      // Slightly darker / more defined than before
      grid: 'rgba(12,15,20,0.15)',
      stamp: 'rgba(55,62,80,0.72)',
      gaugeRing: 'rgba(35,39,51,0.25)',
      tickMajor: 'rgba(35,39,51,0.40)',
      tickMinor: 'rgba(35,39,51,0.28)',
      channelLabel: 'rgba(55,62,80,0.90)',

      telemetryAlpha: 0.50,
      accentStartAlpha: 0.22,
      accentEndAlpha: 0.95,
      needleGlowAlpha: 0.52,

      eventOk: '20,145,91',
      eventCheck: '194,113,18',
      eventDanger: '205,55,55',
    },
  };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const palette = PALETTES[theme] || PALETTES.dark;

    const CHANNELS = ['CFG', 'ENV', 'SEC', 'DEPS', 'BUILD', 'CI'];
    let W = 0, H = 0, raf = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    window.addEventListener('resize', resize);
    resize();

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

    const n = parseInt(accent.slice(1), 16);
    const ar = (n >> 16) & 255, ag = (n >> 8) & 255, ab = n & 255;

    let t = 0;
    const SPACING = 6;

    const draw = () => {
      t += speed;
      ctx.clearRect(0, 0, W, H);

      // drifting time grid + stamps
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      const gridGap = 120;
      const offset = (t * 0.6) % gridGap;
      for (let x = W + gridGap; x > -gridGap; x -= gridGap) {
        const gx = Math.round(x - offset) + 0.5;
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
      }
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.stamp;
      const stamp = Math.floor((t * 0.6) / gridGap);
      for (let x = W + gridGap; x > -gridGap; x -= gridGap) {
        const gx = Math.round(x - offset);
        const s = stamp + Math.round((W - x) / gridGap);
        const sec = (s * 2) % 60, min = Math.floor((s * 2) / 60) % 60;
        ctx.fillText('T-' + String(14 - (min % 15)).padStart(2, '0') + ':' + String(59 - sec).padStart(2, '0'), gx + 6, H - 14);
      }

      // gauge needle sweep (echo of the logo's dial)
      {
        const cx = W / 2, cy = H * 0.56, R = Math.min(W, H) * 0.52;
        const DEG = Math.PI / 180;
        const a0 = 135 * DEG, a1 = 405 * DEG;

        ctx.beginPath();
        ctx.arc(cx, cy, R, a0, a1);
        ctx.strokeStyle = palette.gaugeRing;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        for (let i = 0; i <= 12; i++) {
          const a = a0 + (a1 - a0) * (i / 12);
          const major = i % 3 === 0;
          const r1 = R - (major ? 16 : 9), r2 = R - 1;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
          ctx.strokeStyle = major ? palette.tickMajor : palette.tickMinor;
          ctx.lineWidth = major ? 2 : 1;
          ctx.stroke();
        }

        const sweep = 0.5 + 0.5 * Math.sin(t * 0.0035);
        const flutter = Math.sin(t * 0.045) * 0.006 + Math.sin(t * 0.11) * 0.003;
        const na = a0 + (a1 - a0) * Math.min(1, Math.max(0, sweep + flutter));
        const nx = Math.cos(na), ny = Math.sin(na);
        const grad = ctx.createLinearGradient(cx - nx * R * 0.18, cy - ny * R * 0.18, cx + nx * R * 0.82, cy + ny * R * 0.82);
        grad.addColorStop(
          0,
          `rgba(${ar},${ag},${ab},${palette.accentStartAlpha})`
        );

        grad.addColorStop(
          1,
          `rgba(${ar},${ag},${ab},${palette.accentEndAlpha})`
        );
        ctx.beginPath();
        ctx.moveTo(cx - nx * R * 0.18, cy - ny * R * 0.18);
        ctx.lineTo(cx + nx * R * 0.82, cy + ny * R * 0.82);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.shadowColor = `rgba(${ar},${ag},${ab},${palette.needleGlowAlpha})`;
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(cx + nx * R * 0.82, cy + ny * R * 0.82, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${ar},${ag},${ab},0.95)`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + nx * R * 0.82, cy + ny * R * 0.82, 8, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.3)`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.6)`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // telemetry channels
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
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},${palette.telemetryAlpha})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = palette.channelLabel;
        ctx.fillText(ch.label, 24, ch.y - ch.amp - 10);

        ch.nextEvent--;
        if (ch.nextEvent <= 0 && !ch.event) {
          const roll = Math.random();
          ch.event = {
            x: W - 60 - Math.random() * (W * 0.3),
            age: 0,

            // 75% OK
            // 20% CHK
            // 2.5% ERR
            type:
              roll < 0.025
                ? 'danger'
                : roll < 0.20
                  ? 'check'
                  : 'ok',
          };
          ch.nextEvent = 400 + Math.random() * 700;
        }
        if (ch.event) {
          const ev = ch.event; ev.age++; ev.x -= speed;
          const a = Math.max(0, 1 - ev.age / 180);
          const eventConfig = {
            ok: {
              color: palette.eventOk,
              label: 'OK',
            },

            check: {
              color: palette.eventCheck,
              label: 'CHK',
            },

            danger: {
              color: palette.eventDanger,
              label: 'ERR',
            },
          };

          const currentEvent = eventConfig[ev.type];

          const col = currentEvent.color;
          const label = currentEvent.label;
          ctx.beginPath();
          ctx.arc(ev.x, ch.y, 3, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${col},${0.9 * a})`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ev.x, ch.y, 3 + ev.age * 0.25, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${col},${0.35 * a})`;
          ctx.stroke();
          ctx.font = '9px "JetBrains Mono", monospace';
          ctx.fillStyle = `rgba(${col},${0.8 * a})`;
          ctx.fillText(label, ev.x + 10, ch.y - 6);
          if (ev.age > 220 || ev.x < -40) ch.event = null;
        }
      });

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    // reduced motion: render a single static frame with some history pre-filled
    if (reduced) { for (let k = 0; k < 400; k++) { t += speed; chans.forEach((ch) => { ch.tick++; if (ch.tick % ch.stepEvery === 0) { const target = Math.sin((t + ch.phase) * 0.01) * ch.amp; ch.last += (target - ch.last) * 0.3 + (Math.random() - 0.5) * ch.amp * 0.7; ch.pts.push(ch.last); } }); } }
    draw();

    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [accent, speed, theme]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
