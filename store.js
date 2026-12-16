/* ==========================================================================
   FAITH storefront
   1. Helpers            5. Product viewer        9. Size finder
   2. Data & filters     6. Bag, promo, orders   10. Reviews, verse, small bits
   3. Product cards      7. Drawers & focus      11. Motion (scroll, cursor, intro)
   4. Hero 3D            8. Navigation           12. Boot
   ========================================================================== */
window.__faithReady = true;

/* 1. HELPERS -------------------------------------------------------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => '$' + Number(n).toFixed(2);
const cap = s => (s || '').charAt(0).toUpperCase() + (s || '').slice(1);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const SWATCH = { black: '#151515', white: '#f4f3ee', pink: '#f1a9c4', cream: '#e6d9bd', sand: '#d8c4a2', beige: '#d8c4a2', grey: '#8d8d8d', gray: '#8d8d8d', navy: '#1f2a44', green: '#3c5a43', red: '#a02828', blue: '#3d5fa0' };

async function api(path, body) {
  if (body) throw new Error('Ordering happens on WhatsApp.');
  if (path === '/api/store') path = 'store-data.json';
  let r;
  try { r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); }
  catch { throw new Error('No connection. Please try again.'); }
  const j = await r.json().catch(() => ({ error: 'Something went wrong. Please try again.' }));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.field = j.field; throw e; }
  return j;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

/* 2. DATA & FILTERS ------------------------------------------------------- */
let products = [], byId = {}, whatsapp = '';
let fType = 'all', fColor = 'all', prefSize = '', fSearch = '', fSort = 'featured';
const kindOf = p => (p.type === 'hoodie' ? 'Hoodie' : 'T-shirt');
const stockLeft = p => SIZES.reduce((s, z) => s + (p.stock[z] || 0), 0);
const maxFor = (p, size) => Math.min(10, p.stock[size] || 0);
const colorName = p => (p.color && p.color !== 'mixed' ? cap(p.color) : '');
const sub = p => [kindOf(p), colorName(p)].filter(Boolean).join(' · ');
const front = p => (p.cut ? p.cut.front : p.image);
const back = p => (p.cut ? p.cut.back : '');

async function loadStore() {
  try {
    const d = await api('/api/store');
    products = d.products; whatsapp = d.whatsapp || ''; byId = Object.fromEntries(products.map(p => [p.id, p]));
    if (fType !== 'all' && !products.some(p => p.type === fType)) fType = 'all';
    if (fColor !== 'all' && !products.some(p => p.color === fColor)) fColor = 'all';
    renderToolbar(); renderGrid(); setupFeatured(); openFromLink();
  } catch (e) {
    $('#grid').innerHTML = '<p class="empty">We could not load the collection. <button class="inline-link" type="button" id="retry">Try again</button></p>';
    $('#retry')?.addEventListener('click', loadStore);
  }
}

function renderToolbar() {
  const types = [...new Set(products.map(p => p.type))];
  const tabs = [['all', 'All', products.length], ...types.map(t => [t, t === 'hoodie' ? 'Hoodies' : 'T-shirts', products.filter(p => p.type === t).length])];
  const box = $('#typeTabs'); box.innerHTML = '';
  if (tabs.length > 2) tabs.forEach(([v, label, n]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tab'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', v === fType);
    b.innerHTML = `${esc(label)}<sup>${n}</sup>`;
    b.onclick = () => { fType = v; renderToolbar(); renderGrid(); };
    box.append(b);
  });
  box.hidden = tabs.length <= 2;

  const colors = [...new Set(products.filter(p => (fType === 'all' || p.type === fType) && p.color && p.color !== 'mixed').map(p => p.color))];
  const sw = $('#colorChips'); sw.innerHTML = '';
  if (colors.length > 1) {
    const all = document.createElement('button');
    all.type = 'button'; all.className = 'all'; all.textContent = 'All colours'; all.setAttribute('aria-pressed', fColor === 'all');
    all.onclick = () => { fColor = 'all'; renderToolbar(); renderGrid(); }; sw.append(all);
    colors.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button'; b.title = cap(c); b.setAttribute('aria-label', cap(c)); b.setAttribute('aria-pressed', fColor === c);
      b.style.setProperty('--sw', SWATCH[c] || (CSS.supports('color', c) ? c : '#888'));
      b.onclick = () => { fColor = fColor === c ? 'all' : c; renderToolbar(); renderGrid(); }; sw.append(b);
    });
  } else if (fColor !== 'all') fColor = 'all';
  sw.hidden = colors.length < 2;
}

