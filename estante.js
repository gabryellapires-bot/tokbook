const personalPage = document.body.classList.contains('personal-page');
const bookcase = document.querySelector('.bookcase');
const detail = document.querySelector('#livro');
const search = document.querySelector('#pesquisa');
const review = detail.querySelector('.review-form');
const rearrange = document.querySelector('#rearrange');
const orderStatus = document.querySelector('.order-status');
const resetOrder = document.querySelector('#reset-order');
const staticBooks = [...bookcase.querySelectorAll('[data-book]')];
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
  if (!personalPage || catalog.size) return;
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

let personalBooks = stored('personal', []);
let ratings = stored('reviews', {});
const savedOrder = stored('order', []).filter(id => catalog.has(id));
let order = [...new Set([...savedOrder, ...originalOrder])];
let activeBook;
let selected;
let editing = false;
let opening = false;

function newSpine(book) {
  const item = document.createElement('li');
  item.className = 'book';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'book-spine';
  button.dataset.book = book.id;
  button.setAttribute('aria-haspopup', 'dialog');
  const title = document.createElement('span');
  title.textContent = book.title;
  button.append(title);
  item.append(button);
  return item;
}

function drawOrder() {
  if (personalPage) {
    const container = document.querySelector('.personal-books');
    container.replaceChildren();
    for (let start = 0; start < personalBooks.length; start += 11) {
      const row = document.createElement('ul');
      row.className = 'books';
      for (const book of personalBooks.slice(start, start + 11)) row.append(newSpine(book));
      container.append(row);
    }
    document.querySelector('.empty-shelf').hidden = personalBooks.length > 0;
    rearrange.disabled = personalBooks.length < 2;
  } else {
    const rows = [...bookcase.querySelectorAll('.books')];
    rows.forEach((row, index) => {
      row.append(...order.slice(index * 11, (index + 1) * 11).map(id => buttons.get(id).closest('li')));
    });
    resetOrder.hidden = order.every((id, index) => id === originalOrder[index]);
  }
  for (const button of bookcase.querySelectorAll('[data-book]')) {
    button.draggable = editing;
    button.classList.toggle('selected', button.dataset.book === selected);
    if (editing) button.setAttribute('aria-pressed', String(button.dataset.book === selected));
    else button.removeAttribute('aria-pressed');
  }
}

function setEditing(next) {
  editing = next;
  selected = undefined;
  rearrange.setAttribute('aria-pressed', String(next));
  rearrange.textContent = next ? 'Concluir' : 'Reorganizar';
  bookcase.classList.toggle('editing', next);
  orderStatus.textContent = next ? 'Arraste um livro ou selecione duas lombadas para trocar de lugar.' : '';
  drawOrder();
}

function swap(first, second) {
  const list = personalPage ? personalBooks : order;
  const key = item => personalPage ? item.id : item;
  const a = list.findIndex(item => key(item) === first);
  const b = list.findIndex(item => key(item) === second);
  if (a < 0 || b < 0 || a === b) return;
  [list[a], list[b]] = [list[b], list[a]];
  const saved = save(personalPage ? 'personal' : 'order', list);
  selected = undefined;
  drawOrder();
  orderStatus.textContent = saved ? 'Livros trocados nesta estante.' : 'Ordem alterada nesta sessão. O navegador não conseguiu salvar.';
  [...bookcase.querySelectorAll('[data-book]')].find(button => button.dataset.book === first)?.focus();
}

rearrange.addEventListener('click', () => setEditing(!editing));
resetOrder?.addEventListener('click', () => {
  order = [...originalOrder];
  const saved = save('order', order);
  setEditing(false);
  orderStatus.textContent = saved ? 'Ordem original restaurada.' : 'Ordem restaurada nesta sessão.';
  rearrange.focus();
});

bookcase.addEventListener('click', event => {
  const button = event.target.closest('[data-book]');
  if (!button) return;
  const id = button.dataset.book;
  if (!editing) {
    const book = catalog.get(id) ?? personalBooks.find(item => item.id === id);
    if (book) openBook(book, button);
  } else if (selected && selected !== id) {
    swap(selected, id);
  } else {
    selected = selected === id ? undefined : id;
    drawOrder();
    [...bookcase.querySelectorAll('[data-book]')].find(item => item.dataset.book === id)?.focus();
    orderStatus.textContent = selected ? 'Selecione a lombada com que deseja trocar.' : 'Selecione uma lombada para mover.';
  }
});

