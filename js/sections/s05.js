/*
 * Section 05: Inside the platform
 * Source: P05 Inside the platform/Platform Section.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s05', {
  props: {"autoplay":true,"interval":7,"headlineAccent":"Serif italic","ambientGlow":true},
  logic: function (DCLogic, React) {
    const CY = '#2bc8e8', AM = '#f2b632', OR = '#f26a2e';
    const TABS = [
      { n: '01', title: 'Crew readiness', who: 'OFFICER', glow: '#1fb6d6', target: 78 },
      { n: '02', title: 'Risk flags', who: 'OFFICER', glow: '#ef5a3c', target: 2 },
      { n: '03', title: 'Recovery trends', who: 'OFFICER', glow: '#f0903a', target: 62 },
      { n: '04', title: 'Sweat & electrolytes', who: 'OFFICER', glow: '#f26a2e', target: 1480 },
      { n: '05', title: 'Firefighter app', who: 'FIREFIGHTER', glow: '#2bc8e8', target: 4 },
    ];
    const CREW = [
      { id: 'FF-0142', unit: 'Engine 12', score: 41, d: -22, sleep: '4.6', hyd: 'Low', st: 'r' },
      { id: 'FF-0087', unit: 'Ladder 12', score: 52, d: -18, sleep: '5.1', hyd: 'Low', st: 'r' },
      { id: 'FF-0211', unit: 'Engine 12', score: 63, d: -8, sleep: '6.0', hyd: 'Fair', st: 'w' },
      { id: 'FF-0176', unit: 'Medic 12', score: 68, d: -6, sleep: '6.4', hyd: 'Fair', st: 'w' },
      { id: 'FF-0093', unit: 'Ladder 12', score: 86, d: 2, sleep: '7.5', hyd: 'Good', st: 'n' },
      { id: 'FF-0158', unit: 'Engine 12', score: 91, d: 3, sleep: '7.9', hyd: 'Good', st: 'n' },
    ];
    const ST = {
      r: { label: 'At risk', cbg: 'rgba(239,90,60,.16)', cc: '#ff7a57', hc: '#ff7a57', bd: 'rgba(239,90,60,.28)', gc: 'linear-gradient(90deg,#b93d27,#ef5a3c)' },
      w: { label: 'Watch', cbg: 'rgba(242,182,50,.14)', cc: '#f5c04a', hc: '#f5c04a', bd: 'rgba(255,255,255,.07)', gc: 'linear-gradient(90deg,#a87a1c,#f2b632)' },
      n: { label: 'Ready', cbg: 'rgba(43,200,232,.12)', cc: '#3fd3f0', hc: '#c9c8c4', bd: 'rgba(255,255,255,.07)', gc: 'none' },
    };
    const FLAGS = [
      { id: 'FF-0142', unit: 'Engine 12', title: 'Fluid loss 41% above own baseline', bars: [.34,.30,.37,.58,.66,.96], st: 'nnnwwr' },
      { id: 'FF-0087', unit: 'Ladder 12', title: 'Sodium loss up 28% on last session', bars: [.30,.36,.33,.40,.60,.84], st: 'nnnnwr' },
    ];
    const BAR = { n: 'rgba(255,255,255,.09)', w: 'linear-gradient(180deg,rgba(242,182,50,.95),rgba(242,182,50,.3))', r: 'linear-gradient(180deg,#ff8a4c,#d9442a)' };
    const DATES = ['Aug 25','Sep 01','Sep 08','Sep 15','Sep 22','Sep 29','Oct 06','Oct 13'];
    const VALS = [41,43,45,42,48.5,52,55,62];
    const NAMED = [['FF-0142',83,807,OR],['FF-0087',76,760,OR],['FF-0211',68,790,AM],['FF-0176',64,640,AM],['FF-0093',60,600,CY],['FF-0158',55,520,CY]];
    const GREY = [[44,560],[47,700],[50,610],[52,470],[53,740],[55,640],[57,690],[58,500],[59,560],[61,450],[64,560],[66,705],[69,530],[71,610],[74,480],[78,580],[48,520],[56,430]];
    const r1 = n => Math.round(n * 10) / 10;
    const pct = n => r1(n) + '%';
    const ease = t => 1 - Math.pow(1 - t, 3);
    const LATE = '0s linear .35s';

    function chartGeo(W, H, py, px) {
      const lo = 34, hi = 66, n = VALS.length - 1;
      const xs = VALS.map((v, i) => px + i * (W - 2 * px) / n);
      const Y = v => py + (hi - v) / (hi - lo) * (H - 2 * py);
      const ys = VALS.map(Y);
      const f = v => v.toFixed(1);
      let d = `M${f(xs[0])},${f(ys[0])}`, len = 0;
      for (let i = 0; i < n; i++) {
        const a = Math.max(i - 1, 0), c = Math.min(i + 2, n);
        const c1x = xs[i] + (xs[i + 1] - xs[a]) / 6, c1y = ys[i] + (ys[i + 1] - ys[a]) / 6;
        const c2x = xs[i + 1] - (xs[c] - xs[i]) / 6, c2y = ys[i + 1] - (ys[c] - ys[i]) / 6;
        d += ` C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(xs[i + 1])},${f(ys[i + 1])}`;
        len += Math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]);
      }
      const area = d + ` L${f(xs[n])},${H} L${f(xs[0])},${H} Z`;
      return { W, H, xs, ys, line: d, area, len: Math.ceil(len * 1.08), by: r1(Y(48)), bb: r1(Y(40)), bh: r1(Y(40) - Y(48)), px: pct(xs[n] / W * 100), py: pct(ys[n] / H * 100) };
    }
    const GEO = { d: chartGeo(780, 400, 24, 26), m: chartGeo(310, 190, 14, 22) };

    class Component extends DCLogic {
      state = { d: 0, m: 0, dCycle: 0, mCycle: 0, dT: 0, mT: 0, dT0: 0, mT0: 0, ready: false, dHov: -1, dPause: false };
      visible = true;

      componentDidMount() {
        this.t = setTimeout(() => {
          const now = performance.now();
          this.setState({ ready: true, dT0: now, mT0: now });
          this.kick();
        }, 150);
      }
      componentWillUnmount() { clearTimeout(this.t); if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; } }
      onVisible(vis) {
        this.visible = vis;
        if (!vis && this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
      }

      kick() {
        if (this.raf) return;
        let last = 0;
        const loop = now => {
          this.raf = null;
          if (!this.visible || document.hidden) {
            if (this.state.dT < 1 || this.state.mT < 1) this.setState({ dT: 1, mT: 1 });
            return;
          }
          const dT = Math.min(1, Math.max(0, (now - this.state.dT0) / 1000));
          const mT = Math.min(1, Math.max(0, (now - this.state.mT0) / 1000));
          const done = dT >= 1 && mT >= 1;
          if (done || now - last >= 50) {
            last = now;
            this.setState({ dT, mT });
          }
          if (!done) this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
      }

      go(w, i) {
        const now = performance.now();
        this.setState(s => ({ [w]: i, [w + 'Cycle']: s[w + 'Cycle'] + 1, [w + 'T0']: now, [w + 'T']: 0 }));
        this.kick();
      }

      bar(w, i) {
        const s = this.state;
        if (s[w] !== i || !s.ready) return null;
        const auto = this.props.autoplay ?? true, dur = this.props.interval ?? 7;
        const base = { display: 'block', height: '100%', width: '100%', background: CY, transformOrigin: 'left center' };
        if (!auto) return React.createElement('span', { key: 'static', style: base });
        return React.createElement('span', {
          key: w + i + '-' + s[w + 'Cycle'],
          onAnimationEnd: () => this.go(w, (i + 1) % 5),
          style: { ...base, animation: `s05-hsFill ${dur}s linear both`, animationPlayState: (w === 'd' && s.dPause) ? 'paused' : 'running' },
        });
      }

      pulse(c, sz) {
        return React.createElement('span', { style: { position: 'absolute', left: -sz, top: -sz, width: sz * 2, height: sz * 2, borderRadius: '50%', border: `2px solid ${c}`, boxSizing: 'border-box', animation: 's05-hsPulse 2s cubic-bezier(.2,.6,.3,1) infinite', pointerEvents: 'none' } });
      }

      side(w) {
        const s = this.state, act = s[w], T = s[w + 'T'], big = w === 'd', G = GEO[w];
        const on = i => s.ready && act === i;
        const v = TABS.map((t, i) => {
          const a = act === i;
          return {
            op: a ? 1 : 0, pe: a ? 'auto' : 'none',
            tf: a ? 'translateY(0px)' : 'translateY(16px)',
            tr: a ? 'opacity .6s ease .12s, transform .8s cubic-bezier(.2,.7,.2,1) .12s' : 'opacity .3s ease, transform .3s ease',
            hero: (a ? Math.round(t.target * ease(T)) : t.target).toLocaleString('en-US'),
          };
        });

        const o0 = on(0);
        Object.assign(v[0], { wR: o0 ? '74%' : '0%', wW: o0 ? '16%' : '0%', wX: o0 ? '8%' : '0%', btr: o0 ? 'width 1s cubic-bezier(.2,.7,.2,1) .2s' : 'width ' + LATE });
        const crew = CREW.map((c, i) => {
          const k = ST[c.st], base = c.score - c.d, below = base > c.score, dl = 150 + i * 70;
          return { ...k, id: c.id, unit: c.unit, score: c.score, sleep: c.sleep, hyd: c.hyd,
            delta: (c.d < 0 ? '−' : '+') + Math.abs(c.d), dc: c.st === 'n' ? '#8d8d93' : k.cc,
            base: base + '%', gl: c.score + '%',
            w: o0 ? c.score + '%' : '0%', gw: (o0 && below) ? (base - c.score) + '%' : '0%',
            op: o0 ? 1 : 0, tf: o0 ? 'translateY(0px)' : 'translateY(10px)', top: o0 ? 1 : 0,
            tr: o0 ? `opacity .5s ease ${dl}ms, transform .7s cubic-bezier(.2,.7,.2,1) ${dl}ms` : `opacity ${LATE}, transform ${LATE}`,
            wtr: o0 ? `width .9s cubic-bezier(.2,.7,.2,1) ${dl + 150}ms` : 'width ' + LATE,
            gtr: o0 ? `width .6s cubic-bezier(.2,.7,.2,1) ${dl + 950}ms` : 'width ' + LATE,
            ttr: o0 ? `opacity .3s ease ${dl + 700}ms` : 'opacity ' + LATE };
        });

        const o1 = on(1);
        const flags = FLAGS.map((f, fi) => ({ ...f, view: () => this.go(w, 2),
          bars: f.bars.map((h, j) => ({ h: o1 ? pct(h * 100) : '0%', bg: BAR[f.st[j]],
            tr: o1 ? `height .8s cubic-bezier(.2,.7,.2,1) ${250 + fi * 140 + j * 60}ms` : 'height ' + LATE })) }));

        const o2 = on(2);
        Object.assign(v[2], { dash: o2 ? 0 : G.len, dtr: o2 ? 'stroke-dashoffset 1.6s cubic-bezier(.45,0,.2,1) .2s' : 'stroke-dashoffset ' + LATE,
          aop: o2 ? 1 : 0, atr: o2 ? 'opacity 1s ease 1.2s' : 'opacity .2s ease' });
        const pts = G.xs.map((x, i) => {
          const last = i === 7, sz = (big ? 12 : 9) + (last ? (big ? 6 : 4) : 0), dl = Math.round(220 + i / 7 * 1450);
          return { x: pct(x / G.W * 100), y: pct(G.ys[i] / G.H * 100), s: sz + 'px', m: (-sz / 2) + 'px', c: i < 5 ? CY : i < 7 ? AM : OR,
            op: o2 ? 1 : 0, tf: o2 ? 'scale(1)' : 'scale(0)',
            tr: o2 ? `opacity .3s ease ${dl}ms, transform .5s cubic-bezier(.3,1.6,.5,1) ${dl}ms` : `opacity ${LATE}, transform ${LATE}` };
        });
        const labels = DATES.map((t, i) => ({ t, i, x: pct(G.xs[i] / G.W * 100), c: i === 7 ? '#f3f2ef' : '#6d6d73', w: i === 7 ? 600 : 400 }))
          .filter(l => big || l.i === 0 || l.i === 4 || l.i === 7);

        const o3 = on(3);
        const all = [...GREY.map(g => ({ sr: g[0], na: g[1], c: '#3a3a41', s: big ? 8 : 6 })),
          ...NAMED.map(n => ({ sr: n[1], na: n[2], c: n[3], s: n[0] === 'FF-0142' ? (big ? 18 : 14) : (big ? 13 : 10), focus: n[0] === 'FF-0142' }))];
        const dots = all.sort((a, b) => a.sr - b.sr).map((p, i) => {
          const dl = 150 + i * 28;
          return { x: pct((p.sr - 40) / 50 * 100), y: pct((900 - p.na) / 500 * 100), s: p.s + 'px', m: (-p.s / 2) + 'px', c: p.c,
            sh: p.focus ? '0 0 0 4px rgba(242,106,46,.25), 0 0 24px rgba(242,106,46,.6)' : 'none',
            op: o3 ? 1 : 0, tf: o3 ? 'scale(1)' : 'scale(0)',
            tr: o3 ? `opacity .3s ease ${dl}ms, transform .6s cubic-bezier(.3,1.5,.5,1) ${dl}ms` : `opacity ${LATE}, transform ${LATE}` };
        });
        const sLabels = NAMED.filter(n => n[0] === 'FF-0142' || (big && n[0] === 'FF-0087')).map(n => {
          const focus = n[0] === 'FF-0142';
          return { t: n[0], x: pct((n[1] - 40) / 50 * 100), y: pct((900 - n[2]) / 500 * 100), c: focus ? '#f3f2ef' : '#c9c8c4', fw: focus ? 600 : 500,
            bg: focus ? 'rgba(10,10,11,.85)' : 'rgba(10,10,11,.6)', op: o3 ? 1 : 0, tr: o3 ? 'opacity .4s ease 1s' : 'opacity ' + LATE };
        });

        const o4 = on(4);
        Object.assign(v[4], {
          knob: o4 ? '80%' : '40%', ktr: o4 ? 'left 1.2s cubic-bezier(.2,.7,.2,1) .6s' : 'left ' + LATE,
          line: o4 ? '100%' : '0%', ltr: o4 ? 'height 1.6s cubic-bezier(.45,0,.2,1) .3s' : 'height ' + LATE,
          ptf: o4 ? 'translateY(0px)' : 'translateY(48px)', ptr: o4 ? 'transform 1s cubic-bezier(.2,.7,.2,1) .1s' : 'transform ' + LATE,
          nbg: o4 ? CY : '#0f0f11', nsh: o4 ? '0 0 0 5px rgba(43,200,232,.18), 0 0 18px rgba(43,200,232,.6)' : 'none',
          ntr: o4 ? 'background-color .3s ease 1.8s, box-shadow .4s ease 1.8s' : `background-color ${LATE}, box-shadow ${LATE}`,
        });

        const tabs = TABS.map((t, i) => ({ ...t,
          op: (act === i || (big && s.dHov === i)) ? 1 : .42, numCol: act === i ? CY : '#8d8d93',
          bar: this.bar(w, i), click: () => this.go(w, i),
          enter: () => this.setState({ dHov: i }), leave: () => this.setState({ dHov: -1 }) }));

        return { v, crew, flags, pts, labels, dots, sLabels, tabs,
          chartPulse: o2 ? this.pulse(OR, big ? 18 : 13) : null,
          scatterPulse: o3 ? this.pulse(OR, big ? 20 : 15) : null,
          hdr: { num: TABS[act].n, title: TABS[act].title, upper: TABS[act].title.toUpperCase(), glow: TABS[act].glow } };
      }

      renderVals() {
        const s = this.state, P = this.props;
        const accent = P.headlineAccent ?? 'Serif italic';
        const glow = P.ambientGlow ?? true;
        const isMob = P.layout === 'mobile';
        const emptySide = { hdr: {}, v: [{}, {}, {}, {}, {}], tabs: [], crew: [], flags: [], pts: [], labels: [], dots: [], sLabels: [], chartPulse: null, scatterPulse: null };
        const D = isMob ? emptySide : this.side('d');
        const M = isMob ? this.side('m') : emptySide;
        const geo = g => ({ line: g.line, area: g.area, len: g.len, by: g.by, bb: g.bb, bh: g.bh, px: g.px, py: g.py });
        return {
          acc: { serif: accent === 'Serif italic', hl: accent === 'Highlight', grad: accent === 'Gradient', notGrad: accent !== 'Gradient' },
          d: { ...D.hdr, glowOp: glow ? .22 : 0, innerOp: glow ? .14 : 0 },
          m: { ...M.hdr, glowOp: glow ? .2 : 0 },
          dv1: D.v[0], dv2: D.v[1], dv3: D.v[2], dv4: D.v[3], dv5: D.v[4],
          mv1: M.v[0], mv2: M.v[1], mv3: M.v[2], mv4: M.v[3], mv5: M.v[4],
          dTabs: D.tabs, dCrew: D.crew, dFlags: D.flags, dPts: D.pts, dLabels: D.labels, dDots: D.dots, dSLabels: D.sLabels,
          mTabs: M.tabs, mCrew: M.crew, mFlags: M.flags, mPts: M.pts, mLabels: M.labels, mDots: M.dots, mSLabels: M.sLabels,
          dChartPulse: D.chartPulse, dScatterPulse: D.scatterPulse, mChartPulse: M.chartPulse, mScatterPulse: M.scatterPulse,
          dc: geo(GEO.d), mc: geo(GEO.m),
          dStageEnter: () => this.setState({ dPause: true }),
          dStageLeave: () => this.setState({ dPause: false, dHov: -1 }),
          mPrev: () => this.go('m', (s.m + 4) % 5),
          mNext: () => this.go('m', (s.m + 1) % 5),
          mDown: e => { this.px = e.clientX; },
          mUp: e => {
            if (this.px == null) return;
            const dx = e.clientX - this.px; this.px = null;
            if (Math.abs(dx) > 40) this.go('m', (s.m + (dx < 0 ? 1 : 4)) % 5);
          },
        };
      }
    }
    return Component;
  }
});
