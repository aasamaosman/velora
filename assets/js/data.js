/* =========================================================
   VELORA — طبقة البيانات المشتركة (المتجر + لوحة التحكم)
   وضعان:
   1) موقع عادي: البيانات من المتصفح (localStorage) ← ملف data.json ← البيانات الافتراضية
   2) وضع سحابي (داخل Claude Artifact): قاعدة بيانات مشتركة لكل الزوار + تخزين صور
   ========================================================= */
(function () {
  const KEY = 'velora_data_v1';
  const ORDERS_KEY = 'velora_orders_v1';
  const CART_KEY = 'velora_cart_v1';
  const LINKS = Object.assign({ admin: 'admin.html', store: 'index.html', cloud: false }, window.VELORA_LINKS || {});

  const IMG = (name) => `assets/img/shoes/${name}.svg`;
  const SIZES = ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'];

  const DEFAULTS = {
    version: 2,
    updatedAt: 0,
    settings: {
      storeName: 'VELORA',
      storeNameAr: 'فيلورا',
      tagline: 'أناقة في كل خطوة',
      logo: 'assets/img/logo-mark.png',
      logoFull: 'assets/img/logo.png',
      logoText: true,
      whatsapp: '905000000000',
      currency: '₺',
      currencyPosition: 'after',
      primary: '#c29a52',
      dark: '#121110',
      cream: '#f8f1e8',
      shippingFee: 0,
      freeShippingOver: 0,
      phone: '+90 500 000 00 00',
      email: 'info@velora.store',
      address: 'إسطنبول، تركيا',
      workingHours: 'يومياً 10:00 - 22:00',
      instagram: 'https://instagram.com/',
      tiktok: 'https://tiktok.com/',
      facebook: '',
      x: '',
      announcementOn: true,
      announcement: 'شحن مجاني لكل المدن التركية — الدفع بالتحويل البنكي بعد تأكيد توفر المقاس',
      footerText: 'فيلورا متجر متخصص في الأحذية الرياضية والعصرية، نختار لك كل زوج بعناية ليمنحك الراحة والأداء والأناقة في كل خطوة.',
      seoTitle: 'فيلورا VELORA | متجر أحذية رياضية وسنيكرز في تركيا',
      seoDescription: 'تسوّق أحذية رياضية وسنيكرز وأحذية جري وكاجوال من فيلورا. أسعار بالليرة التركية، توصيل لكل المدن التركية، استبدال سهل، والطلب مباشرة عبر واتساب.',
      adminPassHash: ''
    },
    home: {
      heroBadge: 'تشكيلة 2026 الجديدة',
      heroTitle: 'أناقة في',
      heroHighlight: 'كل خطوة',
      heroSubtitle: 'أحذية رياضية وعصرية تجمع بين الراحة والأداء والإطلالة الراقية. من صالة التدريب إلى شوارع المدينة، فيلورا ترافق كل خطوة.',
      heroBtn: 'تسوّق الآن',
      heroBtn2: 'استكشف الأقسام',
      heroImage: IMG('hero'),
      stats: [
        { value: '+5K', label: 'عميل سعيد' },
        { value: '+120', label: 'موديل متوفر' },
        { value: '24h', label: 'تجهيز الطلب' }
      ],
      marquee: 'VELORA • ELEGANCE • COMFORT • RUN • STREET • STYLE',
      shopTitle: 'أحدث المنتجات',
      shopSubtitle: 'اختر مقاسك ولونك واطلب مباشرة عبر واتساب',
      promoOn: true,
      promoBadge: 'عرض محدود',
      promoTitle: 'خصم حتى 30% على تشكيلة الجري',
      promoText: 'استخدم الكود RUN30 عند الطلب واحصل على خصمك فوراً.',
      promoBtn: 'اغتنم العرض',
      promoImage: IMG('promo'),
      features: [
        { icon: 'truck', title: 'شحن مجاني', text: 'توصيل مجاني لجميع المدن التركية' },
        { icon: 'shield', title: 'نؤكد قبل الدفع', text: 'نتحقق من توفر مقاسك أولاً، ثم ترسل التحويل البنكي' },
        { icon: 'refresh', title: 'استبدال سهل', text: 'استبدال المقاس مجاناً خلال 14 يوماً' },
        { icon: 'chat', title: 'دعم مباشر', text: 'فريقنا متاح عبر واتساب للإجابة على استفساراتك' }
      ],
      aboutOn: true,
      aboutTitle: 'قصة فيلورا',
      aboutText: 'بدأت فيلورا بفكرة بسيطة: الحذاء الجيد يغيّر يومك. نختار موديلاتنا من أفضل المصنّعين ونختبرها لنضمن لك الراحة والمتانة والإطلالة العصرية. سواء كنت عدّاءً أو تبحث عن حذاء يومي أنيق، لدينا ما يناسبك.',
      aboutImage: IMG('urban-gold'),
      testimonialsOn: true,
      testimonials: [
        { name: 'عميل تجريبي', city: 'إسطنبول', text: 'مثال على رأي عميل — عدّل أو احذف هذه الآراء من لوحة التحكم وضع آراء عملائك الحقيقية.', rating: 5 },
        { name: 'عميل تجريبي', city: 'أنقرة', text: 'تعامل سريع عبر واتساب والمقاس مضبوط تماماً. (نص تجريبي)', rating: 5 },
        { name: 'عميل تجريبي', city: 'بورصة', text: 'حذاء مريح وخفيف للاستخدام اليومي. (نص تجريبي)', rating: 4 }
      ]
    },
    categories: [
      { id: 'running', name: 'أحذية الجري', image: IMG('cat-running') },
      { id: 'sneakers', name: 'سنيكرز', image: IMG('cat-sneakers') },
      { id: 'training', name: 'تدريب', image: IMG('cat-training') },
      { id: 'casual', name: 'كاجوال', image: IMG('cat-casual') }
    ],
    products: [
      p('v1', 'Velora Pulse Runner', 'running', 2450, 3100, ['pulse-red', 'pulse-black'], [['أحمر', '#e63946'], ['أسود', '#111111']], true, true,
        'حذاء جري خفيف الوزن بنعل مرن يمتص الصدمات، مثالي للمسافات المتوسطة والطويلة. الجزء العلوي من شبك قابل للتهوية.'),
      p('v2', 'Velora Air Street', 'sneakers', 2890, 0, ['street-white', 'street-grey'], [['أبيض', '#f5f5f5'], ['رمادي', '#9ca3af']], true, true,
        'سنيكرز عصري بتصميم نظيف يناسب الإطلالات اليومية، بنعل مريح طوال اليوم.'),
      p('v3', 'Velora Force Trainer', 'training', 2650, 0, ['force-trainer', 'force-black'], [['أبيض/أحمر', '#ef4444'], ['أسود', '#111111']], true, false,
        'مصمم لتمارين الصالة والقوة، قاعدة ثابتة وقبضة ممتازة لكل الحركات.'),
      p('v4', 'Velora Neon Sprint', 'running', 3200, 3800, ['neon-sprint', 'neon-orange'], [['أخضر نيون', '#a3e635'], ['برتقالي', '#f97316']], true, true,
        'حذاء سرعة بنعل ديناميكي لدفعة إضافية في كل خطوة، للسباقات والتدريبات السريعة.'),
      p('v5', 'Velora Classic Low', 'casual', 1890, 0, ['classic-white', 'classic-beige'], [['أبيض', '#ffffff'], ['بيج', '#d6c7a1']], false, false,
        'كلاسيكي منخفض بخامات عالية الجودة، رفيقك المثالي للجينز والإطلالات الكاجوال.'),
      p('v6', 'Velora Urban High', 'sneakers', 3450, 0, ['urban-gold', 'urban-high'], [['أسود/ذهبي', '#c29a52'], ['أسود/أبيض', '#222222']], true, true,
        'سنيكرز عالي الرقبة بطابع الشارع، دعم ممتاز للكاحل وتصميم جريء.'),
      p('v7', 'Velora Trail X', 'training', 2990, 3400, ['trail-blue', 'trail-grey'], [['أزرق', '#2563eb'], ['رمادي', '#6b7280']], false, false,
        'متعدد الاستخدامات للتدريب والمسارات الوعرة، نعل مقاوم للانزلاق.'),
      p('v8', 'Velora Daily Knit', 'casual', 1650, 1990, ['knit-black', 'knit-navy'], [['أسود', '#111111'], ['كحلي', '#1e3a8a']], false, true,
        'حذاء يومي من نسيج محبوك ناعم، خفيف جداً وسهل الارتداء.')
    ],
    coupons: [
      { code: 'RUN30', type: 'percent', value: 30, active: true },
      { code: 'WELCOME', type: 'fixed', value: 200, active: true }
    ]
  };

  function p(id, name, category, price, oldPrice, imgs, colors, featured, isNew, description) {
    return {
      id, code: 'VL-' + (100 + Number(id.slice(1))), name, nameTr: '', descriptionTr: '', alt: '', available: true, category, price, oldPrice, description,
      images: imgs.map(IMG),
      sizes: SIZES.slice(2, 9),
      colors: colors.map(([n, h]) => ({ name: n, hex: h })),
      stock: 25, featured, isNew, active: true, createdAt: 1764460800000
    };
  }

  /* ---------- أدوات ---------- */
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function merge(base, over) {
    if (Array.isArray(base) || Array.isArray(over)) return over !== undefined ? over : base;
    if (typeof base !== 'object' || base === null) return over !== undefined ? over : base;
    const out = { ...base };
    for (const k in over) out[k] = (k in base) ? merge(base[k], over[k]) : over[k];
    return out;
  }
  const ls = {
    get(k) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  /* ---------- السحابة (Claude Artifact) ---------- */
  const Cloud = { on: false, db: null, assets: null, user: null, downloads: null, uid: null, canEdit: false, isOwner: false };
  let cloudInit = null;
  function initCloud() {
    if (cloudInit) return cloudInit;
    cloudInit = (async () => {
      if (!(window.claude && typeof window.claude.use === 'function')) return Cloud;
      const use = (n) => Promise.race([Promise.resolve(window.claude.use(n)).catch(() => null), new Promise(r => setTimeout(() => r(null), 11000))]);
      const [db, user, assets, downloads] = await Promise.all([use('db'), use('user'), use('assets'), use('downloads')]);
      Object.assign(Cloud, { db, user, assets, downloads, on: !!db });
      if (user) {
        try { Cloud.uid = await user.id(); } catch (e) {}
        try { Cloud.canEdit = !!(await user.canEdit()); } catch (e) {}
        try { Cloud.isOwner = !!(await user.isOwner()); } catch (e) {}
      }
      return Cloud;
    })();
    return cloudInit;
  }
  // كتابة واحدة في كل مرة لكل مستند
  const queues = {};
  function queue(path, fn) {
    const prev = queues[path] || Promise.resolve();
    const next = prev.catch(() => {}).then(() => fn(Cloud.db.doc(path)));
    queues[path] = next;
    return next;
  }

  // آخر نسخة منشورة رآها هذا المتصفح (لمعرفة هل نشر جهاز آخر نسخة أحدث)
  let remoteSeen = 0;
  async function load() {
    let data = ls.get(KEY);
    if (!LINKS.cloud) {
      try {
        const r = await fetch('data.json?v=' + Date.now(), { cache: 'no-store' });
        if (r.ok) {
          const remote = await r.json();
          remoteSeen = remote.updatedAt || 0;
          // نسخة هذا المتصفح مبنية على نسخة منشورة معيّنة (basedOn). نأخذ النسخة المنشورة
          // فقط إذا نُشرت بعدها نسخة جديدة فعلاً، وإلا نُبقي تعديلات صاحب المتجر المحفوظة هنا.
          const localBase = data ? (data.basedOn != null ? data.basedOn : data.updatedAt || 0) : -1;
          if (!data || remoteSeen > localBase) data = remote;
        }
      } catch (e) {}
    }
    const out = merge(clone(DEFAULTS), data || {});
    if (out.basedOn == null || out.basedOn < remoteSeen) out.basedOn = remoteSeen;
    return out;
  }

  // يستدعي cb(data) عند وصول بيانات المتجر من السحابة (وعند كل تحديث)
  function watchStore(cb) {
    if (!Cloud.db) return () => {};
    return Cloud.db.doc('store/data').onSnapshot((s) => {
      if (s.exists) cb(merge(clone(DEFAULTS), clone(s.data())), s.metadata);
      else cb(null, s.metadata);
    }, () => cb(undefined));
  }

  // يحفظ محلياً، وفي السحابة إن كانت متاحة. يعيد {ok, cloud, error}
  async function save(data) {
    data.updatedAt = Date.now();
    data.basedOn = Math.max(data.basedOn || 0, remoteSeen);
    const local = ls.set(KEY, data);
    if (Cloud.db) {
      const size = JSON.stringify(data).length;
      if (size > 250000) return { ok: false, error: 'size' };
      try { await queue('store/data', (ref) => ref.set(clone(data))); return { ok: true, cloud: true }; }
      catch (e) { console.error(e); return { ok: false, error: e && e.code === 'quota_exceeded' ? 'quota' : 'cloud' }; }
    }
    return { ok: local, error: local ? null : 'local' };
  }

  function storageUsage() {
    let total = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); total += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch (e) {}
    return { used: total, max: 5 * 1024 * 1024 };
  }

  /* ---------- رفع الصور ---------- */
  function dataUrlToBlob(u) {
    const [head, b64] = u.split(',');
    const type = head.match(/data:([^;]+)/)[1];
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type });
  }
  // يحوّل صورة (dataURL) إلى رابط دائم في السحابة إن أمكن، وإلا يعيدها كما هي
  async function storeImage(dataUrl) {
    if (!Cloud.assets || !String(dataUrl).startsWith('data:')) return dataUrl;
    const r = await Cloud.assets.upload(dataUrlToBlob(dataUrl));
    return '/_blob/' + r.id;
  }

  /* ---------- الطلبات ---------- */
  const Orders = {
    cache: null, subs: new Set(), unsub: null,
    all() { return this.cache || ls.get(ORDERS_KEY) || []; },
    onChange(fn) { this.subs.add(fn); },
    emit() { this.subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); },
    watch() {
      if (!Cloud.db || this.unsub) return;
      this.unsub = Cloud.db.collection('orders').onSnapshot((s) => {
        const out = [];
        s.docs.forEach(d => ((d.data() || {}).list || []).forEach(o => out.push({ ...clone(o), _doc: d.id })));
        out.sort((a, b) => b.date - a.date);
        this.cache = out; this.emit();
      }, (e) => console.warn('orders', e));
    },
    async add(order) {
      if (Cloud.db && Cloud.uid) {
        try {
          await queue('orders/' + Cloud.uid, async (ref) => {
            const s = await ref.get();
            const list = s.exists ? clone((s.data() || {}).list || []) : [];
            list.unshift(order);
            await ref.set({ list: list.slice(0, 150) });
          });
          return 'cloud';
        } catch (e) { console.warn(e); }
      }
      const l = ls.get(ORDERS_KEY) || []; l.unshift(order); ls.set(ORDERS_KEY, l.slice(0, 300)); this.emit();
      return 'local';
    },
    async _edit(id, mutate) {
      const o = this.all().find(x => x.id === id); if (!o) return;
      if (o._doc && Cloud.db) {
        await queue('orders/' + o._doc, async (ref) => {
          const s = await ref.get();
          const list = mutate(clone((s.data() || {}).list || []));
          await ref.set({ list });
        });
      } else { ls.set(ORDERS_KEY, mutate(ls.get(ORDERS_KEY) || [])); this.emit(); }
    },
    update(id, fn) { return this._edit(id, (list) => { const t = list.find(x => x.id === id); if (t) fn(t); return list; }); },
    remove(id) { return this._edit(id, (list) => list.filter(x => x.id !== id)); },
    async clear() {
      if (Cloud.db && this.cache) {
        const docs = [...new Set(this.cache.map(o => o._doc).filter(Boolean))];
        for (const d of docs) await queue('orders/' + d, (ref) => ref.set({ list: [] }));
      }
      ls.set(ORDERS_KEY, []); this.emit();
    }
  };

  const getCart = () => ls.get(CART_KEY) || [];
  const saveCart = (list) => ls.set(CART_KEY, list);

  async function download(content, filename, type) {
    if (Cloud.downloads) {
      try { await Cloud.downloads.save({ filename, data: new Blob([content], { type: type || 'application/json' }) }); return true; }
      catch (e) { return false; }
    }
    const blob = new Blob([content], { type: type || 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  }

  function money(n, s) {
    const v = Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    const c = (s && s.currency) || '₺';
    return (s && s.currencyPosition === 'before') ? `${c} ${v}` : `${v} ${c}`;
  }
  function esc(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid(prefix) { return (prefix || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  // رابط آمن للصور: مسارات محلية، /_blob/، https، أو data:image
  function safeUrl(u) {
    u = String(u || '').trim();
    if (/^(https:\/\/|\/_blob\/|assets\/|data:image\/)/i.test(u)) return u;
    return '';
  }

  const FALLBACK_IMG = IMG('classic-white');

  function applyTheme(s) {
    const root = document.documentElement;
    root.style.setProperty('--primary', s.primary || '#c29a52');
    root.style.setProperty('--cream', s.cream || '#f8f1e8');
    root.style.setProperty('--ink', s.dark || '#121110');
    root.style.setProperty('--on-primary', contrastOn(s.primary || '#c29a52'));
  }
  function contrastOn(hex) {
    const h = String(hex).replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16) || 0;
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 140 ? '#121110' : '#ffffff';
  }

  // نسخة البيانات العامة التي تُنشر على الموقع: بدون أي معلومة حساسة
  function publicData(data) {
    const d = clone(data);
    delete d.settings.adminPassHash;
    delete d.basedOn;
    (d.products || []).forEach(pr => { delete pr.supplierUrl; delete pr.cost; delete pr.extraCost; delete pr.margin; delete pr.supplierNotes; delete pr.checkedAt; });
    return d;
  }
  const isOut = (pr) => pr.available === false || Number(pr.stock) <= 0;

  function markPublished(data) { remoteSeen = Math.max(remoteSeen, data.updatedAt || 0); data.basedOn = data.updatedAt || 0; ls.set(KEY, data); }

  window.Velora = {
    publicData, isOut, markPublished,
    KEY, LINKS, DEFAULTS: clone(DEFAULTS), SIZES, Cloud, initCloud, watchStore, load, save, storageUsage,
    storeImage, Orders, getCart, saveCart, download, money, esc, uid, clone, merge, safeUrl,
    FALLBACK_IMG, applyTheme, ls
  };
})();
