// The header button that switches between light and dark. With no saved choice
// the page follows the system; once a reader picks, the choice is kept in
// localStorage and applied before paint by the script in Base.astro.
const button = document.querySelector<HTMLButtonElement>('.theme-toggle');
const dark = window.matchMedia('(prefers-color-scheme: dark)');

const current = (): 'light' | 'dark' => {
  const set = document.documentElement.dataset.theme;
  return set === 'light' || set === 'dark' ? set : dark.matches ? 'dark' : 'light';
};

function label() {
  if (!button) return;
  const next = current() === 'dark' ? 'light' : 'dark';
  button.textContent = next === 'dark' ? 'Dark' : 'Light';
  button.setAttribute('aria-label', `Switch to ${next} theme`);
}

if (button) {
  button.hidden = false;
  label();
  dark.addEventListener('change', label);
  button.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {}
    label();
    // Utterances draws its own iframe, so tell it too.
    document
      .querySelector<HTMLIFrameElement>('iframe.utterances-frame')
      ?.contentWindow?.postMessage({ type: 'set-theme', theme: `github-${next}` }, 'https://utteranc.es');
  });
}
