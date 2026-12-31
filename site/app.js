document.querySelectorAll('[data-copy]').forEach((button) => {
  button.addEventListener('click', async () => {
    const text = document.getElementById(button.dataset.copy).textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
      document.getElementById('copy-status').textContent = 'Snippet copied to clipboard.';
    } catch {
      button.textContent = 'Select text';
      const range = document.createRange();
      range.selectNodeContents(document.getElementById(button.dataset.copy));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      document.getElementById('copy-status').textContent = 'Clipboard unavailable. Text selected for manual copying.';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2500);
  });
});

const film = document.getElementById('film');
if (film) {
  const chapters = [...document.querySelectorAll('.chapters a')];
  const start = link => Number(link.hash.slice(3));
  // Python's local HTTP server sends the whole file even for a byte range.
  // Use that reply as a seekable source. Pages streams the original URL.
  let source;
  async function chapterSource() {
    const response = await fetch(film.src, {headers: {Range: 'bytes=0-0'}});
    if (response.status === 200) film.src = URL.createObjectURL(await response.blob());
  }
  for (const link of chapters) {
    link.addEventListener('click', async event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      film.scrollIntoView({block: 'nearest'});
      try {
        if (!film.seekable.length || !film.seekable.end(0)) await (source ??= chapterSource());
        film.currentTime = start(link);
        await film.play();
      } catch {
        source = undefined;
        film.focus();
      }
    });
  }
  film.addEventListener('timeupdate', () => {
    const current = chapters.findLast(link => start(link) <= film.currentTime);
    for (const link of chapters) {
      if (link === current && !film.ended) link.setAttribute('aria-current', 'time');
      else link.removeAttribute('aria-current');
    }
  });
}