/* 3. PRODUCT CARDS -------------------------------------------------------- */
function cardHTML(p, i) {
  const n = stockLeft(p), sold = p.soldOut;
  const badges = (p.best && !sold ? '<span class="badge best-badge">★ Best seller</span>' : '') + (!sold && n <= 5 ? `<span class="badge low">Only ${n} left</span>` : '');
  const faces = p.cut
    ? `<img class="face face-front" src="${esc(front(p))}" alt="${esc(p.name)} ${kindOf(p).toLowerCase()}, front" loading="lazy" decoding="async" draggable="false"><img class="face face-back" src="${esc(back(p))}" alt="${esc(p.name)} ${kindOf(p).toLowerCase()}, back" loading="lazy" decoding="async" draggable="false">`
    : `<img class="face face-front" src="${esc(p.image)}" alt="${esc(p.name)} ${kindOf(p).toLowerCase()}, front and back" loading="lazy" decoding="async" draggable="false">`;
  return `<article class="card${sold ? ' sold' : ''}${badges ? ' has-badge' : ''}${p.best && !sold ? ' is-best' : ''}" data-id="${esc(p.id)}" style="--i:${i % 4}">
    <div class="card-stage${p.cut ? '' : ' raw'}">
      <div class="card-tilt"><div class="card-flip">${faces}</div></div>
      <div class="card-shine"></div>
      ${badges ? `<div class="badges">${badges}</div>` : ''}
      ${sold ? '<span class="sold-tag">Out of stock</span>' : ''}
    </div>
    <div class="card-meta"><div><h3>${esc(p.name)}</h3><p>${esc(sub(p))}</p></div><strong>${fmt(p.price)}</strong></div>
    <button class="card-open" type="button" data-open="${esc(p.id)}" aria-label="View ${esc(p.name)} ${kindOf(p).toLowerCase()}">View</button>
    ${p.cut ? '<button class="card-flipbtn" type="button" data-flip aria-label="Turn over to see the other side">↻</button>' : ''}
  </article>`;
}

function renderGrid() {
  const q = fSearch.trim().toLowerCase();
  const list = products.filter(p => (fType === 'all' || p.type === fType) && (fColor === 'all' || p.color === fColor)
    && (!q || [p.name, p.verse, p.desc, kindOf(p), p.color].join(' ').toLowerCase().includes(q)));
  if (fSort === 'low') list.sort((a, b) => a.price - b.price);
  else if (fSort === 'high') list.sort((a, b) => b.price - a.price);
  else if (fSort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
  const grid = $('#grid');
  grid.innerHTML = list.length ? list.map(cardHTML).join('') : '<p class="empty">Nothing matches that. <button class="inline-link" type="button" id="clearFilters">Show everything</button></p>';
  $('#clearFilters')?.addEventListener('click', () => { fType = 'all'; fColor = 'all'; fSearch = ''; fSort = 'featured'; $('#searchBox').value = ''; $('#sortBox').value = 'featured'; renderToolbar(); renderGrid(); });
  $('#countLabel').textContent = `${list.length} ${list.length === 1 ? 'piece' : 'pieces'}`;
  const best = products.filter(p => p.best && !p.soldOut).slice(0, 4);
  $('#best').hidden = !best.length;
  $('#bestGrid').innerHTML = best.map(cardHTML).join('');
  $$('.card', $('#collection')).forEach(c => cardObserver.observe(c));
}

const mkObserver = margin => {
  if (!('IntersectionObserver' in window)) return { observe: e => e.classList.add('in') };
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: margin, threshold: .06 });
  return io;
};
const cardObserver = mkObserver('0px 0px -4% 0px');
const revealObserver = mkObserver('0px 0px -6% 0px');

