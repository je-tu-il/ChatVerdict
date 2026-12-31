/* Hybrid Monetization Layer for ChatVerdict
   - Free tier: Unlimited basic offline verdicts + AdMob banner/rewarded bridge (safe web fallback, ATT/UMP notice)
   - ChatVerdict Pro: €3.99/mo or €24.99/yr (+ 3-day free trial)
   - Consumable Story/Deep-Analysis Credit Packs: €2.99 for 5 Story Cards
   - Local Verdict History & Story Card Export gating + Restore Purchases (Apple Guideline 3.1.2) */

export const PRODUCTS = {
  PRO_MONTHLY: {
    id: 'com.jetuil.chatverdict.pro.monthly',
    type: 'subscription',
    priceEur: 3.99,
    period: 'month',
    trialDays: 3
  },
  PRO_ANNUAL: {
    id: 'com.jetuil.chatverdict.pro.annual',
    type: 'subscription',
    priceEur: 24.99,
    period: 'year',
    trialDays: 3
  },
  CREDITS_5: {
    id: 'com.jetuil.chatverdict.credits.5',
    type: 'consumable',
    priceEur: 2.99,
    credits: 5
  }
};

export const ADMOB_CONFIG = {
  // Replace with production AdMob unit IDs before final store submission
  ios: {
    bannerId: 'ca-app-pub-3940256099942544/2934735716',
    rewardedId: 'ca-app-pub-3940256099942544/1712485313'
  },
  android: {
    bannerId: 'ca-app-pub-3940256099942544/6300978111',
    rewardedId: 'ca-app-pub-3940256099942544/5224354917'
  }
};

const STATE_KEY = 'cv_monetization_v1';
const HISTORY_KEY = 'cv_history_v1';
const FREE_HISTORY_LIMIT = 1;

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

