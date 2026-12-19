/* Read-only GA4 reporting through the signed-in administrator's Google OAuth token. */
(function () {
  const esc = v => String(v || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = n => Number(n || 0).toLocaleString('ar');
  function loadGoogle() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = resolve; s.onerror = reject; document.head.appendChild(s);
    });
  }
  window.VeloraTrafficAdmin = {
    render(root, data, save) {
      const cfg = data.settings.analytics || (data.settings.analytics = {});
      root.innerHTML = `<div class="stack">
        <section class="card"><div class="card__head"><h3>زيارات المتجر ومسار الطلب</h3></div>
        <p class="muted">تظهر بيانات الزوار الذين وافقوا على التحليلات بعد تفعيل Google Analytics. نقرة واتساب مؤشر نية طلب، ولا تؤكد الدفع.</p>
        <div class="fgrid"><div class="field"><label>الفترة</label><select class="input" id="trafficDays"><option value="7">7 أيام</option><option value="30" selected>30 يوماً</option><option value="90">90 يوماً</option></select></div></div>
        <button class="btn btn--gold" id="trafficConnect">عرض بيانات Google Analytics</button>
        <div id="trafficResult" class="muted" style="margin-top:14px">لم يتم تحميل بيانات Google بعد.</div></section>
        <section class="card"><h3>ربط التحليلات</h3><p class="muted">أدخل معرّف القياس ومعرّف الموقع الرقمي ومعرّف عميل OAuth للويب. فعّل Google Analytics Data API وأضف أصل المتجر إلى أصول JavaScript المصرح بها في Google Cloud.</p>
        <form id="trafficConfig" class="fgrid">
          <div class="field full"><label>Measurement ID</label><input class="input" dir="ltr" id="measureId" placeholder="G-XXXXXXXXXX" value="${esc(cfg.measurementId)}"></div>
          <div class="field full"><label>GA4 Property ID</label><input class="input" dir="ltr" id="propertyId" placeholder="123456789" value="${esc(cfg.propertyId)}"></div>
          <div class="field full"><label>OAuth Web Client ID</label><input class="input" dir="ltr" id="clientId" placeholder="...apps.googleusercontent.com" value="${esc(cfg.clientId)}"></div>
          <button class="btn btn--dark" type="submit">حفظ إعدادات الربط</button></form>
        <p class="muted">بعد الحفظ انشر التعديلات من قسم النشر والنسخ الاحتياطي.</p></section>
        <section class="card"><h3>ظهور Google</h3><p>تابع النقرات ومرات الظهور وطلبات الفهرسة في Search Console.</p>
        <a class="btn btn--light" href="https://search.google.com/search-console?resource_id=https%3A%2F%2Faasamaosman.github.io%2Fvelora%2F" target="_blank" rel="noopener">فتح Search Console</a>
        <a class="btn btn--light" href="https://analytics.google.com/analytics/" target="_blank" rel="noopener">فتح Analytics</a></section></div>`;
      const result = root.querySelector('#trafficResult');
      root.querySelector('#trafficConfig').onsubmit = async e => {
        e.preventDefault();
        const next = { measurementId: root.querySelector('#measureId').value.trim().toUpperCase(), propertyId: root.querySelector('#propertyId').value.trim(), clientId: root.querySelector('#clientId').value.trim() };
        if ((next.measurementId && !/^G-[A-Z0-9]+$/.test(next.measurementId)) || (next.propertyId && !/^\d+$/.test(next.propertyId)) || (next.clientId && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(next.clientId))) { result.textContent = 'تحقق من صيغة المعرّفات.'; return; }
        Object.assign(cfg, next); const ok = await save(); result.textContent = ok ? 'حُفظت الإعدادات. انشرها من قسم النشر.' : 'تعذّر الحفظ.';
      };
      root.querySelector('#trafficConnect').onclick = async () => {
        if (!cfg.clientId || !cfg.propertyId) { result.textContent = 'أدخل معرّف الموقع وعميل OAuth أولاً.'; return; }
        try {
          result.textContent = 'جارٍ تجهيز تسجيل Google…'; await loadGoogle();
          const client = google.accounts.oauth2.initTokenClient({ client_id: cfg.clientId, scope: 'https://www.googleapis.com/auth/analytics.readonly',
            callback: async token => {
              if (token.error || !token.access_token) { result.textContent = 'لم يكتمل تفويض Google.'; return; }
              try {
                const days = Number(root.querySelector('#trafficDays').value);
                const dateRanges = [{ startDate: (days - 1) + 'daysAgo', endDate: 'today' }];
                const report = async body => {
                  const res = await fetch('https://analyticsdata.googleapis.com/v1beta/properties/' + encodeURIComponent(cfg.propertyId) + ':runReport', { method:'POST', headers:{ Authorization:'Bearer ' + token.access_token, 'Content-Type':'application/json' }, body:JSON.stringify({dateRanges, ...body}) });
                  if (!res.ok) throw new Error('Google Analytics: HTTP ' + res.status);
                  return res.json();
                };
                const [totals, events, trend] = await Promise.all([
                  report({ metrics:[{name:'totalUsers'},{name:'sessions'},{name:'screenPageViews'}] }),
                  report({ dimensions:[{name:'eventName'}], metrics:[{name:'totalUsers'},{name:'eventCount'}], dimensionFilter:{filter:{fieldName:'eventName',inListFilter:{values:['add_to_cart','begin_checkout','whatsapp_order_click']}}} }),
                  report({ dimensions:[{name:'date'}], metrics:[{name:'sessions'}], orderBys:[{dimension:{dimensionName:'date'}}] })
                ]);
                const t = (totals.rows?.[0]?.metricValues || []).map(x=>Number(x.value));
                const map = {}; (events.rows || []).forEach(r=>map[r.dimensionValues[0].value] = Number(r.metricValues[0].value));
                const cart = map.add_to_cart || 0, clicked = map.whatsapp_order_click || 0, diff = Math.max(0, cart - clicked);
                const points = (trend.rows || []).map(r=>[r.dimensionValues[0].value,Number(r.metricValues[0].value)]);
                const max = Math.max(1,...points.map(x=>x[1]));
                const tiles = [['زوار فريدون',t[0]],['جلسات',t[1]],['مشاهدات الصفحات',t[2]],['أضافوا للسلة',cart],['بدأوا الطلب',map.begin_checkout || 0],['ضغطوا إرسال واتساب',clicked]];
                result.innerHTML = '<div class="stats">' + tiles.map(([label,n])=>'<div class="card"><strong style="font-size:24px">'+number(n)+'</strong><div>'+label+'</div></div>').join('') + '</div><p>تقدير من أضافوا للسلة دون نقرة واتساب في الفترة '+number(diff)+' · '+(cart ? Math.round(diff/cart*100) : 0)+'٪. قد يعود الزائر لاحقاً.</p><h4>الجلسات اليومية</h4><div style="display:flex;align-items:end;gap:3px;height:100px;direction:ltr">'+points.map(([date,n])=>'<div title="'+esc(date)+': '+n+'" style="flex:1;min-width:2px;background:#c29a52;height:'+Math.max(2,n/max*100)+'%"></div>').join('')+'</div>';
              } catch (err) { result.textContent = 'تعذّر تحميل التقرير. تحقق من الصلاحيات وتفعيل Google Analytics Data API. ' + err.message; }
            } });
          client.requestAccessToken();
        } catch (_) { result.textContent = 'تعذّر تحميل تسجيل Google.'; }
      };
    }
  };
})();