/* card interactions: open, turn over, 3D tilt that follows the pointer */
const collection = $('#collection');
collection.addEventListener('click', e => {
  const flip = e.target.closest('[data-flip]');
  if (flip) { flip.closest('.card').classList.toggle('flipped'); e.stopPropagation(); return; }
  const open = e.target.closest('[data-open]');
  if (open) openProduct(open.dataset.open);
});
let tiltRaf = 0;
collection.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const card = e.target.closest('.card'); if (!card) return;
  const r = $('.card-stage', card).getBoundingClientRect();
  const x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
  cancelAnimationFrame(tiltRaf);
  tiltRaf = requestAnimationFrame(() => {
    card.classList.add('tilting');
    card.style.setProperty('--ry', ((x - .5) * 14).toFixed(2) + 'deg');
    card.style.setProperty('--rx', ((.5 - y) * 10).toFixed(2) + 'deg');
    card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  });
});
collection.addEventListener('pointerout', e => {
  const card = e.target.closest('.card');
  if (!card || card.contains(e.relatedTarget)) return;
  card.classList.remove('tilting'); card.style.removeProperty('--rx'); card.style.removeProperty('--ry');
});

/* 4. HERO 3D -------------------------------------------------------------- */
let scene = null, lastShown = '', featured = [], featIdx = 0, featTimer = 0, heroVisible = true, sceneStarted = false;
const PREFERRED = ['hoodie-john316', 'hoodie-mountains', 'tee-savior', 'hoodie-faithoverfear', 'tee-jesusisking', 'hoodie-godfirst'];

function setupFeatured() {
  const withCut = products.filter(p => p.cut && !p.soldOut);
  const pick = PREFERRED.map(id => withCut.find(p => p.id === id)).filter(Boolean);
  featured = (pick.length >= 3 ? pick : withCut).slice(0, 6);
  $('#featTotal').textContent = String(featured.length).padStart(2, '0');
  $('#feature').hidden = !featured.length;
  if (!featured.length) return;
  const keep = featured.findIndex(p => p.id === lastShown);
  featIdx = keep >= 0 ? keep : 0; showFeatured(); clearInterval(featTimer);
  featTimer = setInterval(() => { if (heroVisible && !document.hidden && !document.body.classList.contains('lock') && featured.length > 1) stepFeatured(1, true); }, 11000);
}
function showFeatured() {
  const p = featured[featIdx]; if (!p) return;
  $('#featureKind').textContent = sub(p) || 'Featured';
  $('#featureName').textContent = p.name;
  $('#featIdx').textContent = String(featIdx + 1).padStart(2, '0');
  const fb = $('#stageFallback'); fb.src = front(p); fb.alt = `${p.name} ${kindOf(p).toLowerCase()}`;
  if (scene && lastShown !== p.id) { scene.setProduct(front(p), back(p)); lastShown = p.id; }
}
function stepFeatured(d, auto) {
  if (!featured.length) return;
  featIdx = (featIdx + d + featured.length) % featured.length; showFeatured();
  if (!auto) { clearInterval(featTimer); featTimer = setInterval(() => stepFeatured(1, true), 11000); }
}
$('#featPrev').onclick = () => stepFeatured(-1);
$('#featNext').onclick = () => stepFeatured(1);
$('#featOpen').onclick = () => featured[featIdx] && openProduct(featured[featIdx].id);
$('#heroStage').addEventListener('pointerdown', () => $('#stageHint').classList.add('gone'), { once: true });
if (!finePointer) $('#stageHint').lastChild.textContent = 'Swipe to turn';
if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; }).observe($('#hero'));

function startScene() {
  if (sceneStarted) return; sceneStarted = true;
  import('./scene.js?v=7').then(m => {
    scene = m.createScene($('#scene'), $('#heroStage'), {});
    if (!scene) throw new Error('no webgl');
    $('#stageFallback').hidden = true;
    lastShown = ''; if (featured.length) showFeatured();
  }).catch(() => { $('#scene').hidden = true; $('#stageFallback').hidden = false; $('#stageHint').hidden = true; });
}

