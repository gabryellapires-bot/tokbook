const favoritesPage = document.body.classList.contains('favorites-page');
const bookcase = document.querySelector('.bookcase');
const detail = document.querySelector('#livro');
const search = document.querySelector('#pesquisa');
const review = detail.querySelector('.review-form');
const orderStatus = document.querySelector('.order-status');
const staticBooks = [...bookcase.querySelectorAll('[data-book]')];
const catalogRows = [...bookcase.querySelectorAll('.books')];
const rowSizes = catalogRows.map(row => row.querySelectorAll('[data-book]').length);
const originalOrder = staticBooks.map(button => button.dataset.book);
const buttons = new Map(staticBooks.map(button => [button.dataset.book, button]));
const catalog = new Map();
function readCatalog(source) {
  for (const button of source.querySelectorAll('.bookcase [data-book]')) {
    const id = button.dataset.book;
    const content = source.getElementById(id).content;
    const link = content.querySelector('.buy');
    catalog.set(id, {
      id, title: content.querySelector('h3').textContent,
      author: content.querySelector('.author').textContent,
      description: content.querySelector('p:not(.author)').textContent,
      cover: button.dataset.cover, url: link.getAttribute('href'), linkLabel: link.textContent
    });
  }
}
readCatalog(document);
let catalogRequest;
function loadCatalog() {
  if (!favoritesPage || catalog.size) return;
  catalogRequest ??= fetch('estante.html', { signal: AbortSignal.timeout(4000) })
    .then(response => { if (response.ok) return response.text(); })
    .then(html => { if (html) readCatalog(new DOMParser().parseFromString(html, 'text/html')); })
    .catch(() => {})
    .finally(() => { catalogRequest = undefined; });
  return catalogRequest;
}

function stored(key, fallback) {
  try { return JSON.parse(localStorage.getItem('tokbook:' + key)) ?? fallback; }
  catch { return fallback; }
}

