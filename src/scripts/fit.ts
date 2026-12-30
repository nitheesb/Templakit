/** The word behind each part fills the screen, whatever its length. */
export function fitWords() {
  for (const el of document.querySelectorAll<HTMLElement>('.word span')) {
    const box = el.parentElement!.parentElement!; el.style.fontSize = '100px'; el.style.transform = 'none';
    // As wide as the window; taller letters by stretching up, a short word (CI) by stretching sideways.
    const w = el.offsetWidth, wide = box.clientWidth * 0.94, want = el.parentElement!.clientHeight, fs = Math.min((wide * 100) / w, want / 0.7);
    el.style.fontSize = `${fs.toFixed(1)}px`; el.style.transform = `scale(${Math.min(2.6, (wide * 100) / w / fs).toFixed(3)}, ${Math.max(1, Math.min(want / (fs * 0.7), 5.5)).toFixed(3)})`;
  }
}