/* search, sort */
let searchTimer;
$('#searchBox').addEventListener('input', e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { fSearch = e.target.value; renderGrid(); }, 160); });
$('#sortBox').addEventListener('change', e => { fSort = e.target.value; renderGrid(); });

/* links to a single piece: /?item=<id> */
const itemUrl = id => location.origin + location.pathname + '?item=' + encodeURIComponent(id);
function openFromLink() {
  let id = '';
  try { id = new URLSearchParams(location.search).get('item') || ''; } catch {}
  if (id && byId[id] && !dlg.open) openProduct(id);
}

/* 5. PRODUCT VIEWER ------------------------------------------------------- */
const dlg = $('#productDialog');
function openProduct(id) {
  const p = byId[id]; if (!p) return;
  const hasBack = !!p.cut, sold = p.soldOut;
  let size = (prefSize && maxFor(p, prefSize)) ? prefSize : (prefSize === '3XL' && maxFor(p, 'XXL')) ? 'XXL' : (maxFor(p, 'L') ? 'L' : SIZES.find(z => maxFor(p, z)) || '');
  let qty = 1, angle = 0, selectedColor = p.defaultColor || p.color, allowDrag = hasBack;
  const colorOptions = p.variants && p.variants.length ? `<div><div class="opt-label"><span>Colour <b id="colorName" style="font-weight:500;color:var(--paper)">${esc(cap(selectedColor))}</b></span></div>
    <div class="color-options" role="group" aria-label="Colour">${p.variants.map(v => `<button type="button" data-color="${esc(v.color)}" aria-label="${esc(cap(v.color))}" title="${esc(cap(v.color))}" aria-pressed="${v.color === selectedColor}" style="--sw:${SWATCH[v.color] || '#888'}"></button>`).join('')}</div></div>` : '';
  const faces = hasBack
    ? `<img class="pd-face front" src="${esc(front(p))}" alt="${esc(p.name)}, front" draggable="false"><img class="pd-face back" src="${esc(back(p))}" alt="${esc(p.name)}, back" draggable="false">`
    : `<img class="pd-face front" src="${esc(p.image)}" alt="${esc(p.name)}, front and back" draggable="false">`;
  dlg.innerHTML = `
    <button class="dlg-close" type="button" aria-label="Close">×</button>
    <div class="pd">
      <div class="pd-view${hasBack ? '' : ' raw'}" id="pdView">
        ${hasBack ? '<span class="pd-tip">Drag to turn</span>' : ''}
        <div class="pd-spin" id="pdSpin">${faces}</div>
        ${hasBack ? '<div class="pd-side" role="group" aria-label="Side"><button type="button" data-side="0" aria-pressed="true">Front</button><button type="button" data-side="1" aria-pressed="false">Back</button></div>' : ''}
      </div>
      <div class="pd-info">
        <div><p class="pd-verse" id="pdVerse">${esc(p.verse || sub(p))}</p><h2>${esc(p.name)}</h2></div>
        <p class="pd-desc">${esc(p.desc || 'Small Faith mark embroidered on the front. The design is printed on the back.')}</p>
        <div class="pd-price">${fmt(p.price)} <small id="pdPriceType">${esc(kindOf(p) + (selectedColor ? ' · ' + cap(selectedColor) : ''))}</small></div>
        ${sold ? '<p class="pd-desc"><b>Out of stock.</b> Check back soon.</p>' : `
        ${colorOptions}
        <div><div class="opt-label"><span>Size <b id="sizeName" style="font-weight:500;color:var(--paper)">${size}</b></span><button type="button" id="pdGuide">Size guide</button></div>
          <div class="sizes" role="group" aria-label="Size">${SIZES.filter(z => z in p.stock).map(z => `<button type="button" data-size="${z}" aria-pressed="${z === size}" ${p.stock[z] ? '' : 'disabled'}>${z}</button>`).join('')}</div></div>
        <p class="pd-low" id="pdLow" aria-live="polite"></p>
        <label class="field"><span class="label">Your name</span><input id="pdCustomerName" type="text" required maxlength="80" autocomplete="name" placeholder="Full name"></label>
        <div class="pd-buy">
          <div class="qty"><button type="button" id="qMinus" aria-label="Fewer">−</button><output id="qVal" aria-live="polite">1</output><button type="button" id="qPlus" aria-label="More">+</button></div>
          <button class="btn btn-light" type="button" id="pdBuy"><span>Buy on WhatsApp</span><i>→</i></button>
        </div>`}
        <button type="button" class="pd-share" id="pdShare">Share this piece</button>
        <ul class="pd-points"><li>100% cotton</li><li>Embroidered front</li><li>DTF printed back</li><li>Premium packaging</li></ul>
      </div>
    </div>`;
  const view = $('#pdView'), spin = $('#pdSpin');
  const setAngle = a => { angle = a; spin.style.setProperty('--a', a + 'deg'); const s = Math.abs(Math.round(a / 180)) % 2; $$('.pd-side button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.side === s)); };
    const setMedia = () => {
      $$('img', spin).forEach(im => {
        const set = () => { if (im.naturalWidth) spin.style.setProperty('--ar', (im.naturalWidth / im.naturalHeight).toFixed(3)); };
        im.complete ? set() : im.addEventListener('load', set, { once: true });
      });
    };
    const syncVariant = color => {
      const v = p.variants && p.variants.find(x => x.color === color);
      if (!v) return;
      selectedColor = color; allowDrag = !!v.cut;
      view.classList.toggle('raw', !v.cut);
      spin.innerHTML = v.cut
        ? `<img class="pd-face front" src="${esc(v.cut.front)}" alt="${esc(p.name)}, ${esc(color)}, front" draggable="false"><img class="pd-face back" src="${esc(v.cut.back)}" alt="${esc(p.name)}, ${esc(color)}, back" draggable="false">`
        : `<img class="pd-face front" src="${esc(v.image)}" alt="${esc(p.name)}, ${esc(color)}, front and back" draggable="false">`;
      $('.pd-side', view).hidden = !v.cut;
      $('.pd-tip', view).hidden = !v.cut;
      $('#colorName').textContent = cap(color);
      $('#pdPriceType').textContent = kindOf(p) + ' · ' + cap(color);
      if (!p.verse) $('#pdVerse').textContent = kindOf(p) + ' · ' + cap(color);
      $$('.color-options [data-color]', dlg).forEach(b => b.setAttribute('aria-pressed', b.dataset.color === color));
      setAngle(0); setMedia();
    };
    setMedia();
    if (p.variants && p.variants.length) {
      $$('.color-options [data-color]', dlg).forEach(b => b.onclick = () => syncVariant(b.dataset.color));
      syncVariant(selectedColor);
    }

  if (hasBack) {
    $$('.pd-side button').forEach(b => b.onclick = () => setAngle(Math.round(angle / 360) * 360 + (+b.dataset.side ? 180 : 0)));
    let dragging = false, lx = 0;
    view.addEventListener('pointerdown', e => { if (!allowDrag || e.target.closest('button')) return; dragging = true; lx = e.clientX; view.classList.add('drag'); view.setPointerCapture?.(e.pointerId); });
    view.addEventListener('pointermove', e => { if (!dragging) return; setAngle(angle + (e.clientX - lx) * .55); lx = e.clientX; });
    const end = () => { if (!dragging) return; dragging = false; view.classList.remove('drag'); setAngle(Math.round(angle / 180) * 180); $('.pd-tip', view)?.remove(); };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  }
  if (!sold) {
    const low = $('#pdLow'), qv = $('#qVal');
    const sync = () => {
      const m = maxFor(p, size); qty = clamp(qty, 1, Math.max(1, m)); qv.textContent = qty; $('#sizeName').textContent = size;
      const left = p.stock[size] || 0; low.textContent = left && left <= 5 ? `Only ${left} left in ${size}` : '';
    };
    $$('.sizes [data-size]', dlg).forEach(b => b.onclick = () => { size = b.dataset.size; prefSize = size; $$('.sizes [data-size]', dlg).forEach(x => x.setAttribute('aria-pressed', x === b)); sync(); });
    $('#qMinus').onclick = () => { qty = Math.max(1, qty - 1); sync(); };
    $('#qPlus').onclick = () => { if (qty >= maxFor(p, size)) toast('That is all we have in this size'); qty = Math.min(maxFor(p, size), qty + 1); sync(); };
    $('#pdBuy').onclick = () => {
      const customerName = $('#pdCustomerName').value.trim();
      if (!size || !whatsapp || !customerName) {
        toast(!whatsapp ? 'WhatsApp is not configured yet' : !size ? 'Choose a size first' : 'Enter your name');
        return;
      }
      const msg = `Hello Faith! I’d like to order:\n\n` +
        `Item: ${p.name}\nType: ${kindOf(p)}\nColour: ${cap(selectedColor) || 'Not specified'}\n` +
        `Size: ${size}\nQuantity: ${qty}\nPrice: ${fmt(p.price)}\nTotal: ${fmt(p.price * qty)}\n` +
        `Payment: Cash on delivery\nCustomer name: ${customerName}\n\nPlease confirm availability and delivery.`;
      window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    };
    $('#pdGuide').onclick = () => { dlg.close(); openDrawer($('#fitDrawer')); };
    sync();
  }
  $('.dlg-close', dlg).onclick = () => dlg.close();
  $('#pdShare').onclick = async () => {
    const url = itemUrl(p.id);
    try { if (navigator.share) { await navigator.share({ title: p.name + ' — Faith', url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); }
  };
  try { history.replaceState(null, '', '?item=' + encodeURIComponent(p.id)); } catch {}
  if (dlg.open) dlg.close();
  dlg.showModal();
  lenis?.stop();
  if (hasBack && !reduceMotion) setTimeout(() => setAngle(angle + 360), 120); // a small welcoming spin
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => { if (!$('.drawer.open')) lenis?.start(); dlg.innerHTML = ''; try { if (location.search.includes('item=')) history.replaceState(null, '', location.pathname + location.hash); } catch {} });

/* back to top */
const toTop = $('#toTop');
addEventListener('scroll', () => { const on = scrollY > innerHeight * 1.2; toTop.hidden = false; toTop.classList.toggle('show', on); toTop.tabIndex = on ? 0 : -1; }, { passive: true });
toTop.onclick = () => (typeof lenis !== 'undefined' && lenis) ? lenis.scrollTo(0) : scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });

/* 7. DRAWERS & FOCUS ------------------------------------------------------ */
let lastFocus = null;
function openDrawer(el) {
  closeDrawer(true);
  lastFocus = document.activeElement;
  el.inert = false; el.classList.add('open'); el.setAttribute('aria-hidden', 'false');
  document.body.classList.add('lock'); lenis?.stop();
  setTimeout(() => $('.icon-btn', el)?.focus({ preventScroll: true }), 80);
}
function closeDrawer(silent) {
  const el = $('.drawer.open'); if (!el) return;
  el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); el.inert = true;
  document.body.classList.remove('lock'); lenis?.start();
  if (!silent) lastFocus?.focus?.({ preventScroll: true });
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-close-drawer]')) closeDrawer();
  if (e.target.closest('[data-open-fit]')) { closeMenu(); openDrawer($('#fitDrawer')); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); closeMenu(); } });

