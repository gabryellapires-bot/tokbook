(() => {
  const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  let lastStar = -Infinity;
  let driftRight = false;

  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !finePointer.matches) return;
    if (!root.hasAttribute('data-moon-cursor')) root.dataset.moonCursor = '';
    if (reducedMotion.matches || event.buttons || event.timeStamp - lastStar < 92) return;

    lastStar = event.timeStamp;
    driftRight = !driftRight;
    const layer = event.target.closest?.('dialog[open]') ?? document.body;
    sparkle(layer, event.clientX, event.clientY, { '--star-drift': driftRight ? '7px' : '-10px' });
  }, { passive: true });

  function sparkle(layer, x, y, properties, burst = false) {
    const star = document.createElement('span');
    star.className = burst ? 'cursor-star action-star' : 'cursor-star';
    star.textContent = '✦';
    star.setAttribute('aria-hidden', 'true');
    star.style.left = x + 'px';
    star.style.top = y + 'px';
    for (const [name, value] of Object.entries(properties)) star.style.setProperty(name, value);
    layer.append(star);
    star.addEventListener('animationend', () => star.remove(), { once: true });
    setTimeout(() => star.remove(), burst ? 620 : 460);
  }

  document.addEventListener('click', event => {
    const control = event.target.closest?.('a[href], button, .rating label');
    if (reducedMotion.matches || !control || control.disabled || control.matches('.book-spine')) return;

    const rect = control.getBoundingClientRect();
    const x = event.detail ? event.clientX : rect.left + rect.width / 2;
    const y = event.detail ? event.clientY : rect.top + rect.height / 2;
    const layer = control.closest('dialog[open]') ?? document.body;
    const colors = ['#fff0bd', '#b8d9ff', '#e4d5ff'];
    for (let index = 0; index < 7; index++) {
      const angle = index * (2 * Math.PI / 7) - Math.PI / 2;
      const distance = 18 + (index % 3) * 6;
      sparkle(layer, x, y, {
        '--action-x': Math.round(Math.cos(angle) * distance) + 'px',
        '--action-y': Math.round(Math.sin(angle) * distance) + 'px',
        '--action-color': colors[index % colors.length],
        '--action-size': index % 2 ? '.69rem' : '.95rem'
      }, true);
    }
  });

  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse') delete root.dataset.moonCursor;
  }, { passive: true });
})();
