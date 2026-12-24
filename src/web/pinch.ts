// Pincer pour agrandir une vue qui defile. Un seul doigt garde le defilement du navigateur.

interface Touch2 {
  x: number;
  y: number;
  apart: number;
}

function both(e: TouchEvent, host: HTMLElement): Touch2 | undefined {
  const [a, b] = e.touches;
  if (!a || !b || e.touches.length !== 2) return undefined;
  const box = host.getBoundingClientRect();
  return { x: (a.clientX + b.clientX) / 2 - box.left, y: (a.clientY + b.clientY) / 2 - box.top,
    apart: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
}

/** `size` : taille courante du contenu ; `resize` la change. Le point tenu entre les doigts les suit. */
export function pinch(host: HTMLElement, size: () => number, resize: (to: number) => void): void {
  let start: { size: number; apart: number } | undefined;
  let last: Touch2 | undefined;
  let next: Touch2 | undefined;
  const apply = (): void => {
    if (!start || !last || !next) return;
    const [old, left, top] = [size(), host.scrollLeft, host.scrollTop];
    resize((start.size * next.apart) / start.apart);
    const ratio = size() / old;
    host.scrollTo({ left: (left + last.x) * ratio - next.x, top: (top + last.y) * ratio - next.y });
    last = next;
    next = undefined;
  };
  host.addEventListener('touchstart', (e) => {
    last = both(e, host);
    next = undefined;
    start = last && { size: size(), apart: last.apart };
    if (last) e.preventDefault();
  }, { passive: false });
  host.addEventListener('touchmove', (e) => {
    const now = start && both(e, host);
    if (!now) return;
    e.preventDefault();
    // Une image au plus par rafraichissement : un grand diagramme est long a redessiner
    if (!next) requestAnimationFrame(apply);
    next = now;
  }, { passive: false });
  for (const end of ['touchend', 'touchcancel'] as const) {
    host.addEventListener(end, () => {
      apply();
      start = last = undefined;
    });
  }
}