/* 8. NAVIGATION ----------------------------------------------------------- */
const nav = $('#nav');
function closeMenu() { root.classList.remove('menu-open'); $('#menuBtn').setAttribute('aria-expanded', 'false'); }
$('#menuBtn').onclick = () => { const o = root.classList.toggle('menu-open'); $('#menuBtn').setAttribute('aria-expanded', o); };
addEventListener('resize', () => { if (innerWidth > 960) closeMenu(); });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const id = a.getAttribute('href'); const t = id.length > 1 ? $(id) : null;
  if (!t && id !== '#top') return;
  e.preventDefault(); closeMenu();
  const y = id === '#top' ? 0 : t.getBoundingClientRect().top + scrollY - 70;
  if (lenis) lenis.scrollTo(y, { duration: 1.4 }); else scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
});

/* 9. SIZE FINDER ---------------------------------------------------------- */
let unit = 'metric';
function labelUnits() {
  $('#fitHeight').closest('label').firstElementChild.textContent = `Height (${unit === 'metric' ? 'cm' : 'in'})`;
  $('#fitWeight').closest('label').firstElementChild.textContent = `Weight (${unit === 'metric' ? 'kg' : 'lb'})`;
}
$$('[data-unit]').forEach(b => b.onclick = () => {
  if (b.dataset.unit === unit) return;
  const h = $('#fitHeight'), w = $('#fitWeight');
  if (b.dataset.unit === 'imperial') { h.value = Math.round(h.value / 2.54); w.value = Math.round(w.value * 2.205); }
  else { h.value = Math.round(h.value * 2.54); w.value = Math.round(w.value / 2.205); }
  unit = b.dataset.unit; $$('[data-unit]').forEach(x => x.classList.toggle('is-on', x === b)); labelUnits();
});
function drawBody() {
  const c = +$('#chest').value, w = +$('#waist').value, s = +$('#shoulders').value;
  const sh = 34 + s * .3, ch = 28 + c * .28, wa = 21 + w * .26, cx = 100;
  $('#bodyPath').setAttribute('d', `M${cx - sh},64 Q${cx},52 ${cx + sh},64 L${cx + ch},120 Q${cx + wa},158 ${cx + wa * 1.08},172 L${cx + ch * .85},248 L${cx + 4},248 L${cx},186 L${cx - 4},248 L${cx - ch * .85},248 L${cx - wa * 1.08},172 Q${cx - wa},158 ${cx - ch},120 Z`);
}
['chest', 'waist', 'shoulders'].forEach(id => {
  const inp = $('#' + id), out = $('#' + id + 'Out');
  const upd = () => { const v = +inp.value; out.textContent = v < 35 ? (id === 'waist' ? 'Slim' : 'Narrow') : v > 65 ? (id === 'waist' ? 'Full' : 'Broad') : 'Balanced'; drawBody(); };
  inp.addEventListener('input', upd); upd();
});
labelUnits();
$('#fitForm').addEventListener('submit', e => {
  e.preventDefault();
  const cm = unit === 'imperial' ? +$('#fitHeight').value * 2.54 : +$('#fitHeight').value;
  const kg = unit === 'imperial' ? +$('#fitWeight').value / 2.205 : +$('#fitWeight').value;
  const build = $('#fitBuild').value;
  const score = (kg - 70) / 9 + (cm - 175) / 9 + (+$('#chest').value - 50) / 28 + (+$('#shoulders').value - 50) / 36 + (+$('#waist').value - 50) / 34 + ({ lean: -.6, athletic: .5, broad: 1 }[build] || 0);
  // our pieces run small: suggest one size up
  const size = SIZES[clamp(Math.round(.6 + score * .6), 0, 4) + 1];
  const note = { lean: 'Lean build', athletic: 'Athletic build', broad: 'Broad build', balanced: 'Balanced build' }[build];
  $('#fitResult').innerHTML = `<small>Suggested size</small><strong>${size}</strong><span>${note}. Includes one size up for our fit.${size === '3XL' ? ' 3XL is in hoodies only; T-shirts go up to XXL.' : ''}</span><button class="btn btn-light go" type="button" data-use="${size}"><span>Use size ${size}</span><i>→</i></button>`;
});
$('#fitResult').addEventListener('click', e => {
  const b = e.target.closest('[data-use]'); if (!b) return;
  prefSize = b.dataset.use; closeDrawer(); toast(`Size ${prefSize} saved. Choose a piece.`);
  const t = $('#collection'); if (scrollY < t.offsetTop - 200) t.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
});

