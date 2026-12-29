/* ============ VELORA — منطق واجهة المتجر ============ */
(async function () {
  const V = window.Velora, I = window.ICONS, esc = V.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  let D = await V.load();
  // الوضع السحابي: انتظر بيانات المتجر المشتركة (بحد أقصى 6 ثوانٍ)
  if (window.claude && window.claude.use) {
    document.body.classList.add('is-loading');
    const Cloud = await Promise.race([V.initCloud(), new Promise(r => setTimeout(() => r(null), 6000))]);
    if (Cloud && Cloud.db) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 5000);
        let first = true;
        V.watchStore((data) => {
          if (data) D = data;
          if (first) { first = false; clearTimeout(t); resolve(); }
          else if (data) renderAll();
        });
      });
    }
    document.body.classList.remove('is-loading');
  }
  const S = () => D.settings;
  const H = () => D.home;
  const money = (n) => V.money(n, S());
  let cart = V.getCart();
  let appliedCoupon = null;
  let filter = { cat: 'all', q: '', sort: 'featured' };

  const imgTag = (src, alt = '', cls = '') =>
    `<img src="${esc(src || V.FALLBACK_IMG)}" alt="${esc(alt)}" class="${cls}" loading="lazy" onerror="this.onerror=null;this.src=V_FALLBACK">`;
  window.V_FALLBACK = V.FALLBACK_IMG;

  const validPrice = p => Number.isFinite(Number(p?.price)) && Number(p.price) > 0;
  const activeProducts = () => D.products.filter(p => p.active !== false && !V.isOut(p) && validPrice(p));
  const catName = (id) => (D.categories.find(c => c.id === id) || {}).name || '';
  const findP = (id) => D.products.find(p => p.id === id);

  const normalizeSearch = (value) => String(value ?? '').normalize('NFKD').toLowerCase()
    .replace(/\p{M}|\u0640/gu, '').replace(/ı/g, 'i')
    .replace(/[٠-٩۰-۹]/g, (n) => String(n.charCodeAt(0) & 15))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const searchTerms = (value) => normalizeSearch(value).replace(/\bvl +(?=\d)/g, 'vl').split(' ').filter(Boolean);
  const searchCategoriesTr = { men: 'erkek ayakkabı', women: 'kadın spor ayakkabı sneaker', boots: 'kadın kışlık bot' };
  function matchesSearch(p, terms) {
    const code = normalizeSearch(p.code).replace(/ /g, '');
    const text = normalizeSearch([p.name, p.nameTr, catName(p.category), searchCategoriesTr[p.category],
      p.description, p.descriptionTr, code, p.id].join(' '));
    return terms.every((term) => /^\d{2}$/.test(term)
      ? (p.sizes || []).some((size) => normalizeSearch(size) === term)
      : text.includes(term));
  }

  /* ---------------- render: layout ---------------- */
  function logoHTML(light) {
    const txt = S().logoText !== false ? `<span><span class="logo__name">${esc(S().storeName)}</span><span class="logo__ar">${esc(S().storeNameAr)}</span></span>` : '';
    if (S().logo) return `<img src="${esc(S().logo)}" alt="${esc(S().storeName)}">${txt}`;
    return `<span class="logo__mark"><svg viewBox="0 0 64 64"><path d="M14 14h11l7 24 7-24h11L38 50H26z" fill="${light ? '#0d0d10' : 'var(--primary)'}"/></svg></span>
            <span>${esc(S().storeName)}<span class="logo__ar">${esc(S().storeNameAr)}</span></span>`;
  }

  function renderStatic() {
    const s = S(), h = H();
    V.applyTheme(s);
    document.title = s.seoTitle || `${s.storeNameAr} ${s.storeName} | ${s.tagline}`;

    const an = $('#announce');
    an.hidden = !(s.announcementOn && s.announcement);
    an.textContent = s.announcement;

    $('#menuBtn').innerHTML = I.menu;
    $('#searchBtn').innerHTML = I.search;
    $('#cartIcon').innerHTML = I.cart;
    $('#searchIcon').innerHTML = I.search;
    $('#waFloat').innerHTML = I.whatsapp;
    $('#waIcon2').innerHTML = I.whatsapp;
    $('#waFloat').href = waLink('مرحباً، لدي استفسار عن منتجات ' + s.storeNameAr);
    $$('.icon-btn[data-close]').forEach(b => b.innerHTML = I.close);

    $('#logo').innerHTML = logoHTML(false);
    $('#footerLogo').innerHTML = logoHTML(true);

    $('#heroBadge').textContent = h.heroBadge;
    $('#heroTitle').textContent = h.heroTitle;
    $('#heroHighlight').textContent = h.heroHighlight;
    $('#heroSubtitle').textContent = h.heroSubtitle;
    $('#heroBtn').innerHTML = `${esc(h.heroBtn)} ${I.arrow}`;
    $('#heroBtn2').textContent = h.heroBtn2;
    $('#heroBtn2').hidden = !h.heroBtn2;
    $('#heroWord').textContent = s.storeName;
    { // تشغيل حركة الدخول بعد اكتمال تحميل الصورة فقط
      const hi = $('#heroImage');
      const go = () => requestAnimationFrame(() => hi.classList.add('is-in'));
      if ((hi.getAttribute('src') || '') !== (h.heroImage || V.FALLBACK_IMG)) { hi.classList.remove('is-in'); hi.addEventListener('load', go, { once: true }); setImg(hi, h.heroImage); }
      if (hi.complete && hi.naturalWidth) go(); else hi.addEventListener('load', go, { once: true });
      setTimeout(go, 3000);
    }
    // صورة مفرّغة (svg/png أو اسمها فيه cutout) تطفو فوق الدائرة الذهبية، والصورة العادية تظهر داخل إطار
    $('#heroImage').classList.toggle('is-photo', !/(\.svg|\.png|cutout[^/]*)(\?|$)/i.test(h.heroImage || ''));
    const stats = [{ value: activeProducts().length, label: 'موديلات قابلة للعرض · Yayındaki modeller' }, ...(h.stats || []).slice(1).filter(x => x.value)];
    $('#heroStats').innerHTML = stats.map(x => `<div><strong>${esc(x.value)}</strong><span>${esc(x.label)}</span></div>`).join('');

    const words = (h.marquee || '').split('•').map(w => w.trim()).filter(Boolean);
    const seq = words.map(w => `<span>${esc(w)} <b>✦</b></span>`).join('');
    $('#marquee').innerHTML = seq + seq + seq + seq;
    $('.marquee').hidden = !words.length;

    $('#shopTitle').textContent = h.shopTitle;
    $('#shopSubtitle').textContent = h.shopSubtitle;

    $('#promo').hidden = !h.promoOn;
    $('#promoBadge').textContent = h.promoBadge;
    $('#promoBadge').hidden = !h.promoBadge;
    $('#promoTitle').textContent = h.promoTitle;
    $('#promoText').textContent = h.promoText;
    $('#promoBtn').innerHTML = `${esc(h.promoBtn)} ${I.arrow}`;
    setImg($('#promoImage'), h.promoImage);

    $('#features').innerHTML = (h.features || []).map(f => `
      <div class="feature"><div class="feature__icon">${I[f.icon] || I.check}</div>
      <div><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p></div></div>`).join('');

    $('#about').hidden = !h.aboutOn;
    $('#aboutTitle').textContent = h.aboutTitle;
    $('#aboutText').textContent = h.aboutText;
    setImg($('#aboutImage'), h.aboutImage);

    $('#testimonials').hidden = !h.testimonialsOn || !(h.testimonials || []).length;
    $('#reviews').innerHTML = (h.testimonials || []).map(t => `
      <div class="review">
        <div class="stars">${[1,2,3,4,5].map(i => `<span class="${i <= (t.rating || 5) ? '' : 'off'}">${I.star}</span>`).join('')}</div>
        <p>${esc(t.text)}</p>
        <div class="review__who"><div class="avatar">${esc((t.name || '?').trim()[0])}</div><div><strong>${esc(t.name)}</strong><span>${esc(t.city || '')}</span></div></div>
      </div>`).join('');

    $('#footerText').textContent = s.footerText;
    const soc = [['instagram', s.instagram], ['tiktok', s.tiktok], ['facebook', s.facebook], ['x', s.x]].filter(x => /^https?:\/\//i.test(x[1] || ''));
    $('#socials').innerHTML = soc.map(([k, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${k}">${I[k]}</a>`).join('')
      + `<a href="${waLink('')}" target="_blank" rel="noopener" aria-label="whatsapp">${I.whatsapp}</a>`;
    $('#contactList').innerHTML = [
      s.phone && `<li>${I.phone}<a href="tel:${esc(s.phone.replace(/\s/g, ''))}" dir="ltr">${esc(s.phone)}</a></li>`,
      s.whatsapp && `<li>${I.whatsapp}<a href="${waLink('')}" target="_blank" dir="ltr">+${esc(s.whatsapp)}</a></li>`,
      s.email && `<li>${I.mail}<a href="mailto:${esc(s.email)}">${esc(s.email)}</a></li>`,
      s.address && `<li>${I.pin}<span>${esc(s.address)}</span></li>`,
      s.workingHours && `<li>${I.clock}<span>${esc(s.workingHours)}</span></li>`
    ].filter(Boolean).join('');
    $('#copyright').textContent = `© ${new Date().getFullYear()} ${s.storeName} — ${s.storeNameAr}. جميع الحقوق محفوظة.`;
  }

  function setImg(el, src) {
    el.onerror = () => { el.onerror = null; el.src = V.FALLBACK_IMG; };
    el.src = src || V.FALLBACK_IMG;
  }

  /* ---------------- categories ---------------- */
  function renderCats() {
    const prods = activeProducts();
    $('#categories').hidden = !D.categories.length;
    $('#catsGrid').innerHTML = D.categories.map(c => {
      const n = prods.filter(p => p.category === c.id).length;
      return `<button class="cat" data-cat="${esc(c.id)}">${imgTag(c.image, c.name)}
        <div class="cat__info"><div><h3>${esc(c.name)}</h3><span>${n} منتج</span></div><span class="cat__go">${I.arrow}</span></div></button>`;
    }).join('');
    $$('#catsGrid .cat').forEach(b => b.onclick = () => {
      filter.cat = b.dataset.cat; renderChips(); renderProducts();
      $('#shop').scrollIntoView({ behavior: 'smooth' });
    });
  }

  function renderChips() {
    const all = [{ id: 'all', name: 'الكل' }, ...D.categories];
    if (activeProducts().some(p => p.oldPrice > p.price)) all.push({ id: '__sale', name: 'تخفيضات 🔥' });
    $('#filterChips').innerHTML = all.map(c => `<button class="chip ${filter.cat === c.id ? 'is-active' : ''}" data-cat="${esc(c.id)}">${esc(c.name)}</button>`).join('');
    $$('#filterChips .chip').forEach(b => b.onclick = () => { filter.cat = b.dataset.cat; renderChips(); renderProducts(); });
  }

  /* ---------------- products ---------------- */
  // رابط صفحة المنتج المستقلة (لمحركات البحث) — غير متاح داخل نسخة Claude
  const pageLink = (p) => (!V.LINKS.cloud && window.VeloraPages) ? VeloraPages.productPath(p) : '';
  function cardHTML(p, i) {
    const sale = p.oldPrice > p.price;
    const out = V.isOut(p);
    const imgs = p.images && p.images.length ? p.images : [''];
    return `<article class="card" data-id="${esc(p.id)}" style="animation-delay:${Math.min(i, 8) * 50}ms">
      <div class="card__media">
        <div class="badges">
          ${out ? '<span class="badge badge--out">نفد المخزون</span>' : ''}
          ${p.isNew && !out ? '<span class="badge badge--new">جديد</span>' : ''}
          ${sale && !out ? `<span class="badge badge--sale">-${Math.round((1 - p.price / p.oldPrice) * 100)}%</span>` : ''}
        </div>
        ${imgTag(imgs[0], p.name)}
        ${imgs[1] ? imgTag(imgs[1], p.name, 'alt') : ''}
        ${out ? '' : `<button class="card__quick" data-quick aria-label="أضف للسلة">${I.plus}</button>`}
      </div>
      <div class="card__body">
        <span class="card__cat">${esc(catName(p.category))}${p.code ? ` · <span dir="ltr">${esc(p.code)}</span>` : ''}</span>
        <h3 class="card__name">${pageLink(p) ? `<a href="${esc(pageLink(p))}">${esc(p.name)}</a>` : esc(p.name)}</h3>
        ${p.nameTr ? `<p lang="tr" dir="ltr" style="font-size:13px;color:var(--muted);margin:4px 0 0">${esc(p.nameTr)}</p>` : ''}
        <div class="card__foot">
          <div class="price">${money(p.price)}${sale ? `<del>${money(p.oldPrice)}</del>` : ''}</div>
          <div class="swatches">${(p.colors || []).slice(0, 4).map(c => `<i style="background:${esc(c.hex)}"></i>`).join('')}</div>
        </div>
        <small style="display:block;margin-top:6px;color:var(--muted);font-size:12px">+ ${Number(S().shippingFee) || 0} ليرة شحن لكل طلب · Sipariş başına +${Number(S().shippingFee) || 0} TL kargo</small>
      </div>
    </article>`;
  }

  function filtered() {
    let list = activeProducts();
    if (filter.cat === '__sale') list = list.filter(p => p.oldPrice > p.price);
    else if (filter.cat !== 'all') list = list.filter(p => p.category === filter.cat);
    const terms = searchTerms(filter.q);
    if (terms.length) list = list.filter((p) => matchesSearch(p, terms));
    const sorters = {
      featured: (a, b) => (b.featured - a.featured) || (b.createdAt - a.createdAt),
      new: (a, b) => (b.isNew - a.isNew) || (b.createdAt - a.createdAt),
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price
    };
    return list.sort(sorters[filter.sort]);
  }

  function renderProducts() {
    const list = filtered();
    $('#productsGrid').innerHTML = list.map(cardHTML).join('');
    $('#emptyState').hidden = list.length > 0;
    $('#emptyState').textContent = filter.q.trim() || filter.cat !== 'all' ? 'لا توجد منتجات مطابقة للبحث أو التصفية · Aramanıza uygun ürün bulunamadı.' : 'ستظهر المنتجات بعد التحقق من بياناتها · Ürünler doğrulandıktan sonra burada görünecek.';
    $$('#productsGrid .card').forEach(card => {
      card.onclick = (e) => {
        if (e.target.closest('a')) return;
        const id = card.dataset.id;
        if (e.target.closest('[data-quick]')) {
          e.stopPropagation();
          const p = findP(id);
          if (p.sizePending || (p.sizes || []).length > 1 || (p.colors || []).length > 1) openProduct(id);
          else addToCart(p, p.sizes[0] || '', (p.colors[0] || {}).name || '', 1);
          return;
        }
        openProduct(id);
      };
    });
  }

  $('#searchInput').oninput = (e) => { filter.q = e.target.value; renderProducts(); };
  $('#sortSelect').onchange = (e) => { filter.sort = e.target.value; renderProducts(); };

  /* ---------------- product modal ---------------- */
  function openProduct(id) {
    const p = findP(id); if (!p) return;
    const imgs = p.images && p.images.length ? p.images : [''];
    const sale = p.oldPrice > p.price;
    const out = V.isOut(p);
    let st = { img: 0, size: (p.sizes || []).length === 1 ? p.sizes[0] : '', color: (p.colors[0] || {}).name || '', qty: 1 };

    $('#productBody').innerHTML = `
      <div class="pd">
        <div class="pd__gallery">
          <div class="pd__main" tabindex="0" aria-label="صور المنتج">
            ${imgTag(imgs[0], p.name)}
            ${imgs.length > 1 ? '<button type="button" class="gallery-arrow gallery-prev" aria-label="الصورة السابقة">‹</button><button type="button" class="gallery-arrow gallery-next" aria-label="الصورة التالية">›</button><span class="gallery-count" aria-live="polite">1 / ' + imgs.length + '</span>' : ''}
          </div>
          ${imgs.length > 1 ? `<div class="pd__thumbs">${imgs.map((src, i) => `<button data-i="${i}" class="${i === 0 ? 'is-active' : ''}">${imgTag(src, '')}</button>`).join('')}</div>` : ''}
        </div>
        <div class="pd__info">
          <span class="card__cat">${esc(catName(p.category))}${p.code ? ` · <span dir="ltr">${esc(p.code)}</span>` : ''}</span>
          <h2 class="pd__name">${esc(p.name)}</h2>
          ${p.nameTr ? `<p lang="tr" dir="ltr" style="text-align:left;font-weight:700">${esc(p.nameTr)}</p>` : ''}
          <div class="pd__price">${money(p.price)} ${sale ? `<del>${money(p.oldPrice)}</del><span class="save">وفّر ${money(p.oldPrice - p.price)}</span>` : ''}</div>
          ${p.description ? `<p class="pd__desc">${esc(p.description)}</p>` : ''}
          ${p.descriptionTr ? `<section lang="tr" dir="ltr" style="text-align:left;margin-top:12px;padding-top:12px;border-top:1px dashed var(--line)"><strong>${esc(p.nameTr || '')}</strong><p class="pd__desc">${esc(p.descriptionTr)}</p></section>` : ''}
          ${(p.colors || []).length ? `<div><div class="opt__label">اللون <span id="colorName">${esc(st.color)}</span></div>
            <div class="colors">${p.colors.map((c, i) => `<button class="color ${i === 0 ? 'is-active' : ''}" data-color="${esc(c.name)}" title="${esc(c.name)}" style="background:${esc(c.hex)}"></button>`).join('')}</div></div>` : ''}
          ${(p.sizes || []).length ? `<div><div class="opt__label">المقاس <span>EU</span></div>
            <div class="sizes">${p.sizes.map(s => `<button class="size ${st.size === s ? 'is-active' : ''}" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}
          ${p.sizePending ? '<div><label class="opt__label" for="pendingSize">المقاس المطلوب · İstenen numara</label><input class="input" id="pendingSize" type="number" min="35" max="48" placeholder="35–48"><small>يُؤكد التوفر قبل الدفع</small></div>' : ''}
          ${out ? '<div class="stock-low">هذا المنتج غير متوفر حالياً</div>' : (p.stock <= 5 ? `<div class="stock-low">متبقي ${p.stock} قطع فقط!</div>` : '')}
          <div class="pd__actions">
            <div class="qty"><button data-q="1" aria-label="زيادة">${I.plus}</button><span id="qtyVal">1</span><button data-q="-1" aria-label="إنقاص">${I.minus}</button></div>
            <button class="btn btn--dark" id="addBtn" ${out ? 'disabled style="opacity:.5"' : ''}>${I.cart} أضف للسلة</button>
          </div>
          <button class="btn btn--wa btn--block" id="buyNowBtn" ${out ? 'disabled style="opacity:.5"' : ''}>${I.whatsapp} اطلب الآن عبر واتساب</button>
          <div class="pd__meta"><span>${I.truck} شحن ${Number(S().shippingFee) || 0} ليرة لكل طلب · ${Number(S().shippingFee) || 0} TL sipariş başına kargo</span><span>${I.refresh} استبدال خلال 14 يوم</span><span>${I.shield} نؤكد المقاس والسعر قبل الدفع</span></div>
        </div>
      </div>`;

    const body = $('#productBody');
    const models = activeProducts();
    const modelIndex = models.findIndex(x => x.id === p.id);
    const info = $('.pd__info', body);
    if (models.length > 1 && modelIndex >= 0) {
      const nav = document.createElement('nav');
      nav.className = 'model-nav';
      nav.setAttribute('aria-label', 'التنقل بين الموديلات');
      nav.innerHTML = '<button type="button" data-model="-1">‹ السابق</button><span>' + (modelIndex + 1) + ' / ' + models.length + '</span><button type="button" data-model="1">التالي ›</button>';
      info.prepend(nav);
      $$('[data-model]', nav).forEach(b => b.onclick = () => openProduct(models[(modelIndex + Number(b.dataset.model) + models.length) % models.length].id));
    }
    function showImage(index) {
      st.img = (index + imgs.length) % imgs.length;
      const im = $('.pd__main img', body);
      im.src = imgs[st.img] || V.FALLBACK_IMG;
      $$('.pd__thumbs button', body).forEach(b => b.classList.toggle('is-active', Number(b.dataset.i) === st.img));
      const counter = $('.gallery-count', body);
      if (counter) counter.textContent = (st.img + 1) + ' / ' + imgs.length;
    }
    const gallery = $('.pd__main', body);
    const prev = $('.gallery-prev', body), next = $('.gallery-next', body);
    if (prev) prev.onclick = () => showImage(st.img - 1);
    if (next) next.onclick = () => showImage(st.img + 1);
    gallery.onkeydown = e => {
      if (imgs.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault(); showImage(st.img + (e.key === 'ArrowLeft' ? 1 : -1));
      }
    };
    let touchX = null, touchY = null;
    gallery.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; touchY = e.touches[0].clientY; }, { passive: true });
    gallery.addEventListener('touchend', e => {
      if (touchX === null) return;
      const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
      touchX = null;
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (imgs.length > 1) showImage(st.img + (dx < 0 ? 1 : -1));
      else if (modelIndex >= 0 && models.length > 1) openProduct(models[(modelIndex + (dx < 0 ? 1 : -1) + models.length) % models.length].id);
    }, { passive: true });
    $$('.pd__thumbs button', body).forEach(b => b.onclick = () => {
      showImage(Number(b.dataset.i));
    });
    $$('.color', body).forEach(b => b.onclick = () => {
      $$('.color', body).forEach(x => x.classList.remove('is-active')); b.classList.add('is-active');
      st.color = b.dataset.color; $('#colorName').textContent = st.color;
    });
    $$('.size', body).forEach(b => b.onclick = () => {
      $$('.size', body).forEach(x => x.classList.remove('is-active')); b.classList.add('is-active'); st.size = b.dataset.size;
    });
    $$('[data-q]', body).forEach(b => b.onclick = () => {
      st.qty = Math.max(1, Math.min(Number(p.stock) || 99, st.qty + Number(b.dataset.q)));
      $('#qtyVal').textContent = st.qty;
    });
    if ($('#pendingSize', body)) $('#pendingSize', body).oninput = e => { st.size = e.target.value; };
    const needSize = () => {
      if (p.sizePending && (!/^\d{2}$/.test(st.size) || Number(st.size) < 35 || Number(st.size) > 48)) { toast('اختر المقاس المطلوب أولاً'); return true; } if ((p.sizes || []).length && !st.size) { toast('الرجاء اختيار المقاس أولاً'); $('.sizes', body).animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 300 }); return true; } return false; };
    $('#addBtn').onclick = () => { if (out || needSize()) return; addToCart(p, st.size, st.color, st.qty); close('#productOverlay'); };
    $('#buyNowBtn').onclick = () => {
      if (out || needSize()) return;
      addToCart(p, st.size, st.color, st.qty, true);
      close('#productOverlay'); openCheckout();
    };
    open('#productOverlay');
    try { history.replaceState(null, '', '#product-' + encodeURIComponent(p.id)); } catch (e) {}
  }

  /* ---------------- cart ---------------- */
  function keyOf(i) { return `${i.pid}|${i.size}|${i.color}`; }
  function addToCart(p, size, color, qty, silent) {
    if (!p || p.active === false || !validPrice(p)) { toast('السعر غير متاح حالياً', true); return; }
    window.VeloraMetrics?.track('add_to_cart', { item_id: p.code || p.id, quantity: qty, value: p.price * qty, currency: 'TRY' });
    const k = keyOf({ pid: p.id, size, color });
    const ex = cart.find(i => keyOf(i) === k);
    if (ex) ex.qty += qty; else cart.push({ pid: p.id, size, color, qty });
    V.saveCart(cart); updateCount();
    if (!silent) toast(`تمت إضافة ${p.name} إلى السلة`, true);
  }
  function cartLines() {
    return cart.map(i => ({ ...i, p: findP(i.pid) })).filter(i => i.p && i.p.active !== false && validPrice(i.p));
  }
  function calc() {
    const lines = cartLines();
    const subtotal = lines.reduce((s, i) => s + i.p.price * i.qty, 0);
    let discount = 0;
    if (appliedCoupon) {
      discount = appliedCoupon.type === 'percent' ? subtotal * appliedCoupon.value / 100 : Math.min(subtotal, appliedCoupon.value);
      discount = Math.round(discount * 100) / 100;
    }
    const after = subtotal - discount;
    const freeOver = Number(S().freeShippingOver) || 0;
    const shipping = !lines.length ? 0 : (freeOver && after >= freeOver ? 0 : Number(S().shippingFee) || 0);
    return { lines, subtotal, discount, shipping, total: after + shipping, freeOver, after };
  }
  function updateCount() {
    const n = cart.reduce((s, i) => s + i.qty, 0);
    const el = $('#cartCount'); el.textContent = n;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  function totalsHTML(c) {
    return `<div class="totals">
      <div><span>المجموع الفرعي</span><span>${money(c.subtotal)}</span></div>
      ${c.discount ? `<div class="disc"><span>خصم (${esc(appliedCoupon.code)})</span><span>- ${money(c.discount)}</span></div>` : ''}
      <div><span>الشحن</span><span>${c.shipping ? money(c.shipping) : 'مجاني'}</span></div>
      <div class="grand"><span>الإجمالي</span><span>${money(c.total)}</span></div></div>`;
  }
  function renderCart() {
    const c = calc();
    if (!c.lines.length) {
      $('#cartBody').innerHTML = `<div class="cart-empty">${I.cart}<p><strong>سلتك فارغة</strong></p><p>أضف بعض الأحذية الرائعة!</p></div>`;
      $('#cartFoot').innerHTML = `<a href="#shop" class="btn btn--dark btn--block" data-goshop>تصفّح المنتجات</a>`;
      $('[data-goshop]').onclick = () => close('#cartOverlay');
      return;
    }
    $('#cartBody').innerHTML = c.lines.map((i, idx) => `
      <div class="ci">
        ${imgTag((i.p.images || [])[0], i.p.name)}
        <div><h4>${esc(i.p.name)}</h4>
          <small>${[i.color && 'اللون: ' + esc(i.color), i.size && 'المقاس: ' + esc(i.size)].filter(Boolean).join(' · ')}</small>
          <div class="qty"><button data-inc="${idx}">${I.plus}</button><span>${i.qty}</span><button data-dec="${idx}">${I.minus}</button></div>
        </div>
        <div class="ci__side"><span>${money(i.p.price * i.qty)}</span><button class="ci__rm" data-rm="${idx}" aria-label="حذف">${I.trash}</button></div>
      </div>`).join('');
    const remain = c.freeOver - c.after;
    $('#cartFoot').innerHTML = `
      ${c.freeOver ? `<div class="ship-bar">${remain > 0 ? `أضف ${money(remain)} للحصول على <strong>شحن مجاني</strong>` : '🎉 مبروك! حصلت على شحن مجاني'}
        <div class="ship-bar__track"><i style="width:${Math.min(100, c.after / c.freeOver * 100)}%"></i></div></div>` : ''}
      <div class="coupon"><input id="couponInput" placeholder="كود الخصم" value="${appliedCoupon ? esc(appliedCoupon.code) : ''}"><button class="btn btn--outline btn--sm" id="couponBtn">${appliedCoupon ? 'إزالة' : 'تطبيق'}</button></div>
      ${totalsHTML(c)}
      <button class="btn btn--wa btn--block" id="checkoutBtn">${I.whatsapp} إتمام الطلب عبر واتساب</button>`;

    const lines = c.lines;
    const realIdx = (li) => cart.findIndex(x => keyOf(x) === keyOf(lines[li]));
    $$('[data-inc]').forEach(b => b.onclick = () => { cart[realIdx(+b.dataset.inc)].qty++; commit(); });
    $$('[data-dec]').forEach(b => b.onclick = () => { const r = realIdx(+b.dataset.dec); cart[r].qty--; if (cart[r].qty < 1) cart.splice(r, 1); commit(); });
    $$('[data-rm]').forEach(b => b.onclick = () => { cart.splice(realIdx(+b.dataset.rm), 1); commit(); });
    $('#couponBtn').onclick = () => {
      if (appliedCoupon) { appliedCoupon = null; renderCart(); return; }
      const code = $('#couponInput').value.trim().toUpperCase();
      const cp = (D.coupons || []).find(x => x.active && x.code.toUpperCase() === code);
      if (!cp) { toast('كود الخصم غير صالح'); return; }
      appliedCoupon = cp; toast('تم تطبيق كود الخصم ✓', true); renderCart();
    };
    $('#checkoutBtn').onclick = () => { close('#cartOverlay'); openCheckout(); };
  }
  function commit() { V.saveCart(cart); updateCount(); renderCart(); }

  /* ---------------- checkout -> WhatsApp ---------------- */
  function waLink(text) {
    const num = String(S().whatsapp || '').replace(/\D/g, '');
    const source = new URLSearchParams(location.search).get('src') || '';
    const sourceCode = /^(FB|IG|YT|TK|WA)-[A-Z0-9-]{1,20}$/.test(source) ? source : '';
    const message = sourceCode ? [text, 'رمز المصدر / Kaynak: ' + sourceCode].filter(Boolean).join('\n') : text;
    return `https://wa.me/${num}${message ? '?text=' + encodeURIComponent(message) : ''}`;
  }
  function paymentInfo() {
    const iban = String(S().paymentIban || '').replace(/\s/g, '').toUpperCase();
    if (!/^TR\d{24}$/.test(iban)) return '';
    const formatted = iban.match(/.{1,4}/g).join(' ');
    return `<section class="summary" style="margin-top:12px">
      <strong>الدفع بالتحويل البنكي · Havale / EFT</strong>
      <p>صاحب الحساب: <bdi>${esc(S().paymentAccountHolder || '')}</bdi></p>
      <p><bdi dir="ltr" style="overflow-wrap:anywhere">${esc(formatted)}</bdi></p>
      <button type="button" class="btn btn--outline btn--sm" data-copy-iban>نسخ الآيبان · IBAN kopyala</button>
      <p class="muted">يرجى تأكيد توفر المنتجات والإجمالي عبر واتساب قبل التحويل، ثم إرسال الإيصال.</p>
      <p class="muted" lang="tr" dir="ltr">Havale öncesi stok ve toplam tutarı WhatsApp üzerinden teyit edin. Ardından dekontu gönderin.</p>
    </section>`;
  }
  function wirePaymentCopy(root) {
    const b = root.querySelector('[data-copy-iban]');
    if (!b) return;
    b.onclick = async () => {
      const iban = String(S().paymentIban || '').replace(/\s/g, '').toUpperCase();
      try { await navigator.clipboard.writeText(iban); toast('تم نسخ الآيبان ✓', true); }
      catch (e) { toast('تعذر النسخ، يمكنك تحديد الرقم ونسخه'); }
    };
  }
  function resetCheckout() { $('#checkoutForm').hidden = false; const d = $('#checkoutDone'); d.hidden = true; d.innerHTML = ''; }
  function openCheckout() {
    window.VeloraMetrics?.track('begin_checkout');
    resetCheckout();
    const c = calc();
    if (!c.lines.length) { toast('السلة فارغة'); return; }
    $('#checkoutSummary').innerHTML = `<strong>ملخص الطلب (${c.lines.reduce((s, i) => s + i.qty, 0)} قطعة)</strong>
      ${c.lines.map(i => `<div style="display:flex;justify-content:space-between;gap:10px;margin-top:6px"><span dir="ltr">${esc(i.p.name)} ×${i.qty}</span><span>${money(i.p.price * i.qty)}</span></div>`).join('')}
      ${totalsHTML(c)}`;
    const payment = $('#paymentInfo'); payment.innerHTML = paymentInfo(); wirePaymentCopy(payment);
    open('#checkoutOverlay');
  }
  // رابط داخلي للمتجر: يفتح الطلب في لوحة التحكم (لا يعرض أي بيانات للمورد بدون تسجيل الدخول)
  function adminLink(orderNo, f, c) {
    if (V.LINKS.cloud) return '';
    const o = { id: orderNo, t: Date.now(), c: [f.name, f.phone, f.city, f.district || '', f.address, f.notes || ''],
      i: c.lines.map(l => [l.pid, l.p.code || '', l.p.name, l.size || '', l.color || '', l.qty, l.p.price]),
      s: [c.subtotal, c.discount, c.shipping, c.total, appliedCoupon ? appliedCoupon.code : ''] };
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const url = new URL('admin.html', location.href).href.split('#')[0];
    return `\n\n🔒 للمتجر فقط:\n${url}#order=${b64}`;
  }
  $('#checkoutForm').onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const extraNotes = [];
    if (f.invoice) extraNotes.push('طلب فاتورة / Fatura talebi' + (f.invoiceName ? ': ' + f.invoiceName : ''));
    if (f.gift) extraNotes.push('هدية / Hediye' + [f.giftRecipient, f.giftPhone, f.giftMessage].filter(Boolean).map(v => ' — ' + v).join(''));
    f.notes = [f.notes, ...extraNotes].filter(Boolean).join('\n');
    const c = calc();
    const orderNo = 'VL-' + Date.now().toString().slice(-6);
    const lines = c.lines.map((i, n) =>
      `${n + 1}) ${i.p.name}\n   🔖 كود المنتج: *${i.p.code || '-'}*\n   ${[i.color && 'اللون: ' + i.color, i.size && 'المقاس: ' + i.size].filter(Boolean).join(' | ')}\n   الكمية: ${i.qty} × ${money(i.p.price)} = ${money(i.p.price * i.qty)}`).join('\n');
    const msg =
`🛍️ *طلب جديد من متجر ${S().storeNameAr}*
رقم الطلب: ${orderNo}

👤 *بيانات العميل*
الاسم: ${f.name}
الهاتف: ${f.phone}
المدينة: ${f.city}${f.district ? ' - ' + f.district : ''}
العنوان: ${f.address}${f.notes ? '\nملاحظات: ' + f.notes : ''}

📦 *المنتجات*
${lines}

💰 *الحساب*
المجموع الفرعي: ${money(c.subtotal)}${c.discount ? `\nالخصم (${appliedCoupon.code}): -${money(c.discount)}` : ''}
الشحن: ${c.shipping ? money(c.shipping) : 'مجاني'}
*الإجمالي: ${money(c.total)}*
طريقة الدفع: تحويل بنكي بعد تأكيد توفر المقاس${adminLink(orderNo, f, c)}`;

    const order = {
      id: orderNo, date: Date.now(), status: 'new',
      customer: f,
      items: c.lines.map(i => ({ pid: i.pid, name: i.p.name, price: i.p.price, size: i.size, color: i.color, qty: i.qty, image: (i.p.images || [])[0] || '' })),
      subtotal: c.subtotal, discount: c.discount, shipping: c.shipping, total: c.total, coupon: appliedCoupon ? appliedCoupon.code : ''
    };
    V.Orders.add(order);
    cart = []; appliedCoupon = null; V.saveCart(cart); updateCount();
    e.target.reset();
    // شاشة النجاح مع زر واتساب (رابط عادي يعمل في كل المتصفحات)
    $('#checkoutForm').hidden = true;
    const done = $('#checkoutDone');
    done.hidden = false;
    done.innerHTML = `<div class="done">
      <div class="done__icon">${I.check}</div>
      <h3>تم تجهيز طلبك رقم <span dir="ltr">${esc(orderNo)}</span></h3>
      <p class="muted">الخطوة الأخيرة: اضغط الزر لإرسال الطلب إلى المتجر عبر واتساب. سنتحقق من توفر مقاسك، ثم نرسل لك المبلغ وتفاصيل التحويل البنكي.</p>
      ${paymentInfo()}
      <a class="btn btn--wa btn--block" id="sendOrderWhatsApp" href="${esc(waLink(msg))}" target="_blank" rel="noopener">${I.whatsapp} أرسل الطلب عبر واتساب</a>
      <button class="btn btn--outline btn--block" type="button" data-close>متابعة التسوق</button></div>`;
    $('#sendOrderWhatsApp').onclick = () => window.VeloraMetrics?.track('whatsapp_order_click');
    wirePaymentCopy(done);
  };

  /* ---------------- search overlay ---------------- */
  $('#searchBtn').onclick = () => { open('#searchOverlay'); $('#globalSearch').value = ''; $('#searchResults').innerHTML = ''; setTimeout(() => $('#globalSearch').focus(), 50); };
  $('#globalSearch').oninput = (e) => {
    const terms = searchTerms(e.target.value);
    if (!terms.length) { $('#searchResults').innerHTML = ''; return; }
    const res = activeProducts().filter((p) => matchesSearch(p, terms)).slice(0, 8);
    $('#searchResults').innerHTML = res.length ? res.map(p => `<button class="sr" data-id="${esc(p.id)}">${imgTag((p.images || [])[0], p.name)}<div><strong>${esc(p.name)}</strong><span>${money(p.price)} · ${esc(catName(p.category))}</span></div></button>`).join('')
      : '<p class="muted" style="padding:14px">لا توجد نتائج</p>';
    $$('.sr').forEach(b => b.onclick = () => { close('#searchOverlay'); openProduct(b.dataset.id); });
  };

  /* ---------------- overlays ---------------- */
  function open(sel) { $(sel).hidden = false; document.body.style.overflow = 'hidden'; }
  function close(sel) {
    $(sel).hidden = true;
    if (!$$('.overlay').some(o => !o.hidden)) document.body.style.overflow = '';
    if (sel === '#productOverlay' && location.hash.startsWith('#product-')) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    if (sel === '#checkoutOverlay') resetCheckout();
  }
  $$('.overlay').forEach(o => {
    o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-close]')) close('#' + o.id); });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.overlay').filter(o => !o.hidden).forEach(o => close('#' + o.id)); });
  $('#cartBtn').onclick = () => { renderCart(); open('#cartOverlay'); };
  $('#openCartLink').onclick = (e) => { e.preventDefault(); renderCart(); open('#cartOverlay'); };

  // mobile nav
  $('#menuBtn').onclick = () => { const n = $('#nav'); n.classList.toggle('is-open'); $('#menuBtn').innerHTML = n.classList.contains('is-open') ? I.close : I.menu; };
  $$('#nav a').forEach(a => a.onclick = () => { $('#nav').classList.remove('is-open'); $('#menuBtn').innerHTML = I.menu; });
  window.addEventListener('scroll', () => $('#header').classList.toggle('is-scrolled', scrollY > 10), { passive: true });

  let tt;
  function toast(msg, ok) {
    const t = $('#toast'); t.innerHTML = (ok ? I.check : I.alert) + `<span>${esc(msg)}</span>`;
    t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // تحديث فوري عند تعديل البيانات من لوحة التحكم في تبويب آخر
  window.addEventListener('storage', async (e) => {
    if (e.key === V.KEY) { D = await V.load(); renderAll(); }
  });

  const adm = $('.footer__admin'); if (adm) adm.href = V.LINKS.admin;
  // بيانات منظمة لمحركات البحث (Google): المتجر + قائمة المنتجات
  function renderSEO() {
    const s = S(), abs = (u) => { try { return new URL(u, location.href).href; } catch (e) { return u; } };
    const list = activeProducts();
    const ld = {
      '@context': 'https://schema.org', '@type': 'ItemList', name: s.storeNameAr + ' — ' + (H().shopTitle || ''),
      itemListElement: list.map((p, i) => ({
        '@type': 'ListItem', position: i + 1,
        item: {
          '@type': 'Product', name: p.name, alternateName: p.nameTr || undefined, description: [p.description, p.descriptionTr].filter(Boolean).join('\n\n') || p.name, sku: p.id,
          image: (p.images || []).slice(0, 3).map(abs), category: catName(p.category),
          brand: { '@type': 'Brand', name: p.brand || s.storeName },
          offers: { '@type': 'Offer', price: String(p.price), priceCurrency: 'TRY', url: abs('#product-' + p.id),
            ...(p.available === false || (Number.isFinite(p.stock) && p.stock <= 0) ? { availability: 'https://schema.org/OutOfStock' } : Number.isFinite(p.stock) ? { availability: 'https://schema.org/InStock' } : {}),
            itemCondition: 'https://schema.org/NewCondition' }
        }
      }))
    };
    let el = document.getElementById('ld-products');
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'ld-products'; document.head.appendChild(el); }
    el.textContent = JSON.stringify(ld).replace(/</g, '\\u003c');
    const desc = document.querySelector('meta[name="description"]');
    if (desc && s.seoDescription) desc.setAttribute('content', s.seoDescription);
  }
  // عدّاد الزوار (Google Analytics) — يُفعّل فقط إن أضاف صاحب المتجر المعرّف من لوحة التحكم
  let gaOn = false;
  function loadGA() {
    const id = String(S().gaId || '');
    if (gaOn || V.LINKS.cloud || !/^G-[A-Z0-9]{4,20}$/.test(id)) return;
    gaOn = true;
    const sc = document.createElement('script'); sc.async = true; sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; document.head.appendChild(sc);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date()); gtag('config', id);
  }
  function renderAll() { loadGA(); renderStatic(); renderSEO(); renderCats(); renderChips(); renderProducts(); updateCount(); }
  renderAll();

  // فتح منتج من رابط مباشر #p=id
  const m = location.hash.match(/^#product-(.+)$/);
  if (m) openProduct(decodeURIComponent(m[1]));
})();
