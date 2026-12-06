/*
 * Section 07: How it starts
 * Source: P07_How it starts/Baseline Programme.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s07', {
  props: {"autoAdvance":true,"cycleSeconds":8,"headlineAccent":"Serif italic"},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { dA: 0, mA: 0, dPause: false, mPause: false, dCycle: 0, mCycle: 0, dAct: [0, 0, 0], mAct: [0, 0, 0] };
      COL = ['#2EC5E8', '#F5B13D', '#F26B2C'];
      MONO = "'Geist Mono', ui-monospace, monospace";
      SANS = "'Geist', system-ui, sans-serif";

      rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
      rnd(s) { const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
      anim(name, dur, delay) { return { animationName: name, animationDuration: dur, animationDelay: delay + 'ms', animationFillMode: 'both', animationTimingFunction: 'cubic-bezier(.2,.8,.2,1)' }; }

      select(sc, i) {
        this.setState(s => {
          const act = [...s[sc + 'Act']];
          if (s[sc + 'A'] !== i) act[i]++;
          return { [sc + 'A']: i, [sc + 'Cycle']: s[sc + 'Cycle'] + 1, [sc + 'Act']: act };
        });
      }
      next(sc) {
        this.setState(s => {
          const i = (s[sc + 'A'] + 1) % 3, act = [...s[sc + 'Act']];
          act[i]++;
          return { [sc + 'A']: i, [sc + 'Cycle']: s[sc + 'Cycle'] + 1, [sc + 'Act']: act };
        });
      }

      bar(sc, i) {
        const h = React.createElement, st = this.state;
        const auto = this.props.autoAdvance ?? true, secs = this.props.cycleSeconds ?? 8;
        const base = { position: 'absolute', inset: 0, background: this.COL[i], transformOrigin: 'left center' };
        if (!auto) return h('div', { style: base });
        return h('div', {
          key: sc + 'bar' + st[sc + 'Cycle'],
          onAnimationEnd: () => this.next(sc),
          style: { ...base, animationName: 's07-hsFill', animationDuration: secs + 's', animationTimingFunction: 'linear', animationFillMode: 'both', animationPlayState: st[sc + 'Pause'] ? 'paused' : 'running' }
        });
      }

      heatmap(c, key) {
        const h = React.createElement, CY = this.COL[0];
        const labels = ['Hydration', 'Sleep', 'Recovery', c ? 'Load' : 'Training load', 'Soreness', 'Cognitive', 'Wearables'];
        const cell = c ? 9 : 21, gap = c ? 2 : 4, wg = c ? 6 : 12, lw = c ? 64 : 104;
        const head = h('div', { style: { display: 'flex', gap: wg, paddingLeft: lw, marginBottom: c ? 6 : 10 } },
          [0, 1, 2].map(w => h('div', { key: w, style: { width: cell * 7 + gap * 6, boxSizing: 'border-box', paddingLeft: 6, borderLeft: '1px solid rgba(255,255,255,0.16)', fontFamily: this.MONO, fontSize: c ? 9 : 10.5, letterSpacing: '0.1em', color: '#7D8088' } }, 'WK 0' + (w + 1))));
        const rows = labels.map((lab, r) => h('div', { key: r, style: { display: 'flex', alignItems: 'center', marginTop: r ? gap : 0 } },
          h('div', { style: { width: lw, flex: 'none', fontFamily: this.MONO, fontSize: c ? 9 : 11, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#A9ABB1', whiteSpace: 'nowrap', overflow: 'hidden' } }, lab),
          [0, 1, 2].map(w => h('div', { key: w, style: { display: 'flex', gap, marginRight: w < 2 ? wg : 0, ...(c ? { minWidth: 0 } : {}) } }, // merge: compact heatmap can shrink on phones under 390px
            Array.from({ length: 7 }, (_, d) => {
              const i = w * 7 + d, v = this.rnd(r * 31 + i * 7 + 3), miss = v < 0.07;
              const val = Math.min(1, 0.18 + v * 0.55 + i * 0.018);
              return h('div', { key: d, style: { width: cell, height: cell, ...(c ? { height: 'auto', aspectRatio: '1 / 1', minWidth: 0 } : {}), boxSizing: 'border-box', borderRadius: c ? 2 : 4, background: miss ? 'transparent' : this.rgba(CY, val.toFixed(2)), border: miss ? '1px dashed rgba(255,255,255,0.2)' : 'none', ...this.anim('s07-hsPop', '.5s', i * 28 + r * 16) } });
            })))));
        return h('div', { key }, head, rows);
      }

      sessions(c, key) {
        const h = React.createElement, AM = this.COL[1];
        const S = [[c ? 'Hot process' : 'Hot process', '1.8', 0.95], ['Heavy lift', '1.3', 0.72], ['Confined space', '0.9', 0.5]];
        const n = c ? 12 : 18, bh = c ? 54 : 96;
        return h('div', { key, style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: c ? 6 : 12 } },
          S.map(([name, val, amp], s) => h('div', { key: s, style: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: c ? 6 : 10, padding: c ? '10px' : '14px 14px 12px', borderRadius: c ? 10 : 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', ...this.anim('s07-hsRise', '.5s', s * 90) } },
            h('div', { style: { fontFamily: this.MONO, fontSize: c ? 9 : 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#A9ABB1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, name),
            h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 4 } },
              h('span', { style: { fontFamily: this.SANS, fontWeight: 500, fontSize: c ? 22 : 34, lineHeight: 1, letterSpacing: '-0.04em', color: AM } }, val),
              h('span', { style: { fontFamily: this.MONO, fontSize: c ? 9 : 11, color: '#7D8088' } }, 'L/h')),
            h('div', { style: { height: bh, display: 'flex', alignItems: 'flex-end', gap: c ? 2 : 3 } },
              Array.from({ length: n }, (_, b) => {
                const t = b / (n - 1), shape = 0.22 + 0.78 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2);
                const ht = Math.max(0.08, Math.min(1, shape * amp * (0.82 + this.rnd(s * 50 + b) * 0.32)));
                return h('div', { key: b, style: { flex: 1, height: (ht * 100).toFixed(1) + '%', borderRadius: 2, background: `linear-gradient(180deg, ${AM}, ${this.rgba(AM, 0.22)})`, transformOrigin: 'bottom', ...this.anim('s07-hsGrow', '.7s', 150 + s * 110 + b * 28) } });
              })))));
      }

      report(c, key) {
        const h = React.createElement, [, AM, OR] = this.COL;
        const R = [['Hydration behavior', 'By individual + crew', 7, '#F3F1EC'], ['Recovery trends', 'Trending up', 6, '#F3F1EC'], ['Electrolyte needs', '4 flagged', 8, AM], ['Fatigue trends', '2 flagged', 3, OR, true]];
        return h('div', { key, style: { display: 'flex', flexDirection: 'column', gap: c ? 6 : 8 } },
          R.map(([k, meta, n, col, hot], r) => {
            const meter = h('div', { style: { display: 'flex', gap: c ? 2 : 3 } }, Array.from({ length: 10 }, (_, s) =>
              h('div', { key: s, style: { width: c ? 5 : 8, height: c ? 14 : 18, borderRadius: 2, background: s < n ? col : 'rgba(255,255,255,0.1)', ...this.anim('s07-hsPop', '.4s', 200 + r * 90 + s * 30) } })));
            const label = h('div', { style: { fontFamily: this.SANS, fontSize: c ? 14 : 16, fontWeight: 500, letterSpacing: '-0.01em', color: '#F3F1EC' } }, k);
            const m = h('div', { style: { fontFamily: this.MONO, fontSize: c ? 9.5 : 11, letterSpacing: '0.1em', textTransform: 'uppercase', color: col } }, meta);
            return h('div', { key: r, style: { display: 'grid', gridTemplateColumns: c ? 'minmax(0,1fr) auto' : 'minmax(0,1.2fr) minmax(0,1fr) auto', alignItems: 'center', gap: c ? 10 : 16, padding: c ? '9px 12px' : '13px 16px', borderRadius: 10, background: hot ? this.rgba(OR, 0.14) : 'rgba(255,255,255,0.03)', border: `1px solid ${hot ? this.rgba(OR, 0.55) : 'rgba(255,255,255,0.07)'}`, ...this.anim('s07-hsRise', '.5s', r * 90) } },
              c ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 } }, label, m) : label,
              c ? null : m, meter);
          }));
      }

      viz(i, c, key) { return i === 0 ? this.heatmap(c, key) : i === 1 ? this.sessions(c, key) : this.report(c, key); }

      cardVals(sc) {
        const st = this.state, a = st[sc + 'A'], o = {};
        this.COL.forEach((col, i) => {
          const on = a === i;
          o['f' + i] = on ? 2.7 : 1;
          o['on' + i] = on ? 1 : 0;
          o['off' + i] = on ? 0 : 1;
          o['pe' + i] = on ? 'auto' : 'none';
          o['tr' + i] = on ? 'opacity 500ms 260ms' : 'opacity 180ms';
          o['bd' + i] = on ? this.rgba(col, 0.5) : 'rgba(255,255,255,0.08)';
          o['pb' + i] = on ? col : 'rgba(11,12,14,0.6)';
          o['pc' + i] = on ? '#0B0C0E' : col;
          o['r' + i] = on ? '1fr' : '0fr';
          o['rot' + i] = on ? 'rotate(45deg)' : 'rotate(0deg)';
          o['ib' + i] = on ? col : 'transparent';
          o['ibd' + i] = on ? col : 'rgba(255,255,255,0.22)';
          o['ic' + i] = on ? '#0B0C0E' : '#F3F1EC';
          o['sel' + i] = () => (sc === 'm' && st[sc + 'A'] === i ? this.setState({ mA: -1 }) : this.select(sc, i)); // merge: on mobile, tapping the open card closes it
          o['hov' + i] = () => { if (this.state[sc + 'A'] !== i) this.select(sc, i); }; // merge: hovering a card selects it
          o['bar' + i] = on ? this.bar(sc, i) : null;
          o['viz' + i] = this.viz(i, sc === 'm', sc + 'v' + i + '-' + st[sc + 'Act'][i]);
        });
        o.color = this.COL[a];
        o.num = '0' + (a + 1);
        o.enter = () => this.setState({ [sc + 'Pause']: true });
        o.leave = () => this.setState({ [sc + 'Pause']: false });
        return o;
      }

      weeks(sc, c) {
        const a = this.state[sc + 'A'];
        return [0, 1, 2, 3, 4, 5].map(w => {
          const ph = w < 3 ? 0 : 1, col = this.COL[ph], s = ph === a ? 'on' : ph < a ? 'done' : 'off';
          const tc = s === 'on' ? this.rgba(col, 0.75) : s === 'done' ? this.rgba(col, 0.3) : 'rgba(255,255,255,0.14)';
          return {
            label: c ? 'W' + (w + 1) : 'WK 0' + (w + 1),
            days: 'D' + (w * 7 + 1) + '–' + (w * 7 + 7),
            lc: s === 'on' ? '#F3F1EC' : '#7D8088',
            bc: s === 'on' ? col : s === 'done' ? this.rgba(col, 0.4) : '#25272C',
            ticks: `repeating-linear-gradient(90deg, ${tc} 0 1px, transparent 1px calc(100% / 7))`,
            sel: () => this.select(sc, ph)
          };
        });
      }

      flag(sc) {
        const on = this.state[sc + 'A'] === 2, col = this.COL[2];
        return { bg: on ? col : 'transparent', fg: on ? '#0B0C0E' : '#A9ABB1', bd: on ? col : 'rgba(255,255,255,0.18)', lc: on ? '#F3F1EC' : '#7D8088', sel: () => this.select(sc, 2) };
      }

      // merge: touch-and-hold pause (see js/site.js). Phones fire a mouseenter just
      // after the finger lifts, which would set the mouse pause; clear it once more
      // after those events so the cards resume.
      onHold(on) {
        clearTimeout(this.holdT);
        if (on) return;
        this.setState({ mPause: false });
        this.holdT = setTimeout(() => this.setState({ mPause: false }), 500);
      }

      renderVals() {
        const dw = this.weeks('d', false), mw = this.weeks('m', true);
        const grad = (this.props.headlineAccent ?? 'Serif italic') === 'Brand gradient';
        return {
          d: this.cardVals('d'), m: this.cardVals('m'),
          dWeeksA: dw.slice(0, 3), dWeeksB: dw.slice(3),
          mWeeksA: mw.slice(0, 3), mWeeksB: mw.slice(3),
          dFlag: this.flag('d'), mFlag: this.flag('m'),
          accentSerif: !grad, accentGradient: grad
        };
      }
    }
    return Component;
  }
});
