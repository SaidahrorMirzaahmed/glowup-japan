const photo = document.getElementById('photo')
const thumbs = document.querySelectorAll('.thumbs button')
for (const b of thumbs)
  b.addEventListener('click', () => {
    photo.src = b.dataset.src
    for (const x of thumbs) x.setAttribute('aria-pressed', String(x === b))
  })