export function createMonetization({ storage, plugins, platform } = {}) {
  const store = storage || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : createMemoryStorage());
  const native = plugins !== undefined ? plugins : (globalThis.window?.Capacitor?.isNativePlatform?.() ? globalThis.window.Capacitor.Plugins : null);
  const os = platform || globalThis.window?.Capacitor?.getPlatform?.() || 'web';

  const defaultState = { pro: false, plan: null, credits: 1, restoredAt: null, consentAck: false };

  function loadState() {
    try {
      const raw = store.getItem(STATE_KEY);
      if (!raw) return { ...defaultState };
      const parsed = JSON.parse(raw);
      return {
        pro: Boolean(parsed.pro),
        plan: parsed.plan || null,
        credits: Number.isFinite(parsed.credits) ? Math.max(0, parsed.credits) : 1,
        restoredAt: parsed.restoredAt || null,
        consentAck: Boolean(parsed.consentAck)
      };
    } catch {
      return { ...defaultState };
    }
  }

  function saveState(next) {
    try { store.setItem(STATE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  }

  function getState() {
    return loadState();
  }

  function isPro() {
    return loadState().pro;
  }

  function getCredits() {
    return loadState().credits;
  }

  function canExportStoryCard() {
    const s = loadState();
    return s.pro || s.credits > 0;
  }

  function consumeStoryCredit() {
    const s = loadState();
    if (s.pro) return { ok: true, remaining: s.credits, via: 'pro' };
    if (s.credits <= 0) return { ok: false, remaining: 0, via: 'locked' };
    const next = saveState({ ...s, credits: s.credits - 1 });
    return { ok: true, remaining: next.credits, via: 'credit' };
  }

  async function purchase(productKey) {
    const product = PRODUCTS[productKey];
    if (!product) return { ok: false, error: 'unknown_product' };

    // Native StoreKit / Play Billing / RevenueCat bridge when available
    const billing = native?.Purchases || native?.InAppPurchase || native?.StoreKit;
    if (billing?.purchaseProduct) {
      try {
        await billing.purchaseProduct({ productIdentifier: product.id });
      } catch (err) {
        return { ok: false, error: err?.message || 'purchase_cancelled' };
      }
    }

    const s = loadState();
    if (product.type === 'subscription') {
      const next = saveState({ ...s, pro: true, plan: product.id });
      await hideBannerAd();
      return { ok: true, product, state: next, simulated: !billing?.purchaseProduct };
    }
    const next = saveState({ ...s, credits: s.credits + product.credits });
    return { ok: true, product, state: next, simulated: !billing?.purchaseProduct };
  }

  async function restorePurchases() {
    const billing = native?.Purchases || native?.InAppPurchase || native?.StoreKit;
    let restoredPro = false;
    if (billing?.restorePurchases) {
      try {
        const res = await billing.restorePurchases();
        restoredPro = Boolean(res?.customerInfo?.entitlements?.active?.pro || res?.pro || res?.restored);
      } catch (err) {
        return { ok: false, restored: false, error: err?.message || 'restore_failed' };
      }
    } else {
      restoredPro = loadState().pro;
    }
    const s = loadState();
    const next = saveState({ ...s, pro: restoredPro || s.pro, restoredAt: Date.now() });
    return { ok: true, restored: next.pro, state: next, simulated: !billing?.restorePurchases };
  }

  async function showBannerAd() {
    if (isPro()) return { shown: false, reason: 'pro_ad_free' };
    const adId = os === 'ios' ? ADMOB_CONFIG.ios.bannerId : ADMOB_CONFIG.android.bannerId;
    if (native?.AdMob?.showBanner) {
      try {
        await native.AdMob.showBanner({ adId, position: 'BOTTOM_CENTER', npa: true });
        return { shown: true, native: true, adId };
      } catch {
        return { shown: false, reason: 'admob_error' };
      }
    }
    return { shown: true, native: false, adId, fallback: true };
  }

  async function hideBannerAd() {
    if (native?.AdMob?.hideBanner) {
      try { await native.AdMob.hideBanner(); } catch { /* ignore */ }
    }
    return { hidden: true };
  }

  async function watchRewardedAd() {
    const adId = os === 'ios' ? ADMOB_CONFIG.ios.rewardedId : ADMOB_CONFIG.android.rewardedId;
    if (native?.AdMob?.prepareRewardVideoAd && native?.AdMob?.showRewardVideoAd) {
      try {
        await native.AdMob.prepareRewardVideoAd({ adId, npa: true });
        await native.AdMob.showRewardVideoAd();
      } catch (err) {
        return { ok: false, error: err?.message || 'ad_failed' };
      }
    }
    const s = loadState();
    const next = saveState({ ...s, credits: s.credits + 1 });
    return { ok: true, added: 1, credits: next.credits, simulated: !native?.AdMob?.showRewardVideoAd };
  }

  function getHistory() {
    try {
      const raw = store.getItem(HISTORY_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveVerdictToHistory(entry) {
    const list = getHistory();
    const item = {
      id: entry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      savedAt: entry.savedAt || Date.now(),
      title: String(entry.title || ''),
      sideA: String(entry.sideA || ''),
      sideB: String(entry.sideB || ''),
      faultA: Number(entry.faultA ?? 50),
      faultB: Number(entry.faultB ?? 50),
      health: Number(entry.health ?? 50),
      count: Number(entry.count ?? 0)
    };
    const pro = isPro();
    const maxItems = pro ? 100 : FREE_HISTORY_LIMIT;
    const updated = [item, ...list].slice(0, maxItems);
    try { store.setItem(HISTORY_KEY, JSON.stringify(updated)); } catch { /* ignore */ }
    return { ok: true, item, limited: !pro && list.length >= FREE_HISTORY_LIMIT, total: updated.length };
  }

  function clearHistory() {
    try { store.removeItem(HISTORY_KEY); } catch { /* ignore */ }
    return [];
  }

  function getAutoRenewalDisclosure(lang = 'fr') {
    if (lang === 'en') {
      return '3-day free trial, then €3.99/month or €24.99/year. Payment charged to Apple ID / Google Play account. Auto-renews unless canceled at least 24 hours before period end. Manage in Account Settings.';
    }
    return "Essai gratuit de 3 jours, puis 3,99 €/mois ou 24,99 €/an. Facturé via Apple ID / Google Play. Renouvellement automatique sauf annulation au moins 24 h avant la fin de la période. Gérez dans les réglages du compte.";
  }

  return {
    PRODUCTS,
    ADMOB_CONFIG,
    getState,
    isPro,
    getCredits,
    canExportStoryCard,
    consumeStoryCredit,
    purchase,
    restorePurchases,
    showBannerAd,
    hideBannerAd,
    watchRewardedAd,
    getHistory,
    saveVerdictToHistory,
    clearHistory,
    getAutoRenewalDisclosure
  };
}
