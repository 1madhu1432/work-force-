/*
 * Section 10: FAQ and footer
 * Source: P10_The footer/FAQ and Footer.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s10', {
  props: {"allowMultiple":false,"showCta":true},
  logic: function (DCLogic, React) {
    const QA = [
      { q: 'What does this ask of a worker?',
        em: 'One patch before a selected shift or session, one photo after.',
        post: ' No daily wear, nothing to charge, no app to check in between. Frequency is set per person, not imposed on the whole crew.' },
      { q: 'Does it need a smartphone or any IT setup?',
        em: 'Only the app on one phone, to photograph the patch.',
        post: ' Nothing to install on your network, no hardware to buy, no integration work.' },
      { q: 'How accurate is it?',
        pre: 'Sweat is collected through a microfluidic channel and read against colorimetric sensors. ',
        em: 'Every reading is measured against that worker\u2019s own baseline,', post: ' not a crew average.' },
      { q: 'Is it safe on skin under PPE?',
        pre: 'It uses a ', em: 'dermatologically tested 3M adhesive',
        post: ' that meets ISO biocompatibility standards and stays comfortable through a full session. Full details are on our ',
        link: 'product safety page' },
      { q: 'Is the patch reusable?',
        em: 'No. One patch per session, then discarded.', post: ' Single use is what keeps the reading accurate.' },
      { q: 'What do you need from us to start?',
        em: 'A health and safety lead, a supervisor who can pick the shifts or tasks, and whoever signs off on workforce programs.',
        post: ' Procurement joins once the scope is agreed.' },
    ];

    // merge: desktop FAQ auto-advance (seconds per question); off for reduced-motion users
    const FAQ_SECONDS = 7;
    const FAQ_AUTO = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    class Component extends DCLogic {
      state = { d: [0], m: [0], dPause: false }; // merge: dPause
      toggle(key, i) {
        const multi = this.props.allowMultiple ?? false;
        this.setState(s => {
          const cur = s[key], has = cur.includes(i);
          return { [key]: has ? cur.filter(x => x !== i) : (multi ? [...cur, i] : [i]) };
        });
      }
      rows(key) {
        return QA.map((x, i) => {
          const o = this.state[key].includes(i);
          return { n: String(i + 1).padStart(2, '0'), q: x.q, pre: x.pre || '', em: x.em, post: x.post || '', link: x.link || '',
            open: o, rows: o ? '1fr' : '0fr', op: o ? 1 : 0, line: o ? 1 : 0, rot: o ? '45deg' : '0deg',
            qColor: o ? '#ffffff' : '#b3bac5', numColor: o ? '#2ec5ea' : '#6b7482',
            iconBg: o ? '#2ec5ea' : 'transparent', iconColor: o ? '#03202a' : '#c3c9d2', iconBorder: o ? '#2ec5ea' : 'rgba(255,255,255,0.16)',
            toggle: () => this.toggle(key, i),
            // merge: desktop — hover or click opens a question; the open one's line fills, then the next opens
            ...(key === 'd' ? {
              toggle: () => this.setState({ d: [i] }),
              hover: () => { if (!(this.state.d.length === 1 && this.state.d[0] === i)) this.setState({ d: [i] }); },
              // play state lives inside the shorthand: a separate animation-play-state
              // would be reset whenever the shorthand is applied to a newly opened row
              anim: o && FAQ_AUTO ? 's10-faqFill ' + FAQ_SECONDS + 's linear both ' + (this.state.dPause ? 'paused' : 'running') : 'none',
              done: () => this.setState({ d: [(i + 1) % QA.length] }),
            } : {}) };
        });
      }
      renderVals() {
        return { dq: this.rows('d'), mq: this.rows('m'),
          dEnter: () => this.setState({ dPause: true }), dLeave: () => this.setState({ dPause: false }), // merge: pause while hovering the list
          showCta: this.props.showCta ?? true };
      }
    }
    return Component;
  }
});
