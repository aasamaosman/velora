/* ============ VELORA — لوحة التحكم ============ */
(async function () {
  const V = window.Velora, I = window.ICONS, esc = V.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  let D = await V.load();
  const money = (n) => V.money(n, D.settings);
  V.applyTheme(D.settings);

  const DEFAULT_PASS = 'velora2026';
  const SESSION = 'velora_admin_session';
  const STATUS = {
    new: ['جديد', 'tag--info'], verified: ['تم التحقق من التوفر', 'tag--gold'], paid: ['تم الدفع', 'tag--gold'],
    supplier: ['أُرسل للمورد', 'tag--warn'], shipped: ['تم الشحن', 'tag--warn'],
    delivered: ['تم التسليم', 'tag--ok'], cancelled: ['ملغي', 'tag--danger']
  };
  const st = (k) => STATUS[k] || (k === 'confirmed' ? STATUS.verified : STATUS.new);
  const ALL_SIZES = ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47'];
  const FEATURE_ICONS = { truck: 'شاحنة', shield: 'درع', refresh: 'استبدال', chat: 'محادثة', star: 'نجمة', tag: 'خصم', box: 'صندوق', bolt: 'سرعة', heart: 'قلب', gift: 'هدية', clock: 'ساعة', phone: 'هاتف', money: 'دفع', check: 'صح' };

  /* ======================= أدوات عامة ======================= */
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, p, v) {
    const ks = p.split('.'); let cur = o;
    ks.slice(0, -1).forEach((k, i) => { if (cur[k] == null) cur[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; cur = cur[k]; });
    cur[ks[ks.length - 1]] = v;
  }
  async function persist() {
    const r = await V.save(D);
    if (!r.ok) {
      const msg = {
        size: 'حجم بيانات المتجر كبير جداً — استخدم روابط صور أو قلّل الصور المرفوعة.',
        quota: 'امتلأت مساحة قاعدة البيانات.',
        cloud: 'تعذّر الحفظ في السحابة — تأكد أنك صاحب المتجر أو لديك صلاحية التعديل.',
        local: 'المساحة ممتلئة! قلّل حجم/عدد الصور أو استخدم روابط صور بدلاً من الرفع.'
      }[r.error] || 'تعذّر الحفظ';
      toast(msg, true);
      return false;
    }
    if (!V.Cloud.db && GH.ready()) publish();
    return true;
  }

  /* ---------- النشر المباشر على الموقع عبر GitHub ---------- */
  // إعدادات الربط تُحفظ في هذا المتصفح فقط (ولا تُنشر أبداً داخل data.json)
  const previewCache = new Map();   // معاينة فورية للصور قبل أن ينتهي نشرها
  const GH = {
    cfg() { return Object.assign({ owner: 'aasamaosman', repo: 'velora', branch: 'main', token: '' }, V.ls.get('velora_gh') || {}); },
    ready() { const c = this.cfg(); return !!(c.token && c.owner && c.repo); },
    async api(path, opts = {}, repo) {
      const c = this.cfg();
      const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(repo || c.repo)}${path ? '/' + path : ''}`, {
        ...opts, cache: 'no-store',
        headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }
      });
      if (!r.ok) { const t = await r.json().catch(() => ({})); const e = new Error(t.message || ('HTTP ' + r.status)); e.status = r.status; throw e; }
      return r.status === 204 ? null : r.json();
    },
    async put(path, b64, message) {
      const br = this.cfg().branch || 'main';
      let sha;
      try { sha = (await this.api(`contents/${path}?ref=${encodeURIComponent(br)}`)).sha; } catch (e) { if (e.status !== 404) throw e; }
      return this.api(`contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: b64, branch: br, ...(sha ? { sha } : {}) }) });
    },
    // نشر عدة ملفات في تحديث واحد (البيانات + صفحات المنتجات + خريطة الموقع)
    async commit(files, message, removePrefix) {
      const br = this.cfg().branch || 'main';
      const ref = await this.api(`git/ref/heads/${br}`);
      const base = ref.object.sha;
      const baseCommit = await this.api(`git/commits/${base}`);
      const entries = files.map(f => ({ path: f.path, mode: '100644', type: 'blob', content: f.content }));
      if (removePrefix) {
        // حذف صفحات المنتجات التي لم تعد موجودة
        try {
          const old = await this.api(`contents/${removePrefix}?ref=${encodeURIComponent(br)}`);
          const keep = new Set(files.map(f => f.path));
          (Array.isArray(old) ? old : []).forEach(o => { if (o.type === 'file' && !keep.has(o.path)) entries.push({ path: o.path, mode: '100644', type: 'blob', sha: null }); });
        } catch (e) { if (e.status !== 404) throw e; }
      }
      const tree = await this.api('git/trees', { method: 'POST', body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: entries }) });
      const commit = await this.api('git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [base] }) });
      await this.api(`git/refs/heads/${br}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha }) });
    },
    q: Promise.resolve(),
    run(fn) { this.q = this.q.catch(() => {}).then(fn); return this.q; },
    async uploadImage(dataUrl) {
      const m = String(dataUrl).match(/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,(.+)$/);
      if (!m) return dataUrl;
      const ext = { jpeg: 'jpg', 'svg+xml': 'svg' }[m[1]] || m[1];
      const path = `assets/uploads/${V.uid('img')}.${ext}`;
      await this.run(() => this.put(path, m[2], 'رفع صورة من لوحة التحكم'));
      previewCache.set(path, dataUrl);
      return path;
    }
  };
  const ghError = (e) => e.status === 401 ? 'رمز الوصول غير صحيح أو منتهي الصلاحية' : e.status === 403 ? 'رمز الوصول لا يملك صلاحية الكتابة على المستودع' : e.status === 404 ? 'لم يتم العثور على المستودع — تأكد من الاسم وصلاحيات الرمز' : (e.message || 'خطأ في الاتصال');
  function setPub(state, extra) {
    const el = $('#pubState'); if (!el) return;
    const map = {
      off: ['tag--off', 'النشر المباشر غير مفعّل'], busy: ['tag--warn', 'جاري النشر على الموقع...'],
      ok: ['tag--ok', 'تم النشر — يظهر للزوار خلال 1-2 دقيقة'], err: ['tag--danger', 'فشل النشر: ' + (extra || '')]
    };
    const [cls, txt] = map[state];
    el.className = 'tag ' + cls; el.textContent = txt; el.title = txt;
  }
  let pubTimer;
  function publish() {
    // تجميع التعديلات المتتالية في نشرة واحدة
    clearTimeout(pubTimer); setPub('busy');
    return new Promise((resolve) => {
      pubTimer = setTimeout(async () => {
        try {
          await GH.run(() => GH.commit(siteFiles(), 'تحديث المتجر من لوحة التحكم', 'p'));
          V.ls.set('velora_published_at', D.updatedAt);
          V.markPublished(D);
          setPub('ok'); resolve(true);
        } catch (e) { setPub('err', ghError(e)); toast('تم الحفظ على جهازك، لكن فشل النشر على الموقع: ' + ghError(e), true); resolve(false); }
      }, 1200);
    });
  }
  // ملفات الموقع العامة: البيانات (بدون أي معلومة خاصة) + صفحة لكل منتج + خريطة الموقع
  function siteFiles() {
    const pub = V.publicData(D);
    const base = 'https://velora-two-ruby.vercel.app/';
    const files = [{ path: 'data.json', content: JSON.stringify(pub, null, 1) }, { path: 'sitemap.xml', content: VeloraPages.sitemap(pub, base) }];
    pub.products.filter(x => x.active !== false).forEach(x => files.push({ path: VeloraPages.productPath(x), content: VeloraPages.productPage(x, pub, base) }));
    return files;
  }

  /* ---------- البيانات الخاصة: روابط الموردين، أسعار الشراء، الطلبات ----------
     تُحفظ في مستودع GitHub خاص (velora-store) ولا تدخل أبداً في ملفات الموقع العامة */
  const PRIV_KEY = 'velora_private_v1';
  const PRIV_DEFAULT = { products: {}, orders: [], settings: { defaultMargin: 250, defaultExtra: 0, iban: '', bankName: '', accountHolder: '' }, adminPassHash: '', updatedAt: 0 };
  const PV = {
    data: V.merge(V.clone(PRIV_DEFAULT), V.ls.get(PRIV_KEY) || {}),
    sha: null, synced: false,
    repo() { return GH.cfg().privateRepo || 'velora-store'; },
    on() { return GH.ready() && GH.cfg().privateOn === true; },
    get(id) { return this.data.products[id] || {}; },
    decode(r) { return JSON.parse(decodeURIComponent(escape(atob(String(r.content).replace(/\n/g, ''))))); },
    async pull() {
      if (!this.on()) return;
      try {
        const r = await GH.api('contents/private.json', {}, this.repo());
        this.sha = r.sha;
        const remote = this.decode(r);
        if ((remote.updatedAt || 0) >= (this.data.updatedAt || 0)) this.data = V.merge(V.clone(PRIV_DEFAULT), remote);
        else await this.push();
        V.ls.set(PRIV_KEY, this.data); this.synced = true;
      } catch (e) {
        if (e.status === 404 && (await GH.api('', {}, this.repo()).then(() => true, () => false))) { this.sha = null; await this.push(); this.synced = true; }
        else throw e;
      }
    },
    save() {
      this.data.updatedAt = Date.now();
      V.ls.set(PRIV_KEY, this.data);
      if (!this.on()) return Promise.resolve(true);
      return this.push().then(() => true, (e) => { toast('حُفظ على جهازك، لكن فشل حفظ البيانات الخاصة في GitHub: ' + ghError(e), true); return false; });
    },
    push() {
      return GH.run(async () => {
        const body = { message: 'تحديث البيانات الخاصة', content: btoa(unescape(encodeURIComponent(JSON.stringify(this.data)))) };
        const put = () => GH.api('contents/private.json', { method: 'PUT', body: JSON.stringify({ ...body, ...(this.sha ? { sha: this.sha } : {}) }) }, this.repo());
        let r;
        try { r = await put(); }
        catch (e) {
          if (e.status !== 409 && e.status !== 422) throw e;
          const cur = await GH.api('contents/private.json', {}, this.repo()).catch(() => null);
          this.sha = cur ? cur.sha : null; r = await put();
        }
        this.sha = r.content.sha;
      });
    }
  };
  // Private GitHub pages are accessible only to repository members.
  function supplierPage(code) {
    if (!/^VL-\d+$/.test(String(code || ''))) return '';
    const c = GH.cfg();
    return 'https://github.com/' + encodeURIComponent(c.owner || 'aasamaosman') + '/' + encodeURIComponent(c.privateRepo || 'velora-store') + '/blob/' + encodeURIComponent(c.branch || 'main') + '/suppliers/' + encodeURIComponent(code) + '.md';
  }
  async function syncSupplierPage(product, pr) {
    if (!PV.on() || !supplierPage(product.code) || !/^https?:\/\//i.test(pr.supplierUrl || '')) return;
    const path = 'suppliers/' + product.code + '.md';
    const title = String(product.nameTr || product.name || '').replace(/[\r\n]/g, ' ');
    const url = pr.supplierUrl.replace(/\(/g, '%28').replace(/\)/g, '%29');
    const md = '# ' + product.code + ' — ' + title + '\n\n[فتح صفحة الحذاء لدى المورد](' + url + ')\n\n- تكلفة مرجعية: ' + (pr.cost === '' ? 'غير مسجلة' : pr.cost + ' TL') + '\n- تحقق من السعر والمقاس والتوفر والشحن قبل الشراء.\n';
    const content = btoa(unescape(encodeURIComponent(md)));
    let sha;
    try { sha = (await GH.api('contents/' + path + '?ref=' + encodeURIComponent(GH.cfg().branch || 'main'), {}, PV.repo())).sha; }
    catch (e) { if (e.status !== 404) throw e; }
    await GH.api('contents/' + path, { method: 'PUT', body: JSON.stringify({ message: 'Update supplier page ' + product.code, content, branch: GH.cfg().branch || 'main', ...(sha ? { sha } : {}) }) }, PV.repo());
  }
  // الطلبات: في وضع Claude السحابي من قاعدة البيانات، وإلا من البيانات الخاصة
  const PO = {
    all() { return PV.data.orders; },
    async add(o) { if (PV.data.orders.some(x => x.id === o.id)) return false; PV.data.orders.unshift(o); await PV.save(); return true; },
    async update(id, fn) { const o = PV.data.orders.find(x => x.id === id); if (o) { fn(o); o.updatedAt = Date.now(); await PV.save(); } },
    async remove(id) { PV.data.orders = PV.data.orders.filter(x => x.id !== id); await PV.save(); },
    async clear() { PV.data.orders = []; await PV.save(); }
  };
  const OS = () => (V.Cloud.db ? V.Orders : PO);
  // تكلفة المنتج وربحه من البيانات الخاصة
  function costOf(pid) { const x = PV.get(pid); return x.cost != null && x.cost !== '' ? Number(x.cost) + Number(x.extraCost || 0) : null; }
  function itemCost(i) { return i.cost != null ? Number(i.cost) : costOf(i.pid); }
  function orderProfit(o) {
    let known = true;
    const cost = o.items.reduce((sum, i) => { const c = itemCost(i); if (c == null) known = false; return sum + (c || 0) * i.qty; }, 0);
    return { cost, profit: (o.subtotal - (o.discount || 0)) - cost, known };
  }
  function nextCode() {
    const n = D.products.map(x => parseInt(String(x.code || '').replace(/\D/g, ''), 10)).filter(x => !isNaN(x));
    return 'VL-' + ((n.length ? Math.max(...n) : 100) + 1);
  }

  // حفظ الصور: السحابة (Artifact) ← GitHub ← داخل البيانات
  async function storeImg(dataUrl) {
    if (V.Cloud.assets) return V.storeImage(dataUrl);
    if (GH.ready()) return GH.uploadImage(dataUrl);
    return dataUrl;
  }
  const pv = (v) => previewCache.get(v) || v;
  // نافذة تأكيد مخصصة (بديل confirm)
  function ask(msg, okText = 'تأكيد', danger = true) {
    return new Promise((resolve) => {
      const o = document.createElement('div');
      o.className = 'overlay'; o.style.zIndex = 250;
      o.innerHTML = `<div class="modal sm" role="alertdialog"><div class="modal__body" style="padding-top:26px">
        <p style="font-weight:700;font-size:16px;white-space:pre-line">${esc(msg)}</p></div>
        <div class="modal__foot"><button class="btn btn--light" data-no>إلغاء</button><button class="btn ${danger ? 'btn--danger' : 'btn--gold'}" data-yes>${esc(okText)}</button></div></div>`;
      document.body.appendChild(o);
      const done = (v) => { o.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
      document.addEventListener('keydown', key, true);
      o.querySelector('[data-yes]').onclick = () => done(true);
      o.querySelector('[data-no]').onclick = () => done(false);
      o.addEventListener('mousedown', (e) => { if (e.target === o) done(false); });
      setTimeout(() => o.querySelector('[data-yes]').focus(), 30);
    });
  }
  const STORE_T = V.LINKS.cloud ? '' : 'target="_blank"';
  const productLink = (id) => (V.LINKS.cloud ? '#product-' : V.LINKS.store + '#product-') + encodeURIComponent(id);
  let tt;
  function toast(msg, err) {
    const t = $('#toast');
    t.className = 'toast' + (err ? ' err' : '');
    t.innerHTML = (err ? I.alert : I.check) + `<span>${esc(msg)}</span>`;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), err ? 4500 : 2400);
  }
  const fmtDate = (ts) => new Date(ts).toLocaleString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const catName = (id) => (D.categories.find(c => c.id === id) || {}).name || '—';
  const imgSrc = (s) => esc(pv(s) || V.FALLBACK_IMG);
  window.V_FALLBACK = V.FALLBACK_IMG;
  const IMG_ERR = `onerror="this.onerror=null;this.src=V_FALLBACK"`;

  /* ---------- الصور: ضغط + رفع ---------- */
  function pickFiles(multiple) {
    return new Promise(res => {
      const inp = $('#hiddenFile');
      inp.multiple = !!multiple; inp.value = '';
      inp.onchange = () => res([...inp.files]);
      inp.click();
    });
  }
  function compress(file, { max = 1200, q = 0.82, alpha = false } = {}) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) return reject(new Error('ليس ملف صورة'));
      if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        const keepAlpha = alpha && (file.type === 'image/png' || file.type === 'image/webp');
        if (!keepAlpha) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(keepAlpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', q));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذر قراءة الصورة')); };
      img.src = url;
    });
  }

  function imgField(path, value, opts = {}) {
    const isData = String(value || '').startsWith('data:');
    return `<div class="imgf" data-img="${esc(path)}" data-alpha="${opts.alpha ? 1 : 0}" data-max="${opts.max || 1200}">
      <div class="imgf__prev ${opts.alpha ? 'contain' : ''}" style="${value ? `background-image:url(&quot;${esc(pv(value))}&quot;)` : ''}">${value ? '' : I.image}</div>
      <div class="imgf__side">
        <div class="imgf__btns">
          <button type="button" class="btn btn--light btn--sm" data-img-up>${I.upload} رفع صورة</button>
          <button type="button" class="btn btn--danger btn--sm" data-img-rm ${value ? '' : 'hidden'}>${I.trash} حذف</button>
        </div>
        <input class="input" data-img-url placeholder="أو الصق رابط صورة https://..." value="${isData ? '' : esc(value || '')}">
        <small class="muted">${isData ? 'صورة مرفوعة ✓ — ' : ''}يمكنك أيضاً سحب الصورة وإفلاتها هنا</small>
        <input type="hidden" data-bind="${esc(path)}" value="${esc(value || '')}">
      </div>
    </div>`;
  }
  function bindImgFields(root, onChange) {
    $$('.imgf', root).forEach(box => {
      const hidden = $('[data-bind]', box), prev = $('.imgf__prev', box), rm = $('[data-img-rm]', box), url = $('[data-img-url]', box), note = $('small', box);
      const opts = { alpha: box.dataset.alpha === '1', max: +box.dataset.max };
      const set = (v, uploaded) => {
        hidden.value = v;
        prev.style.backgroundImage = v ? `url("${pv(v)}")` : '';
        prev.innerHTML = v ? '' : I.image;
        rm.hidden = !v;
        if (uploaded) url.value = '';
        note.textContent = (uploaded ? 'صورة مرفوعة ✓ — ' : '') + 'يمكنك أيضاً سحب الصورة وإفلاتها هنا';
        onChange && onChange();
      };
      const handle = async (file) => {
        try { box.classList.add('drag'); set(await storeImg(await compress(file, opts)), true); } catch (e) { toast((e && e.message) || 'تعذّر رفع الصورة', true); } finally { box.classList.remove('drag'); }
      };
      $('[data-img-up]', box).onclick = async () => { const [f] = await pickFiles(false); if (f) handle(f); };
      rm.onclick = () => { url.value = ''; set(''); };
      url.onchange = () => set(url.value.trim());
      box.ondragover = (e) => { e.preventDefault(); box.classList.add('drag'); };
      box.ondragleave = () => box.classList.remove('drag');
      box.ondrop = (e) => { e.preventDefault(); box.classList.remove('drag'); const f = e.dataTransfer.files[0]; if (f) handle(f); };
    });
  }

  function collect(root, target) {
    $$('[data-bind]', root).forEach(el => {
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.dataset.type === 'number') v = el.value === '' ? 0 : Number(el.value);
      else v = el.value;
      setPath(target, el.dataset.bind, v);
    });
  }

  // حقول النماذج
  const F = {
    text: (path, label, val, o = {}) => `<div class="field ${o.full ? 'full' : ''}"><label>${label}</label>
      <input class="input" data-bind="${path}" value="${esc(val ?? '')}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.dir ? `dir="${o.dir}"` : ''}>${o.hint ? `<small>${o.hint}</small>` : ''}</div>`,
    num: (path, label, val, o = {}) => `<div class="field ${o.full ? 'full' : ''}"><label>${label}</label>
      <input class="input" type="number" min="0" step="any" data-type="number" data-bind="${path}" value="${esc(val ?? 0)}">${o.hint ? `<small>${o.hint}</small>` : ''}</div>`,
    area: (path, label, val, o = {}) => `<div class="field ${o.full !== false ? 'full' : ''}"><label>${label}</label>
      <textarea class="textarea" rows="${o.rows || 3}" data-bind="${path}">${esc(val ?? '')}</textarea>${o.hint ? `<small>${o.hint}</small>` : ''}</div>`,
    sw: (path, label, val, hint) => `<label class="switch"><span>${label}${hint ? `<small class="muted">${hint}</small>` : ''}</span><input type="checkbox" data-bind="${path}" ${val ? 'checked' : ''}></label>`,
    color: (path, label, val) => `<div class="field"><label>${label}</label><div class="color-in">
      <input type="color" value="${esc(val)}" data-sync="${path}"><input class="input" data-bind="${path}" value="${esc(val)}" dir="ltr"></div></div>`,
    img: (path, label, val, o = {}) => `<div class="field ${o.full !== false ? 'full' : ''}"><span class="lbl">${label}</span>${imgField(path, val, o)}${o.hint ? `<small>${o.hint}</small>` : ''}</div>`,
    select: (path, label, val, options, o = {}) => `<div class="field ${o.full ? 'full' : ''}"><label>${label}</label>
      <select class="select" data-bind="${path}">${Object.entries(options).map(([k, t]) => `<option value="${esc(k)}" ${String(val) === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`
  };
  const card = (title, icon, body, extra = '', desc = '') => `<section class="card"><div class="card__head"><h3>${I[icon] || ''} ${title}</h3>${extra}${desc ? `<p>${desc}</p>` : ''}</div><div class="card__body">${body}</div></section>`;

  /* ======================= المصادقة ======================= */
  async function hash(s) {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('velora::' + s));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    } catch (e) { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return 'h' + h; }
  }
  const passHash = () => PV.data.adminPassHash || D.settings.adminPassHash || '';
  async function checkPass(p) { return passHash() ? (await hash(p)) === passHash() : p === DEFAULT_PASS; }

  function showLogin() {
    $('#app').hidden = true; $('#login').hidden = false;
    $('#loginHint').innerHTML = (passHash() ? '' : `كلمة المرور الافتراضية: <b dir="ltr">${DEFAULT_PASS}</b> — غيّرها من الإعدادات`)
      + (V.Cloud.db && !V.Cloud.canEdit ? '<br><span style="color:var(--danger)">ملاحظة: حسابك لا يملك صلاحية التعديل — يمكنك التصفح فقط ولن تُحفظ التغييرات.</span>' : '');
    setTimeout(() => $('#loginPass').focus(), 50);
  }
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    if (await checkPass($('#loginPass').value)) {
      try { sessionStorage.setItem(SESSION, '1'); } catch (e) {} $('#loginPass').value = ''; startApp();
    } else {
      const c = $('.login__card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
      toast('كلمة المرور غير صحيحة', true);
    }
  };

  /* ======================= التنقل ======================= */
  const VIEWS = {
    dashboard: { title: 'نظرة عامة', sub: 'ملخص أداء متجرك', icon: 'grid', grp: 'المتجر', render: viewDashboard },
    orders: { title: 'الطلبات', sub: 'من واتساب إلى المورد إلى الزبون', icon: 'receipt', grp: 'المتجر', render: viewOrders },
    traffic: { title: 'زيارات ومسار الطلب', sub: 'بيانات الزيارات والسلة ونقرات واتساب', icon: 'chart', grp: 'المتجر', render: root => window.VeloraTrafficAdmin.render(root, D, persist) },
    analytics: { title: 'التحليلات', sub: 'المبيعات والأرباح وأداء المنتجات', icon: 'chart', grp: 'المتجر', render: viewAnalytics },
    products: { title: 'المنتجات', sub: 'إضافة وتعديل الأحذية والأسعار والصور', icon: 'box', grp: 'المتجر', render: viewProducts },
    categories: { title: 'الأقسام', sub: 'تنظيم المنتجات في أقسام', icon: 'layout', grp: 'المتجر', render: viewCategories },
    coupons: { title: 'أكواد الخصم', sub: 'إنشاء كوبونات للعملاء', icon: 'tag', grp: 'المتجر', render: viewCoupons },
    home: { title: 'محتوى الصفحة الرئيسية', sub: 'عدّل النصوص والصور والأقسام الظاهرة', icon: 'home', grp: 'التصميم والمحتوى', render: viewHome },
    settings: { title: 'إعدادات المتجر', sub: 'الهوية، الألوان، التواصل، الشحن، الأمان', icon: 'settings', grp: 'التصميم والمحتوى', render: viewSettings },
    backup: { title: 'النشر والنسخ الاحتياطي', sub: 'انشر تعديلاتك للزوار واحفظ نسخة من بياناتك', icon: 'database', grp: 'النظام', render: viewBackup }
  };
  let current = 'dashboard', dirty = false;

  function renderNav() {
    const newOrders = OS().all().filter(o => o.status === 'new').length;
    let html = '', grp = '';
    for (const [k, v] of Object.entries(VIEWS)) {
      if (v.grp !== grp) { grp = v.grp; html += `<div class="grp">${grp}</div>`; }
      html += `<a href="#" data-go="${k}" class="side__link ${k === current ? 'is-active' : ''}">${I[v.icon]} ${v.title}${k === 'orders' && newOrders ? `<span class="count">${newOrders}</span>` : ''}</a>`;
    }
    $('#sideNav').innerHTML = html;
  }
  async function nav(k, force) {
    k = VIEWS[k] ? k : 'dashboard';
    if (dirty && (k !== current || force)) {
      if (!(await ask('لديك تعديلات غير محفوظة. هل تريد المغادرة بدون حفظ؟', 'مغادرة بدون حفظ'))) return;
    }
    dirty = false;
    current = k;
    const v = VIEWS[current];
    $('#viewTitle').textContent = v.title; $('#viewSub').textContent = v.sub;
    $('#viewActions').innerHTML = '';
    $('#view').onclick = null;
    renderNav();
    v.render($('#view'));
    window.scrollTo(0, 0);
    closeSide();
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-go]');
    if (a) { e.preventDefault(); nav(a.dataset.go); }
  });
  const go = () => nav(current, true);
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  function closeSide() { $('#side').classList.remove('open'); $('#sideBackdrop').classList.remove('open'); }
  $('#sideToggle').onclick = () => { $('#side').classList.add('open'); $('#sideBackdrop').classList.add('open'); };
  $('#sideBackdrop').onclick = closeSide;

  function actions(html) { $('#viewActions').innerHTML = html; }

  /* ======================= Modal ======================= */
  function openModal(title, body, foot, size) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = body;
    $('#modalFoot').innerHTML = foot || '';
    $('#modalBox').className = 'modal' + (size ? ' ' + size : '');
    $('#modal').hidden = false; document.body.style.overflow = 'hidden';
    $('#modalBody').scrollTop = 0;
  }
  function closeModal() { $('#modal').hidden = true; document.body.style.overflow = ''; }
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
  $('[data-close-modal]').onclick = closeModal;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  /* ======================= لوحة المعلومات ======================= */
  function viewDashboard(root) {
    const orders = OS().all();
    const valid = orders.filter(o => o.status !== 'cancelled');
    const revenue = valid.reduce((s, o) => s + (o.total || 0), 0);
    const prods = D.products;
    const low = prods.filter(p => V.isOut(p) || !PV.get(p.id).supplierUrl);
    const usage = V.storageUsage(); const pct = Math.min(100, usage.used / usage.max * 100);
    actions(`<a href="${V.LINKS.store}" ${STORE_T} class="btn btn--light">${I.eye} معاينة المتجر</a><a href="#" class="btn btn--gold" data-new-product>${I.plus} منتج جديد</a>`);

    root.innerHTML = `<div class="stack">
      ${!passHash() ? `<div class="notice">${I.alert}<div><strong>تنبيه أمني:</strong> أنت تستخدم كلمة المرور الافتراضية. <a href="#" data-go="settings" style="text-decoration:underline">غيّرها الآن من الإعدادات</a>.</div></div>` : ''}
      ${!D.settings.whatsapp || D.settings.whatsapp === '905000000000' ? `<div class="notice">${I.whatsapp}<div><strong>أضف رقم واتساب المتجر</strong> حتى تصلك الطلبات. <a href="#" data-go="settings" style="text-decoration:underline">اذهب للإعدادات</a>.</div></div>` : ''}
      ${!V.Cloud.db && GH.ready() && !PV.on() ? `<div class="notice">${I.lock}<div><strong>روابط الموردين والطلبات محفوظة على هذا الجهاز فقط.</strong> أنشئ المستودع الخاص velora-store واربطه لتُحفظ بأمان وتظهر على كل أجهزتك. <a href="#" data-go="backup" style="text-decoration:underline">اربطه الآن</a>.</div></div>` : ''}
      ${!V.Cloud.db && !GH.ready() ? `<div class="notice notice--info">${I.upload}<div><strong>تعديلاتك الآن تُحفظ على هذا الجهاز فقط.</strong> اربط لوحة التحكم بموقعك مرة واحدة لتُنشر التعديلات للزوار تلقائياً. <a href="#" data-go="backup" style="text-decoration:underline">اربطها الآن</a>.</div></div>` : ''}
      <div class="stats">
        ${stat('money', money(revenue), 'إجمالي المبيعات')}
        ${stat('chart', money(valid.reduce((t, o) => { const pf = orderProfit(o); return t + (pf.known ? pf.profit : 0); }, 0)), 'صافي الربح')}
        ${stat('receipt', orders.filter(o => o.status === 'new').length, `طلب جديد بانتظارك (من ${orders.length})`)}
        ${stat('box', `${prods.filter(p => p.active !== false).length} / ${prods.length}`, 'منتج ظاهر في المتجر')}
      </div>
      <div class="cols">
        <div class="stack">
          <section class="card"><div class="card__head"><h3>${I.receipt} أحدث الطلبات</h3><a href="#" data-go="orders" class="btn btn--light btn--sm">عرض الكل</a></div>
            ${orders.length ? `<div class="list-mini">${orders.slice(0, 6).map(o => `<div>
              <div class="grow"><strong>${esc(o.customer.name)} <span class="muted" style="font-weight:500">· ${esc(o.customer.city)}</span></strong><small class="muted">${esc(o.id)} · ${fmtDate(o.date)}</small></div>
              <span class="tag ${st(o.status)[1]}">${st(o.status)[0]}</span><strong>${money(o.total)}</strong></div>`).join('')}</div>`
              : `<div class="empty">${I.receipt}<p>لا توجد طلبات بعد. عندما يطلب عميل ستظهر هنا.</p></div>`}
          </section>
          <section class="card"><div class="card__head"><h3>${I.alert} منتجات تحتاج انتباهك</h3></div>
            ${low.length ? `<div class="list-mini">${low.slice(0, 6).map(p => `<div>
              <img class="thumb" src="${imgSrc((p.images || [])[0])}" ${IMG_ERR} alt="">
              <div class="grow"><strong class="pname">${esc(p.name)}</strong><small class="muted">${esc(catName(p.category))}</small></div>
              <span class="tag ${V.isOut(p) ? 'tag--danger' : 'tag--warn'}">${V.isOut(p) ? 'غير متوفر' : 'بدون رابط مورد'}</span>
              <button class="icon-btn" data-edit="${esc(p.id)}">${I.edit}</button></div>`).join('')}</div>`
              : `<div class="empty">${I.check}<p>كل المنتجات متوفرة ولها رابط مورد</p></div>`}
          </section>
        </div>
        <div class="stack">
          ${card('إجراءات سريعة', 'bolt', `<div class="quick">
            <button data-new-product>${I.plus} إضافة منتج</button>
            <a href="#" data-go="home">${I.image} تعديل الصفحة الرئيسية</a>
            <a href="#" data-go="settings">${I.settings} الإعدادات والألوان</a>
            <a href="#" data-go="backup">${I.upload} نشر التعديلات</a></div>`)}
          ${V.Cloud.db ? card('التخزين السحابي', 'database', `<div class="notice notice--ok">${I.check}<div>متصل — الصور المرفوعة تُحفظ في السحابة والتعديلات تظهر لجميع الزوار فوراً.</div></div>`) : card('مساحة التخزين', 'database', `<div class="meter"><i style="width:${pct}%"></i></div>
            <small class="muted">${(usage.used / 1024 / 1024).toFixed(2)} MB من ~5 MB مستخدمة (${pct.toFixed(0)}%)</small>
            <p class="muted" style="font-size:13px;margin-top:10px">الصور المرفوعة تُضغط تلقائياً. لتوفير المساحة يمكنك استخدام روابط صور خارجية.</p>`)}
          ${card('ملخص المتجر', 'layout', `<dl class="kv">
            <dt>الأقسام</dt><dd>${D.categories.length}</dd>
            <dt>الكوبونات</dt><dd>${(D.coupons || []).filter(c => c.active).length} فعال</dd>
            <dt>رسوم الشحن</dt><dd>${money(D.settings.shippingFee)}</dd>
            <dt>شحن مجاني فوق</dt><dd>${D.settings.freeShippingOver ? money(D.settings.freeShippingOver) : '—'}</dd>
            <dt>آخر تعديل</dt><dd>${fmtDate(D.updatedAt)}</dd></dl>`)}
        </div>
      </div></div>`;

    $$('[data-new-product]').forEach(b => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); productModal(null, () => viewDashboard(root)); });
    $$('[data-edit]', root).forEach(b => b.onclick = () => productModal(D.products.find(p => p.id === b.dataset.edit), () => viewDashboard(root)));
  }
  const stat = (icon, val, label) => `<div class="card stat"><div class="stat__icon">${I[icon]}</div><div><strong>${val}</strong><span>${label}</span></div></div>`;

  /* ======================= التحليلات ======================= */
  let aRange = 30;
  function viewAnalytics(root) {
    const now = Date.now(), DAY = 864e5;
    const all = OS().all();
    const inRange = all.filter(o => aRange === 0 || o.date >= now - aRange * DAY);
    const valid = inRange.filter(o => o.status !== 'cancelled');
    const sales = valid.reduce((t, o) => t + (o.subtotal - (o.discount || 0)), 0);
    let profit = 0, profitKnown = 0;
    valid.forEach(o => { const pf = orderProfit(o); if (pf.known) { profit += pf.profit; profitKnown++; } });
    const done = inRange.filter(o => o.status === 'delivered').length, canc = inRange.filter(o => o.status === 'cancelled').length;
    const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';

    // سلسلة زمنية: يومية حتى 31 يوماً، أسبوعية بعدها
    const span = aRange || Math.max(30, Math.ceil((now - Math.min(now, ...all.map(o => o.date))) / DAY) + 1);
    const step = span > 31 ? 7 : 1, buckets = [];
    for (let t = now - span * DAY; t <= now; t += step * DAY) buckets.push({ t, sales: 0, profit: 0, n: 0 });
    valid.forEach(o => { const b = buckets[Math.min(buckets.length - 1, Math.max(0, Math.floor((o.date - (now - span * DAY)) / (step * DAY))))]; b.sales += o.subtotal - (o.discount || 0); b.n++; const pf = orderProfit(o); if (pf.known) b.profit += pf.profit; });
    const maxB = Math.max(1, ...buckets.map(b => b.sales));
    const dfmt = (t) => new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });

    // المنتجات، المدن، المقاسات
    const prodMap = {}, cityMap = {}, sizeMap = {};
    valid.forEach(o => {
      cityMap[o.customer.city || '—'] = (cityMap[o.customer.city || '—'] || 0) + 1;
      o.items.forEach(i => {
        const k = i.pid || i.name; const c = itemCost(i);
        const e = prodMap[k] || (prodMap[k] = { name: i.name, code: i.code, qty: 0, sales: 0, profit: 0, known: true });
        e.qty += i.qty; e.sales += i.price * i.qty; if (c == null) e.known = false; else e.profit += (i.price - c) * i.qty;
        if (i.size) sizeMap[i.size] = (sizeMap[i.size] || 0) + i.qty;
      });
    });
    const top = Object.values(prodMap).sort((a, b) => b.qty - a.qty).slice(0, 8);
    const bars = (obj, n = 6) => { const arr = Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n); const m = Math.max(1, ...arr.map(x => x[1]));
      return arr.length ? `<div class="hbars">${arr.map(([k, v]) => `<div><span>${esc(k)}</span><i style="width:${v / m * 100}%"></i><b>${v}</b></div>`).join('')}</div>` : '<p class="muted">لا توجد بيانات بعد</p>'; };
    const statusCounts = {}; inRange.forEach(o => { const l = st(o.status)[0]; statusCounts[l] = (statusCounts[l] || 0) + 1; });

    // تنبيهات المورد: منتجات بلا رابط أو لم يُتحقق منها منذ أكثر من 7 أيام
    const stale = D.products.filter(x => x.active !== false).map(x => ({ x, pr: PV.get(x.id) }))
      .filter(({ pr }) => !pr.supplierUrl || !pr.checkedAt || (now - new Date(pr.checkedAt).getTime()) > 7 * DAY);

    actions(`<div class="toolbar">${[[7, '7 أيام'], [30, '30 يوماً'], [90, '3 أشهر'], [0, 'الكل']].map(([v, t]) => `<button class="btn btn--sm ${aRange === v ? 'btn--primary' : 'btn--light'}" data-r="${v}">${t}</button>`).join('')}</div>`);
    root.innerHTML = `<div class="stack">
      <div class="stats">
        ${stat('money', money(sales), 'المبيعات (بدون الملغاة)')}
        ${stat('chart', profitKnown ? money(profit) : '—', 'صافي الربح' + (profitKnown < valid.length ? ` (${profitKnown} من ${valid.length} طلب)` : ''))}
        ${stat('receipt', inRange.length, `طلب · متوسط ${valid.length ? money(sales / valid.length) : '—'}`)}
        ${stat('check', pct(done, inRange.length), `تم تسليمها · ملغاة ${pct(canc, inRange.length)}`)}
      </div>
      ${card('المبيعات والأرباح عبر الزمن', 'chart', `<div class="vchart">${buckets.map(b => `<div title="${dfmt(b.t)} — مبيعات ${money(b.sales)} · ربح ${money(b.profit)} · ${b.n} طلب">
          <i style="height:${b.sales / maxB * 100}%"></i><em style="height:${Math.max(0, b.profit) / maxB * 100}%"></em></div>`).join('')}</div>
        <div class="vchart__x"><span>${dfmt(buckets[0].t)}</span><span>${dfmt(now)}</span></div>
        <div class="legend"><span><i></i> المبيعات</span><span><i class="p"></i> الربح</span><span class="muted">${step === 7 ? 'كل عمود = أسبوع' : 'كل عمود = يوم'}</span></div>`)}
      <div class="cols">
        ${card('المنتجات الأكثر مبيعاً', 'box', top.length ? `<div class="table-wrap"><table><thead><tr><th>المنتج</th><th>القطع</th><th>المبيعات</th><th>الربح</th></tr></thead><tbody>
          ${top.map(t => `<tr><td><div class="pname">${esc(t.name)}</div><small class="muted" dir="ltr">${esc(t.code || '')}</small></td><td>${t.qty}</td><td>${money(t.sales)}</td><td>${t.known ? `<b style="color:var(--success)">${money(t.profit)}</b>` : '—'}</td></tr>`).join('')}</tbody></table></div>`
          : `<div class="empty">${I.box}<p>ستظهر هنا المنتجات الأكثر طلباً بعد أول الطلبات</p></div>`)}
        <div class="stack">
          ${card('حالات الطلبات', 'receipt', bars(statusCounts, 7))}
          ${card('أكثر المدن طلباً', 'pin', bars(cityMap))}
          ${card('أكثر المقاسات طلباً', 'tag', bars(sizeMap))}
        </div>
      </div>
      ${card('تنبيهات الموردين', 'alert', stale.length ? `<div class="list-mini" style="margin:-22px">${stale.slice(0, 10).map(({ x, pr }) => `<div>
          <img class="thumb" src="${imgSrc((x.images || [])[0])}" ${IMG_ERR} alt="">
          <div class="grow"><strong class="pname">${esc(x.name)}</strong><small class="muted">${!pr.supplierUrl ? 'لا يوجد رابط مورد' : !pr.checkedAt ? 'لم يُسجَّل تاريخ تحقق' : 'آخر تحقق: ' + esc(pr.checkedAt)}</small></div>
          ${pr.supplierUrl ? `<a class="btn btn--light btn--sm" href="${esc(pr.supplierUrl)}" target="_blank" rel="noopener">${I.external} المورد</a>` : ''}
          <button class="btn btn--light btn--sm" data-edit="${esc(x.id)}">${I.edit} تعديل</button></div>`).join('')}</div>`
        : `<div class="notice notice--ok">${I.check}<div>كل المنتجات لها رابط مورد وتم التحقق منها خلال آخر 7 أيام.</div></div>`, '', 'تحقق من السعر والتوفر عند المورد كل أسبوع على الأقل حتى لا تبيع منتجاً نفد أو ارتفع سعره')}
      ${card('زوار الموقع', 'eye', D.settings.gaId ? `<div class="notice notice--ok">${I.check}<div>عدّاد Google Analytics مفعّل (<span dir="ltr">${esc(D.settings.gaId)}</span>). شاهد عدد الزوار ومن أين يأتون من <a href="https://analytics.google.com/" target="_blank" rel="noopener" style="text-decoration:underline">analytics.google.com</a>.</div></div>`
        : `<div class="notice notice--info">${I.alert}<div>لمعرفة عدد زوار المتجر ومن أين يأتون (إنستغرام، Google، تيك توك...)، أنشئ حساباً مجانياً على <a href="https://analytics.google.com/" target="_blank" rel="noopener" style="text-decoration:underline">Google Analytics</a> وانسخ «معرّف القياس» الذي يبدأ بـ <b dir="ltr">G-</b> وضعه في الإعدادات ← «الظهور في محركات البحث».</div></div>`)}
    </div>`;
    $$('[data-r]').forEach(b => b.onclick = () => { aRange = +b.dataset.r; viewAnalytics(root); });
    $$('[data-edit]', root).forEach(b => b.onclick = () => productModal(D.products.find(x => x.id === b.dataset.edit), () => viewAnalytics(root)));
  }

  /* ======================= المنتجات ======================= */
  let pFilter = { q: '', cat: 'all', st: 'all' };
  function viewProducts(root) {
    actions(`<button class="btn btn--gold" id="addProduct">${I.plus} إضافة منتج</button>`);
    root.innerHTML = `<section class="card">
      <div class="card__head"><div class="toolbar" style="width:100%">
        <div class="search-in grow">${I.search}<input class="input" id="pq"  placeholder="ابحث بالاسم أو الكود..." value="${esc(pFilter.q)}"></div>
        <select class="select" id="pcat" style="width:auto"><option value="all">كل الأقسام</option>${D.categories.map(c => `<option value="${esc(c.id)}" ${pFilter.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select class="select" id="pst" style="width:auto">
          <option value="all">كل الحالات</option><option value="active">ظاهر</option><option value="hidden">مخفي</option><option value="low">مخزون منخفض</option><option value="sale">عليه خصم</option>
        </select>
      </div></div>
      <div class="table-wrap" id="ptable"></div></section>`;
    $('#pst').value = pFilter.st;
    const draw = () => {
      let list = D.products.slice();
      const q = pFilter.q.trim().toLowerCase();
      if (q) list = list.filter(p => (p.name + ' ' + (p.code || '') + ' ' + (p.nameTr || '')).toLowerCase().includes(q));
      if (pFilter.cat !== 'all') list = list.filter(p => p.category === pFilter.cat);
      if (pFilter.st === 'active') list = list.filter(p => p.active !== false);
      if (pFilter.st === 'hidden') list = list.filter(p => p.active === false);
      if (pFilter.st === 'low') list = list.filter(p => p.stock <= 5);
      if (pFilter.st === 'sale') list = list.filter(p => p.oldPrice > p.price);
      $('#ptable').innerHTML = list.length ? `<table><thead><tr><th></th><th>المنتج</th><th class="hide-sm">القسم</th><th>السعر</th><th class="hide-sm">الربح</th><th>الحالة</th><th></th></tr></thead><tbody>
        ${list.map(p => `<tr>
          <td><img class="thumb" src="${imgSrc((p.images || [])[0])}" ${IMG_ERR} alt=""></td>
          <td><div class="pname">${esc(p.name)}</div><div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap"><span class="tag" dir="ltr">${esc(p.code || '')}</span>${V.isOut(p) ? '<span class="tag tag--danger">غير متوفر</span>' : ''}${p.featured ? '<span class="tag tag--gold">مميز</span>' : ''}${p.isNew ? '<span class="tag tag--info">جديد</span>' : ''}</div></td>
          <td class="hide-sm">${esc(catName(p.category))}</td>
          <td><strong>${money(p.price)}</strong>${p.oldPrice > p.price ? `<br><del class="muted" style="font-size:12px">${money(p.oldPrice)}</del>` : ''}</td>
          <td class="hide-sm">${costOf(p.id) != null ? `<strong style="color:${p.price - costOf(p.id) > 0 ? 'var(--success)' : 'var(--danger)'}">${money(p.price - costOf(p.id))}</strong><br><small class="muted">شراء ${money(costOf(p.id))}</small>` : '<small class="muted">—</small>'}</td>
          <td><button class="tag ${p.active !== false ? 'tag--ok' : 'tag--off'}" data-toggle="${esc(p.id)}" title="اضغط للتبديل">${p.active !== false ? 'ظاهر' : 'مخفي'}</button></td>
          <td><div class="row-actions">
            <button class="icon-btn" data-edit="${esc(p.id)}" title="تعديل">${I.edit}</button>
            ${/^https?:\/\//i.test(PV.get(p.id).supplierUrl || '') ? `<a class="icon-btn" href="${esc(PV.get(p.id).supplierUrl)}" target="_blank" rel="noopener" title="فتح عند المورد">${I.external}</a>` : ''}
            <button class="icon-btn" data-dup="${esc(p.id)}" title="نسخ">${I.copy}</button>
            <a class="icon-btn" href="${productLink(p.id)}" ${STORE_T} title="عرض">${I.eye}</a>
            <button class="icon-btn danger" data-del="${esc(p.id)}" title="حذف">${I.trash}</button>
          </div></td></tr>`).join('')}</tbody></table>`
        : `<div class="empty">${I.box}<p>لا توجد منتجات مطابقة</p></div>`;

      const byId = (id) => D.products.find(p => p.id === id);
      $$('[data-edit]', root).forEach(b => b.onclick = () => productModal(byId(b.dataset.edit), draw));
      $$('[data-toggle]', root).forEach(b => b.onclick = () => { const p = byId(b.dataset.toggle); if (p.active === false && !PV.get(p.id).supplierUrl) { toast('أضف رابط المورد من تعديل المنتج قبل إظهاره.', true); return; } p.active = p.active === false; persist(); draw(); toast(p.active ? 'المنتج ظاهر الآن في المتجر' : 'تم إخفاء المنتج'); });
      $$('[data-dup]', root).forEach(b => b.onclick = () => {
        const src = byId(b.dataset.dup); const cp = V.clone(src);
        cp.id = V.uid('p'); cp.code = nextCode(); cp.name = src.name + ' (نسخة)'; cp.createdAt = Date.now(); cp.active = false;
        PV.data.products[cp.id] = V.clone(PV.get(src.id)); PV.save();
        D.products.splice(D.products.indexOf(src) + 1, 0, cp); persist(); draw(); toast('تم نسخ المنتج (مخفي حتى تعدّله)');
      });
      $$('[data-del]', root).forEach(b => b.onclick = async () => {
        const p = byId(b.dataset.del);
        if (!(await ask(`حذف المنتج "${p.name}" نهائياً؟`, 'حذف'))) return;
        D.products = D.products.filter(x => x !== p); delete PV.data.products[p.id]; PV.save(); persist(); draw(); toast('تم حذف المنتج');
      });
    };
    $('#pq').oninput = (e) => { pFilter.q = e.target.value; draw(); };
    $('#pcat').onchange = (e) => { pFilter.cat = e.target.value; draw(); };
    $('#pst').onchange = (e) => { pFilter.st = e.target.value; draw(); };
    $('#addProduct').onclick = () => productModal(null, draw);
    draw();
  }

  function productModal(prod, after) {
    const isNew = !prod;
    const p = isNew ? {
      id: V.uid('p'), code: nextCode(), name: '', nameTr: '', category: (D.categories[0] || {}).id || '', price: 0, oldPrice: 0, description: '', descriptionTr: '', alt: '',
      images: [], sizes: ['39', '40', '41', '42', '43'], colors: [{ name: 'أسود', hex: '#111111' }], stock: 99, available: true,
      featured: false, isNew: true, active: true, createdAt: Date.now()
    } : V.clone(prod);
    if (!p.code) p.code = nextCode();
    const ps = PV.data.settings;
    const pr = Object.assign({ supplierUrl: '', cost: '', extraCost: ps.defaultExtra || 0, margin: ps.defaultMargin || 250, checkedAt: '', supplierNotes: '', autoPrice: true }, V.clone(PV.get(p.id)));

    openModal(isNew ? 'إضافة منتج جديد' : 'تعديل المنتج', `
      <div class="sect-title">صور المنتج <small class="muted" style="font-weight:500">الصورة الأولى هي الرئيسية — اسحب الصور هنا</small></div>
      <div class="gallery" id="gal"></div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <input class="input" id="imgUrl" placeholder="أضف صورة عبر رابط https://..." dir="ltr">
        <button class="btn btn--light" id="imgUrlAdd" type="button">${I.plus} إضافة</button>
      </div>

      <div class="sect-title" style="margin-top:22px;color:#92400e">${I.lock} بيانات المورد والتسعير <small style="font-weight:600">خاصة بك — لا تظهر للزبون أبداً</small></div>
      <div class="fgrid" style="background:#fffbeb;border:1px solid #fde68a;border-radius:14px;padding:14px">
        <div class="field full"><label>رابط المنتج عند المورد (ترنديول)</label>
          <div style="display:flex;gap:8px"><input class="input" id="f_sup" dir="ltr" value="${esc(pr.supplierUrl)}" placeholder="https://www.trendyol.com/..."><a class="btn btn--light" id="f_supOpen" target="_blank" rel="noopener">${I.external} فتح</a></div>${!isNew && supplierPage(p.code) ? `<a class="muted" target="_blank" rel="noopener" href="${esc(supplierPage(p.code))}">فتح بطاقة المورد الخاصة في GitHub</a>` : ''}<a class="muted" target="_blank" rel="noopener" href="https://www.trendyol.com/sr?q=${encodeURIComponent(p.nameTr || p.name)}">البحث عن موديل مشابه في ترنديول</a></div>
        <div class="field"><label>سعر الشراء من المورد</label><input class="input" type="number" min="0" step="any" id="f_cost" value="${esc(pr.cost)}" placeholder="مثال: 500"></div>
        <div class="field"><label>تكاليف إضافية <small>(شحن، تغليف، عمولة)</small></label><input class="input" type="number" min="0" step="any" id="f_extra" value="${esc(pr.extraCost)}"></div>
        <div class="field"><label>هامش الربح الصافي</label><input class="input" type="number" min="0" step="any" id="f_margin" value="${esc(pr.margin)}"></div>
        <div class="field"><label>آخر تحقق من السعر والتوفر</label><div style="display:flex;gap:8px"><input class="input" type="date" id="f_checked" value="${esc(pr.checkedAt)}"><button type="button" class="btn btn--light" id="f_today">اليوم</button></div></div>
        <div class="field full"><div id="f_calc" class="notice notice--ok" style="padding:10px 14px"></div>
          <label class="switch" style="margin-top:8px"><span>احسب سعر البيع تلقائياً: الشراء + التكاليف + الربح</span><input type="checkbox" id="f_auto" ${pr.autoPrice !== false ? 'checked' : ''}></label></div>
        <div class="field full"><label>ملاحظات التوريد</label><textarea class="textarea" id="f_notes" rows="2" placeholder="مثال: البائع X، يشحن خلال يومين، المقاس يأتي صغيراً">${esc(pr.supplierNotes)}</textarea></div>
      </div>

      <div class="sect-title" style="margin-top:22px">المعلومات الأساسية (تظهر للزبون)</div>
      <div class="fgrid">
        <div class="field"><label>اسم المنتج *</label><input class="input" id="f_name" value="${esc(p.name)}" placeholder="مثال: Velora Pulse Runner"></div>
        <div class="field"><label>كود المنتج</label><input class="input" id="f_code" dir="ltr" value="${esc(p.code)}"><small>يظهر في رسالة الطلب لتعرف المنتج فوراً</small></div>
        <div class="field"><label>القسم</label><select class="select" id="f_cat"><option value="">— بدون قسم —</option>${D.categories.map(c => `<option value="${esc(c.id)}" ${p.category === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label>التوفر</label><select class="select" id="f_avail"><option value="1" ${p.available !== false ? 'selected' : ''}>متوفر</option><option value="0" ${p.available === false ? 'selected' : ''}>غير متوفر حالياً</option></select></div>
        <div class="field"><label>سعر البيع للزبون (${esc(D.settings.currency)}) *</label><input class="input" type="number" min="0" step="any" id="f_price" value="${p.price}"></div>
        <div class="field"><label>السعر قبل الخصم</label><input class="input" type="number" min="0" step="any" id="f_old" value="${p.oldPrice || ''}" placeholder="اتركه فارغاً إن لم يوجد خصم"><small>يظهر مشطوباً مع نسبة الخصم</small></div>
        <div class="field full"><label>الوصف بالعربي</label><textarea class="textarea" id="f_desc" rows="3">${esc(p.description)}</textarea></div>
        <div class="field full"><label>وصف الصورة (للبحث وللمكفوفين)</label><input class="input" id="f_alt" value="${esc(p.alt || '')}" placeholder="مثال: حذاء رياضي أسود بنعل أبيض من الجانب"></div>
      </div>

      <div class="sect-title" style="margin-top:22px">بالتركي — Türkçe <small class="muted" style="font-weight:500">لتحسين الظهور في Google تركيا</small></div>
      <div class="fgrid" dir="ltr" style="text-align:left">
        <div class="field full"><label>Ürün adı</label><input class="input" id="f_nameTr" value="${esc(p.nameTr || '')}" placeholder="Örn: Erkek Siyah Spor Ayakkabı"></div>
        <div class="field full"><label>Açıklama</label><textarea class="textarea" id="f_descTr" rows="3">${esc(p.descriptionTr || '')}</textarea></div>
      </div>

      <div class="sect-title" style="margin-top:22px">المقاسات المتوفرة</div>
      <div class="sizes" id="sizes"></div>
      <div style="display:flex;gap:8px;margin-top:10px;max-width:320px"><input class="input" id="customSize" placeholder="مقاس آخر (مثال: 38.5)"><button class="btn btn--light" type="button" id="addSize">إضافة</button></div>

      <div class="sect-title" style="margin-top:22px">الألوان <button type="button" class="btn btn--light btn--sm" id="addColor">${I.plus} لون</button></div>
      <div class="rows" id="colors"></div>

      <div class="sect-title" style="margin-top:22px">الظهور</div>
      <input type="hidden" id="f_stock" value="${p.stock}">
      <div class="fgrid fgrid--3">
        <label class="switch"><span>ظاهر في المتجر</span><input type="checkbox" id="f_active" ${p.active !== false ? 'checked' : ''}></label>
        <label class="switch"><span>منتج مميز</span><input type="checkbox" id="f_feat" ${p.featured ? 'checked' : ''}></label>
        <label class="switch"><span>شارة "جديد"</span><input type="checkbox" id="f_new" ${p.isNew ? 'checked' : ''}></label>
      </div>`,
      `<button class="btn btn--light" data-x>إلغاء</button><button class="btn btn--gold" id="saveProduct">${I.check} ${isNew ? 'إضافة المنتج' : 'حفظ التعديلات'}</button>`);

    const body = $('#modalBody');
    const drawGal = () => {
      $('#gal').innerHTML = p.images.map((src, i) => `<div class="gimg"><img src="${esc(pv(src))}" ${IMG_ERR} alt="">
        <div class="gimg__tools">
          ${i > 0 ? `<button type="button" data-mv="${i}" data-d="-1" title="تقديم">${I.arrowR}</button>` : ''}
          ${i < p.images.length - 1 ? `<button type="button" data-mv="${i}" data-d="1" title="تأخير">${I.arrow}</button>` : ''}
          <button type="button" data-rmimg="${i}" title="حذف">${I.trash}</button>
        </div></div>`).join('') + `<button type="button" class="gadd" id="gadd">${I.upload}<span>رفع صور</span></button>`;
      $$('[data-mv]', body).forEach(b => b.onclick = () => { const i = +b.dataset.mv, j = i + +b.dataset.d; [p.images[i], p.images[j]] = [p.images[j], p.images[i]]; drawGal(); });
      $$('[data-rmimg]', body).forEach(b => b.onclick = () => { p.images.splice(+b.dataset.rmimg, 1); drawGal(); });
      const add = $('#gadd');
      add.onclick = async () => addFiles(await pickFiles(true));
      add.ondragover = (e) => { e.preventDefault(); add.classList.add('drag'); };
      add.ondragleave = () => add.classList.remove('drag');
      add.ondrop = (e) => { e.preventDefault(); add.classList.remove('drag'); addFiles([...e.dataTransfer.files]); };
    };
    const addFiles = async (files) => {
      if (files.length) toast('جاري رفع الصور...');
      for (const f of files) { try { p.images.push(await storeImg(await compress(f, { max: 1000, q: 0.8 }))); } catch (e) { toast((e && e.message) || 'تعذّر رفع الصورة', true); } }
      drawGal();
    };
    body.ondragover = (e) => e.preventDefault();
    body.ondrop = (e) => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); };
    $('#imgUrlAdd').onclick = () => { const u = $('#imgUrl').value.trim(); if (!u) return; p.images.push(u); $('#imgUrl').value = ''; drawGal(); };

    const drawSizes = () => {
      const all = [...new Set([...ALL_SIZES, ...p.sizes])].sort((a, b) => parseFloat(a) - parseFloat(b));
      $('#sizes').innerHTML = all.map(s => `<button type="button" class="sz ${p.sizes.includes(s) ? 'on' : ''}" data-sz="${esc(s)}">${esc(s)}</button>`).join('');
      $$('[data-sz]', body).forEach(b => b.onclick = () => {
        const s = b.dataset.sz;
        p.sizes = p.sizes.includes(s) ? p.sizes.filter(x => x !== s) : [...p.sizes, s].sort((a, c) => parseFloat(a) - parseFloat(c));
        drawSizes();
      });
    };
    $('#addSize').onclick = () => { const s = $('#customSize').value.trim(); if (s && !p.sizes.includes(s)) { p.sizes.push(s); p.sizes.sort((a, b) => parseFloat(a) - parseFloat(b)); } $('#customSize').value = ''; drawSizes(); };

    const syncColors = () => $$('#colors .rowi', body).forEach((r, i) => { p.colors[i] = { name: $('[data-cn]', r).value, hex: $('[data-ch]', r).value }; });
    const drawColors = () => {
      $('#colors').innerHTML = p.colors.map((c, i) => `<div class="rowi rowi--color">
        <input type="color" data-ch value="${esc(c.hex)}" style="width:48px;height:40px;border:1.5px solid var(--line);border-radius:10px;padding:3px;cursor:pointer">
        <input class="input" data-cn value="${esc(c.name)}" placeholder="اسم اللون">
        <button type="button" class="icon-btn danger" data-rmc="${i}">${I.trash}</button></div>`).join('') || '<p class="muted" style="font-size:14px">لا توجد ألوان — لن يظهر اختيار اللون للعميل.</p>';
      $$('[data-rmc]', body).forEach(b => b.onclick = () => { syncColors(); p.colors.splice(+b.dataset.rmc, 1); drawColors(); });
    };
    $('#addColor').onclick = () => { syncColors(); p.colors.push({ name: '', hex: '#888888' }); drawColors(); $$('#colors [data-cn]').pop().focus(); };

    // حساب السعر والربح مباشرة
    const num = (id) => Number($(id).value) || 0;
    const calc = () => {
      const cost = $('#f_cost').value === '' ? null : num('#f_cost');
      if (cost != null && $('#f_auto').checked) $('#f_price').value = Math.round(cost + num('#f_extra') + num('#f_margin'));
      const price = num('#f_price');
      $('#f_calc').innerHTML = cost == null ? `${I.alert}<div>أدخل سعر الشراء ليُحسب سعر البيع والربح تلقائياً.</div>`
        : `${I.check}<div>سعر البيع: <b>${money(price)}</b> — التكلفة: <b>${money(cost + num('#f_extra'))}</b> — <b style="color:${price - cost - num('#f_extra') > 0 ? 'var(--success)' : 'var(--danger)'}">ربحك الصافي: ${money(price - cost - num('#f_extra'))}</b></div>`;
      const u = $('#f_sup').value.trim(); const a = $('#f_supOpen');
      if (/^https?:\/\//i.test(u)) { a.href = u; a.style.opacity = 1; } else { a.removeAttribute('href'); a.style.opacity = .4; }
    };
    ['#f_cost', '#f_extra', '#f_margin', '#f_price', '#f_sup'].forEach(id => $(id).addEventListener('input', calc));
    $('#f_auto').onchange = calc;
    $('#f_today').onclick = () => { $('#f_checked').value = new Date().toISOString().slice(0, 10); };
    calc();

    drawGal(); drawSizes(); drawColors();
    $('[data-x]', $('#modalFoot')).onclick = closeModal;
    $('#saveProduct').onclick = async () => {
      syncColors();
      p.name = $('#f_name').value.trim();
      p.code = $('#f_code').value.trim() || nextCode();
      p.nameTr = $('#f_nameTr').value.trim(); p.descriptionTr = $('#f_descTr').value.trim(); p.alt = $('#f_alt').value.trim();
      p.available = $('#f_avail').value === '1';
      p.category = $('#f_cat').value;
      p.price = Number($('#f_price').value) || 0;
      p.oldPrice = Number($('#f_old').value) || 0;
      p.stock = Math.max(0, parseInt($('#f_stock').value) || 0) || 99;
      p.description = $('#f_desc').value.trim();
      p.active = $('#f_active').checked; p.featured = $('#f_feat').checked; p.isNew = $('#f_new').checked;
      p.colors = p.colors.filter(c => c.name.trim());
      if (!p.name) { toast('اكتب اسم المنتج', true); $('#f_name').focus(); return; }
      if (!p.price) { toast('أدخل سعر المنتج', true); $('#f_price').focus(); return; }
      if (p.oldPrice && p.oldPrice <= p.price) p.oldPrice = 0;
      if (D.products.some(x => x.id !== p.id && x.code === p.code)) { toast('هذا الكود مستخدم لمنتج آخر', true); $('#f_code').focus(); return; }
      const sup = $('#f_sup').value.trim();
      if (p.active && !sup) { toast('أضف رابط المورد قبل إظهار المنتج. إن كان محفوظاً افتح بطاقة المورد الخاصة.', true); $('#f_sup').focus(); return; }
      if (sup && !/^https?:\/\//i.test(sup)) { toast('رابط المورد يجب أن يبدأ بـ https://', true); $('#f_sup').focus(); return; }
      // البيانات الخاصة تُحفظ منفصلة ولا تدخل في بيانات الموقع العامة
      PV.data.products[p.id] = { supplierUrl: sup, cost: $('#f_cost').value === '' ? '' : num('#f_cost'), extraCost: num('#f_extra'), margin: num('#f_margin'),
        checkedAt: $('#f_checked').value, supplierNotes: $('#f_notes').value.trim(), autoPrice: $('#f_auto').checked };
      ['supplierUrl', 'cost', 'extraCost', 'margin', 'checkedAt', 'supplierNotes'].forEach(k => delete p[k]);
      const privateSaved = await PV.save();
      if (!privateSaved) return;
      if (PV.on() && sup) {
        try { await syncSupplierPage(p, PV.get(p.id)); }
        catch (e) { toast('تعذّر تحديث بطاقة المورد الخاصة في GitHub: ' + ghError(e), true); return; }
      }
      const backup = V.clone(D.products);
      if (isNew) D.products.unshift(p); else D.products[D.products.findIndex(x => x.id === p.id)] = p;
      $('#saveProduct').disabled = true;
      const ok = await persist(); $('#saveProduct').disabled = false;
      if (!ok) { D.products = backup; return; }
      closeModal(); toast(isNew ? 'تمت إضافة المنتج ✓' : 'تم حفظ التعديلات ✓'); after && after();
    };
  }

  /* ======================= الأقسام ======================= */
  function viewCategories(root) {
    actions(`<button class="btn btn--gold" id="addCat">${I.plus} إضافة قسم</button>`);
    const draw = () => {
      root.innerHTML = `<section class="card"><div class="table-wrap">${D.categories.length ? `<table><thead><tr><th>الترتيب</th><th></th><th>اسم القسم</th><th>عدد المنتجات</th><th></th></tr></thead><tbody>
        ${D.categories.map((c, i) => `<tr>
          <td><div class="row-actions" style="justify-content:flex-start">
            <button class="icon-btn" data-up="${i}" ${i === 0 ? 'disabled style="opacity:.3"' : ''} title="أعلى"><span style="transform:rotate(90deg);display:grid">${I.arrowR}</span></button>
            <button class="icon-btn" data-down="${i}" ${i === D.categories.length - 1 ? 'disabled style="opacity:.3"' : ''} title="أسفل"><span style="transform:rotate(90deg);display:grid">${I.arrow}</span></button></div></td>
          <td><img class="thumb" src="${imgSrc(c.image)}" ${IMG_ERR} alt=""></td>
          <td><strong>${esc(c.name)}</strong></td>
          <td>${D.products.filter(p => p.category === c.id).length}</td>
          <td><div class="row-actions"><button class="icon-btn" data-edit="${i}">${I.edit}</button><button class="icon-btn danger" data-del="${i}">${I.trash}</button></div></td>
        </tr>`).join('')}</tbody></table>` : `<div class="empty">${I.layout}<p>لا توجد أقسام بعد</p></div>`}</div></section>`;
      $$('[data-up]', root).forEach(b => b.onclick = () => { const i = +b.dataset.up; [D.categories[i - 1], D.categories[i]] = [D.categories[i], D.categories[i - 1]]; persist(); draw(); });
      $$('[data-down]', root).forEach(b => b.onclick = () => { const i = +b.dataset.down; [D.categories[i + 1], D.categories[i]] = [D.categories[i], D.categories[i + 1]]; persist(); draw(); });
      $$('[data-edit]', root).forEach(b => b.onclick = () => catModal(D.categories[+b.dataset.edit], draw));
      $$('[data-del]', root).forEach(b => b.onclick = async () => {
        const c = D.categories[+b.dataset.del]; const n = D.products.filter(p => p.category === c.id).length;
        if (!(await ask(`حذف القسم "${c.name}"؟${n ? `\nيحتوي على ${n} منتج — ستبقى المنتجات بدون قسم.` : ''}`, 'حذف'))) return;
        D.products.forEach(p => { if (p.category === c.id) p.category = ''; });
        D.categories.splice(+b.dataset.del, 1); persist(); draw(); toast('تم حذف القسم');
      });
    };
    $('#addCat').onclick = () => catModal(null, draw);
    draw();
  }
  function catModal(cat, after) {
    const c = cat ? V.clone(cat) : { id: V.uid('c'), name: '', image: '' };
    openModal(cat ? 'تعديل القسم' : 'إضافة قسم', `<div class="fgrid">
      ${F.text('name', 'اسم القسم *', c.name, { full: true, ph: 'مثال: أحذية الجري' })}
      ${F.img('image', 'صورة القسم', c.image)}</div>`,
      `<button class="btn btn--light" data-x>إلغاء</button><button class="btn btn--gold" id="saveCat">${I.check} حفظ</button>`, 'sm');
    bindImgFields($('#modalBody'));
    $('[data-x]', $('#modalFoot')).onclick = closeModal;
    $('#saveCat').onclick = async () => {
      collect($('#modalBody'), c);
      if (!c.name.trim()) { toast('اكتب اسم القسم', true); return; }
      if (cat) Object.assign(cat, c); else D.categories.push(c);
      if (!(await persist())) return;
      closeModal(); toast('تم حفظ القسم ✓'); after();
    };
  }

  /* ======================= الطلبات ======================= */
  let oFilter = 'all';
  function viewOrders(root) {
    actions(`<button class="btn btn--light" id="csv">${I.download} تصدير Excel (CSV)</button>`);
    const draw = () => {
      const all = OS().all();
      const list = oFilter === 'all' ? all : all.filter(o => o.status === oFilter);
      root.innerHTML = `<div class="stack">
        <div class="notice notice--info">${I.whatsapp}<div><strong>كيف تصلك الطلبات؟</strong> يرسل الزبون طلبه إلى واتساب المتجر (<span dir="ltr">+${esc(D.settings.whatsapp)}</span>). في آخر الرسالة <b>رابط «للمتجر فقط»</b>: اضغطه فيفتح الطلب هنا مع روابط الموردين والربح، ثم اضغط «حفظ في الطلبات». ${PV.on() ? 'الطلبات محفوظة في مستودعك الخاص وتظهر على كل أجهزتك.' : '<b>تنبيه:</b> الطلبات محفوظة على هذا الجهاز فقط حتى تربط المستودع الخاص من صفحة «النشر والنسخ الاحتياطي».'}</div></div>
        <section class="card">
          <div class="card__head"><div class="toolbar">
            ${[['all', 'الكل'], ...Object.entries(STATUS).map(([k, v]) => [k, v[0]])].map(([k, t]) => `<button class="btn btn--sm ${oFilter === k ? 'btn--primary' : 'btn--light'}" data-f="${k}">${t} <span class="muted">${k === 'all' ? all.length : all.filter(o => o.status === k).length}</span></button>`).join('')}
          </div><button class="btn btn--gold btn--sm" id="manualOrder">${I.plus} تسجيل طلب يدوي</button></div>
          <div class="table-wrap">${list.length ? `<table><thead><tr><th>رقم الطلب</th><th>الزبون</th><th class="hide-sm">التاريخ</th><th>الإجمالي</th><th class="hide-sm">الربح</th><th>الحالة</th><th></th></tr></thead><tbody>
            ${list.map(o => `<tr>
              <td><strong dir="ltr">${esc(o.id)}</strong></td>
              <td><strong>${esc(o.customer.name)}</strong><br><small class="muted" dir="ltr">${esc(o.customer.phone)}</small> <small class="muted">· ${esc(o.customer.city)}</small></td>
              <td class="hide-sm"><small>${fmtDate(o.date)}</small></td>
              <td><strong>${money(o.total)}</strong></td>
              <td class="hide-sm">${(() => { const pf = orderProfit(o); return pf.known ? `<strong style="color:${pf.profit >= 0 ? 'var(--success)' : 'var(--danger)'}">${money(pf.profit)}</strong>` : '<small class="muted">—</small>'; })()}</td>
              <td><select class="select" data-st="${esc(o.id)}" style="height:34px;width:auto;font-size:13px">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${st(o.status) === v ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></td>
              <td><div class="row-actions">
                <button class="icon-btn" data-view="${esc(o.id)}" title="التفاصيل">${I.eye}</button>
                <a class="icon-btn" href="${custWa(o)}" target="_blank" title="مراسلة العميل">${I.whatsapp}</a>
                <button class="icon-btn danger" data-del="${esc(o.id)}" title="حذف">${I.trash}</button></div></td></tr>`).join('')}
            </tbody></table>` : `<div class="empty">${I.receipt}<p>لا توجد طلبات ${oFilter !== 'all' ? 'بهذه الحالة' : 'بعد'}</p></div>`}</div>
        </section></div>`;
      $$('[data-f]', root).forEach(b => b.onclick = () => { oFilter = b.dataset.f; draw(); });
      $$('[data-st]', root).forEach(s => s.onchange = async () => { await OS().update(s.dataset.st, o => o.status = s.value); toast('تم تحديث حالة الطلب'); renderNav(); });
      $$('[data-view]', root).forEach(b => b.onclick = () => orderModal(b.dataset.view, draw));
      $$('[data-del]', root).forEach(b => b.onclick = async () => {
        if (!(await ask('حذف هذا الطلب؟', 'حذف'))) return;
        await OS().remove(b.dataset.del); draw(); renderNav(); toast('تم حذف الطلب');
      });
      $('#manualOrder').onclick = () => manualOrderModal(draw);
    };
    $('#csv').onclick = () => {
      const rows = [['رقم الطلب', 'التاريخ', 'الاسم', 'الهاتف', 'المدينة', 'العنوان', 'المنتجات', 'المجموع', 'الخصم', 'الشحن', 'الإجمالي', 'التكلفة', 'الربح', 'الحالة']];
      OS().all().forEach(o => { const pf = orderProfit(o); rows.push([o.id, new Date(o.date).toLocaleString(), o.customer.name, o.customer.phone, o.customer.city, o.customer.address,
        o.items.map(i => `${i.code || ''} ${i.name} (${i.size || '-'}/${i.color || '-'}) x${i.qty}`).join(' | '), o.subtotal, o.discount, o.shipping, o.total, pf.known ? pf.cost : '', pf.known ? pf.profit : '', st(o.status)[0]]); });
      const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      download(csv, `velora-orders-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv');
    };
    draw();
  }
  function custWa(o) {
    let n = String(o.customer.phone || '').replace(/\D/g, '');
    if (n.startsWith('0')) n = '90' + n.slice(1); else if (n.length === 10) n = '90' + n;
    return `https://wa.me/${n}?text=${encodeURIComponent(`مرحباً ${o.customer.name}، بخصوص طلبك رقم ${o.id} من متجر ${D.settings.storeNameAr}`)}`;
  }
  // رسالة للزبون: تأكيد التوفر + تفاصيل التحويل البنكي
  function payMsg(o) {
    const ps = PV.data.settings;
    return `مرحباً ${o.customer.name} 🌟
تم التحقق من توفر طلبك رقم ${o.id} من متجر ${D.settings.storeNameAr} ✅

${o.items.map(i => `• ${i.name}${i.size ? ' — مقاس ' + i.size : ''}${i.color ? ' — ' + i.color : ''} × ${i.qty}`).join('\n')}

المبلغ المطلوب: *${money(o.total)}*

للدفع بالتحويل البنكي:
البنك: ${ps.bankName || '—'}
صاحب الحساب: ${D.settings.paymentAccountHolder || ps.accountHolder || '—'}
IBAN: ${D.settings.paymentIban || ps.iban || '—'}

بعد التحويل أرسل لنا صورة الإيصال، وسنجهّز طلبك ونرسل لك رقم التتبع فور الشحن. شكراً لك 🙏`;
  }
  function waTo(phone, text) {
    let n = String(phone || '').replace(/\D/g, '');
    if (n.startsWith('0')) n = '90' + n.slice(1); else if (n.length === 10) n = '90' + n;
    return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
  }
  // تفاصيل الطلب للمالك: روابط الموردين، التكلفة، الربح، خطوات التنفيذ
  function orderBody(o, isIntake) {
    const c = o.customer, prof = orderProfit(o);
    const canShip = ['verified', 'paid', 'supplier', 'shipped', 'delivered', 'confirmed'].includes(o.status);
    const addr = [c.name, c.phone, [c.city, c.district].filter(Boolean).join(' / '), c.address].filter(Boolean).join('\n');
    return `
      <div class="order-items">${o.items.map(i => {
        const pr = PV.get(i.pid), prod = D.products.find(x => x.id === i.pid) || {};
        const sup = i.supplierUrl || pr.supplierUrl || '', cost = itemCost(i);
        const priceChanged = isIntake && prod.price != null && Number(prod.price) !== Number(i.price);
        return `<div style="flex-wrap:wrap"><img class="thumb" src="${imgSrc(i.image || (prod.images || [])[0])}" ${IMG_ERR} alt="">
          <div style="flex:1;min-width:160px"><strong class="pname">${esc(i.name)}</strong>
            <small class="muted"><span dir="ltr">${esc(i.code || prod.code || '')}</span> · ${[i.size && 'المقاس: ' + esc(i.size), i.color && 'اللون: ' + esc(i.color)].filter(Boolean).join(' · ')} · الكمية ${esc(i.qty)}</small>
            ${priceChanged ? `<small style="color:var(--danger);display:block">⚠ السعر في الطلب (${money(i.price)}) يختلف عن السعر الحالي (${money(prod.price)})</small>` : ''}
            ${pr.checkedAt ? `<small class="muted" style="display:block">آخر تحقق من المورد: ${esc(pr.checkedAt)}</small>` : ''}
          </div>
          <div style="text-align:left"><strong>${money(i.price * i.qty)}</strong>${cost != null ? `<small class="muted" style="display:block">تكلفة ${money(cost * i.qty)}</small>` : ''}</div>
          ${/^https?:\/\//i.test(sup) ? `<a class="btn btn--gold btn--sm" href="${esc(sup)}" target="_blank" rel="noopener">${I.external} اطلب من المورد</a>`
            : supplierPage(i.code || prod.code) ? `<div style="width:100%;margin-top:8px"><a class="btn btn--gold btn--block" href="${esc(supplierPage(i.code || prod.code))}">${I.external} فتح بطاقة المورد الخاصة · ${esc(i.code || prod.code)}</a><small class="muted" style="display:block;margin-top:5px">تفتح البطاقة في GitHub الخاص. سجّل الدخول بحساب مالك المستودع ثم اضغط «فتح صفحة الحذاء لدى المورد».</small></div>`
              : '<small class="tag tag--warn">لا يوجد كود أو رابط مورد لهذا المنتج</small>'}
        </div>`; }).join('')}</div>
      <div class="fgrid" style="margin-top:18px">
        <div><div class="sect-title">بيانات الزبون</div><dl class="kv">
          <dt>الاسم</dt><dd>${esc(c.name)}</dd><dt>الهاتف</dt><dd dir="ltr" style="text-align:right">${esc(c.phone)}</dd>
          <dt>المدينة</dt><dd>${esc(c.city)}${c.district ? ' - ' + esc(c.district) : ''}</dd><dt>العنوان</dt><dd>${esc(c.address)}</dd>
          ${c.notes ? `<dt>ملاحظات</dt><dd>${esc(c.notes)}</dd>` : ''}<dt>التاريخ</dt><dd>${fmtDate(o.date)}</dd></dl></div>
        <div><div class="sect-title">الحساب</div><dl class="kv">
          <dt>المبيعات</dt><dd>${money(o.subtotal)}</dd>${o.discount ? `<dt>الخصم ${o.coupon ? '(' + esc(o.coupon) + ')' : ''}</dt><dd>- ${money(o.discount)}</dd>` : ''}
          <dt>الشحن</dt><dd>${o.shipping ? money(o.shipping) : 'مجاني'}</dd><dt>الإجمالي</dt><dd style="font-size:18px">${money(o.total)}</dd>
          <dt>التكلفة</dt><dd>${prof.known ? money(prof.cost) : 'غير مكتملة'}</dd>
          <dt>ربحك</dt><dd style="font-size:18px;color:${prof.profit >= 0 ? 'var(--success)' : 'var(--danger)'}">${prof.known ? money(prof.profit) : '—'}</dd></dl></div>
      </div>
      ${isIntake ? '' : `<div class="sect-title" style="margin-top:18px">مراحل التنفيذ</div>
      <ol style="padding-inline-start:20px;font-size:14px;line-height:2">
        <li>افتح رابط المورد وتحقق من توفر المقاس واللون، ثم اختر الحالة «تم التحقق من التوفر».</li>
        <li>أرسل للزبون رسالة الدفع (المبلغ + IBAN) وانتظر إيصال التحويل، ثم اختر «تم الدفع».</li>
        <li>اطلب من المورد بعنوان الزبون (زر النسخ أدناه)، ثم اختر «أُرسل للمورد».</li>
        <li>عند الشحن أرسل للزبون رقم التتبع واختر «تم الشحن»، ثم «تم التسليم».</li>
      </ol>
      <div class="field" style="max-width:320px;margin-top:8px"><label>حالة الطلب</label><select class="select" id="o_status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${st(o.status) === v ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
        <a class="btn btn--gold" id="o_pay" href="${waTo(c.phone, payMsg(o))}" target="_blank" rel="noopener">${I.whatsapp} أرسل للزبون: تأكيد التوفر + الدفع</a>
        <button class="btn btn--light" id="o_copy" ${canShip ? '' : 'disabled title="بعد التحقق من التوفر"'}>${I.copy} نسخ عنوان الشحن للمورد</button>
      </div>
      ${!PV.data.settings.iban ? `<small style="color:var(--danger);display:block;margin-top:6px">أضف رقم IBAN من الإعدادات ← «التسعير والدفع» ليظهر في رسالة الدفع.</small>` : ''}
      ${canShip ? '' : '<small class="muted" style="display:block;margin-top:6px">نسخ عنوان الزبون يُفعّل بعد التحقق من التوفر، حتى لا تُرسَل بياناته للمورد قبل موافقتك.</small>'}
      <textarea id="o_addr" hidden>${esc(addr)}</textarea>`}`;
  }
  function orderModal(id, after) {
    const o = OS().all().find(x => x.id === id); if (!o) return;
    openModal('الطلب ' + o.id, orderBody(o, false),
      `<a class="btn btn--light" href="${custWa(o)}" target="_blank">${I.whatsapp} مراسلة الزبون</a><button class="btn btn--primary" data-x>إغلاق</button>`);
    $('[data-x]', $('#modalFoot')).onclick = closeModal;
    $('#o_status').onchange = async (e) => {
      await OS().update(o.id, x => { x.status = e.target.value; });
      toast('تم تحديث الحالة: ' + st(e.target.value)[0]); renderNav(); orderModal(id, after); after && after();
    };
    $('#o_copy').onclick = async () => {
      try { await navigator.clipboard.writeText($('#o_addr').value); toast('تم نسخ عنوان الشحن ✓'); }
      catch (e) { $('#o_addr').hidden = false; $('#o_addr').select(); toast('انسخ العنوان من المربع', true); }
    };
  }
  // البحث بكود المنتج: يعرض رابط المورد والتكلفة والربح مباشرة
  function findByCode(q) {
    const norm = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const k = norm(q); if (!k) return null;
    return D.products.find(x => norm(x.code) === k) || D.products.find(x => norm(x.code).endsWith(k) && k.length >= 2) || null;
  }
  function codeModal(q) {
    const x = findByCode(q);
    if (!x) { toast('لا يوجد منتج بالكود ' + q, true); return; }
    const pr = PV.get(x.id), cost = costOf(x.id), sup = pr.supplierUrl || '';
    openModal(`المنتج ${x.code}`, `
      <div class="order-items"><div style="flex-wrap:wrap">
        <img class="thumb" style="width:72px;height:72px" src="${imgSrc((x.images || [])[0])}" ${IMG_ERR} alt="">
        <div style="flex:1;min-width:160px"><strong class="pname" style="font-size:17px">${esc(x.name)}</strong>
          <small class="muted" style="display:block"><span dir="ltr">${esc(x.code)}</span> · ${esc(catName(x.category))} · ${V.isOut(x) ? '<b style="color:var(--danger)">غير متوفر</b>' : 'متوفر'} · ${x.active !== false ? 'ظاهر في المتجر' : 'مخفي'}</small>
          ${(x.sizes || []).length ? `<small class="muted" style="display:block">المقاسات: ${esc(x.sizes.join('، '))}</small>` : ''}
          ${(x.colors || []).length ? `<small class="muted" style="display:block">الألوان: ${esc(x.colors.map(c => c.name).join('، '))}</small>` : ''}
        </div></div></div>
      <div class="fgrid" style="margin-top:16px">
        <div><div class="sect-title">${I.lock} المورد (خاص بك)</div>
          ${/^https?:\/\//i.test(sup) ? `<a class="btn btn--gold btn--block" href="${esc(sup)}" target="_blank" rel="noopener">${I.external} افتح المنتج عند المورد</a>
            <small class="muted" dir="ltr" style="display:block;margin-top:6px;overflow-wrap:anywhere">${esc(sup)}</small>` : `<div class="notice">بيانات المورد لم تُحمّل على هذا الجهاز.</div>${supplierPage(x.code) ? `<a class="btn btn--gold btn--block" style="margin-top:8px" href="${esc(supplierPage(x.code))}" target="_blank" rel="noopener">${I.external} فتح بطاقة المورد الخاصة</a><small class="muted">تفتح في GitHub الخاص؛ اضغط رابط المورد داخل البطاقة.</small>` : ''}`}
          ${pr.checkedAt ? `<small class="muted" style="display:block;margin-top:6px">آخر تحقق: ${esc(pr.checkedAt)}</small>` : ''}
          ${pr.supplierNotes ? `<p style="font-size:14px;margin-top:8px">${esc(pr.supplierNotes)}</p>` : ''}
        </div>
        <div><div class="sect-title">السعر والربح</div><dl class="kv">
          <dt>سعر البيع</dt><dd>${money(x.price)}</dd>
          <dt>سعر الشراء</dt><dd>${pr.cost !== '' && pr.cost != null ? money(pr.cost) : '—'}</dd>
          <dt>تكاليف إضافية</dt><dd>${money(pr.extraCost || 0)}</dd>
          <dt>ربحك</dt><dd style="font-size:18px;color:${cost != null && x.price - cost >= 0 ? 'var(--success)' : 'var(--danger)'}">${cost != null ? money(x.price - cost) : '—'}</dd></dl></div>
      </div>`,
      `<a class="btn btn--light" href="${esc(V.LINKS.cloud ? '#product-' + x.id : VeloraPages.productPath(x))}" target="_blank" rel="noopener">${I.eye} صفحة المنتج</a>
       <button class="btn btn--light" id="c_edit">${I.edit} تعديل المنتج</button><button class="btn btn--primary" data-x>إغلاق</button>`);
    $('[data-x]', $('#modalFoot')).onclick = closeModal;
    $('#c_edit').onclick = () => productModal(x, () => nav(current, true));
  }
  $('#codeForm').onsubmit = (e) => { e.preventDefault(); const v = $('#codeInput').value.trim(); if (v) { codeModal(v); $('#codeInput').select(); } };

  // طلب وصل عبر رابط واتساب (#order=...)
  function decodeOrderLink(h) {
    try {
      const b = h.replace(/^#order=/, '').replace(/-/g, '+').replace(/_/g, '/');
      const j = JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4)))));
      const str = (v) => String(v == null ? '' : v).slice(0, 300), n = (v) => Math.max(0, Number(v) || 0);
      return {
        id: str(j.id), date: n(j.t) || Date.now(), status: 'new',
        customer: { name: str(j.c[0]), phone: str(j.c[1]), city: str(j.c[2]), district: str(j.c[3]), address: str(j.c[4]), notes: str(j.c[5]) },
        items: (j.i || []).slice(0, 50).map(x => {
          const prod = D.products.find(p => p.id === x[0]) || {}, pr = PV.get(x[0]);
          return { pid: str(x[0]), code: str(x[1]), name: str(x[2]), size: str(x[3]), color: str(x[4]), qty: Math.max(1, n(x[5])), price: n(x[6]),
            image: (prod.images || [])[0] || '', cost: costOf(x[0]), supplierUrl: pr.supplierUrl || '' };
        }),
        subtotal: n(j.s[0]), discount: n(j.s[1]), shipping: n(j.s[2]), total: n(j.s[3]), coupon: str(j.s[4]), source: 'whatsapp'
      };
    } catch (e) { return null; }
  }
  function intakeOrder() {
    if (!location.hash.startsWith('#order=')) return;
    const o = decodeOrderLink(location.hash);
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    if (!o || !o.id) { toast('رابط الطلب غير صالح', true); return; }
    const exists = OS().all().some(x => x.id === o.id);
    openModal((exists ? 'الطلب محفوظ مسبقاً: ' : 'طلب جديد من واتساب: ') + o.id, orderBody(o, true),
      exists ? `<button class="btn btn--primary" id="i_open">فتح الطلب</button>`
        : `<button class="btn btn--light" data-x>إغلاق</button><button class="btn btn--gold" id="i_save">${I.check} حفظ في الطلبات</button>`);
    if (exists) { $('#i_open').onclick = () => orderModal(o.id); return; }
    $('[data-x]', $('#modalFoot')).onclick = closeModal;
    $('#i_save').onclick = async () => {
      $('#i_save').disabled = true;
      await OS().add(o); renderNav(); toast('تم حفظ الطلب ✓');
      if (current === 'orders' || current === 'dashboard') nav(current, true);
      orderModal(o.id);
    };
  }
  window.addEventListener('hashchange', () => { if (!$('#app').hidden) intakeOrder(); });
  function manualOrderModal(after) {
    const items = [];
    openModal('تسجيل طلب يدوي', `
      <p class="muted" style="margin-bottom:14px;font-size:14px">للطلبات التي وصلتك بدون رابط الطلب (مثلاً عبر مكالمة أو رسالة عادية).</p>
      <div class="fgrid">
        <div class="field"><label>اسم العميل *</label><input class="input" id="m_name"></div>
        <div class="field"><label>الهاتف</label><input class="input" id="m_phone" dir="ltr"></div>
        <div class="field"><label>المدينة</label><input class="input" id="m_city"></div>
        <div class="field"><label>العنوان</label><input class="input" id="m_addr"></div>
      </div>
      <div class="sect-title" style="margin-top:18px">المنتجات</div>
      <div style="display:grid;grid-template-columns:2fr 1fr 1fr 80px auto;gap:8px;align-items:end">
        <select class="select" id="m_p">${D.products.map(p => `<option value="${esc(p.id)}">${esc(p.name)} — ${money(p.price)}</option>`).join('')}</select>
        <input class="input" id="m_size" placeholder="المقاس"><input class="input" id="m_color" placeholder="اللون">
        <input class="input" id="m_qty" type="number" min="1" value="1"><button class="btn btn--light" id="m_add" type="button">${I.plus}</button>
      </div>
      <div class="order-items" id="m_items" style="margin-top:12px"></div>
      <div class="fgrid" style="margin-top:14px">
        <div class="field"><label>رسوم الشحن</label><input class="input" type="number" id="m_ship" value="${D.settings.shippingFee}"></div>
        <input type="checkbox" id="m_stock" hidden>
      </div>`,
      `<button class="btn btn--light" data-x>إلغاء</button><button class="btn btn--gold" id="m_save">${I.check} حفظ الطلب</button>`);
    const drawItems = () => $('#m_items').innerHTML = items.map((i, n) => `<div><div style="flex:1"><strong class="pname">${esc(i.name)}</strong><small class="muted">${esc(i.size)} ${esc(i.color)}</small></div><span>×${i.qty}</span><strong>${money(i.price * i.qty)}</strong><button class="icon-btn danger" data-rm="${n}">${I.trash}</button></div>`).join('');
    $('#m_items').onclick = (e) => { const b = e.target.closest('[data-rm]'); if (b) { items.splice(+b.dataset.rm, 1); drawItems(); } };
    $('#m_add').onclick = () => {
      const p = D.products.find(x => x.id === $('#m_p').value); if (!p) return;
      items.push({ pid: p.id, code: p.code || '', name: p.name, price: p.price, size: $('#m_size').value, color: $('#m_color').value, qty: Math.max(1, +$('#m_qty').value || 1), image: (p.images || [])[0] || '', cost: costOf(p.id), supplierUrl: PV.get(p.id).supplierUrl || '' });
      drawItems();
    };
    $('[data-x]', $('#modalFoot')).onclick = closeModal;
    $('#m_save').onclick = () => {
      if (!$('#m_name').value.trim() || !items.length) { toast('أدخل اسم العميل وأضف منتجاً واحداً على الأقل', true); return; }
      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0), shipping = Number($('#m_ship').value) || 0;
      OS().add({ id: 'VL-' + Date.now().toString().slice(-6), date: Date.now(), status: 'new', source: 'manual',
        customer: { name: $('#m_name').value, phone: $('#m_phone').value, city: $('#m_city').value, address: $('#m_addr').value },
        items, subtotal, discount: 0, shipping, total: subtotal + shipping, coupon: '' });
      if ($('#m_stock').checked) { items.forEach(i => { const p = D.products.find(x => x.id === i.pid); if (p) p.stock = Math.max(0, p.stock - i.qty); }); persist(); }
      closeModal(); toast('تم تسجيل الطلب ✓'); renderNav(); after();
    };
  }

  /* ======================= نماذج بمسودة + زر حفظ ======================= */
  function formView(root, draft, renderBody, onSave) {
    const paint = () => {
      const y = window.scrollY;
      root.innerHTML = `<form class="stack" id="vform" onsubmit="return false">${renderBody(draft)}</form>
        <div class="savebar ${dirty ? 'dirty' : ''}" id="savebar"><span>${dirty ? '● لديك تعديلات غير محفوظة' : 'كل التعديلات محفوظة'}</span>
          <div style="display:flex;gap:8px"><a href="${V.LINKS.store}" ${STORE_T} class="btn btn--light btn--sm">${I.eye} معاينة</a><button class="btn btn--gold" id="saveBtn">${I.check} حفظ التغييرات</button></div></div>`;
      const form = $('#vform');
      const markDirty = () => { if (!dirty) { dirty = true; const sb = $('#savebar'); sb.classList.add('dirty'); $('span', sb).textContent = '● لديك تعديلات غير محفوظة'; } };
      form.addEventListener('input', markDirty);
      form.addEventListener('change', markDirty);
      bindImgFields(form, markDirty);
      $$('[data-sync]', form).forEach(c => {
        const t = $(`[data-bind="${c.dataset.sync}"]`, form);
        c.oninput = () => { t.value = c.value; markDirty(); };
        t.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(t.value)) c.value = t.value; };
      });
      // صفوف قابلة للإضافة/الحذف
      $$('[data-add]', form).forEach(b => b.onclick = () => { collect(form, draft); getPath(draft, b.dataset.add).push(JSON.parse(b.dataset.tpl)); dirty = true; paint(); });
      $$('[data-rmrow]', form).forEach(b => b.onclick = () => { collect(form, draft); const [path, i] = b.dataset.rmrow.split('#'); getPath(draft, path).splice(+i, 1); dirty = true; paint(); });
      $('#saveBtn').onclick = async () => {
        collect(form, draft);
        const res = onSave(draft);
        if (res === false) return;
        $('#saveBtn').disabled = true;
        const ok = await persist();
        const sb = $('#saveBtn'); if (sb) sb.disabled = false;
        if (!ok) return;
        dirty = false; V.applyTheme(D.settings); paint(); toast('تم الحفظ ✓ — التعديلات ظاهرة الآن في المتجر');
      };
      window.scrollTo(0, y);
    };
    paint();
  }
  const rmBtn = (path, i) => `<button type="button" class="icon-btn danger" data-rmrow="${path}#${i}" title="حذف">${I.trash}</button>`;
  const addBtn = (path, tpl, label) => `<button type="button" class="btn btn--light btn--sm" data-add="${path}" data-tpl='${esc(JSON.stringify(tpl))}'>${I.plus} ${label}</button>`;

  /* ======================= محتوى الرئيسية ======================= */
  function viewHome(root) {
    const draft = { home: V.clone(D.home) };
    actions(`<a href="${V.LINKS.store}" ${STORE_T} class="btn btn--light">${I.external} فتح المتجر</a>`);
    formView(root, draft, (d) => {
      const h = d.home;
      return `
      ${card('الواجهة الرئيسية (Hero)', 'image', `<div class="fgrid">
        ${F.text('home.heroBadge', 'الشارة الصغيرة', h.heroBadge)}
        ${F.text('home.heroTitle', 'العنوان الرئيسي', h.heroTitle)}
        ${F.text('home.heroHighlight', 'الكلمة المميزة باللون', h.heroHighlight, { hint: 'تظهر بعد العنوان بلون الهوية' })}
        ${F.text('home.heroBtn', 'نص الزر الأساسي', h.heroBtn)}
        ${F.area('home.heroSubtitle', 'النص الوصفي', h.heroSubtitle, { rows: 2 })}
        ${F.text('home.heroBtn2', 'نص الزر الثانوي', h.heroBtn2, { hint: 'اتركه فارغاً لإخفائه' })}
        <div></div>
        ${F.img('home.heroImage', 'صورة الواجهة', h.heroImage, { alpha: true, hint: 'أفضل نتيجة: صورة PNG مفرّغة (بدون خلفية) فتطفو فوق الدائرة الذهبية. الصورة العادية تظهر داخل إطار ذهبي.' })}
      </div>`, '', 'أول ما يراه الزائر عند فتح المتجر')}

      ${card('الأرقام تحت الواجهة', 'star', `<div class="rows">${(h.stats || []).map((s, i) => `<div class="rowi rowi--stat">
          <input class="input" data-bind="home.stats.${i}.value" value="${esc(s.value)}" placeholder="الرقم (مثال: +5K)">
          <input class="input" data-bind="home.stats.${i}.label" value="${esc(s.label)}" placeholder="الوصف">${rmBtn('home.stats', i)}</div>`).join('')}</div>`,
        addBtn('home.stats', { value: '', label: '' }, 'إضافة رقم'))}

      ${card('الشريط المتحرك', 'bolt', F.text('home.marquee', 'الكلمات (افصل بينها بـ •)', h.marquee, { full: true, dir: 'ltr' }))}

      ${card('قسم المتجر', 'box', `<div class="fgrid">${F.text('home.shopTitle', 'عنوان القسم', h.shopTitle)}${F.text('home.shopSubtitle', 'الوصف', h.shopSubtitle)}</div>`)}

      ${card('بانر العرض', 'gift', `<div class="stack" style="gap:16px">${F.sw('home.promoOn', 'إظهار بانر العرض', h.promoOn)}<div class="fgrid">
        ${F.text('home.promoBadge', 'الشارة', h.promoBadge)}${F.text('home.promoTitle', 'العنوان', h.promoTitle)}
        ${F.area('home.promoText', 'النص', h.promoText, { rows: 2 })}${F.text('home.promoBtn', 'نص الزر', h.promoBtn)}
        ${F.img('home.promoImage', 'صورة العرض', h.promoImage)}</div></div>`)}

      ${card('المميزات', 'shield', `<div class="rows">${(h.features || []).map((f, i) => `<div class="rowi rowi--feature">
          <select class="select" data-bind="home.features.${i}.icon">${Object.entries(FEATURE_ICONS).map(([k, t]) => `<option value="${k}" ${f.icon === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <input class="input" data-bind="home.features.${i}.title" value="${esc(f.title)}" placeholder="العنوان">
          <input class="input" data-bind="home.features.${i}.text" value="${esc(f.text)}" placeholder="الوصف">${rmBtn('home.features', i)}</div>`).join('')}</div>`,
        addBtn('home.features', { icon: 'check', title: '', text: '' }, 'إضافة ميزة'))}

      ${card('من نحن', 'heart', `<div class="stack" style="gap:16px">${F.sw('home.aboutOn', 'إظهار قسم من نحن', h.aboutOn)}<div class="fgrid">
        ${F.text('home.aboutTitle', 'العنوان', h.aboutTitle, { full: true })}${F.area('home.aboutText', 'النص', h.aboutText, { rows: 5 })}
        ${F.img('home.aboutImage', 'الصورة', h.aboutImage)}</div></div>`)}

      ${card('آراء العملاء', 'chat', `<div class="stack" style="gap:16px">${F.sw('home.testimonialsOn', 'إظهار آراء العملاء', h.testimonialsOn)}
        <div class="rows">${(h.testimonials || []).map((t, i) => `<div class="rowi rowi--testi">
          <input class="input" data-bind="home.testimonials.${i}.name" value="${esc(t.name)}" placeholder="الاسم">
          <input class="input" data-bind="home.testimonials.${i}.city" value="${esc(t.city)}" placeholder="المدينة">
          <select class="select" data-type="number" data-bind="home.testimonials.${i}.rating">${[5, 4, 3, 2, 1].map(n => `<option value="${n}" ${+t.rating === n ? 'selected' : ''}>${'★'.repeat(n)}</option>`).join('')}</select>
          ${rmBtn('home.testimonials', i)}
          <textarea class="textarea" data-bind="home.testimonials.${i}.text" placeholder="نص الرأي">${esc(t.text)}</textarea></div>`).join('')}</div></div>`,
        addBtn('home.testimonials', { name: '', city: '', text: '', rating: 5 }, 'إضافة رأي'))}`;
    }, (d) => { D.home = d.home; });
  }

  /* ======================= الإعدادات ======================= */
  let pendingPass = '';
  function viewSettings(root) {
    const draft = { settings: V.clone(D.settings), priv: V.clone(PV.data.settings) };
    formView(root, draft, (d) => {
      const s = d.settings, q = d.priv;
      return `
      ${card('التسعير والدفع', 'money', `<div class="fgrid">
        ${F.num('priv.defaultMargin', 'هامش الربح الافتراضي لكل منتج', q.defaultMargin, { hint: 'يُقترح تلقائياً عند إضافة منتج جديد (مثلاً 250 ليرة)' })}
        ${F.num('priv.defaultExtra', 'تكاليف إضافية افتراضية لكل منتج', q.defaultExtra, { hint: 'شحن، تغليف، عمولات — تُضاف لسعر الشراء' })}
        ${F.text('priv.bankName', 'اسم البنك', q.bankName, { ph: 'مثال: Ziraat Bankası' })}
        ${F.text('settings.paymentAccountHolder', 'اسم صاحب حساب الدفع', s.paymentAccountHolder || q.accountHolder)}
        ${F.text('settings.paymentIban', 'رقم IBAN للدفع', s.paymentIban || q.iban, { full: true, dir: 'ltr', ph: 'TR00 0000 0000 0000 0000 00', hint: 'يظهر للعميل عند إتمام الطلب بعد نشر الإعدادات' })}
      </div>`, '', 'بيانات التحويل المعروضة للعميل بعد النشر')}

      ${card('هوية المتجر', 'star', `<div class="fgrid">
        ${F.text('settings.storeName', 'اسم المتجر (لاتيني)', s.storeName, { dir: 'ltr' })}
        ${F.text('settings.storeNameAr', 'اسم المتجر (عربي)', s.storeNameAr)}
        ${F.text('settings.tagline', 'الشعار النصي', s.tagline, { full: true })}
        ${F.img('settings.logo', 'أيقونة الشعار (تظهر في الهيدر)', s.logo, { alpha: true, max: 400, full: false, hint: 'PNG بخلفية شفافة يعطي أفضل نتيجة' })}
        ${F.img('settings.logoFull', 'الشعار الكامل (صفحة الدخول)', s.logoFull, { alpha: true, max: 600, full: false })}
        <div class="field full">${F.sw('settings.logoText', 'إظهار اسم المتجر بجانب الأيقونة', s.logoText !== false)}</div>
      </div>`)}

      ${card('الألوان', 'image', `<div class="fgrid fgrid--3">
        ${F.color('settings.primary', 'اللون الأساسي (الذهبي)', s.primary)}
        ${F.color('settings.dark', 'اللون الداكن', s.dark)}
        ${F.color('settings.cream', 'لون الخلفيات الفاتحة', s.cream)}
      </div><button type="button" class="btn btn--light btn--sm" id="resetColors" style="margin-top:14px">${I.refresh} استعادة ألوان الهوية</button>`, '', 'تُطبّق على كامل المتجر ولوحة التحكم')}

      ${card('واتساب والتواصل', 'whatsapp', `<div class="fgrid">
        ${F.text('settings.whatsapp', 'رقم واتساب المتجر *', s.whatsapp, { dir: 'ltr', ph: '905xxxxxxxxx', hint: 'بالأرقام فقط مع رمز الدولة بدون + أو 00 — مثال: 905321234567' })}
        ${F.text('settings.phone', 'رقم الهاتف (للعرض)', s.phone, { dir: 'ltr' })}
        ${F.text('settings.email', 'البريد الإلكتروني', s.email, { dir: 'ltr' })}
        ${F.text('settings.address', 'العنوان', s.address)}
        ${F.text('settings.workingHours', 'ساعات العمل', s.workingHours)}
      </div>`)}

      ${card('حسابات التواصل الاجتماعي', 'instagram', `<div class="fgrid">
        ${F.text('settings.instagram', 'Instagram', s.instagram, { dir: 'ltr', ph: 'https://instagram.com/...' })}
        ${F.text('settings.tiktok', 'TikTok', s.tiktok, { dir: 'ltr', ph: 'https://tiktok.com/@...' })}
        ${F.text('settings.facebook', 'Facebook', s.facebook, { dir: 'ltr' })}
        ${F.text('settings.x', 'X (تويتر)', s.x, { dir: 'ltr' })}
      </div>`, '', 'اترك الحقل فارغاً لإخفاء الأيقونة')}

      ${card('العملة والشحن', 'truck', `<div class="fgrid">
        ${F.text('settings.currency', 'رمز العملة', s.currency)}
        ${F.select('settings.currencyPosition', 'موضع الرمز', s.currencyPosition, { after: 'بعد السعر (1.250 ₺)', before: 'قبل السعر (₺ 1.250)' })}
        ${F.num('settings.shippingFee', 'رسوم الشحن', s.shippingFee)}
        ${F.num('settings.freeShippingOver', 'شحن مجاني للطلبات فوق', s.freeShippingOver, { hint: 'ضع 0 لإلغاء الشحن المجاني' })}
      </div>`)}

      ${card('شريط الإعلان العلوي', 'bolt', `<div class="stack" style="gap:14px">${F.sw('settings.announcementOn', 'إظهار الشريط', s.announcementOn)}${F.text('settings.announcement', 'نص الإعلان', s.announcement, { full: true })}</div>`)}

      ${card('الظهور في محركات البحث (SEO)', 'search', `<div class="fgrid">
        ${F.text('settings.seoTitle', 'عنوان الموقع في نتائج Google', s.seoTitle, { full: true, hint: 'يُفضّل أقل من 60 حرفاً، ويحتوي اسم المتجر وما تبيعه' })}
        ${F.text('settings.gaId', 'معرّف Google Analytics (لعدّ الزوار)', s.gaId || '', { full: true, dir: 'ltr', ph: 'G-XXXXXXXXXX', hint: 'اختياري — من analytics.google.com' })}
        ${F.area('settings.seoDescription', 'وصف الموقع في نتائج Google', s.seoDescription, { rows: 3, hint: 'يُفضّل بين 120 و160 حرفاً: ماذا تبيع، أين، ولماذا يشتري العميل منك' })}
      </div>`, '', 'هذا ما يظهر للناس عند البحث عن متجرك في Google')}

      ${card('تذييل الصفحة', 'layout', F.area('settings.footerText', 'نبذة قصيرة عن المتجر', s.footerText, { rows: 3 }))}

      ${card('الأمان — كلمة مرور لوحة التحكم', 'lock', `<div class="fgrid">
        <div class="field"><label>كلمة المرور الجديدة</label><input class="input" type="password" id="np1" autocomplete="new-password"></div>
        <div class="field"><label>تأكيد كلمة المرور</label><input class="input" type="password" id="np2" autocomplete="new-password"></div>
      </div><button type="button" class="btn btn--primary" id="changePass" style="margin-top:14px">${I.lock} تغيير كلمة المرور</button>`, '', D.settings.adminPassHash ? 'كلمة مرور مخصصة مفعّلة ✓' : 'تستخدم حالياً كلمة المرور الافتراضية')}`;
    }, (d) => {
      d.settings.paymentIban = String(d.settings.paymentIban || '').replace(/\s/g, '').toUpperCase();
      if (d.settings.paymentIban) {
        const v = d.settings.paymentIban;
        if (!/^TR\d{24}$/.test(v)) { toast('صيغة الآيبان التركي غير صحيحة', true); return false; }
        const digits = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
        let rem = 0; for (const c of digits) rem = (rem * 10 + Number(c)) % 97;
        if (rem !== 1) { toast('رقم الآيبان غير صالح، تحقق منه', true); return false; }
      }
      d.settings.whatsapp = String(d.settings.whatsapp).replace(/\D/g, '');
      d.settings.gaId = String(d.settings.gaId || '').trim().toUpperCase();
      if (d.settings.gaId && !/^G-[A-Z0-9]{4,20}$/.test(d.settings.gaId)) { toast('معرّف Google Analytics يجب أن يبدأ بـ G-', true); return false; }
      const np1 = $('#np1') ? $('#np1').value : '', np2 = $('#np2') ? $('#np2').value : '';
      if (np1 || np2) {
        if (np1.length < 6) { toast('كلمة المرور يجب أن تكون 6 أحرف على الأقل', true); return false; }
        if (np1 !== np2) { toast('كلمتا المرور غير متطابقتين', true); return false; }
        pendingPass = np1;
      }
      d.settings.adminPassHash = D.settings.adminPassHash;
      D.settings = d.settings;
      PV.data.settings = Object.assign(PV.data.settings, d.priv);
      if (pendingPass) {
        const np = pendingPass; pendingPass = '';
        hash(np).then(h => { PV.data.adminPassHash = h; if (V.Cloud.db) D.settings.adminPassHash = h; return PV.save(); })
          .then(() => toast('تم الحفظ وتغيير كلمة المرور ✓'));
      } else PV.save();
    });

    root.onclick = async (e) => {
      if (e.target.closest('#resetColors')) {
        const def = V.DEFAULTS.settings;
        [['primary', def.primary], ['dark', def.dark], ['cream', def.cream]].forEach(([k, v]) => {
          $(`[data-bind="settings.${k}"]`).value = v; $(`[data-sync="settings.${k}"]`).value = v;
        });
        $('#vform').dispatchEvent(new Event('input'));
      }
      if (e.target.closest('#changePass')) {
        const a = $('#np1').value, b = $('#np2').value;
        if (a.length < 6) { toast('كلمة المرور يجب أن تكون 6 أحرف على الأقل', true); return; }
        if (a !== b) { toast('كلمتا المرور غير متطابقتين', true); return; }
        PV.data.adminPassHash = await hash(a);
        if (V.Cloud.db) D.settings.adminPassHash = PV.data.adminPassHash;
        await PV.save();
        if (await persist()) { $('#np1').value = $('#np2').value = ''; toast('تم تغيير كلمة المرور ✓'); }
      }
    };
  }

  /* ======================= الكوبونات ======================= */
  function viewCoupons(root) {
    const draft = { coupons: V.clone(D.coupons || []) };
    formView(root, draft, (d) => card('أكواد الخصم', 'tag', `
      <div class="rows">${d.coupons.length ? d.coupons.map((c, i) => `<div class="rowi rowi--coupon">
        <input class="input" data-bind="coupons.${i}.code" value="${esc(c.code)}" placeholder="الكود (مثال: SALE10)" dir="ltr" style="text-transform:uppercase;font-weight:800">
        <select class="select" data-bind="coupons.${i}.type"><option value="percent" ${c.type === 'percent' ? 'selected' : ''}>نسبة %</option><option value="fixed" ${c.type === 'fixed' ? 'selected' : ''}>مبلغ ثابت</option></select>
        <input class="input" type="number" min="0" data-type="number" data-bind="coupons.${i}.value" value="${c.value}" placeholder="القيمة">
        <label class="switch" style="padding:8px 12px"><span>فعال</span><input type="checkbox" data-bind="coupons.${i}.active" ${c.active ? 'checked' : ''}></label>
        ${rmBtn('coupons', i)}</div>`).join('') : '<div class="empty">' + I.tag + '<p>لا توجد أكواد خصم</p></div>'}</div>`,
      addBtn('coupons', { code: '', type: 'percent', value: 10, active: true }, 'كود جديد'),
      'يُدخل العميل الكود في سلة المشتريات ويُحسب الخصم تلقائياً ويظهر في رسالة واتساب'),
    (d) => {
      d.coupons = d.coupons.map(c => ({ ...c, code: String(c.code).trim().toUpperCase() })).filter(c => c.code);
      if (d.coupons.some(c => c.type === 'percent' && (c.value <= 0 || c.value > 100))) { toast('نسبة الخصم يجب أن تكون بين 1 و 100', true); return false; }
      D.coupons = d.coupons;
    });
  }

  /* ======================= النشر والنسخ الاحتياطي ======================= */
  const download = (content, name, type) => V.download(content, name, type);
  function viewBackup(root) {
    const usage = V.storageUsage();
    root.innerHTML = `<div class="stack">
      ${V.Cloud.db ? card('النشر', 'upload', `<div class="notice notice--ok">${I.check}<div><strong>متجرك متصل بقاعدة بيانات سحابية.</strong> كل ما تحفظه في لوحة التحكم يظهر فوراً لجميع زوار هذا الرابط، والطلبات من كل الأجهزة تصل إلى صفحة الطلبات. لا تحتاج لرفع أي ملف.</div></div>
        <p class="muted" style="margin-top:14px;font-size:14px">إن أردت لاحقاً نقل المتجر إلى استضافتك الخاصة، نزّل ملف data.json وضعه بجانب index.html.</p>
        <button class="btn btn--light" id="exportPublish" style="margin-top:10px">${I.download} تنزيل data.json</button>`) : card('النشر المباشر على الموقع', 'upload', ghCardHTML())}
      ${card('النسخ الاحتياطي', 'database', `
        <p class="muted" style="margin-bottom:14px;font-size:14px">احفظ نسخة كاملة من المتجر (المنتجات، الصور المرفوعة، الإعدادات، الطلبات) واستعدها في أي وقت أو على جهاز آخر.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn--primary" id="exportFull">${I.download} تنزيل نسخة احتياطية كاملة</button>
          <button class="btn btn--light" id="importBtn">${I.upload} استيراد نسخة / ملف data.json</button>
        </div>
        <div class="meter" style="margin-top:18px"><i style="width:${Math.min(100, usage.used / usage.max * 100)}%"></i></div>
        <small class="muted">مساحة المتصفح المستخدمة: ${(usage.used / 1024 / 1024).toFixed(2)} MB من ~5 MB</small>`)}
      ${card('استيراد بيانات الموردين', 'lock', `
        <p class="muted" style="margin-bottom:14px;font-size:14px">إذا جهّزتُ لك ملف <b dir="ltr">velora-suppliers.json</b> (روابط الموردين وأسعار الشراء)، اختره هنا فتُضاف كل الروابط إلى منتجاتك دفعة واحدة. البيانات تُحفظ في مستودعك الخاص ولا تظهر في الموقع.</p>
        <button class="btn btn--gold" id="importSup">${I.upload} اختر ملف بيانات الموردين</button>
        <p class="muted" style="font-size:13px;margin-top:10px">${Object.keys(PV.data.products).filter(id => PV.data.products[id].supplierUrl).length} منتج لديه رابط مورد حالياً من أصل ${D.products.length}.</p>`)}
      ${card('منطقة الخطر', 'alert', `
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn--danger" id="clearOrders">${I.trash} حذف جميع الطلبات</button>
          <button class="btn btn--danger" id="resetAll">${I.refresh} إعادة المتجر للبيانات الافتراضية</button>
        </div><small class="muted" style="display:block;margin-top:10px">ننصحك بتنزيل نسخة احتياطية قبل أي إعادة ضبط.</small>`)}
    </div>`;
    const stamp = () => new Date().toISOString().slice(0, 10);
    if (!V.Cloud.db) bindGhCard(root);
    if ($('#exportPublish')) $('#exportPublish').onclick = async () => { if (await download(JSON.stringify(D, null, 1), 'data.json')) toast('تم تجهيز data.json'); };
    $('#exportFull').onclick = () => download(JSON.stringify({ type: 'velora-backup', date: Date.now(), data: D, orders: OS().all() }), `velora-backup-${stamp()}.json`);
    $('#importBtn').onclick = () => {
      const inp = $('#importFile'); inp.value = '';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        try {
          const j = JSON.parse(await f.text());
          if (j.type === 'velora-suppliers') { await importSuppliers(j); return; }
          const data = j.type === 'velora-backup' ? j.data : j;
          if (!data.settings || !Array.isArray(data.products)) throw new Error();
          if (!(await ask('سيتم استبدال بيانات المتجر الحالية بالبيانات المستوردة. متابعة؟', 'استيراد', false))) return;
          D = V.merge(V.clone(V.DEFAULTS), data);
          if (j.orders && !V.Cloud.db) V.ls.set('velora_orders_v1', j.orders);
          if (await persist()) { V.applyTheme(D.settings); toast('تم استيراد البيانات ✓'); nav(current, true); }
        } catch (e) { toast('ملف غير صالح', true); }
      };
      inp.click();
    };
    $('#importSup').onclick = () => $('#importBtn').click();
    $('#clearOrders').onclick = async () => { if (await ask('حذف جميع الطلبات نهائياً؟', 'حذف الكل')) { await OS().clear(); renderNav(); toast('تم حذف الطلبات'); } };
    $('#resetAll').onclick = async () => {
      if (!(await ask('سيتم حذف كل تعديلاتك (المنتجات، الصور، النصوص) وإعادة المتجر لحالته الافتراضية. هل أنت متأكد؟', 'إعادة الضبط'))) return;
      const pass = D.settings.adminPassHash;
      D = V.clone(V.DEFAULTS); D.settings.adminPassHash = pass;
      if (await persist()) { V.applyTheme(D.settings); toast('تمت إعادة الضبط'); nav(current, true); }
    };
  }

  // استيراد روابط الموردين وأسعار الشراء من ملف خاص
  async function importSuppliers(j) {
    const ok = (u) => !u || /^https?:\/\//i.test(u);
    let n = 0, skipped = 0;
    Object.entries(j.products || {}).forEach(([id, x]) => {
      if (!D.products.some(p => p.id === id) || !x || !ok(x.supplierUrl)) { skipped++; return; }
      PV.data.products[id] = Object.assign({}, PV.get(id), {
        supplierUrl: String(x.supplierUrl || ''), cost: x.cost === '' || x.cost == null ? '' : Number(x.cost),
        extraCost: Number(x.extraCost) || 0, margin: Number(x.margin) || 0, checkedAt: String(x.checkedAt || ''),
        supplierNotes: String(x.supplierNotes || '').slice(0, 500), autoPrice: false });
      n++;
    });
    await PV.save();
    toast(`تم استيراد بيانات ${n} منتج ✓${skipped ? ` (تخطّي ${skipped})` : ''}`);
    nav(current, true);
  }
  function ghCardHTML() {
    const c = GH.cfg(), on = GH.ready();
    const steps = `<ol>
          <li><b>مستودع البيانات الخاصة موجود باسم velora-store. إذا احتجت مستودعاً آخر</b> افتح <a href="https://github.com/new" target="_blank" rel="noopener" style="text-decoration:underline" dir="ltr">github.com/new</a>، اكتب الاسم <b dir="ltr">velora-store</b>، واختر <b dir="ltr">Private</b> (مهم جداً)، ثم <b dir="ltr">Create repository</b>.</li>
          <li><b>أنشئ رمز الوصول:</b> افتح <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" style="text-decoration:underline" dir="ltr">github.com/settings/personal-access-tokens/new</a></li>
          <li>في <b dir="ltr">Token name</b> اكتب <b dir="ltr">velora</b>، وفي <b dir="ltr">Expiration</b> اختر مدة طويلة.</li>
          <li>تحت <b dir="ltr">Repository access</b> اختر <b dir="ltr">Only select repositories</b> ثم اختر <b dir="ltr">velora</b> و <b dir="ltr">velora-store</b> معاً.</li>
          <li>تحت <b dir="ltr">Permissions</b> اضغط <b dir="ltr">Add permissions</b> ← <b dir="ltr">Contents</b> ← غيّرها إلى <b dir="ltr">Read and write</b>.</li>
          <li>اضغط <b dir="ltr">Generate token</b>، انسخ الرمز (يبدأ بـ <b dir="ltr">github_pat_</b>) والصقه بالأسفل، ثم اضغط «حفظ واختبار الاتصال».</li>
        </ol>`;
    return `${on ? `<div class="notice notice--ok" style="margin-bottom:16px">${I.check}<div><strong>النشر المباشر مفعّل.</strong> كل «حفظ» يُنشر على موقعك خلال دقيقة أو دقيقتين، مع صفحة مستقلة لكل منتج وخريطة الموقع لمحركات البحث.
          ${PV.on() ? `<br><strong>المستودع الخاص متصل ✓</strong> روابط الموردين وأسعار الشراء والطلبات محفوظة فيه ولا يراها أحد غيرك.` : '<br><b style="color:#92400e">المستودع الخاص غير متصل:</b> روابط الموردين والطلبات محفوظة على هذا الجهاز فقط.'}</div></div>`
      : `<div class="notice notice--info" style="margin-bottom:16px">${I.alert}<div><strong>اربط لوحة التحكم مرة واحدة على كل جهاز تستخدمه</strong> (الكمبيوتر والجوال):${steps}</div></div>`}
      <div class="fgrid">
        <div class="field"><label>اسم حساب GitHub</label><input class="input" id="gh_owner" dir="ltr" value="${esc(c.owner)}"></div>
        <div class="field"><label>مستودع الموقع (عام)</label><input class="input" id="gh_repo" dir="ltr" value="${esc(c.repo)}"></div>
        <div class="field"><label>مستودع البيانات الخاصة (Private)</label><input class="input" id="gh_priv" dir="ltr" value="${esc(c.privateRepo || 'velora-store')}"></div>
        <div class="field"><label>رمز الوصول (Token)</label><input class="input" id="gh_token" type="password" dir="ltr" autocomplete="off" placeholder="${on ? '•••••••• (محفوظ — اتركه فارغاً للإبقاء عليه)' : 'github_pat_...'}"></div>
        <div class="field full"><small>الرمز يُحفظ في هذا المتصفح فقط ولا يُنشر على الموقع. لا تفتح لوحة التحكم على جهاز عام أو جهاز شخص آخر.</small></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
        <button class="btn btn--gold" id="gh_save">${I.check} حفظ واختبار الاتصال</button>
        ${on ? `<button class="btn btn--primary" id="gh_publish">${I.upload} انشر كل التعديلات الآن</button><button class="btn btn--danger" id="gh_off">إلغاء الربط</button>` : ''}
      </div>`;
  }
  function bindGhCard(root) {
    $('#gh_save').onclick = async () => {
      const prev = GH.cfg();
      const cfg = { owner: $('#gh_owner').value.trim(), repo: $('#gh_repo').value.trim(), privateRepo: $('#gh_priv').value.trim() || 'velora-store',
        branch: prev.branch || 'main', token: $('#gh_token').value.trim() || prev.token, privateOn: false };
      if (!cfg.owner || !cfg.repo || !cfg.token) { toast('أكمل اسم الحساب واسم المستودع ورمز الوصول', true); return; }
      V.ls.set('velora_gh', cfg);
      $('#gh_save').disabled = true;
      try {
        const repo = await GH.api('');
        if (repo.permissions && repo.permissions.push === false) throw Object.assign(new Error(), { status: 403 });
        // المستودع الخاص: يجب أن يكون Private فعلاً
        let privMsg = '';
        try {
          const pr = await GH.api('', {}, cfg.privateRepo);
          if (!pr.private) privMsg = 'تنبيه: مستودع البيانات الخاصة ليس Private! لن نحفظ فيه شيئاً حتى تجعله خاصاً.';
          else { V.ls.set('velora_gh', { ...cfg, privateOn: true }); await PV.pull(); await PV.save(); }
        } catch (e) { privMsg = 'تم ربط الموقع، لكن تعذّر الوصول إلى المستودع الخاص: ' + ghError(e); }
        if (privMsg) toast(privMsg, true); else toast('تم الربط بنجاح ✓ — الموقع والمستودع الخاص متصلان');
        await publish();
        nav(current, true);
      } catch (e) {
        V.ls.set('velora_gh', { ...cfg, token: prev.token && prev.token !== cfg.token ? prev.token : '' });
        toast('فشل الاتصال: ' + ghError(e), true);
      } finally { const b = $('#gh_save'); if (b) b.disabled = false; }
    };
    if ($('#gh_publish')) $('#gh_publish').onclick = async () => { if (await publish()) toast('تم النشر ✓'); };
    if ($('#gh_off')) $('#gh_off').onclick = async () => {
      if (!(await ask('إلغاء ربط لوحة التحكم على هذا الجهاز؟ ستبقى بياناتك محفوظة في GitHub.', 'إلغاء الربط'))) return;
      V.ls.set('velora_gh', { ...GH.cfg(), token: '', privateOn: false }); setPub('off'); nav(current, true);
    };
  }

  /* ======================= تشغيل ======================= */
  function startApp() {
    $('#login').hidden = true; $('#app').hidden = false;
    $('#viewStore').innerHTML = `${I.external} عرض المتجر`;
    $('#logoutBtn').innerHTML = `${I.logout} تسجيل الخروج`;
    $('#sideToggle').innerHTML = I.menu;
    $('[data-close-modal]').innerHTML = I.close;
    if (D.settings.logo) $('.side__brand img').src = D.settings.logo;
    if (!V.Cloud.db && !$('#pubState')) {
      $('.side__foot').insertAdjacentHTML('afterbegin', `<a href="#" data-go="backup" style="padding:4px 12px 10px;display:block"><span id="pubState" class="tag" style="white-space:normal;line-height:1.5"></span></a>`);
      const pubAt = V.ls.get('velora_published_at');
      setPub(!GH.ready() ? 'off' : (pubAt && pubAt === D.updatedAt ? 'ok' : 'off'));
      if (GH.ready() && !(pubAt && pubAt === D.updatedAt)) { $('#pubState').className = 'tag tag--warn'; $('#pubState').textContent = 'توجد تعديلات لم تُنشر بعد — اضغط هنا'; }
    }
    go();
    intakeOrder();
  }
  $('#logoutBtn').onclick = () => { try { sessionStorage.removeItem(SESSION); } catch (e) {} showLogin(); };
  let hasSession = false;
  try { hasSession = sessionStorage.getItem(SESSION) === '1'; } catch (e) {}

  // الوضع السحابي: مزامنة مع قاعدة البيانات المشتركة
  if (window.claude && window.claude.use) {
    $('#loginHint').textContent = 'جاري الاتصال بقاعدة البيانات...';
    await Promise.race([V.initCloud(), new Promise(r => setTimeout(r, 6000))]);
    if (V.Cloud.db) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 5000);
        let first = true;
        V.watchStore((data) => {
          if (first) { first = false; clearTimeout(t); if (data) { D = data; V.applyTheme(D.settings); } resolve(); return; }
          if (!data || data.updatedAt === D.updatedAt) return;      // صدى حفظنا
          if (dirty || !$('#modal').hidden) return;                   // لا نستبدل أثناء التعديل
          D = data; V.applyTheme(D.settings);
          if (!$('#app').hidden) nav(current, true);
        });
      });
      V.Orders.watch();
    }
  }
  V.Orders.onChange(() => {
    if ($('#app').hidden) return;
    renderNav();
    if ((current === 'orders' || current === 'dashboard') && $('#modal').hidden) VIEWS[current].render($('#view'));
  });
  if (D.settings.logoFull) $('.login__logo').src = D.settings.logoFull;
  $('.login__back').href = V.LINKS.store;
  $('#viewStore').href = V.LINKS.store;
  if (V.LINKS.cloud) $('#viewStore').removeAttribute('target');

  if (PV.on()) {
    $('#loginHint').textContent = 'جاري تحميل بياناتك الخاصة...';
    try { await PV.pull(); } catch (e) { toast('تعذّر تحميل البيانات الخاصة من GitHub: ' + ghError(e), true); }
  }
  if (hasSession) startApp(); else showLogin();
})();
