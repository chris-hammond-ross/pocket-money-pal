// Site facts and tiny helpers (toast, sound, money). Plain script: exposes window.SITE.
// Ported from prototypes/landing-site/_shared/site.js. Production changes: the offer facts (price, spots,
// sold out, Stripe's publishable key) come from the <meta name="pmp-offer"> the site Worker puts in the page,
// and the buy buttons scroll to the checkout instead of showing a stand-in toast.
(function () {
  const base = document.currentScript.src.replace(/site\.js(\?.*)?$/, '');

  // The Worker's offer: { priceCents, currency, spotsTaken, spotsTotal, soldOut, publishableKey }.
  // Missing (the relay didn't answer, or the page was served without the Worker): offerKnown is false,
  // and the checkout asks /api/offer instead.
  let offer = null;
  try {
    offer = JSON.parse(document.querySelector('meta[name="pmp-offer"]').content);
  } catch {}

  const SITE = {
    name: 'Pocket Money Pal',
    priceCents: offer ? offer.priceCents : 2500,
    currency: '$', // shown as "$25" everywhere; charged in AUD (ADR 0026)
    spotsTotal: offer ? offer.spotsTotal : 250,
    spotsTaken: offer ? offer.spotsTaken : 0,
    soldOut: offer ? offer.soldOut : false,
    publishableKey: offer ? offer.publishableKey : null,
    offerKnown: offer !== null,
    emails: { hello: 'hello@pocketmoneypal.com', support: 'support@pocketmoneypal.com' },
    github: 'https://github.com/chris-hammond-ross/pocket-money-pal',
    country: 'Australia', // the complete page's footer shows the flag (_shared/img/flag-au.svg)
    asset: (p) => base + p,

    // The Android apps (session 12.5, ADR 0038) are in closed testing on Google Play. Until the production
    // launch, everything that mentions them stays hidden: markup with data-android starts hidden and shows
    // when this is true, and markup with data-android-off (today's wording) hides. Set true at launch.
    ANDROID_LIVE: false,
    stores: {
      kiosk: 'https://play.google.com/store/apps/details?id=com.pocketmoneypal.kiosk',
      parent: 'https://play.google.com/store/apps/details?id=com.pocketmoneypal.parent',
      windows: 'https://apps.microsoft.com/detail/9N722H5CK1G0',
    },
    // An official store badge linking to an app: badge('kiosk' | 'parent' | 'windows', '' | 'sm' | 'big').
    badge(app, size = '') {
      const ms = app === 'windows';
      const img = ms
        ? '<img src="' + base + 'img/badge-microsoft.svg" alt="Get it from Microsoft" />'
        : '<img src="' + base + 'img/badge-google-play.png" alt="Get it on Google Play" />';
      return '<a class="pb' + (size ? ' pb-' + size : '') + '" href="' + this.stores[app] + '" target="_blank" rel="noopener" data-badge>' + img + '</a>';
    },

    money(cents) {
      const whole = cents % 100 === 0;
      return this.currency + (cents / 100).toFixed(whole ? 0 : 2);
    },

    get spotsLeft() {
      return this.spotsTotal - this.spotsTaken;
    },

    // Plays a sound from _shared/sounds. Only call from a click/tap handler.
    // Sound is off until the visitor turns it on (the home page's button); the choice is remembered.
    muted: (() => {
      try {
        return localStorage.getItem('pmp-sound') !== 'on';
      } catch {
        return true;
      }
    })(),
    setMuted(muted) {
      this.muted = muted;
      try {
        localStorage.setItem('pmp-sound', muted ? 'off' : 'on');
      } catch {}
    },
    _audio: {},
    play(name, volume = 0.5) {
      if (this.muted) return;
      const a = (this._audio[name] ||= new Audio(base + 'sounds/' + name + '.mp3'));
      a.volume = volume;
      a.currentTime = 0;
      a.play().catch(() => {});
    },

    toast(text) {
      let el = document.getElementById('site-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'site-toast';
        el.style.cssText =
          'position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);opacity:0;' +
          'background:#111;color:#fff;padding:12px 18px;border-radius:12px;font:500 15px/1.3 Fredoka,system-ui,sans-serif;' +
          'box-shadow:0 10px 30px rgba(0,0,0,.4);transition:all .25s;z-index:9999;max-width:calc(100% - 32px);text-align:center';
        document.body.appendChild(el);
      }
      el.textContent = text;
      requestAnimationFrame(() => {
        el.style.opacity = '1';
        el.style.transform = 'translateX(-50%) translateY(0)';
      });
      clearTimeout(el._t);
      el._t = setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateX(-50%) translateY(20px)';
      }, 2600);
    },

    // The buy buttons (data-buy): the checkout is in the Lifetime access section.
    checkout() {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('pricing').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
    },
  };

  window.SITE = SITE;

  // The Android switch, before the page's own script runs (site.js comes first).
  document.querySelectorAll('[data-android]').forEach((el) => (el.hidden = !SITE.ANDROID_LIVE));
  document.querySelectorAll('[data-android-off]').forEach((el) => (el.hidden = SITE.ANDROID_LIVE));
  // Badges written as <span data-pb="kiosk|parent|windows" data-size="sm|big"></span> in the markup.
  document.querySelectorAll('[data-pb]').forEach((el) => (el.outerHTML = SITE.badge(el.dataset.pb, el.dataset.size)));
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-badge]')) SITE.play('coin', 0.5);
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-buy]')) SITE.checkout();
  });

  // Email links copy the address instead of opening a mail app: most people use webmail, where a mailto
  // link does nothing useful. The href stays mailto: so right-click "Copy email address" and no-JS still
  // work, modifier clicks are left to the browser, and a mailto with no address (download.html's
  // "Email it to me", which fills in a subject and body) still opens the mail app.
  const mailAddress = (a) => decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]);
  document.addEventListener('mouseover', (e) => {
    const a = e.target.closest('a[href^="mailto:"]');
    if (a && !a.title && mailAddress(a)) a.title = 'Click to copy the email address';
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="mailto:"]');
    if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const address = mailAddress(a);
    if (!address) return;
    e.preventDefault();
    (navigator.clipboard ? navigator.clipboard.writeText(address) : Promise.reject()).then(
      () => { SITE.play('pop', .35); SITE.toast('Copied ' + address + '. Paste it into your email.'); },
      () => { location.href = a.href; }, // no clipboard access: fall back to the mail app
    );
  });
})();