function save(key, value) {
  try {
    localStorage.setItem('tokbook:' + key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

let favoriteBooks = stored('favorites', stored('personal', []));
let ratings = stored('reviews', {});
const savedOrder = stored('order', []).filter(id => catalog.has(id));
let order = [...new Set([...savedOrder, ...originalOrder])];
let activeBook;
let gesture;
let ignoreClick = false;
let opening = false;

function newSpine(book) {
  const item = document.createElement('li');
  item.className = 'book';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'book-spine';
  button.dataset.book = book.id;
  button.title = book.title;
  button.setAttribute('aria-haspopup', 'dialog');
  const title = document.createElement('span');
  title.textContent = book.title;
  button.append(title);
  item.append(button);
  return item;
}

function drawOrder() {
  if (favoritesPage) {
    const container = document.querySelector('.favorite-books');
    container.replaceChildren();
    for (let start = 0; start < favoriteBooks.length; start += 11) {
      const row = document.createElement('ul');
      row.className = 'books';
      for (const book of favoriteBooks.slice(start, start + 11)) row.append(newSpine(book));
      container.append(row);
    }
    document.querySelector('.empty-shelf').hidden = favoriteBooks.length > 0;
  } else {
    let start = 0;
    catalogRows.forEach((row, index) => {
      const end = start + rowSizes[index];
      row.append(...order.slice(start, end).map(id => buttons.get(id).closest('li')));
      start = end;
    });
  }
}

function moveBook(first, second, mode = 'swap') {
  const list = favoritesPage ? favoriteBooks : order;
  const key = item => favoritesPage ? item.id : item;
  const a = list.findIndex(item => key(item) === first);
  const b = list.findIndex(item => key(item) === second);
  if (a < 0 || b < 0 || a === b) return;
  if (mode === 'swap') {
    [list[a], list[b]] = [list[b], list[a]];
  } else {
    const destination = b + (mode === 'after' ? 1 : 0) - (a < b ? 1 : 0);
    if (destination === a) return;
    const [book] = list.splice(a, 1);
    list.splice(destination, 0, book);
  }
  const saved = save(favoritesPage ? 'favorites' : 'order', list);
  drawOrder();
  orderStatus.textContent = !saved
    ? 'Ordem alterada nesta sessão. O navegador não conseguiu salvar.'
    : mode === 'swap' ? 'Livros trocados nesta estante.' : 'Livro encaixado na nova posição.';
  [...bookcase.querySelectorAll('[data-book]')].find(button => button.dataset.book === first)?.focus();
}

bookcase.addEventListener('click', event => {
  const button = event.target.closest('[data-book]');
  if (!button || (ignoreClick && event.detail !== 0)) return;
  const id = button.dataset.book;
  const book = catalog.get(id) ?? favoriteBooks.find(item => item.id === id);
  if (book) openBook(book, button);
});

bookcase.addEventListener('pointerdown', event => {
  const button = event.target.closest('[data-book]');
  if (!button || !event.isPrimary || event.button !== 0 || opening) return;
  ignoreClick = false;
  const current = { button, id: event.pointerId, x: event.clientX, y: event.clientY };
  current.timer = setTimeout(() => startDrag(current), 220);
  gesture = current;
  button.setPointerCapture?.(event.pointerId);
});

function startDrag(current) {
  if (gesture !== current || current.ghost) return;
  clearTimeout(current.timer);
  const rect = current.button.getBoundingClientRect();
  const ghost = current.button.cloneNode(true);
  ghost.classList.add('dragging-book');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.tabIndex = -1;
  ghost.disabled = true;
  Object.assign(ghost.style, { left: rect.left + 'px', top: rect.top + 'px',
    width: rect.width + 'px', height: rect.height + 'px' });
  document.body.append(ghost);
  current.ghost = ghost;
  current.button.classList.add('drag-origin');
  const indicator = document.createElement('span');
  indicator.className = 'drop-insertion';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.hidden = true;
  document.body.append(indicator);
  current.indicator = indicator;
  orderStatus.textContent = 'Arraste sobre uma lombada ou entre duas.';
}

function dropAt(x, y, source) {
  const element = document.elementFromPoint(x, y);
  const row = element?.closest('.books');
  if (!row || !bookcase.contains(row)) return null;

  const spine = element.closest('[data-book]');
  if (spine === source) return null;
  if (spine) {
    const rect = spine.getBoundingClientRect();
    const edge = Math.min(rect.width * .26, 15);
    const mode = x < rect.left + edge ? 'before' : x > rect.right - edge ? 'after' : 'swap';
    return { spine, rect, mode };
  }

  const rowSpines = [...row.querySelectorAll('[data-book]')].filter(button => button !== source);
  if (!rowSpines.length) return null;
  const target = rowSpines.find(button => x < button.getBoundingClientRect().left);
  const targetSpine = target ?? rowSpines.at(-1);
  return { spine: targetSpine, rect: targetSpine.getBoundingClientRect(), mode: target ? 'before' : 'after' };
}

function showDrop(current, drop) {
  current.target?.classList.remove('drop-target');
  current.target = drop?.mode === 'swap' ? drop.spine : undefined;
  current.target?.classList.add('drop-target');
  current.indicator.hidden = !drop || drop.mode === 'swap';
  if (current.indicator.hidden) return;
  const x = drop.mode === 'before' ? drop.rect.left - 1 : drop.rect.right + 1;
  Object.assign(current.indicator.style, {
    left: x + 'px',
    top: drop.rect.top + 'px',
    height: drop.rect.height + 'px'
  });
}

bookcase.addEventListener('pointermove', event => {
  const current = gesture;
  if (!current || current.id !== event.pointerId) return;
  const dx = event.clientX - current.x;
  const dy = event.clientY - current.y;
  if (!current.ghost && Math.hypot(dx, dy) >= 8) startDrag(current);
  if (!current.ghost) return;
  current.ghost.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(-6deg)';
  showDrop(current, dropAt(event.clientX, event.clientY, current.button));
});

function finishDrag(event, dropped) {
  const current = gesture;
  if (!current || current.id !== event.pointerId) return;
  clearTimeout(current.timer);
  gesture = undefined;
  if (!current.ghost) return;
  ignoreClick = true;
  const target = dropped && dropAt(event.clientX, event.clientY, current.button);
  current.ghost.remove();
  current.indicator.remove();
  current.button.classList.remove('drag-origin');
  current.target?.classList.remove('drop-target');
  if (target) moveBook(current.button.dataset.book, target.spine.dataset.book, target.mode);
  else orderStatus.textContent = 'Movimento cancelado.';
}

bookcase.addEventListener('pointerup', event => finishDrag(event, true));
bookcase.addEventListener('pointercancel', event => finishDrag(event, false));
bookcase.addEventListener('lostpointercapture', event => finishDrag(event, false));
bookcase.addEventListener('keydown', event => {
  const button = event.target.closest('[data-book]');
  if (!button || !event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const siblings = [...bookcase.querySelectorAll('[data-book]')];
  const row = button.closest('.books');
  const column = [...row.querySelectorAll('[data-book]')].indexOf(button);
  const nearbyRow = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
  const nearbyBooks = nearbyRow?.querySelectorAll('[data-book]');
  const target = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
    ? siblings[siblings.indexOf(button) + (event.key === 'ArrowLeft' ? -1 : 1)]
    : nearbyBooks?.[Math.min(column, nearbyBooks.length - 1)];
  if (target) {
    const backwards = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    moveBook(button.dataset.book, target.dataset.book, event.shiftKey ? (backwards ? 'before' : 'after') : 'swap');
  }
});

function setCover(image, url) {
  image.hidden = !url;
  if (url) image.src = url;
  else image.removeAttribute('src');
}

const coverButton = detail.querySelector('.front-cover');
const flap = detail.querySelector('.jacket-flap');
const model = detail.querySelector('.book-model');
const coverTitle = coverButton.querySelector('.cover-title');

function setFlap(open) {
  model.classList.toggle('flap-open', open);
  flap.inert = !open;
  coverButton.setAttribute('aria-expanded', String(open));
  coverButton.setAttribute('aria-label', open ? 'Fechar orelha do livro' : 'Abrir orelha e ler a sinopse');
}

coverButton.addEventListener('click', async () => {
  const open = coverButton.getAttribute('aria-expanded') === 'false';
  setFlap(open);
  const book = activeBook;
  const path = book.id.match(/^openlibrary:(\/works\/OL\d+W)$/)?.[1];
  if (!open || !path || book.description || book.loadingDescription) return;
  const synopsis = flap.querySelector('.synopsis');
  book.loadingDescription = true;
  synopsis.textContent = 'Buscando sinopse…';
  try {
    const response = await fetch('https://openlibrary.org' + path + '.json', { signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const data = await response.json();
      book.description = typeof data.description === 'string' ? data.description : data.description?.value;
    }
  } catch {
    // The flap remains usable while the external catalog is unavailable.
  } finally {
    book.loadingDescription = false;
    if (activeBook === book) synopsis.textContent = book.description || 'Sinopse indisponível para esta edição.';
  }
});
detail.querySelector('.detail-cover').addEventListener('error', event => {
  event.currentTarget.hidden = true;
  coverTitle.hidden = false;
});

async function pullBook(button, book) {
  if (!button.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rect = button.getBoundingClientRect();
  const model = document.createElement('div');
  model.className = 'book-flight';
  model.setAttribute('aria-hidden', 'true');
  const front = document.createElement('img');
  front.alt = '';
  setCover(front, book.cover);
  front.addEventListener('error', () => { front.hidden = true; });
  const binding = getComputedStyle(button).getPropertyValue('--binding');
  const width = Math.min(150, Math.max(70, rect.height * .7));
  Object.assign(model.style, {
    left: rect.left + 'px', top: rect.top + 'px', width: width + 'px',
    height: rect.height + 'px', backgroundColor: binding.trim() || '#63466d'
  });
  model.append(front);
  document.body.append(model);
  button.classList.add('pulling');
  const animation = model.animate([
    { transform: 'perspective(700px) translate3d(0,0,0) rotateY(76deg)', opacity: 1 },
    { transform: 'perspective(700px) translate3d(12px,-22px,70px) rotateY(66deg)', opacity: 1, offset: .32 },
    { transform: 'perspective(800px) translate3d(' + (innerWidth / 2 - rect.left - width / 2) + 'px,' +
      (innerHeight / 2 - rect.top - rect.height / 2 - 35) + 'px,110px) rotateY(0) scale(1.35)', opacity: 1 }
  ], { duration: 480, easing: 'cubic-bezier(.2,.65,.22,1)', fill: 'forwards' });
  try { await animation.finished; } catch { /* A cancelled animation still opens the book. */ }
  finally {
    model.remove();
    button.classList.remove('pulling');
  }
}

async function openBook(book, fromSpine) {
  if (opening || detail.open) return;
  opening = true;
  if (fromSpine) await pullBook(fromSpine, book);
  opening = false;
  activeBook = book;
  detail.querySelector('h2').textContent = book.title;
  flap.querySelector('h3').textContent = book.title;
  flap.querySelector('.author').textContent = book.author;
  flap.querySelector('.synopsis').textContent = book.description || 'Sinopse indisponível para esta edição.';
  setCover(detail.querySelector('.detail-cover'), book.cover);
  coverTitle.textContent = book.title;
  coverTitle.hidden = Boolean(book.cover);
  const binding = fromSpine ? getComputedStyle(fromSpine).getPropertyValue('--binding').trim() : '';
  model.style.setProperty('--jacket-color', binding || '#365b84');
  setFlap(false);
  const link = detail.querySelector('.amazon-link');
  link.href = book.url;
  link.textContent = book.linkLabel ?? 'Buscar na Amazon';
  ratings = stored('reviews', ratings);
  const current = ratings[book.id] ?? {};
  for (const star of review.querySelectorAll('input[name="rating"]')) star.checked = Number(star.value) === current.stars;
  review.querySelector('textarea').value = current.opinion ?? '';
  review.querySelector('.review-status').textContent = '';
  updateFavoriteButton(favoriteButton, book);
  detail.showModal();
}

function saveReview() {
  const stars = Number(new FormData(review).get('rating'));
  const opinion = review.querySelector('textarea').value;
  ratings = stored('reviews', ratings);
  if (stars || opinion.trim()) ratings[activeBook.id] = { stars, opinion };
  else delete ratings[activeBook.id];
  const message = save('reviews', ratings)
    ? 'Avaliação salva neste navegador.' : 'O navegador não conseguiu salvar sua avaliação.';
  const status = review.querySelector('.review-status');
  if (status.textContent !== message) status.textContent = message;
}

review.addEventListener('submit', event => {
  event.preventDefault();
  saveReview();
});
review.addEventListener('change', event => {
  if (event.target.name === 'rating') saveReview();
});
review.querySelector('textarea').addEventListener('input', saveReview);

const favoriteButton = document.querySelector('#favorite-book');

favoriteButton.addEventListener('click', () => {
  const wasFavorite = isFavorite(activeBook);
  const message = toggleFavorite(activeBook);
  updateFavoriteButton(favoriteButton, activeBook);
  review.querySelector('.review-status').textContent = message;
  if (favoritesPage && wasFavorite && !isFavorite(activeBook)) {
    detail.close();
    orderStatus.textContent = message;
    document.querySelector('.add-books')?.focus();
  }
});

function normalize(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function amazon(title, author) {
  return 'https://www.amazon.com.br/s?k=' + encodeURIComponent(title + ' ' + author);
}

function externalBook(id, title, author, description, cover) {
  return { id, title, author, description, cover, url: amazon(title, author) };
}

async function externalSearch(query, signal) {
  const terms = encodeURIComponent(query);
  const sources = [
    fetch('https://openlibrary.org/search.json?q=' + terms + '&limit=20&fields=key,title,author_name,cover_i', { signal })
      .then(async response => {
        if (!response.ok) throw new Error('Open Library indisponível');
        const data = await response.json();
        return data.docs.map(item => externalBook(
          'openlibrary:' + item.key, item.title, (item.author_name ?? []).join(', '), '',
          item.cover_i ? 'https://covers.openlibrary.org/b/id/' + item.cover_i + '-M.jpg' : ''
        ));
      }),
    fetch('https://itunes.apple.com/search?term=' + terms + '&entity=ebook&country=BR&limit=18', { signal })
      .then(async response => {
        if (!response.ok) throw new Error('Apple Books indisponível');
        const data = await response.json();
        return data.results.filter(item => item.trackId && item.trackName).map(item => externalBook(
          'apple:' + item.trackId, item.trackName, item.artistName ?? '',
          item.description?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), item.artworkUrl100
        ));
      })
  ];
  const results = await Promise.allSettled(sources);
  if (results.every(result => result.status === 'rejected')) throw new Error('Catálogos indisponíveis');
  return results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
}

const searchResults = search.querySelector('.search-results');
const searchStatus = search.querySelector('.search-status');
let searchRequest;

function isFavorite(book) {
  return favoriteBooks.some(item => item.id === book.id);
}

function updateFavoriteButton(button, book) {
  const selected = isFavorite(book);
  button.setAttribute('aria-pressed', String(selected));
  const icon = button.querySelector('[aria-hidden]');
  if (icon) icon.textContent = selected ? '♥' : '♡';
  const label = button.querySelector('.favorite-label') ?? button;
  label.textContent = selected ? 'Favoritado' : 'Favoritar';
  button.setAttribute('aria-label', (selected ? 'Remover dos favoritos: ' : 'Favoritar: ') + book.title);
}

function toggleFavorite(book) {
  favoriteBooks = stored('favorites', favoriteBooks);
  const wasFavorite = isFavorite(book);
  const updated = wasFavorite
    ? favoriteBooks.filter(item => item.id !== book.id)
    : [...favoriteBooks, book];
  if (!save('favorites', updated)) return 'O navegador não conseguiu atualizar os favoritos.';
  favoriteBooks = updated;
  if (favoritesPage) drawOrder();
  return wasFavorite ? 'Livro removido dos favoritos.' : 'Livro salvo nos favoritos.';
}

function renderResults(books) {
  searchResults.replaceChildren();
  for (const book of books) {
    const item = document.createElement('li');
    const summary = document.createElement('div');
    const title = document.createElement('button');
    title.type = 'button';
    title.className = 'result-title';
    title.textContent = book.title;
    const author = document.createElement('span');
    author.textContent = book.author;
    summary.append(title, author);
    const favorite = document.createElement('button');
    favorite.type = 'button';
    favorite.className = 'result-favorite';
    updateFavoriteButton(favorite, book);
    title.addEventListener('click', () => {
      search.close();
      openBook(book);
    });
    favorite.addEventListener('click', () => {
      searchStatus.textContent = toggleFavorite(book);
      updateFavoriteButton(favorite, book);
    });
    item.append(summary, favorite);
    searchResults.append(item);
  }
}

for (const button of document.querySelectorAll('.search-toggle')) {
  button.addEventListener('click', () => {
    loadCatalog();
    search.showModal();
  });
}
search.addEventListener('close', () => searchRequest?.abort());
search.querySelector('.search-form').addEventListener('submit', async event => {
  event.preventDefault();
  const query = document.querySelector('#book-query').value.trim();
  if (!query) return;
  searchRequest?.abort();
  const request = new AbortController();
  searchRequest = request;
  const timeout = setTimeout(() => request.abort('timeout'), 9000);
  searchStatus.textContent = 'Consultando catálogos de livros…';
  await loadCatalog();
  if (request.signal.aborted || searchRequest !== request) { clearTimeout(timeout); return; }
  const terms = normalize(query).split(' ').filter(Boolean);
  const local = [...new Map([...catalog, ...favoriteBooks.map(book => [book.id, book])]).values()].filter(book => {
    const text = normalize(book.title + ' ' + book.author);
    return terms.length && terms.every(term => text.includes(term));
  });
  renderResults(local);
  try {
    const remote = await externalSearch(query, request.signal);
    if (!search.open || searchRequest !== request || (request.signal.aborted && request.signal.reason !== 'timeout')) return;
    const unique = new Map();
    for (const book of [...local, ...remote]) {
      const key = normalize(book.title) + '|' + normalize(book.author);
      if (!unique.has(key)) unique.set(key, book);
    }
    renderResults(unique.values());
    searchStatus.textContent = unique.size ? unique.size + ' resultado(s).' : 'Nenhum resultado. Tente outro título ou autor.';
  } catch {
    if (searchRequest === request && search.open && (!request.signal.aborted || request.signal.reason === 'timeout')) {
      searchStatus.textContent = 'A busca externa está indisponível. Tente novamente.';
    }
  } finally { clearTimeout(timeout); }
});

drawOrder();

if (new URLSearchParams(location.search).has('pesquisar')) search.showModal();
