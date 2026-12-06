/*
 * Section 04: The platform
 * Source: P04_The platform/Platform Section v2.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s04', {
  props: {"animate":true,"cycleSeconds":5.5},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { d: 0, m: 0, dt: 0, mt: 0, dPause: false }; // merge: dPause
      componentDidMount() { this.schedule(this.props.layout === 'mobile' ? 'm' : 'd'); /* merge: only the visible layout's timer */ }
      componentDidUpdate(pp) {
        if (pp.animate !== this.props.animate || pp.cycleSeconds !== this.props.cycleSeconds) {
          this.setState(s => ({ dt: s.dt + 1, mt: s.mt + 1 }));
          this.schedule(this.props.layout === 'mobile' ? 'm' : 'd'); /* merge: only the visible layout's timer */
        }
      }
      componentWillUnmount() { clearTimeout(this.td); clearTimeout(this.tm); }
      sec() { return this.props.cycleSeconds ?? 5.5; }
      on() { return (this.props.animate ?? true) !== false; }
      schedule(k) {
        clearTimeout(this['t' + k]);
        if (!this.on() || k === 'd' || k === 'm') return; // merge: both layouts advance on the bar's animationend, so hover / touch-and-hold pause it
        this['t' + k] = setTimeout(() => {
          this.setState(s => ({ [k]: (s[k] + 1) % 4, [k + 't']: s[k + 't'] + 1 }), () => this.schedule(k));
        }, this.sec() * 1000);
      }
      select(k, i) {
        this.setState(s => ({ [k]: i, [k + 't']: s[k + 't'] + 1 }), () => this.schedule(k));
      }
      bar(k, i) {
        const base = { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2, background: '#1FC8E3', boxShadow: '0 0 10px rgba(31,200,227,0.6)' };
        if (!this.on()) return React.createElement('div', { key: k + i + 's', style: { ...base, width: '100%' } });
        return React.createElement('div', {
          key: k + i + '-' + this.state[k + 't'],
          // merge: desktop bar drives the cycle and pauses while a card is hovered
          onAnimationEnd: () => this.setState(s => ({ [k]: (s[k] + 1) % 4, [k + 't']: s[k + 't'] + 1 })),
          style: { ...base, width: 0, animation: `s04-pfill ${this.sec()}s linear forwards`, animationPlayState: k === 'd' && this.state.dPause ? 'paused' : 'running' },
        });
      }
      renderVals() {
        const cyan = '#1FC8E3';
        const common = (on) => ({
          show: on ? 1 : 0,
          hide: on ? 0 : 1,
          dim: on ? 0 : 0.5,
          delay: on ? '.3s' : '0s',
          shift: on ? 'translateY(0)' : 'translateY(10px)',
          border: on ? 'rgba(31,200,227,0.32)' : 'rgba(255,255,255,0.07)',
          pillBg: on ? cyan : 'rgba(10,11,14,0.55)',
          pillInk: on ? '#04141A' : '#E5E7EB',
          pillBorder: on ? cyan : 'rgba(255,255,255,0.2)',
        });
        const D = (i) => {
          const on = this.state.d === i;
          return {
            ...common(on),
            grow: on ? 2.9 : 1,
            zoom: on ? 'scale(1)' : 'scale(1.08)',
            title: on ? '34px' : '22px',
            descMax: on ? '200px' : '0px',
            bar: on ? this.bar('d', i) : null,
            enter: () => {
              this.hoverD = true;
              this.setState({ dPause: true }); // merge: pause the bar while hovering
              if (this.state.d !== i) this.select('d', i); else clearTimeout(this.td);
            },
          };
        };
        const M = (i) => {
          const on = this.state.m === i;
          return {
            ...common(on),
            dim: on ? 0 : 0.35,
            h: on ? '460px' : '72px',
            title: on ? '26px' : '19px',
            descMax: on ? '220px' : '0px',
            bar: on ? this.bar('m', i) : null,
            tap: () => this.select('m', i),
          };
        };
        const pad = (n) => String(n + 1).padStart(2, '0');
        return {
          d0: D(0), d1: D(1), d2: D(2), d3: D(3),
          m0: M(0), m1: M(1), m2: M(2), m3: M(3),
          dNum: pad(this.state.d), mNum: pad(this.state.m),
          dLeave: () => { this.hoverD = false; this.setState({ dPause: false }); }, // merge: resume the bar where it paused
        };
      }
    }
    return Component;
  }
});
