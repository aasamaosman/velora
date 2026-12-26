/* =========================================================
   VELORA — توليد صفحات المنتجات لمحركات البحث (عربي + تركي)
   يعمل في المتصفح (لوحة التحكم) وفي Node (أداة البناء)
   ========================================================= */
(function (root) {
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

  // رابط ثابت لكل منتج: من الكود (مثل VL-101) أو من المعرّف
  function slug(p) {
    const base = String(p.code || p.id || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return base || 'product';
  }
  const productPath = (p) => `p/${slug(p)}.html`;
  const isOut = (p) => p.available === false || Number(p.stock) <= 0;

  // تحويل مسار صورة نسبي إلى رابط كامل
  function absUrl(u, base) {
    u = String(u || '');
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('/')) { try { return new URL(u, base).href; } catch (e) { return u; } }
    return base + u.replace(/^\.\//, '');
  }
  function money(n, s) {
    const v = Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    const c = (s && s.currency) || '₺';
    return (s && s.currencyPosition === 'before') ? `${c} ${v}` : `${v} ${c}`;
  }
  const clip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };

  function modelLinks(p, D) {
    const items = (D.products || []).filter(x => x.active !== false);
    const i = items.findIndex(x => x.id === p.id);
    if (i < 0 || items.length < 2) return '';
    const prev = items[(i + items.length - 1) % items.length], next = items[(i + 1) % items.length];
    return '<a href="../' + esc(productPath(prev)) + '">‹ السابق</a><span>' + (i + 1) + ' / ' + items.length + '</span><a href="../' + esc(productPath(next)) + '">التالي ›</a>';
  }

  function productPage(p, D, base) {
    const s = D.settings, cat = (D.categories.find(c => c.id === p.category) || {});
    const url = base + productPath(p);
    const imgs = (p.images || []).map(u => absUrl(u, base));          // روابط كاملة لمحركات البحث والمشاركة
    const shown = (p.images || []).map(u => /^https?:\/\//i.test(u) || u.startsWith('/') ? u : '../' + u.replace(/^\.\//, ''));  // للعرض داخل الصفحة
    const out = isOut(p);
    const titleAr = `${p.name} | ${p.nameTr || ''} | ${s.storeNameAr} ${s.storeName}`;
    const descAr = clip(`${p.name}: ${p.description || ''} السعر ${money(p.price, s)}، والشحن ${Number(s.shippingFee) || 0} ليرة للطلب. ${p.nameTr || ''}: ${p.descriptionTr || ''} Fiyat ${money(p.price, s)} + sipariş başına ${Number(s.shippingFee) || 0} TL kargo.`, 320);
    const descTr = clip(`${p.nameTr || p.name} — ${p.descriptionTr || ''} Fiyat: ${money(p.price, s)}. Türkiye geneli teslimat, WhatsApp ile sipariş.`, 160);
    const sizes = (p.sizes || []).join('، ');
    const colors = (p.colors || []).map(c => c.name).filter(Boolean);
    const alt = p.alt || `${p.name} — ${cat.name || ''}`;
    const ld = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Product', '@id': url + '#product', name: p.name, alternateName: p.nameTr || undefined, sku: p.code || p.id,
          description: [p.description, p.descriptionTr].filter(Boolean).join('\n\n') || p.name,
          image: imgs.slice(0, 6), category: cat.name || undefined,
          brand: { '@type': 'Brand', name: p.brand || s.storeName },
          color: colors.join(', ') || undefined,
          size: (p.sizes || []).join(', ') || undefined,
          offers: {
            '@type': 'Offer', url, price: String(p.price), priceCurrency: 'TRY',
            ...(out ? { availability: 'https://schema.org/OutOfStock' } : Number.isFinite(p.stock) ? { availability: 'https://schema.org/InStock' } : {}),
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@type': 'Organization', name: `${s.storeNameAr} ${s.storeName}` },
            shippingDetails: { '@type': 'OfferShippingDetails', shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'TR' },
              shippingRate: { '@type': 'MonetaryAmount', value: String(Number(s.shippingFee) || 0), currency: 'TRY' } }
          }
        },
        {
          '@type': 'BreadcrumbList', itemListElement: [
            { '@type': 'ListItem', position: 1, name: s.storeNameAr, item: base },
            ...(cat.name ? [{ '@type': 'ListItem', position: 2, name: cat.name, item: base + '#categories' }] : []),
            { '@type': 'ListItem', position: cat.name ? 3 : 2, name: p.name, item: url }
          ]
        },
        {
          '@type': 'WebPage', '@id': url + '#webpage', url,
          name: `${p.name} | ${p.nameTr || p.name}`, inLanguage: ['ar', 'tr'],
          isPartOf: { '@id': base + '#website' }, primaryImageOfPage: imgs[0] || undefined
        }
      ]
    };
    const wa = `https://wa.me/${String(s.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(`مرحباً، أريد الاستفسار عن ${p.name} (${p.code || p.id})\n${url}`)}`;
    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(clip(titleAr, 110))}</title>
