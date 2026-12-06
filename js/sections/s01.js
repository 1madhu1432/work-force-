/*
 * Section 01: Hero
 * Source: P01/HydroSense Hero.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s01', {
  props: {"headlineAccent":"Heat gradient","liveData":true,"heatGlow":true},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { score: 41, secs: 12, menu: false }; // merge: menu
      visible = true;
      componentDidMount() {
        this.boot();
        // merge: Escape closes the mobile menu
        this.onKey = e => { if (e.key === 'Escape' && this.state.menu) this.setState({ menu: false }); };
        document.addEventListener('keydown', this.onKey);
      }
      componentDidUpdate(prev) { if ((prev.liveData ?? true) !== (this.props.liveData ?? true)) { this.stop(); this.boot(); } }
      componentWillUnmount() { this.stop(); document.removeEventListener('keydown', this.onKey); } // merge: keydown
      onVisible(vis) {
        this.visible = vis;
        if (!(this.props.liveData ?? true)) return;
        if (vis) this.startClock();
        else { clearInterval(this.iv); this.iv = null; }
      }
      startClock() {
        if (this.iv || !this.visible) return;
        this.iv = setInterval(() => {
          if (this.visible && !document.hidden) this.setState(s => ({ secs: (s.secs + 1) % 60 }));
        }, 1000);
      }
      boot() {
        if (!(this.props.liveData ?? true)) { this.setState({ score: 41 }); return; }
        this.setState({ score: 41 });
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          this.setState({ score: 63 });
          this.t = setTimeout(() => {
            const t0 = Date.now(), dur = 1700;
            this.tw = setInterval(() => {
              const p = Math.min(1, (Date.now() - t0) / dur), e = 1 - Math.pow(1 - p, 3);
              this.setState({ score: Math.round(63 - 22 * e) });
              if (p >= 1) { clearInterval(this.tw); this.tw = null; }
            }, 40);
          }, 800);
        }
        this.startClock();
      }
      stop() { clearTimeout(this.t); clearInterval(this.iv); clearInterval(this.tw); this.iv = null; this.tw = null; }
      renderVals() {
        const live = this.props.liveData ?? true;
        const glowOn = this.props.heatGlow ?? true;
        const accent = this.props.headlineAccent ?? 'Heat gradient';
        const { score, secs } = this.state;
        const h = React.createElement;
        if (!this._cached || this._cachedLive !== live || this._cachedGlow !== glowOn) {
          this._cachedLive = live;
          this._cachedGlow = glowOn;
          const glow = (st) => glowOn ? h('div', { 'aria-hidden': true, style: Object.assign({ position: 'absolute', borderRadius: '50%', pointerEvents: 'none', background: 'radial-gradient(closest-side, rgba(242,107,45,.38), rgba(242,107,45,.11) 58%, rgba(242,107,45,0))', animation: live ? 's01-hsBreathe 6s ease-in-out infinite' : 'none' }, st) }) : null;
          this._cached = {
            pulse: h('span', { style: { width: 7, height: 7, borderRadius: '50%', background: '#2ec5e8', display: 'inline-block', flex: 'none', animation: live ? 's01-hsPulse 1.8s ease-out infinite' : 'none' } }),
            glowDesktop: glow({ width: 620, height: 520, right: -120, top: -70 }),
            glowMobile: glow({ width: 420, height: 380, left: -40, bottom: -80 }),
          };
        }
        return {
          score,
          delta: 63 - score,
          scorePct: score + '%',
          clock: '06:45:' + String(secs).padStart(2, '0'),
          pulse: this._cached.pulse,
          glowDesktop: this._cached.glowDesktop,
          glowMobile: this._cached.glowMobile,
          // merge: mobile menu, opened by the menu button in the mobile header
          menuDisp: this.state.menu ? 'block' : 'none',
          menuExpanded: this.state.menu ? 'true' : 'false',
          toggleMenu: e => { e.preventDefault(); this.setState(s => ({ menu: !s.menu })); },
          closeMenu: () => this.setState({ menu: false }),
          isGradient: accent === 'Heat gradient',
          isSerif: accent === 'Cyan serif',
          isBlock: accent === 'Highlight block',
        };
      }
    }
    return Component;
  }
});
