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
    const star = document.createElement('span');
    star.className = 'cursor-star';
    star.textContent = '✦';
    star.setAttribute('aria-hidden', 'true');
    star.style.left = event.clientX + 'px';
    star.style.top = event.clientY + 'px';
    star.style.setProperty('--star-drift', driftRight ? '7px' : '-10px');

    const layer = event.target.closest?.('dialog[open]') ?? document.body;
    layer.append(star);
    star.addEventListener('animationend', () => star.remove(), { once: true });
    setTimeout(() => star.remove(), 460);
  }, { passive: true });

  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse') delete root.dataset.moonCursor;
  }, { passive: true });
})();
