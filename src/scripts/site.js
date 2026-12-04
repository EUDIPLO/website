const $ = (id) => document.getElementById(id);

  /* ---------- Header: scrolled state (site.css adds the hairline and shrinks the bar) ---------- */
  const root = document.documentElement;
  const markScrolled = () => root.toggleAttribute('data-scrolled', window.scrollY > 8);
  markScrolled();
  window.addEventListener('scroll', markScrolled, { passive: true });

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
  const wide = window.matchMedia('(min-width: 901px)');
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

