const dialog = document.querySelector('#livro');
const detailCover = dialog.querySelector('.detail-cover');
const detailText = dialog.querySelector('.detail-text');

for (const cover of document.querySelectorAll('[data-book]')) {
  cover.addEventListener('click', () => {
    const template = document.getElementById(cover.dataset.book);
    detailText.replaceChildren(template.content.cloneNode(true));

    const title = detailText.querySelector('h3');
    const heading = document.createElement('h2');
    heading.id = 'livro-titulo';
    heading.textContent = title.textContent;
    title.replaceWith(heading);

    detailCover.src = cover.querySelector('img').src;
    dialog.showModal();
  });
}
