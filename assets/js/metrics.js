/* VELORA: consent-based Google Analytics events. No order or contact details are sent. */
(function () {
  const script = document.currentScript;
  const dataUrl = new URL('../../data.json', script.src);
  const key = 'velora_analytics_consent';
  let enabled = false;
  const page = location.origin + location.pathname;
  const referrer = (() => { try { const u = new URL(document.referrer); return u.origin + u.pathname; } catch (_) { return ''; } })();
  window.VeloraMetrics = {
    track(name, params = {}) {
      if (!enabled || !['add_to_cart','begin_checkout','whatsapp_order_click'].includes(name)) return;
      window.gtag('event', name, { ...params, page_location: page, page_referrer: referrer });
    }
  };
  function start(id) {
    if (enabled) return;
    enabled = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: page, page_referrer: referrer });
    const tag = document.createElement('script');
    tag.async = true; tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(tag);
    window.gtag('event', 'page_view', { page_location: page, page_referrer: referrer, page_title: document.title });
  }
  function consent(id) {
    let choice = ''; try { choice = localStorage.getItem(key) || ''; } catch (_) {}
    if (choice === 'yes') { start(id); return; }
    if (choice === 'no') return;
    const box = document.createElement('section');
    box.setAttribute('aria-label', 'إعدادات التحليلات');
    box.style.cssText = 'position:fixed;bottom:14px;right:14px;left:14px;max-width:540px;margin:auto;z-index:10000;background:#181715;color:white;border:1px solid #c29a52;border-radius:14px;padding:14px;font:14px/1.7 Cairo,Arial,sans-serif;box-shadow:0 4px 24px #0004;direction:rtl';
    box.innerHTML = '<div>هل تسمح بقياس زيارات المتجر واستخدام السلة لتحسين تجربتك؟ يمكنك تغيير اختيارك من أسفل الصفحة. · İsteğe bağlı analiz çerezlerine izin veriyor musunuz?</div><div style="display:flex;gap:8px;margin-top:8px"><button type="button" data-yes style="padding:6px 14px;border:0;border-radius:8px;background:#c29a52">موافقة / Kabul</button><button type="button" data-no style="padding:6px 14px;border:1px solid #888;border-radius:8px;background:transparent;color:white">رفض / Reddet</button></div>';
    document.body.appendChild(box);
    const choose = yes => { try { localStorage.setItem(key, yes ? 'yes' : 'no'); } catch (_) {} box.remove(); if (yes) start(id); };
    box.querySelector('[data-yes]').onclick = () => choose(true);
    box.querySelector('[data-no]').onclick = () => choose(false);
  }
  fetch(dataUrl, { cache: 'no-cache' }).then(r => r.json()).then(d => {
    const id = d.settings?.analytics?.measurementId || '';
    if (!/^G-[A-Z0-9]+$/.test(id)) return;
    const reset = document.createElement('button');
    reset.type = 'button'; reset.textContent = 'إعدادات التحليلات / Analiz tercihleri';
    reset.style.cssText = 'display:block;margin:12px auto;background:transparent;border:0;text-decoration:underline;color:inherit;cursor:pointer';
    (document.querySelector('footer') || document.body).appendChild(reset);
    reset.onclick = () => { try { localStorage.removeItem(key); } catch (_) {} location.reload(); };
    consent(id);
  }).catch(() => {});
})();
