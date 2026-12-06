/*
 * Section 02: The problem (field gallery)
 * Source: P02_Section redesign directions/Field Gallery.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s02', {
  props: {"platform":"auto","autoplay":true,"interval":2.5},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { b: 0, w: 1248 };
      bars = [];
      barRefs = [0, 1, 2, 3].map(i => el => { this.bars[i] = el; });
      rootRef = el => { this.root = el; };
      trackMove = e => { this.lp = [e.clientX, e.clientY]; };
      // merge: measuring runs as soon as the section is in the page, so its
      // layout is right before it scrolls into view; autoplay still starts in
      // componentDidMount, when the section first comes into view.
      componentDidStamp() {
        if (this.root) {
          const w = this.root.getBoundingClientRect().width;
          if (w) this.setState({ w });
          if (window.ResizeObserver) {
            this.ro = new ResizeObserver(es => {
              const w = es[0].contentRect.width;
              if (w && Math.abs(w - this.state.w) > 1) this.setState({ w });
            });
            this.ro.observe(this.root);
          }
        }
      }
      componentDidMount() {
        this.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        this.go(0);
      }
      componentDidUpdate(p) {
        if (p.autoplay !== this.props.autoplay || p.interval !== this.props.interval) this.go(this.state.b);
      }
      // merge: touch-and-hold pause (see js/site.js): freeze the progress bar and
      // the auto-advance timer; on release, finish the remaining time.
      onHold(on) {
        const el = this.bars[this.state.b];
        const a = el && el.getAnimations ? el.getAnimations()[0] : null;
        if (on) {
          this.held = true;
          clearTimeout(this.t);
          if (a) a.pause();
          return;
        }
        this.held = false;
        if (a) a.play();
        if (this.auto() && !this.hovering && a) {
          const i = this.state.b;
          const left = Math.max(0, (a.effect.getComputedTiming().duration || 0) - (a.currentTime || 0));
          this.t = setTimeout(() => this.go((i + 1) % 4), left);
        }
      }
      componentWillUnmount() {
        clearTimeout(this.t);
        if (this.ro) this.ro.disconnect();
      }
      platform() {
        const p = this.props.platform || 'auto';
        if (p !== 'auto') return p;
        const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
        if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
        if (/Android/.test(ua)) return 'android';
        return 'web';
      }
      auto() { return (this.props.autoplay ?? true) && !this.reduced; }
      ms() { const s = Number(this.props.interval ?? 2.5) || 2.5; return Math.max(0.6, s) * 1000; }
      go(i) {
        clearTimeout(this.t);
        const run = this.auto() && !this.hovering, ms = this.ms();
        this.setState({ b: i }, () => this.playBar(i, run ? ms : 300));
        if (run) this.t = setTimeout(() => this.go((i + 1) % 4), ms);
      }
      playBar(i, d) {
        this.bars.forEach(el => { if (el && el.getAnimations) el.getAnimations().forEach(a => a.cancel()); });
        const el = this.bars[i];
        if (el && el.animate) el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: d, easing: 'linear', fill: 'forwards' });
      }
      // Desktop: hover selects and holds. Touch platforms: tap only.
      hoverable(e) { return this.platform() === 'web' && !(e && e.pointerType && e.pointerType !== 'mouse'); }
      enter(i, e) {
        if (!this.hoverable(e)) return;
        const lp = this.lp;
        if (lp && e && lp[0] === e.clientX && lp[1] === e.clientY) return; // panel resized under a still cursor
        const was = this.hovering;
        this.hovering = true;
        if (i !== this.state.b || !was) this.go(i);
      }
      leave = e => {
        if (!this.hoverable(e) || !this.hovering) return;
        this.hovering = false;
        this.go(this.state.b);
      };
      renderVals() {
        const s = this.state, CY = 'oklch(0.80 0.14 205)', pf = this.platform();
        const narrow = s.w < 600;
        const compact = !narrow && s.w < 940;
        const flexA = narrow ? 4 : compact ? 2.2 : Math.min(2.6, Math.max(1.6, (s.w - 636) / 200));
        const B = [0, 1, 2, 3].map(i => {
          const on = s.b === i;
          return {
            enter: e => this.enter(i, e),
            tap: () => this.go(i),
            barRef: this.barRefs[i],
            flex: narrow ? (on ? '1 1 0%' : '0 0 88px') : (on ? flexA + ' 1 0%' : '1 1 0%'),
            ts: on ? (narrow || compact ? '30px' : '40px') : (narrow ? '22px' : compact ? '18px' : '26px'),
            op: on ? 1 : 0,
            mh: on ? '120px' : '0px',
            dm: on ? '12px' : '0px',
            dl: on ? '.2s' : '0s',
            bm: narrow && !on ? '0px' : '20px',
            barOp: narrow && !on ? 0 : 1,
            chip: on ? CY : 'rgba(8,9,11,0.55)',
            chipC: on ? '#08090B' : '#F3F4F6',
            chipD: (narrow || compact) && !on ? 'none' : 'inline-block',
            zoom: on ? 'scale(1)' : 'scale(1.08)',
            filt: on ? 'saturate(1) brightness(1)' : 'saturate(0.55) brightness(0.72)'
          };
        });
        return {
          rootRef: this.rootRef,
          trackMove: this.trackMove,
          leave: this.leave,
          b0: B[0], b1: B[1], b2: B[2], b3: B[3],
          bIdx: '0' + (s.b + 1),
          dir: narrow ? 'column' : 'row',
          gap: narrow ? '10px' : '12px',
          // fits one screen (svh = visible viewport with mobile browser bars), so the active card is never cut off
          galH: narrow ? 'clamp(620px, calc(100svh - 40px), 720px)' : 'clamp(480px, calc(100svh - 96px), 600px)',
          pad: narrow || compact ? '20px' : '24px',
          rad: pf === 'ios' ? '22px' : pf === 'android' ? '16px' : (narrow ? '16px' : '20px'),
          dfs: narrow ? (pf === 'ios' ? '17px' : '16px') : compact ? '15px' : '17px'
        };
      }
    }
    return Component;
  }
});
