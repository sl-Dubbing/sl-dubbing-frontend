// # FILE frontend/sl-dubbing-frontend-main/js/shared/04-auth-headers.js
// # AR وحدات مشتركة — auth، credits، menu
// # KW مصادقة,auth
// # CONVENTION — FN/AR/KW + # block كل ~6 أسطر — FUNCTION_INDEX.md DOMAIN_INDEX.md
// =====================================================================
// 📒 فهرس الدوال — js/shared/04-auth-headers.js
// ---------------------------------------------------------------------
//  بناء_ترويسات_مصادقة_API  → getApiAuthHeaders
// =====================================================================
(function (global) {
  const SL = global.SLShared;

  // # FN accessTokenExpiresSoon
  // # AR True when the access token exp is within skew seconds
  // # KW مصادقة,auth,JWT,supabase
  function accessTokenExpiresSoon(token, skewSec) {
    try {
      const part = String(token || '').split('.')[1];
      if (!part) return true;
      let b64 = part.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const payload = JSON.parse(atob(b64));
      const exp = Number(payload.exp);
      if (!Number.isFinite(exp)) return false;
      const now = Math.floor(Date.now() / 1000);
      return exp <= now + (skewSec == null ? 120 : skewSec);
    } catch (_) {
      return false;
    }
  }

  /** بناء_ترويسات_مصادقة_API — sub من JWT يجب أن يطابق X-User-Id (مطلوب للباكند) */
  // # FN getApiAuthHeaders
  // # AR المصادقة والجلسة (getApiAuthHeaders)
  // # KW مصادقة,auth,JWT,supabase
  function getApiAuthHeaders() {
    // # localStorage — تخزين محلي
    const token = (
      typeof global.readGlotixToken === 'function'
        ? global.readGlotixToken()
        : ''
    ).trim();
    // # guard — شرط رفض أو خروج مبكر
    if (!token) return null;
    const userId =
      typeof global.parseJwtSub === 'function' ? global.parseJwtSub(token) : null;
    // # guard — شرط رفض أو خروج مبكر
    if (!userId) return null;
    // # return — إرجاع النتيجة
    return {
      Authorization: 'Bearer ' + token,
      'X-User-Id': userId,
    };
  }

  /** تجديد_ترويسات_المصادقة_من_Supabase — قبل طلبات الدبلجة الحرجة */
  // # FN refreshApiAuthHeadersFromSupabase
  // # AR refresh API —  auth headers from supabase (refreshApiAuthHeadersFromSupabase)
  // # KW مصادقة,auth,JWT,supabase
  async function refreshApiAuthHeadersFromSupabase() {
    const supa = typeof global.getSupabase === 'function' ? global.getSupabase() : null;
    // # guard — شرط رفض أو خروج مبكر
    if (!supa?.auth?.getSession) return getApiAuthHeaders();
    // # try — معالجة عملية قد تفشل
    try {
      const {
        data: { session },
      // # block — معالجة أخطاء
      } = await supa.auth.getSession();
      let active = session;
      const stale = !active?.access_token || accessTokenExpiresSoon(active.access_token);
      if (stale && typeof supa.auth.refreshSession === 'function') {
        const refreshed = await supa.auth.refreshSession();
        if (refreshed?.data?.session?.access_token) active = refreshed.data.session;
      }
      // # guard — شرط رفض أو خروج مبكر
      if (!active?.access_token || !active?.user?.id) return getApiAuthHeaders();
      // # localStorage — تخزين محلي
      if (typeof global.writeGlotixToken === 'function') {
        global.writeGlotixToken(active.access_token);
      }
      // # localStorage — تخزين محلي
      localStorage.setItem(
        'sl_user_cache',
        // # تسلسل JSON للطلب
        JSON.stringify({
          // # block — تحديث واجهة/DOM
          id: String(active.user.id),
          email: active.user.email || '',
        }),
      );
      // # return — إرجاع النتيجة
      return {
        Authorization: 'Bearer ' + active.access_token,
        // # block — إرجاع نتيجة
        'X-User-Id': String(active.user.id),
      };
    } catch (_) {
      // # return — إرجاع النتيجة
      return getApiAuthHeaders();
    }
  }

  SL.authHeaders = { getApiAuthHeaders, refreshApiAuthHeadersFromSupabase };
  global.getApiAuthHeaders = getApiAuthHeaders;
  global.refreshApiAuthHeadersFromSupabase = refreshApiAuthHeadersFromSupabase;
})(window);
