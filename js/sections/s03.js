/*
 * Section 03: Escalation
 * Source: P03_Section redesign concepts/Escalation Section Desktop.dc.html + Escalation Section - Mobile Compact.dc.html (iOS 390 frame)
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s03', {
  desktop: {
    props: {"motion":true},
    logic: function (DCLogic, React) {
      class Component extends DCLogic {
        renderVals() {
          const motion = this.props.motion ?? true;
          return {
            heat: React.createElement('div', { style: { position: 'absolute', left: '-40%', top: '-18%', width: '180%', height: '60%', background: 'radial-gradient(closest-side, rgba(255,220,160,.6), transparent)', mixBlendMode: 'screen', pointerEvents: 'none', animation: motion ? 's03-dcBreath 4.5s ease-in-out infinite' : 'none' } }),
          };
        }
      }
      return Component;
    }
  },
  mobile: {
    props: {"autoplay":true,"stepSeconds":4,"motion":true},
    logic: function (DCLogic, React) {
      const COLORS = ['#9CCBFF', '#8BD46A', '#F5B13D', '#FFF4EC'];
      class Component extends DCLogic {
        state = { ios: { i: 0, auto: true, open: 0, cycle: 0 }, and: { i: 0, auto: true, open: 0, cycle: 0 } };
        onHold(on) { this.held = on; } // merge: touch-and-hold pause (see js/site.js)
        upd(k, patch) { this.setState(s => ({ [k]: { ...s[k], ...patch } })); }
        go(k, j) { this.setState(s => ({ [k]: { ...s[k], i: j, auto: false, cycle: s[k].cycle + 1 } })); }
        advance(k) {
          this.setState(s => {
            const d = s[k];
            if (!d.auto) return null;
            return { [k]: { ...d, i: (d.i + 1) % 4, cycle: d.cycle + 1 } };
          });
        }
        bar(k, j, d, autoOn, sec) {
          const base = { height: '100%', width: '100%', background: COLORS[j], transformOrigin: 'left center' };
          if (j < d.i) return React.createElement('div', { key: 'done-' + j, style: base });
          if (j > d.i) return null;
          if (!autoOn) return React.createElement('div', { key: 'static-' + j, style: base });
          return React.createElement('div', {
            key: k + '-' + d.cycle + '-' + j,
            onAnimationEnd: () => this.advance(k),
            style: { ...base, animation: `s03-barFill ${sec}s linear forwards` },
          });
        }
        dev(k) {
          const d = this.state[k];
          const autoOn = d.auto && (this.props.autoplay ?? true);
          const sec = this.props.stepSeconds ?? 4;
          const o = { n: '0' + (d.i + 1) };
          for (let j = 0; j < 4; j++) {
            const on = j === d.i;
            o['s' + j] = {
              op: on ? 1 : 0.42,
              lift: on ? 'translateY(-6px)' : 'translateY(0px)',
              bar: this.bar(k, j, d, autoOn, sec),
              cop: on ? 1 : 0,
              cx: on ? 'translateX(0px)' : j < d.i ? 'translateX(-32px)' : 'translateX(32px)',
              tap: () => this.go(k, j),
            };
          }
          for (let j = 0; j < 3; j++) {
            const on = d.open === j;
            o['a' + j] = {
              rows: on ? '1fr' : '0fr', dop: on ? 1 : 0,
              rot: on ? 'rotate(45deg)' : 'rotate(0deg)',
              bg: on ? '#EF7438' : 'rgba(0,0,0,0)', bd: on ? '#EF7438' : 'rgba(255,255,255,.22)', ink: on ? '#0A0A0B' : '#F4F2EE',
              toggle: () => this.upd(k, { open: on ? -1 : j }),
            };
          }
          o.down = e => { this['x0' + k] = e.clientX; };
          o.up = e => {
            const dx = e.clientX - (this['x0' + k] ?? e.clientX);
            this.go(k, (d.i + (dx > 36 ? 3 : 1)) % 4);
          };
          return o;
        }
        renderVals() {
          const motion = this.props.motion ?? true;
          return {
            ios: this.dev('ios'),
            and: this.dev('and'),
            heat: React.createElement('div', { style: { position: 'absolute', left: '-40%', top: '-18%', width: '180%', height: '60%', background: 'radial-gradient(closest-side, rgba(255,220,160,.6), transparent)', mixBlendMode: 'screen', pointerEvents: 'none', animation: motion ? 's03-dcBreath 4.5s ease-in-out infinite' : 'none' } }),
          };
        }
      }
      return Component;
    }
  }
});
