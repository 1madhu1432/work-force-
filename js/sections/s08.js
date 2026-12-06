/*
 * Section 08: Talk to our team about your workforce
 * Simplified single-step booking form for decision makers and fire chiefs.
 */
DC.section('s08', {
  props: {},
  logic: function (DCLogic, React) {
    const CAL = 'https://calendly.com/sirisha-2/hydrosense-for-firefighters';
    const BLOCKED = ['gmail.com','googlemail.com','yahoo.com','yahoo.co.uk','yahoo.co.in','ymail.com','rocketmail.com','hotmail.com','hotmail.co.uk','outlook.com','live.com','msn.com','aol.com','icloud.com','me.com','mac.com','protonmail.com','proton.me','pm.me','gmx.com','gmx.net','gmx.de','mail.com','zoho.com','zohomail.com','yandex.com','yandex.ru','tutanota.com','tuta.io','hey.com','fastmail.com','comcast.net','att.net','sbcglobal.net','verizon.net','cox.net','charter.net','earthlink.net','qq.com','163.com','126.com','web.de','t-online.de','libero.it','orange.fr','free.fr','rediffmail.com','mailinator.com','guerrillamail.com','10minutemail.com','temp-mail.org','yopmail.com'];
    const hs = () => window.HydroSense;
    const card = e => e && e.currentTarget && e.currentTarget.closest('[data-hs-fit]');

    class Component extends DCLogic {
      state = { d: this.init(), m: this.init() };
      init() { return { done: false, msg: '', err: false, busy: false, note: '' }; }
      up(v, patch) {
        this.setState(s => ({ [v]: { ...s[v], ...patch } }));
      }
      view(v) {
        const s = this.state[v], up = p => this.up(v, p);
        const OR = '#f26b2a';
        return {
          submit: e => {
            if (e && e.preventDefault) e.preventDefault();
            if (s.busy) return;
            if (!hs()) { up({ msg: 'We could not save your details. Please email info@innovosens.com.', err: true }); return; }
            const root = card(e);
            if (root) root.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
            const field = n => root && root.querySelector('[name="' + n + '"]');
            const val = n => { const el = field(n); return el ? String(el.value || '').trim() : ''; };
            const fail = (n, msg) => {
              const el = field(n);
              if (el) {
                el.setAttribute('aria-invalid', 'true');
                el.focus({ preventScroll: false });
              }
              up({ msg, err: true });
            };
            if (!val('organization')) { fail('organization', 'Please enter your company or organisation.'); return; }
            const designation = val('designation');
            if (!designation) { fail('designation', 'Please choose your designation.'); return; }
            if (designation === 'Other role') { fail('designation', 'Calls are for decision makers. Please share this page with your HSE, operations or company lead so they can book.'); return; }
            const crewCount = val('crewCount');
            if (!crewCount) { fail('crewCount', 'Please choose how many workers would take part.'); return; }
            const email = val('email').toLowerCase(), dom = email.split('@')[1] || '';
            if (!email || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email) || email.length > 255) { fail('email', 'Please enter a valid work email.'); return; }
            if (dom && BLOCKED.indexOf(dom) !== -1) { fail('email', 'Personal addresses like ' + dom + ' can\u2019t be used. Please enter your company or department email.'); return; }
            const phone = val('phone'), phoneDigits = phone.replace(/\D/g, '');
            if (!phone || !/^[+\d() .-]{7,30}$/.test(phone) || phoneDigits.length < 7 || /^\+?1?$/.test(phone.replace(/[\s().-]/g, ''))) { fail('phone', 'Please enter a valid phone number (at least 7 digits).'); return; }
            up({ busy: true, msg: 'Saving your details\u2026', err: false, note: '' });
            hs().fitSubmit(root).then(r => {
              if (r.ok) {
                const note = r.previewFallback ? 'Local preview: live verification/saving requires the production domain, so your scheduler is ready to test.' : '';
                up({ done: true, busy: false, msg: '', note });
                if (hs()) hs().openScheduler();
              } else {
                up({ busy: false, msg: r.message, err: true });
              }
            });
          },
          msg: s.msg, msgDisp: s.msg ? 'block' : 'none', msgColor: s.err ? OR : '#8d8a84',
          note: s.note, noteDisp: s.note ? 'block' : 'none',
          notDone: !s.done, done: s.done,
          reset: () => { this.setState({ [v]: this.init() }); if (hs()) hs().fitStepShown(1); },
          openScheduler: () => hs() ? hs().openScheduler() : window.open(CAL, '_blank', 'noopener')
        };
      }
      renderVals() { return { d: this.view('d'), m: this.view('m') }; }
    }
    return Component;
  }
});
