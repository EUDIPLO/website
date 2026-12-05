const $ = (id) => document.getElementById(id);

  /* ---------- Header: scrolled state (site.css adds the hairline and shrinks the bar) ---------- */
  const root = document.documentElement;
  const markScrolled = () => root.toggleAttribute('data-scrolled', window.scrollY > 8);
  markScrolled();
  window.addEventListener('scroll', markScrolled, { passive: true });

  /* ---------- Theme: light, dark or the device setting ---------- */
  // The inline script in Base.astro sets the theme before the first paint; this keeps it up to date.
  // The choice stays in this browser only (localStorage); "system" stores nothing.
  const THEME_KEY = 'eudiplo-theme';
  const THEMES = ['light', 'dark', 'system'];
  const darkDevice = window.matchMedia('(prefers-color-scheme: dark)');
  const readThemePref = () => {
    try {
      const pref = localStorage.getItem(THEME_KEY);
      return THEMES.includes(pref) ? pref : 'system';
    } catch { return 'system'; }
  };
  const applyTheme = (pref) => {
    const theme = pref === 'system' ? (darkDevice.matches ? 'dark' : 'light') : pref;
    root.setAttribute('data-theme-switching', '');
    root.dataset.theme = theme;
    root.dataset.themePref = pref;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = theme === 'dark' ? '#070f24' : '#eef3fa'; });
    // Pictures with a dark variant: point the dark source at the theme rather than the device setting.
    document.querySelectorAll('source[data-dark]').forEach((s) => { s.media = theme === 'dark' ? 'all' : 'not all'; });
    document.querySelectorAll('.theme-switch input').forEach((input) => { input.checked = input.value === pref; });
    requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-theme-switching')));
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme, pref } }));
  };
  applyTheme(readThemePref());
  document.querySelectorAll('.theme-switch').forEach((group) => group.addEventListener('change', (e) => {
    const pref = e.target.value;
    try {
      if (pref === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, pref);
    } catch { /* storage blocked: the choice lasts for this page only */ }
    applyTheme(pref);
  }));
  // With "system", follow the device when it switches; a choice made in another tab applies here too.
  darkDevice.addEventListener('change', () => { if (readThemePref() === 'system') applyTheme('system'); });
  window.addEventListener('storage', (e) => { if (e.key === THEME_KEY) applyTheme(readThemePref()); });

  /* ---------- Menu sheet on narrow screens ---------- */
  // The dialog itself moves focus in and back out, closes on Escape and makes the page behind it inert.
  const menu = $('menu'), toggle = $('menu-toggle');
  toggle.addEventListener('click', () => {
    menu.showModal();
    toggle.setAttribute('aria-expanded', 'true');
  });
  menu.addEventListener('close', () => toggle.setAttribute('aria-expanded', 'false'));
  $('menu-close').addEventListener('click', () => menu.close());
  menu.addEventListener('click', (e) => {
    // Following a link closes the sheet, so a jump within the page is not hidden behind it.
    if (e.target.closest('a')) menu.close();
    // A click on the backdrop lands on the dialog itself, below the sheet.
    else if (e.target === menu && e.clientY > menu.getBoundingClientRect().bottom) menu.close();
  });
  // Once the bar has room for the links again, the sheet goes. Keep in step with the breakpoint in site.css.
  const wide = window.matchMedia('(min-width: 1021px)');
  wide.addEventListener('change', () => { if (wide.matches) menu.close(); });

  /* ---------- Scroll spy: a header link to a section of this page lights up while the section is on screen ---------- */
  const spies = [...document.querySelectorAll('.primary-nav a, .sheet-nav a')]
    .map((a) => ({ a, url: new URL(a.href) }))
    .filter(({ url }) => url.hash && url.pathname === location.pathname && $(url.hash.slice(1)));
  if (spies.length) {
    // A band across the middle of the screen: a section counts while it crosses it.
    const spy = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        for (const { a, url } of spies) {
          if (url.hash !== `#${target.id}`) continue;
          if (isIntersecting) a.setAttribute('aria-current', 'location');
          else a.removeAttribute('aria-current');
        }
      }
    }, { rootMargin: '-40% 0px -55% 0px' });
    new Set(spies.map(({ url }) => url.hash.slice(1))).forEach((id) => spy.observe($(id)));
  }

  /* ---------- Copy buttons ---------- */
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const el = $(btn.dataset.copy);
      const label = btn.textContent;
      try {
        await navigator.clipboard.writeText(el.textContent);
        btn.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        btn.textContent = 'Selected';
      }
      setTimeout(() => (btn.textContent = label), 1600);
    });
  });

  /* ---------- MRZ strip (decorative, styled like an ID card's machine-readable zone) ---------- */
  const mrz = ['EUDIPLO<<ISSUE<VERIFY<TRUST', 'APACHE<2<0<<LF<DECENTRALIZED<TRUST'];
  $('mrz').textContent = mrz.map((l) => l.padEnd(44, '<').slice(0, 44)).join('\n');