/* 10. REVIEWS, VERSE, SMALL BITS ----------------------------------------- */
const star = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"${on ? ' class="on"' : ''}><path d="M12 2.6l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.6l-5.9 3.2 1.2-6.6L2.4 9.6l6.7-.9z"/></svg>`;
$('#qStars').innerHTML = [0, 1, 2, 3, 4].map(n => star(0).replace('<svg', `<svg style="--n:${n}"`)).join('');
const VERSES = [
  ['Launch out into the deep, and let down your nets for a draught.', 'Luke 5:4'],
  ['For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', 'John 3:16'],
  ['Blessed is the man that trusteth in the LORD, and whose hope the LORD is.', 'Jeremiah 17:7'],
  ['I can do all things through Christ which strengtheneth me.', 'Philippians 4:13'],
  ['The LORD is my shepherd; I shall not want.', 'Psalm 23:1'],
  ['Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.', 'Matthew 5:16'],
  ['Trust in the LORD with all thine heart; and lean not unto thine own understanding.', 'Proverbs 3:5'],
  ['Fear thou not; for I am with thee: be not dismayed; for I am thy God.', 'Isaiah 41:10'],
  ['Jesus saith unto him, I am the way, the truth, and the life: no man cometh unto the Father, but by me.', 'John 14:6']
];
const verse = VERSES[Math.floor(Date.now() / 864e5) % VERSES.length];
$('#verseText').textContent = '“' + verse[0] + '”'; $('#verseRef').textContent = verse[1] + ' (KJV)';
$('#verseShare').onclick = () => {
  const t = `${verse[0]} — ${verse[1]} | Faith @faithclothing.lb`;
  if (navigator.share) navigator.share({ text: t }).catch(() => {});
  else navigator.clipboard?.writeText(t).then(() => { $('#verseMsg').textContent = 'Copied. Paste it in a message.'; }, () => {});
};
$('#road').innerHTML = [
  ['All have fallen short', 'For all have sinned, and come short of the glory of God.', 'Romans 3:23'],
  ['Sin has a cost, God offers a gift', 'For the wages of sin is death; but the gift of God is eternal life through Jesus Christ our Lord.', 'Romans 6:23'],
  ['God loved us first', 'But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us.', 'Romans 5:8'],
  ['Believe and confess', 'That if thou shalt confess with thy mouth the Lord Jesus, and shalt believe in thine heart that God hath raised him from the dead, thou shalt be saved.', 'Romans 10:9'],
  ['It is for everyone', 'For whosoever shall call upon the name of the Lord shall be saved.', 'Romans 10:13']
].map(([t, q, r]) => `<li><b>${esc(t)}</b><q>“${esc(q)}”</q><span>${esc(r)}</span></li>`).join('');