bookcase.addEventListener('dragstart', event => {
  const button = event.target.closest('[data-book]');
  if (!editing || !button) return;
  event.dataTransfer.setData('text/plain', button.dataset.book);
  event.dataTransfer.effectAllowed = 'move';
});
bookcase.addEventListener('dragover', event => {
  if (editing && event.target.closest('[data-book]')) event.preventDefault();
});
bookcase.addEventListener('drop', event => {
  const button = event.target.closest('[data-book]');
  if (!editing || !button) return;
  event.preventDefault();
  swap(event.dataTransfer.getData('text/plain'), button.dataset.book);
});

function setCover(image, url) {
  image.hidden = !url;
  if (url) image.src = url;
  else image.removeAttribute('src');
}

detail.querySelector('.detail-cover').addEventListener('error', event => {
  event.currentTarget.hidden = true;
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
    { transform: 'perspective(650px) translate3d(0,0,0) rotateY(77deg)', opacity: 1 },
    { transform: 'perspective(650px) translate3d(4px,-19px,55px) rotateY(48deg)', opacity: 1, offset: .42 },
    { transform: 'perspective(650px) translate3d(' + (innerWidth / 2 - rect.left - width / 2) + 'px,' +
      (innerHeight / 2 - rect.top - rect.height / 2) + 'px,115px) rotateY(0)', opacity: .2 }
  ], { duration: 430, easing: 'cubic-bezier(.2,.65,.22,1)' });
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
  detail.querySelector('.author').textContent = book.author;
  detail.querySelector('.synopsis').textContent = book.description ?? '';
  setCover(detail.querySelector('.detail-cover'), book.cover);
  const link = detail.querySelector('.buy');
  link.href = book.url;
  link.textContent = book.linkLabel ?? 'Buscar na Amazon';
  const current = ratings[book.id] ?? {};
  for (const star of review.querySelectorAll('input[name="rating"]')) star.checked = Number(star.value) === current.stars;
  review.querySelector('textarea').value = current.opinion ?? '';
  review.querySelector('.review-status').textContent = '';
  document.querySelector('#remove-book').hidden = !personalPage || !personalBooks.some(item => item.id === book.id);
  detail.showModal();
}

review.addEventListener('submit', event => {
  event.preventDefault();
  const stars = Number(new FormData(review).get('rating'));
  const opinion = review.querySelector('textarea').value.trim();
  if (stars || opinion) ratings[activeBook.id] = { stars, opinion };
  else delete ratings[activeBook.id];
  review.querySelector('.review-status').textContent = save('reviews', ratings)
    ? 'Avaliação salva neste navegador.' : 'O navegador não conseguiu salvar sua avaliação.';
});

document.querySelector('#remove-book').addEventListener('click', () => {
  personalBooks = personalBooks.filter(book => book.id !== activeBook.id);
  const saved = save('personal', personalBooks);
  detail.close();
  setEditing(false);
  orderStatus.textContent = saved ? 'Livro removido da sua estante.' : 'Livro removido nesta sessão.';
  document.querySelector('.add-books')?.focus();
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
          'apple:' + item.trackId, item.trackName, item.artistName ?? '', '', item.artworkUrl100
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

function addToPersonal(book, button) {
  if (!personalBooks.some(item => item.id === book.id)) personalBooks = [...personalBooks, book];
  const saved = save('personal', personalBooks);
  if (personalPage) drawOrder();
  if (saved || personalPage) {
    button.textContent = 'Adicionado';
    button.disabled = true;
  }
  searchStatus.textContent = saved ? 'Livro adicionado à sua estante.'
    : personalPage ? 'Livro adicionado nesta sessão.' : 'O navegador não conseguiu salvar o livro.';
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
    const add = document.createElement('button');
    add.type = 'button';
    add.disabled = personalBooks.some(item => item.id === book.id);
    add.textContent = add.disabled ? 'Adicionado' : 'Adicionar';
    add.setAttribute('aria-label', 'Adicionar ' + book.title + ' à minha estante');
    title.addEventListener('click', () => {
      search.close();
      openBook(book);
    });
    add.addEventListener('click', () => addToPersonal(book, add));
    item.append(summary, add);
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
  const local = [...new Map([...catalog, ...personalBooks.map(book => [book.id, book])]).values()].filter(book => {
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
