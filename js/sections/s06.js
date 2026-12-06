/*
 * Section 06: Two ways to start
 * Source: P06_Two ways to start/Two Ways to Start.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s06', {
  props: {"defaultPath":"baseline","headlineAccent":"serif","showMeters":true},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { d: null, m: null };

      pulse(c) {
        const h = React.createElement;
        return h('span', { style: { position: 'relative', width: 7, height: 7, display: 'inline-block', flexShrink: 0 } },
          h('span', { style: { position: 'absolute', inset: 0, borderRadius: '50%', background: c, animation: 's06-hsPing 1.8s cubic-bezier(0,0,.2,1) infinite' } }),
          h('span', { style: { position: 'absolute', inset: 0, borderRadius: '50%', background: c } }));
      }

      connectors(H, ys, end, c) {
        const h = React.createElement;
        return h('svg', { viewBox: `0 0 100 ${H}`, preserveAspectRatio: 'none', width: '100%', height: '100%', style: { display: 'block', overflow: 'visible' } },
          ys.map((y, i) => h('path', {
            key: i, d: `M0 ${y} C 55 ${y}, 45 ${end}, 100 ${end}`, fill: 'none', stroke: c, strokeOpacity: 0.75,
            strokeWidth: 1.25, strokeDasharray: '2 5', vectorEffect: 'non-scaling-stroke',
            style: { animation: 's06-hsFlow 1.1s linear infinite' }
          })));
      }

      wave(c) {
        const h = React.createElement;
        const d = 'M0 24 C 12.5 4, 37.5 4, 50 24 S 87.5 44, 100 24 S 137.5 4, 150 24 S 187.5 44, 200 24';
        return h('svg', { viewBox: '0 0 200 48', preserveAspectRatio: 'none', width: '100%', height: '100%', style: { display: 'block', overflow: 'visible' } },
          h('path', { d, fill: 'none', stroke: c, strokeOpacity: 0.25, strokeWidth: 2 }),
          h('path', { d, fill: 'none', stroke: c, strokeWidth: 2.5, strokeLinecap: 'round', pathLength: 300, strokeDasharray: '70 230', style: { animation: 's06-hsTravel 2.6s linear infinite' } }));
      }

      renderVals() {
        const def = (this.props.defaultPath ?? 'baseline') === 'enhanced' ? 2 : 1;
        const d = this.state.d ?? def;
        const m = this.state.m ?? def;
        const C = '#2cc6ea', A = '#f2b13a', line = 'rgba(255,255,255,0.08)';
        const accent = this.props.headlineAccent ?? 'serif';
        const none = '0 0 0 0 rgba(0,0,0,0)';
        if (!this._els) {
          this._els = {
            pulseC: this.pulse(C), pulseA: this.pulse(A),
            connD: this.connectors(216, [32, 108, 184], 108, C),
            connM: this.connectors(154, [23, 77, 131], 77, C),
            waveC: this.wave(C),
          };
        }
        const circle = (open, c) => ({
          bg: open ? c : 'rgba(0,0,0,0)', fg: open ? '#0a0b0d' : '#f3f2ee',
          border: open ? c : 'rgba(255,255,255,0.22)', rot: open ? '45deg' : '0deg',
        });
        const c1 = circle(m === 1, C), c2 = circle(m === 2, A);
        return {
          ...this._els,
          serif: accent !== 'gradient', gradient: accent === 'gradient',
          meters: this.props.showMeters ?? true,
          setD1: () => { if (d !== 1) this.setState({ d: 1 }); },
          setD2: () => { if (d !== 2) this.setState({ d: 2 }); },
          dIdx: d === 1 ? '01' : '02',
          d1Flex: d === 1 ? 1.55 : 1, d2Flex: d === 2 ? 1.55 : 1,
          d1Border: d === 1 ? 'rgba(44,198,234,0.5)' : line,
          d2Border: d === 2 ? 'rgba(242,177,58,0.5)' : line,
          d1Shadow: d === 1 ? '0 40px 90px -40px rgba(44,198,234,0.45)' : none,
          d2Shadow: d === 2 ? '0 40px 90px -40px rgba(242,177,58,0.4)' : none,
          d1Rows: d === 1 ? '1fr' : '0fr', d2Rows: d === 2 ? '1fr' : '0fr',
          d1Op: d === 1 ? 1 : 0, d2Op: d === 2 ? 1 : 0,
          d1Dim: d === 1 ? 1 : 0.45, d2Dim: d === 2 ? 1 : 0.5,
          d1Live: d === 1 ? 1 : 0, d2Live: d === 2 ? 1 : 0,
          toggleM1: () => this.setState({ m: m === 1 ? 0 : 1 }),
          toggleM2: () => this.setState({ m: m === 2 ? 0 : 2 }),
          mIdx: m === 0 ? '00' : m === 1 ? '01' : '02',
          m1Rows: m === 1 ? '1fr' : '0fr', m2Rows: m === 2 ? '1fr' : '0fr',
          m1Border: m === 1 ? 'rgba(44,198,234,0.5)' : line,
          m2Border: m === 2 ? 'rgba(242,177,58,0.5)' : line,
          m1CircleBg: c1.bg, m1CircleFg: c1.fg, m1CircleBorder: c1.border, m1Rot: c1.rot,
          m2CircleBg: c2.bg, m2CircleFg: c2.fg, m2CircleBorder: c2.border, m2Rot: c2.rot,
        };
      }
    }
    return Component;
  }
});