<meta name="description" content="${esc(descAr)}">
<meta name="keywords" content="${esc([p.seoKeywordsAr || '', p.seoKeywordsTr || ''].filter(Boolean).join(', '))}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="${esc(s.dark || '#121110')}">
<link rel="icon" type="image/png" href="../assets/img/logo-mark.png">
<meta property="og:type" content="product">
<meta property="og:site_name" content="${esc(s.storeNameAr + ' ' + s.storeName)}">
<meta property="og:locale" content="ar_AR"><meta property="og:locale:alternate" content="tr_TR">
<meta property="og:title" content="${esc(p.name + ' | ' + (p.nameTr || '') + ' | ' + s.storeNameAr)}">
<meta property="og:description" content="${esc(descAr)}">
<meta property="og:url" content="${esc(url)}">
${imgs[0] ? `<meta property="og:image" content="${esc(imgs[0])}">` : ''}
<meta property="product:price:amount" content="${esc(p.price)}"><meta property="product:price:currency" content="TRY">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Marcellus&family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/css/store.css">
<style>
:root{--primary:${esc(s.primary)};--ink:${esc(s.dark)};--cream:${esc(s.cream)}}
.pp{padding-block:40px 70px}.pp .pd{background:#fff;border-radius:24px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.06)}
.crumbs{font-size:14px;color:var(--muted);margin-bottom:18px;display:flex;gap:8px;flex-wrap:wrap}.crumbs a{text-decoration:underline}
.chips-s{display:flex;gap:8px;flex-wrap:wrap}.chips-s span{min-width:48px;height:40px;padding:0 10px;border-radius:10px;border:1.5px solid var(--line);display:grid;place-items:center;font-weight:800}
.tr{margin-top:6px;padding-top:16px;border-top:1px dashed var(--line)}.tr h2{font-size:17px;font-weight:800;margin-bottom:6px}
.pd__thumbs img{cursor:pointer}
</style>
<script type="application/ld+json">${jsonLd(ld)}</script>
</head>
<body style="background:var(--bg-alt)">
<header class="header is-scrolled"><div class="container header__in">
  <a href="../" class="logo"><img src="../assets/img/logo-mark.png" alt="${esc(s.storeName)}"><span><span class="logo__name">${esc(s.storeName)}</span><span class="logo__ar">${esc(s.storeNameAr)}</span></span></a>
  <nav class="nav" style="position:static;width:auto;gap:16px;font-size:15px;transform:none;box-shadow:none;padding:0;background:none;flex-direction:row;z-index:auto"><a href="../">المتجر</a><a href="../#categories">الأقسام</a></nav>
</div></header>
<main class="container pp">
  <nav class="crumbs" aria-label="breadcrumb"><a href="../">الرئيسية</a> › ${cat.name ? `<a href="../#categories">${esc(cat.name)}</a> ›` : ''} <span>${esc(p.name)}</span></nav>
  <article class="pd">
    <div class="pd__gallery">
      <div class="pd__main"><img id="mainImg" src="${esc(shown[0] || '')}" alt="${esc(alt)}" width="800" height="800"></div>
      ${shown.length > 1 ? `<div class="pd__thumbs">${shown.map((u, i) => `<button type="button" onclick="document.getElementById('mainImg').src=this.firstChild.src"><img src="${esc(u)}" alt="${esc(alt + ' ' + (i + 1))}" loading="lazy"></button>`).join('')}</div>` : ''}
    </div>
    <div class="pd__info">
      <nav class="model-nav" aria-label="التنقل بين الموديلات">${modelLinks(p, D)}</nav>
      <span class="card__cat">${esc(cat.name || '')} · <span dir="ltr">${esc(p.code || '')}</span></span>
      <h1 class="pd__name">${esc(p.name)}</h1>
      ${p.nameAr ? `<p style="font-weight:800;font-size:18px">${esc(p.nameAr)}</p>` : ''}
      <div class="pd__price">${money(p.price, s)} ${p.oldPrice > p.price ? `<del>${money(p.oldPrice, s)}</del>` : ''}</div>
      ${out ? '<div class="stock-low">غير متوفر حالياً · Şu anda stokta yok</div>' : ''}
      ${p.description ? `<p class="pd__desc">${esc(p.description)}</p>` : ''}
      ${colors.length ? `<div><div class="opt__label">الألوان · Renkler</div><div class="chips-s">${colors.map(c => `<span>${esc(c)}</span>`).join('')}</div></div>` : ''}
      ${sizes ? `<div><div class="opt__label">مقاسات للاستفسار · Bedenler <span>EU</span></div><div class="chips-s">${(p.sizes || []).map(z => `<span>${esc(z)}</span>`).join('')}</div></div>` : ''}
      ${p.sizePending ? '<p class="muted">المقاس والتوفر يؤكدان قبل الدفع · Numara ve stok teyit edilir.</p>' : ''}
      <div class="pd__actions">
        <a class="btn btn--dark" href="../#product-${encodeURIComponent(p.id)}">اختر المقاس واطلب الآن</a>
        <a class="btn btn--wa" href="${esc(wa)}" target="_blank" rel="noopener">استفسار عبر واتساب</a>
      </div>
      ${(p.nameTr || p.descriptionTr) ? `<section class="tr" lang="tr" dir="ltr" style="text-align:left"><h2>${esc(p.nameTr || p.name)}</h2>${p.descriptionTr ? `<p class="pd__desc">${esc(p.descriptionTr)}</p>` : ''}<p class="muted" style="font-size:14px">Fiyat: ${money(p.price, s)} · Türkiye geneli teslimat · WhatsApp ile sipariş</p></section>` : ''}
      <div class="pd__meta"><span>الشحن ${Number(s.shippingFee) || 0} ليرة لكل طلب · Sipariş başına ${Number(s.shippingFee) || 0} TL kargo</span><span>استبدال المقاس خلال 14 يوماً</span><span>الطلب عبر واتساب</span></div>
    </div>
  </article>
</main>
<footer class="footer" style="padding-top:30px"><div class="container footer__bottom"><span>© ${new Date().getFullYear()} ${esc(s.storeName)} — ${esc(s.storeNameAr)}</span><a href="../">العودة إلى المتجر</a></div></footer>
<script src="../assets/js/metrics.js?v=20261220"></script>
</body>
</html>
`;
  }

  function sitemap(D, base) {
    const today = new Date().toISOString().slice(0, 10);
    const items = (D.products || []).filter(p => p.active !== false);
    const url = (loc, img, pr) => `  <url>\n    <loc>${esc(loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${pr}</priority>\n${img ? `    <image:image><image:loc>${esc(img)}</image:loc></image:image>\n` : ''}  </url>`;
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${url(base, base + 'assets/img/og.jpg', '1.0')}
${items.map(p => url(base + productPath(p), (p.images || [])[0] ? absUrl(p.images[0], base) : '', '0.8')).join('\n')}
</urlset>
`;
  }

  const api = { slug, productPath, productPage, sitemap, isOut, absUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VeloraPages = api;
})(typeof window !== 'undefined' ? window : globalThis);
