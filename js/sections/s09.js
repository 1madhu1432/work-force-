/*
 * Section 09: Approach
 * Source: P09/Approach Section Desktop.dc.html + Approach Section Mobile.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s09', {
  desktop: {
    props: {"autoplay":true,"cycleSeconds":4,"strike":true},
    logic: function (DCLogic, React) {
      class Component extends DCLogic {
        state = { active: 0, paused: false, cycle: 0 };

        P = [
          { name: 'Safety', tag: 'Prevent', color: '#35C6E3' },
          { name: 'Readiness', tag: 'Prepare', color: '#F2B53A' },
          { name: 'Recovery', tag: 'Restore', color: '#F47A2C' },
          { name: 'Resilience', tag: 'Sustain', color: '#EE4E2D' },
        ];

        next = () => this.setState(s => ({ active: (s.active + 1) % 4, cycle: s.cycle + 1 }));
        enter = i => () => this.setState({ active: i, paused: true });
        resume = () => this.setState(s => ({ paused: false, cycle: s.cycle + 1 }));

        bar(i, color) {
          const { active, paused, cycle } = this.state;
          if (i !== active) return null;
          const auto = this.props.autoplay ?? true;
          const secs = this.props.cycleSeconds ?? 4;
          const base = { position: 'absolute', inset: 0, background: color, transformOrigin: 'left center' };
          if (!auto || paused) return React.createElement('div', { key: 'static', style: base });
          return React.createElement('div', {
            key: `b${cycle}-${i}`,
            onAnimationEnd: this.next,
            style: { ...base, animation: `s09-pillarFill ${secs}s linear forwards` },
          });
        }

        row(i) {
          const on = this.state.active === i;
          const c = this.P[i].color;
          return {
            num: on ? c : '#5E6266',
            word: on ? c : '#5E6266',
            iconLine: on ? c : 'rgba(255,255,255,0.2)',
            iconBg: on ? c : 'transparent',
            iconInk: on ? '#0A0B0C' : '#C9CCCF',
            rot: on ? 'rotate(45deg)' : 'rotate(0deg)',
            rows: on ? '1fr' : '0fr',
            op: on ? 1 : 0,
            bar: this.bar(i, c),
          };
        }

        renderVals() {
          const a = this.state.active;
          const p = this.P[a];
          const seg = i => (i === a ? p.color : i < a ? 'rgba(242,241,238,0.55)' : 'rgba(242,241,238,0.18)');
          return {
            strike: this.props.strike ?? true,
            activeNum: '0' + (a + 1),
            activeName: p.name,
            activeTag: p.tag,
            activeColor: p.color,
            g0: a === 0 ? 0.5 : 0, g1: a === 1 ? 0.5 : 0, g2: a === 2 ? 0.5 : 0, g3: a === 3 ? 0.5 : 0,
            s0: seg(0), s1: seg(1), s2: seg(2), s3: seg(3),
            r0: this.row(0), r1: this.row(1), r2: this.row(2), r3: this.row(3),
            enter0: this.enter(0), enter1: this.enter(1), enter2: this.enter(2), enter3: this.enter(3),
            resume: this.resume,
          };
        }
      }
      return Component;
    }
  },
  mobile: {
    props: {"autoplay":true,"cycleSeconds":4,"strike":true},
    logic: function (DCLogic, React) {
      class Component extends DCLogic {
        state = { active: 0, paused: false, cycle: 0 };

        P = [
          { name: 'Safety', color: '#35C6E3' },
          { name: 'Readiness', color: '#F2B53A' },
          { name: 'Recovery', color: '#F47A2C' },
          { name: 'Resilience', color: '#EE4E2D' },
        ];

        next = () => this.setState(s => ({ active: (s.active + 1) % 4, cycle: s.cycle + 1 }));
        tap = i => () => this.setState({ active: i, paused: true });
        touchStart = e => { this.tx = e.touches[0].clientX; };
        touchEnd = e => {
          if (this.tx == null) return;
          const dx = e.changedTouches[0].clientX - this.tx;
          this.tx = null;
          if (Math.abs(dx) < 40) return;
          this.setState(s => ({ active: (s.active + (dx < 0 ? 1 : 3)) % 4, paused: true }));
        };

        bar(i, color) {
          const { active, paused, cycle } = this.state;
          if (i !== active) return null;
          const auto = this.props.autoplay ?? true;
          const secs = this.props.cycleSeconds ?? 4;
          const base = { position: 'absolute', inset: 0, background: color, transformOrigin: 'left center' };
          if (!auto || paused) return React.createElement('div', { key: 'static', style: base });
          return React.createElement('div', {
            key: `b${cycle}-${i}`,
            onAnimationEnd: this.next,
            style: { ...base, animation: `s09-pillarFill ${secs}s linear forwards` },
          });
        }

        row(i) {
          const on = this.state.active === i;
          const c = this.P[i].color;
          return {
            num: on ? c : '#5E6266',
            word: on ? c : '#5E6266',
            iconLine: on ? c : 'rgba(255,255,255,0.2)',
            iconBg: on ? c : 'transparent',
            iconInk: on ? '#0A0B0C' : '#C9CCCF',
            rot: on ? 'rotate(45deg)' : 'rotate(0deg)',
            rows: on ? '1fr' : '0fr',
            op: on ? 1 : 0,
            bar: this.bar(i, c),
          };
        }

        renderVals() {
          const a = this.state.active;
          const p = this.P[a];
          const seg = i => (i === a ? p.color : i < a ? 'rgba(242,241,238,0.55)' : 'rgba(242,241,238,0.18)');
          return {
            strike: this.props.strike ?? true,
            activeNum: '0' + (a + 1),
            activeName: p.name,
            activeColor: p.color,
            g0: a === 0 ? 0.5 : 0, g1: a === 1 ? 0.5 : 0, g2: a === 2 ? 0.5 : 0, g3: a === 3 ? 0.5 : 0,
            s0: seg(0), s1: seg(1), s2: seg(2), s3: seg(3),
            r0: this.row(0), r1: this.row(1), r2: this.row(2), r3: this.row(3),
            tap0: this.tap(0), tap1: this.tap(1), tap2: this.tap(2), tap3: this.tap(3),
            touchStart: this.touchStart, touchEnd: this.touchEnd,
          };
        }
      }
      return Component;
    }
  }
});
