// Adds a "Copy" button to each code block in a post. Without JavaScript the
// blocks are left as they are.
for (const pre of document.querySelectorAll<HTMLPreElement>('.post pre')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy-code';
  button.textContent = 'Copy';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.querySelector('code')?.innerText ?? pre.innerText);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy failed';
    }
    setTimeout(() => (button.textContent = 'Copy'), 2000);
  });
  // The button sits on a wrapper, not in the block, so it stays put when a wide block scrolls.
  const wrapper = document.createElement('div');
  wrapper.className = 'code-block';
  pre.replaceWith(wrapper);
  wrapper.append(pre, button);
}