/* 11. MOTION -------------------------------------------------------------- */
let lenis = null;
if (window.Lenis && !reduceMotion) {
  lenis = new Lenis({ lerp: .09, smoothWheel: true });
  const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
}

const bar = $('#progress');
let ticking = false;
function onScroll() {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? clamp(scrollY / max, 0, 1) : 0})`;
    nav.classList.toggle('scrolled', scrollY > 24);
  });
}
addEventListener('scroll', onScroll, { passive: true }); onScroll();

/* custom cursor (mouse only) */
if (finePointer) {
  const c = $('#cursor'); let cx = 0, cy = 0, tx = 0, ty = 0, on = false;
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; tx = e.clientX; ty = e.clientY; if (!on) { on = true; cx = tx; cy = ty; c.classList.add('show'); } });
  document.addEventListener('mouseleave', () => { on = false; c.classList.remove('show'); });
  (function loop() { cx += (tx - cx) * .22; cy += (ty - cy) * .22; c.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`; requestAnimationFrame(loop); })();
  document.addEventListener('pointerover', e => c.classList.toggle('active', !!e.target.closest('a, button, summary, .card-open, [data-open], input, select, textarea, .hero-stage, .pd-view')));
}

/* hero copy drifts and fades as you scroll away */
if (window.gsap && window.ScrollTrigger && !reduceMotion) {
  gsap.registerPlugin(ScrollTrigger);
  gsap.to('.hero-copy', { yPercent: -10, opacity: .25, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true } });
  if (lenis) lenis.on('scroll', ScrollTrigger.update);
}

/* 12. BOOT ---------------------------------------------------------------- */
$$('.reveal').forEach(el => revealObserver.observe(el));
requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('go')));
loadStore().then(startScene);
setTimeout(startScene, 1500); // never hold the 3D back on a slow API
