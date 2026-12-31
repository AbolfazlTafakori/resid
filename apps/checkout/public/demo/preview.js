(function () {
  'use strict';
  document.documentElement.classList.add('js-ready');
  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ----------------------------------------------------------
         1. Shared Prototype State
      ---------------------------------------------------------- */
  const escapeText = (value) =>
    String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const state = {
    merchantName: 'فروشگاه آبان',
    merchantChar: 'آ',
    dashPage: 'overview',
    checkoutOrder: 'ORDER-1048',
    checkoutState: 'waiting',
    checkoutMethod: 'rial',
    txViewMode: 'normal',
    transactions: [
      {
        id: '#1048',
        amount: '۸۵۰٬۰۰۰ تومان',
        method: 'ریالی',
        status: 'success',
        statusLabel: 'موفق',
        time: 'امروز · ۱۴:۱۲',
        dateGroup: 'today',
      },
      {
        id: '#1047',
        amount: '۱٬۲۰۰٬۰۰۰ تومان',
        method: 'ریالی',
        status: 'review',
        statusLabel: 'در حال بررسی',
        time: 'امروز · ۱۳:۴۵',
        dateGroup: 'today',
      },
      {
        id: '#1046',
        amount: '۴۵۰٬۰۰۰ تومان',
        method: 'رمزارزی',
        status: 'success',
        statusLabel: 'موفق',
        time: 'امروز · ۱۱:۲۰',
        dateGroup: 'today',
      },
      {
        id: '#1045',
        amount: '۶۸۰٬۰۰۰ تومان',
        method: 'ریالی',
        status: 'failed',
        statusLabel: 'ناموفق',
        time: 'دیروز · ۱۸:۰۵',
        dateGroup: 'week',
      },
      {
        id: '#1044',
        amount: '۹۲۰٬۰۰۰ تومان',
        method: 'رمزارزی',
        status: 'expired',
        statusLabel: 'منقضی‌شده',
        time: 'دیروز · ۱۶:۳۰',
        dateGroup: 'week',
      },
    ],
    paymentLinks: [
      {
        order: 'ORDER-1048',
        amount: '۸۵۰٬۰۰۰ تومان',
        ttl: '۱۵ دقیقه',
        status: 'تأییدشده',
        statusClass: 'status-badge--success',
        url: location.origin + '/demo/index.html#/checkout/ORDER-1048',
      },
      {
        order: 'ORDER-1047',
        amount: '۱٬۲۰۰٬۰۰۰ تومان',
        ttl: '۳۰ دقیقه',
        status: 'در حال بررسی',
        statusClass: 'status-badge--warning',
        url: location.origin + '/demo/index.html#/checkout/ORDER-1047',
      },
    ],
    cards: [
      {
        num: '6037-99**-****-4821',
        bank: 'بانک نمونه ملی',
        owner: 'متعلق به تژاد پی',
        merchant: 'فروشگاه آبان',
        status: 'فعال',
        statusClass: 'status-badge--success',
        activity: '۲ دقیقه پیش',
      },
      {
        num: '6219-86**-****-1904',
        bank: 'بانک نمونه سامان',
        owner: 'متعلق به پذیرنده',
        merchant: 'ربات فروشگاهی سرو',
        status: 'فعال',
        statusClass: 'status-badge--success',
        activity: '۱ ساعت پیش',
      },
    ],
    devices: [
      {
        name: 'Pixel 7 — صندوق اصلی',
        status: 'متصل به سرور',
        statusClass: 'status-badge--success',
        heartbeat: '۲ دقیقه پیش',
        os: 'Android 14',
        card: '6037-99**-****-4821',
        pending: '۳ پیام',
      },
      {
        name: 'Galaxy A54 — فروشگاه دوم',
        status: 'در انتظار همگام‌سازی',
        statusClass: 'status-badge--warning',
        heartbeat: '۱۸ دقیقه پیش',
        os: 'Android 13',
        card: '6219-86**-****-1904',
        pending: '۱ پیام',
      },
    ],
    settlements: [
      {
        id: 'STL-403',
        amount: '۲٬۵۰۰٬۰۰۰ تومان',
        dest: 'حساب نمونه مسدود ****4821',
        status: 'آماده درخواست',
        cls: 'status-badge--info',
        date: 'امروز',
      },
      {
        id: 'STL-402',
        amount: '۵٬۰۰۰٬۰۰۰ تومان',
        dest: 'حساب نمونه مسدود ****4821',
        status: 'در حال بررسی',
        cls: 'status-badge--warning',
        date: 'دیروز',
      },
      {
        id: 'STL-401',
        amount: '۷٬۴۰۰٬۰۰۰ تومان',
        dest: 'حساب نمونه مسدود ****4821',
        status: 'تکمیل‌شده',
        cls: 'status-badge--success',
        date: 'هفته گذشته',
      },
    ],
    apiKeys: {
      sandbox: [
        {
          name: 'کلید پیش‌فرض تست',
          masked: 'tp_test_••••••••••••4a9f',
          created: '۱۴۰۵/۰۹/۱۲',
          used: '۱۰ دقیقه پیش',
          active: true,
        },
        {
          name: 'ربات تلگرام (تست)',
          masked: 'tp_test_••••••••••••9c12',
          created: '۱۴۰۵/۰۹/۲۰',
          used: 'دیروز',
          active: true,
        },
      ],
      production: [
        {
          name: 'درگاه اصلی فروشگاه',
          masked: 'tp_live_••••••••••••8b01',
          created: '۱۴۰۵/۱۰/۰۱',
          used: '۲ دقیقه پیش',
          active: true,
        },
      ],
    },
    webhooks: [
      {
        url: 'https://merchant.example.com/webhooks/tazhadpay',
        events: 'payment.verified, settlement.updated',
        status: 'فعال',
        cls: 'status-badge--success',
        last: '۲ دقیقه پیش',
        fails: '۰',
      },
    ],
    webhookLogs: [
      { id: 'EVT-9081', event: 'payment.verified', code: '200 OK', time: '۱۴:۱۲' },
      { id: 'EVT-9080', event: 'payment.created', code: '200 OK', time: '۱۴:۰۴' },
    ],
  };

  const toastBar = document.getElementById('toastBar');
  let toastTimer;
  const showToast = (msg) => {
    toastBar.textContent = msg;
    toastBar.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBar.classList.remove('is-show'), 2200);
  };

  const copyText = async (text, label = 'با موفقیت کپی شد') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      if (!copied) {
        showToast('امکان کپی خودکار وجود ندارد');
        return;
      }
    }
    showToast(label);
  };

  /* ----------------------------------------------------------
         2. Hash Router (Public / Auth / Dashboard / Checkout)
      ---------------------------------------------------------- */
  const views = {
    auth: document.getElementById('view-auth'),
    dashboard: document.getElementById('view-dashboard'),
    checkout: document.getElementById('view-checkout'),
  };

  const authSections = {
    login: document.getElementById('auth-login'),
    register: document.getElementById('auth-register'),
    forgot: document.getElementById('auth-forgot'),
    verify: document.getElementById('auth-verify'),
    onboarding: document.getElementById('auth-onboarding'),
  };

  const PAGE_TITLES = {
    overview: 'نمای کلی',
    transactions: 'تراکنش‌ها',
    'payment-links': 'لینک‌های پرداخت',
    reports: 'گزارش‌ها',
    'cards-devices': 'کارت‌ها و دستگاه‌ها',
    settlement: 'تسویه حساب',
    'api-keys': 'کلیدهای API',
    webhooks: 'وب‌هوک‌ها',
    settings: 'تنظیمات فروشگاه',
    support: 'پشتیبانی',
  };

  const SETTINGS_META = {
    profile: {
      scope: 'account',
      topTitle: 'حساب کاربری',
      heading: 'حساب کاربری',
      sub: 'تنظیمات اطلاعات شخصی، امنیت و اعلان‌های حساب شما',
      trail: 'اطلاعات شخصی',
    },
    'account-security': {
      scope: 'account',
      topTitle: 'حساب کاربری',
      heading: 'حساب کاربری',
      sub: 'تنظیمات اطلاعات شخصی، امنیت و اعلان‌های حساب شما',
      trail: 'امنیت حساب',
    },
    'account-notifications': {
      scope: 'account',
      topTitle: 'حساب کاربری',
      heading: 'حساب کاربری',
      sub: 'تنظیمات اطلاعات شخصی، امنیت و اعلان‌های حساب شما',
      trail: 'اعلان‌ها',
    },
    sessions: {
      scope: 'account',
      topTitle: 'حساب کاربری',
      heading: 'حساب کاربری',
      sub: 'تنظیمات اطلاعات شخصی، امنیت و اعلان‌های حساب شما',
      trail: 'نشست‌ها و دستگاه‌ها',
    },
    'store-info': {
      scope: 'store',
      topTitle: 'تنظیمات فروشگاه',
      heading: 'تنظیمات فروشگاه',
      sub: 'مدیریت اطلاعات، روش‌های پرداخت و ظاهر فروشگاه',
      trail: 'اطلاعات کسب‌وکار',
    },
    'payment-methods': {
      scope: 'store',
      topTitle: 'تنظیمات فروشگاه',
      heading: 'تنظیمات فروشگاه',
      sub: 'مدیریت اطلاعات، روش‌های پرداخت و ظاهر فروشگاه',
      trail: 'روش‌های پرداخت',
    },
    'checkout-appearance': {
      scope: 'store',
      topTitle: 'تنظیمات فروشگاه',
      heading: 'تنظیمات فروشگاه',
      sub: 'مدیریت اطلاعات، روش‌های پرداخت و ظاهر فروشگاه',
      trail: 'ظاهر صفحه پرداخت',
    },
    'store-webhooks': {
      scope: 'store',
      topTitle: 'تنظیمات فروشگاه',
      heading: 'تنظیمات فروشگاه',
      sub: 'مدیریت اطلاعات، روش‌های پرداخت و ظاهر فروشگاه',
      trail: 'وب‌هوک‌ها',
    },
    team: {
      scope: 'store',
      topTitle: 'تنظیمات فروشگاه',
      heading: 'تنظیمات فروشگاه',
      sub: 'مدیریت اطلاعات، روش‌های پرداخت و ظاهر فروشگاه',
      trail: 'اعضای تیم و دسترسی‌ها',
    },
  };

  const showTopView = (name) => {
    Object.entries(views).forEach(([k, el]) => {
      el.hidden = k !== name;
    });
  };

  const syncSettingsChrome = (sectionKey) => {
    const meta = SETTINGS_META[sectionKey] || SETTINGS_META['store-info'];
    const topTitleEl = document.getElementById('topbarPageTitle');
    topTitleEl.textContent = meta.topTitle;
    topTitleEl.title = meta.topTitle;
    document.getElementById('topbarSectionTrail').textContent =
      ` / ${meta.topTitle} / ${meta.trail}`;
    document.getElementById('settingsScopeHeading').textContent = meta.heading;
    document.getElementById('settingsScopeSub').textContent = meta.sub;
    document.querySelectorAll('.settings-scope-btn[data-mobile-scope]').forEach((sb) => {
      const isMatch = sb.dataset.mobileScope === meta.scope;
      sb.classList.toggle('is-active', isMatch);
      sb.setAttribute('aria-pressed', String(isMatch));
    });
    document.querySelectorAll('.settings-nav-group[data-nav-scope]').forEach((grp) => {
      grp.classList.toggle('is-scope-hidden-mobile', grp.dataset.navScope !== meta.scope);
    });
    document.querySelectorAll('.settings-nav-btn[data-settings-section]').forEach((b) => {
      const active = b.dataset.settingsSection === sectionKey;
      b.classList.toggle('is-active', active);
      if (active && window.innerWidth <= 768) {
        requestAnimationFrame(() => {
          const nav = b.closest('.settings-nav-card');
          if (nav) {
            const nb = nav.getBoundingClientRect();
            const bb = b.getBoundingClientRect();
            nav.scrollLeft += bb.left + bb.width / 2 - (nb.left + nb.width / 2);
          }
        });
      }
    });
    document.querySelectorAll('[data-settings-panel]').forEach((p) => {
      p.hidden = p.dataset.settingsPanel !== sectionKey;
    });
    // Keep sidebar active indicator synchronized with Store vs Account scope
    document
      .querySelectorAll('.sb-nav-item[data-dash-page]')
      .forEach((b) => b.classList.remove('is-active'));
    const storeNav = document.querySelector('.sb-nav-item[data-dash-nav="settings-store"]');
    if (storeNav) storeNav.classList.toggle('is-active', meta.scope === 'store');
  };

  const activateDashPage = (pageKey, subSection) => {
    if (pageKey === 'cards') pageKey = 'cards-devices';
    if (pageKey === 'account') {
      pageKey = 'settings';
      subSection = subSection || 'profile';
    }
    if (!Object.hasOwn(PAGE_TITLES, pageKey)) pageKey = 'overview';
    state.dashPage = pageKey;
    document.querySelectorAll('.dash-page').forEach((sec) => {
      sec.hidden = sec.dataset.page !== pageKey;
    });
    document.querySelectorAll('.sb-nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.dashPage === pageKey);
    });
    if (pageKey === 'settings') {
      const secKey = Object.hasOwn(SETTINGS_META, subSection) ? subSection : 'store-info';
      syncSettingsChrome(secKey);
    } else {
      const topTitleEl = document.getElementById('topbarPageTitle');
      topTitleEl.textContent = PAGE_TITLES[pageKey];
      topTitleEl.title = PAGE_TITLES[pageKey];
      document.getElementById('topbarSectionTrail').textContent = ` / ${PAGE_TITLES[pageKey]}`;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const validOrder = (ref) => !!ref && /^[a-zA-Z0-9_-]{1,60}$/.test(ref);
  const validRial = (rial) => Number.isSafeInteger(rial) && rial >= 10000;
  const formatToman = (rial) => (rial / 10).toLocaleString('fa-IR') + ' تومان';

  const handleRoute = () => {
    const hash = window.location.hash || '#/dashboard/overview';
    clearInterval(otpInterval);
    if (hash.startsWith('#/auth/')) {
      const key = hash.slice(7);
      const sub = Object.hasOwn(authSections, key) ? key : 'login';
      showTopView('auth');
      Object.entries(authSections).forEach(([k, el]) => {
        el.hidden = k !== sub;
      });
      if (sub === 'verify') startOtpCountdown();
      if (sub === 'forgot') {
        document.getElementById('forgotForm').hidden = false;
        document.getElementById('forgotSuccess').hidden = true;
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (hash.startsWith('#/dashboard')) {
      const raw = hash.replace(/^#\/dashboard\/?/, '');
      const parts = raw.split('/').filter(Boolean);
      const page = parts[0] || 'overview';
      const sub = parts[1] || '';
      showTopView('dashboard');
      activateDashPage(page, sub);
    } else if (hash.startsWith('#/checkout')) {
      const [, , raw, method, amount] = hash.split('/');
      const custom =
        validOrder(raw) &&
        !/^ORDER-104[4-8]$/.test(raw) &&
        /^\d+$/.test(amount) &&
        validRial(Number(amount));
      const item =
        state.paymentLinks.find((link) => link.order === raw) ||
        state.transactions.find((t) => 'ORDER-' + t.id.slice(1) === raw);
      if ((!custom && amount !== undefined) || (!custom && !item)) {
        navigateTo('#/dashboard/payment-links');
        showToast('لینک نمونه معتبر نیست');
        return;
      }
      const ref = raw;
      document.getElementById('chkAmountText').textContent = custom
        ? formatToman(Number(amount))
        : item.amount;
      const selected = method === 'crypto' || method === 'crypto-only' ? 'crypto' : 'rial';
      const restricted = custom && (method === 'crypto-only' || method === 'rial-only');
      document.querySelectorAll('[data-chk-method]').forEach((button) => {
        const active = button.dataset.chkMethod === selected;
        button.hidden = restricted && !active;
        button.disabled = button.hidden;
        button.style.gridColumn = restricted ? '1 / -1' : '';
        if (active) button.click();
      });
      state.checkoutState = item?.previewState ?? 'waiting';
      document
        .querySelectorAll('[data-chk-state]')
        .forEach((btn) =>
          btn.classList.toggle('is-active', btn.dataset.chkState === state.checkoutState),
        );
      state.checkoutOrder = ref;
      document.getElementById('chkOrderRef').textContent = ref;
      showTopView('checkout');
      renderCheckoutStatus();
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      window.location.assign('/');
    }
  };
  const navigateTo = (route) => {
    if (window.location.hash === route) handleRoute();
    else window.location.hash = route;
  };

  window.addEventListener('hashchange', handleRoute);

  document.addEventListener('click', (e) => {
    const routeBtn = e.target.closest('[data-route]');
    if (routeBtn) {
      e.preventDefault();
      closeSidebarMobile();
      closeTopPopovers();
      navigateTo(routeBtn.dataset.route);
      return;
    }
    const dashBtn = e.target.closest('[data-dash-page]');
    if (dashBtn) {
      e.preventDefault();
      const page = dashBtn.dataset.dashPage;
      closeSidebarMobile();
      closeTopPopovers();
      navigateTo('#/dashboard/' + page);
      return;
    }
    if (e.target.closest('[data-logout]')) {
      e.preventDefault();
      closeSidebarMobile();
      closeTopPopovers();
      showToast('از پنل پذیرنده خارج شدید');
      navigateTo('#home');
    }
  });

  // A guided, read-only tour. No credentials, account creation or OTP delivery.
  for (const [id, route] of Object.entries({
    loginForm: '#/dashboard/overview',
    registerForm: '#/auth/verify',
    verifyForm: '#/auth/onboarding',
  })) {
    document.getElementById(id).addEventListener('submit', (e) => {
      e.preventDefault();
      navigateTo(route);
    });
  }
  document.getElementById('forgotForm').addEventListener('submit', (e) => {
    e.preventDefault();
    e.currentTarget.hidden = true;
    document.getElementById('forgotSuccess').hidden = false;
  });
  let otpInterval;
  const startOtpCountdown = () => {
    clearInterval(otpInterval);
    let sec = 60;
    const btn = document.getElementById('resendOtpBtn');
    const timerSpan = document.createElement('span');
    timerSpan.className = 'num';
    btn.replaceChildren('ارسال مجدد کد (', timerSpan, ' ثانیه)');
    btn.disabled = true;
    btn.style.opacity = '0.6';
    timerSpan.textContent = '۶۰';
    otpInterval = setInterval(() => {
      sec--;
      if (sec <= 0) {
        clearInterval(otpInterval);
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.textContent = 'ارسال مجدد کد (نمایشی)';
      } else {
        timerSpan.textContent = sec.toLocaleString('fa-IR');
      }
    }, 1000);
  };

  document.getElementById('resendOtpBtn').addEventListener('click', () => {
    showToast('کد نمونه 123456 مجدداً شبیه‌سازی شد');
    startOtpCountdown();
  });

  const syncMerchantIdentity = () => {
    document.getElementById('sbMerchantName').textContent = state.merchantName;
    document.getElementById('sbMerchantAvatar').textContent = state.merchantChar;
    document.getElementById('sbFooterMerchant').textContent = state.merchantName;
    document.getElementById('topbarMerchantLabel').textContent = state.merchantName;
    document.getElementById('topbarAvatar').textContent = state.merchantChar;
  };

  // Mobile Dashboard Sidebar Drawer
  const appSidebar = document.getElementById('appSidebar');
  const sbBackdrop = document.getElementById('sbBackdrop');
  const sbMobileOpen = document.getElementById('sbMobileOpen');
  const sbMobileClose = document.getElementById('sbMobileClose');

  const closeSidebarMobile = () => {
    appSidebar.classList.remove('is-open');
    sbBackdrop.classList.remove('is-open');
    setTimeout(() => {
      if (!appSidebar.classList.contains('is-open')) sbBackdrop.hidden = true;
    }, 260);
    sbMobileOpen.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };

  sbMobileOpen.addEventListener('click', () => {
    sbBackdrop.hidden = false;
    sbMobileClose.style.display = 'inline-flex';
    requestAnimationFrame(() => {
      sbBackdrop.classList.add('is-open');
      appSidebar.classList.add('is-open');
    });
    sbMobileOpen.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  });
  sbMobileClose.addEventListener('click', closeSidebarMobile);
  sbBackdrop.addEventListener('click', closeSidebarMobile);

  // Topbar Popovers & Switcher
  const merchantSwitchBtn = document.getElementById('merchantSwitchBtn');
  const merchantSwitchMenu = document.getElementById('merchantSwitchMenu');
  const notifBtn = document.getElementById('notifBtn');
  const notifMenu = document.getElementById('notifMenu');
  const accountMenuBtn = document.getElementById('accountMenuBtn');
  const accountMenu = document.getElementById('accountMenu');

  const closeTopPopovers = () => {
    [merchantSwitchMenu, notifMenu, accountMenu].forEach((m) => {
      if (m) m.hidden = true;
    });
    [merchantSwitchBtn, notifBtn, accountMenuBtn].forEach((b) => {
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  };

  const togglePopover = (btn, menu) => {
    const wasHidden = menu.hidden;
    closeTopPopovers();
    menu.hidden = !wasHidden;
    btn.setAttribute('aria-expanded', String(wasHidden));
  };

  merchantSwitchBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover(merchantSwitchBtn, merchantSwitchMenu);
  });
  notifBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover(notifBtn, notifMenu);
  });
  accountMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover(accountMenuBtn, accountMenu);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.account-menu-wrap') && !e.target.closest('.sb-switcher'))
      closeTopPopovers();
  });

  document.querySelectorAll('[data-switch-merchant]').forEach((opt) => {
    opt.addEventListener('click', () => {
      state.merchantName = opt.dataset.switchMerchant;
      state.merchantChar = opt.dataset.switchChar;
      syncMerchantIdentity();
      closeTopPopovers();
      showToast('نمایش پنل به ' + state.merchantName + ' تغییر یافت');
    });
  });

  // Render Tables
  const statusBadgeHtml = (status, label) => {
    const map = {
      success: 'status-badge--success',
      review: 'status-badge--warning',
      failed: 'status-badge--error',
      expired: 'status-badge--muted',
    };
    return `<span class="status-badge ${map[status] || 'status-badge--info'}">${label}</span>`;
  };

  const renderTransactions = () => {
    const q = (document.getElementById('txSearch').value || '').trim().toLowerCase();
    const st = document.getElementById('txStatusFilter').value;
    const mt = document.getElementById('txMethodFilter').value;
    const dt = document.getElementById('txDateFilter').value;

    const filtered = state.transactions.filter((tx) => {
      if (q && !tx.id.toLowerCase().includes(q) && !tx.amount.includes(q)) return false;
      if (st !== 'all' && tx.status !== st) return false;
      if (mt !== 'all' && tx.method !== mt) return false;
      if (dt !== 'all' && tx.dateGroup !== dt) return false;
      return true;
    });

    const rowHtml = (tx) => `<tr>
          <td data-label="سفارش"><strong>سفارش <bdi class="ltr">${escapeText(tx.id)}</bdi></strong></td>
          <td data-label="مبلغ" class="num"><strong>${escapeText(tx.amount)}</strong></td>
          <td data-label="روش پرداخت">${tx.method}</td>
          <td data-label="وضعیت">${statusBadgeHtml(tx.status, tx.statusLabel)}</td>
          <td data-label="زمان" style="color:var(--text-tertiary);">${tx.time}</td>
          <td data-label="جزئیات"><button type="button" class="btn btn--secondary btn--xs" data-tx-detail="${escapeText(tx.id)}">جزئیات</button></td>
        </tr>`;

    document.getElementById('overviewTxBody').innerHTML = state.transactions
      .slice(0, 4)
      .map(rowHtml)
      .join('');
    document.getElementById('txTableBody').innerHTML = filtered.map(rowHtml).join('');

    const mode = state.txViewMode;
    const isEmpty = mode === 'empty' || (mode === 'normal' && filtered.length === 0);
    document.getElementById('txNormalWrap').hidden = mode !== 'normal' || filtered.length === 0;
    document.getElementById('txLoadingBox').hidden = mode !== 'loading';
    document.getElementById('txEmptyBox').hidden = !isEmpty;
    document.getElementById('txErrorBox').hidden = mode !== 'error';
  };

  ['txSearch', 'txStatusFilter', 'txMethodFilter', 'txDateFilter'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      state.txViewMode = 'normal';
      renderTransactions();
    });
    document.getElementById(id).addEventListener('change', () => {
      state.txViewMode = 'normal';
      renderTransactions();
    });
  });

  document.getElementById('topbarQuickSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('txSearch').value = e.target.value;
      state.txViewMode = 'normal';
      renderTransactions();
      navigateTo('#/dashboard/transactions');
    }
  });

  document.querySelectorAll('[data-tx-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.txViewMode = btn.dataset.txView;
      document
        .querySelectorAll('[data-tx-view]')
        .forEach((b) =>
          b.setAttribute('aria-selected', String(b.dataset.txView === state.txViewMode)),
        );
      renderTransactions();
    });
  });

  document.getElementById('resetTxFiltersBtn').addEventListener('click', () => {
    document.getElementById('txSearch').value = '';
    document.getElementById('txStatusFilter').value = 'all';
    document.getElementById('txMethodFilter').value = 'all';
    document.getElementById('txDateFilter').value = 'all';
    state.txViewMode = 'normal';
    document
      .querySelectorAll('[data-tx-view]')
      .forEach((b) => b.setAttribute('aria-selected', String(b.dataset.txView === 'normal')));
    renderTransactions();
  });

  // Payment Links
  const renderLinks = () => {
    document.getElementById('linksTableBody').innerHTML = state.paymentLinks
      .map(
        (l) => `<tr>
          <td data-label="شناسه سفارش"><bdi class="ltr"><strong>${escapeText(l.order)}</strong></bdi></td>
          <td data-label="مبلغ" class="num">${l.amount}</td>
          <td data-label="انقضا">${escapeText(l.ttl)}</td>
          <td data-label="وضعیت"><span class="status-badge ${l.statusClass}">${l.status}</span></td>
          <td data-label="عملیات">
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn--secondary btn--xs" data-copy-link="${escapeText(l.url)}">کپی لینک</button>
              <button type="button" class="btn btn--primary btn--xs" data-route="${escapeText(new URL(l.url).hash)}">جزئیات پرداخت</button>
            </div>
          </td>
        </tr>`,
      )
      .join('');
  };

  document.getElementById('createLinkForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const orderRef = document.getElementById('plOrderRef').value.trim();
    const rial = Number(document.getElementById('plAmountRial').value);
    if (!validRial(rial)) {
      showToast('مبلغ باید عدد صحیح و حداقل ۱۰٬۰۰۰ ریال باشد');
      return;
    }
    const ttl = document.getElementById('plTtl').value;
    if (!validOrder(orderRef)) {
      showToast('برای شناسه از حروف لاتین، عدد و خط تیره استفاده کنید');
      return;
    }
    if (
      /^ORDER-104[4-8]$/.test(orderRef) ||
      state.paymentLinks.some((link) => link.order === orderRef)
    ) {
      showToast('این شناسه از قبل وجود دارد. شناسهٔ دیگری وارد کنید.');
      return;
    }
    const method = document.getElementById('plMethods').value;
    const route = `#/checkout/${orderRef}/${method}/${rial}`;
    const url = location.origin + '/demo/index.html' + route;

    state.paymentLinks.unshift({
      order: orderRef,
      amount: formatToman(rial),
      ttl,
      status: 'آماده پرداخت',
      statusClass: 'status-badge--info',
      url,
    });
    renderLinks();

    document.getElementById('createdLinkOrder').textContent = orderRef;
    document.getElementById('createdLinkUrl').textContent = url;
    document.getElementById('createdLinkResult').hidden = false;
    document.getElementById('copyCreatedLinkBtn').onclick = () =>
      copyText(url, 'لینک پرداخت کپی شد');
    document.getElementById('openCreatedLinkBtn').onclick = () => navigateTo(route);
  });

  document.addEventListener('click', (e) => {
    const cl = e.target.closest('[data-copy-link]');
    if (cl) copyText(cl.dataset.copyLink, 'لینک پرداخت کپی شد');
  });

  // Reports
  document.getElementById('reportRangeSelect').addEventListener('change', (e) => {
    const val = e.target.value;
    const isEmpty = val === 'empty';
    document.getElementById('reportsDataWrap').hidden = isEmpty;
    document.getElementById('reportsEmptyBox').hidden = !isEmpty;
    if (val === 'month') {
      document.getElementById('repGross').textContent = '۵۴٬۲۰۰٬۰۰۰ تومان';
      document.getElementById('repFees').textContent = '۶۴۰٬۰۰۰ تومان';
      document.getElementById('repNet').textContent = '۵۳٬۵۶۰٬۰۰۰ تومان';
    } else if (val === 'week') {
      document.getElementById('repGross').textContent = '۱۶٬۵۰۰٬۰۰۰ تومان';
      document.getElementById('repFees').textContent = '۲۰۰٬۰۰۰ تومان';
      document.getElementById('repNet').textContent = '۱۶٬۳۰۰٬۰۰۰ تومان';
    }
  });

  document.getElementById('downloadReportBtn').addEventListener('click', () => {
    const csv =
      'Order,Amount_Rial,Method,Status\nORDER-1048,8500000,Rial,Success\nORDER-1047,12000000,Rial,UnderReview\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tazhadpay-demo-report.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('فایل گزارش نمایشی آماده و دانلود شد');
  });

  // Cards & Devices
  const renderCardsDevices = () => {
    document.getElementById('cardsTableBody').innerHTML = state.cards
      .map(
        (c) => `<tr>
          <td data-label="شماره کارت"><span class="bank-card-num">${escapeText(c.num)}</span></td>
          <td data-label="بانک">${escapeText(c.bank)}</td>
          <td data-label="نوع مالکیت"><span class="mini-chip">${escapeText(c.owner)}</span></td>
          <td data-label="پذیرنده متصل">${escapeText(c.merchant)}</td>
          <td data-label="وضعیت"><span class="status-badge ${c.statusClass}">${c.status}</span></td>
          <td data-label="آخرین فعالیت" style="color:var(--text-tertiary);">${c.activity}</td>
        </tr>`,
      )
      .join('');

    document.getElementById('devicesTableBody').innerHTML = state.devices
      .map(
        (d) => `<tr>
          <td data-label="نام دستگاه"><strong>${d.name}</strong></td>
          <td data-label="وضعیت"><span class="status-badge ${d.statusClass}">${d.status}</span></td>
          <td data-label="آخرین سیگنال">${d.heartbeat}</td>
          <td data-label="نسخه اندروید"><bdi class="ltr">${d.os}</bdi></td>
          <td data-label="کارت متصل"><span class="bank-card-num" style="font-size:12.5px;">${d.card}</span></td>
          <td data-label="پیام معطل" class="num">${d.pending}</td>
        </tr>`,
      )
      .join('');
  };

  document.querySelectorAll('[data-cd-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const isCards = tab.dataset.cdTab === 'cards';
      document
        .querySelectorAll('[data-cd-tab]')
        .forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      document.getElementById('cdCardsPanel').hidden = !isCards;
      document.getElementById('cdDevicesPanel').hidden = isCards;
    });
  });

  // Settlement
  const renderSettlements = () => {
    document.getElementById('settlementTableBody').innerHTML = state.settlements
      .map(
        (s) => `<tr>
          <td data-label="شناسه"><bdi class="mono">${s.id}</bdi></td>
          <td data-label="مبلغ" class="num"><strong>${escapeText(s.amount)}</strong></td>
          <td data-label="مقصد نمایشی">${s.dest}</td>
          <td data-label="وضعیت"><span class="status-badge ${s.cls}">${s.status}</span></td>
          <td data-label="تاریخ" style="color:var(--text-tertiary);">${s.date}</td>
        </tr>`,
      )
      .join('');
  };

  // API Keys
  const renderApiKeys = () => {
    const env = document.getElementById('apiEnvSelect').value;
    document.getElementById('apiKeysTableBody').innerHTML = state.apiKeys[env]
      .map(
        (k, idx) => `<tr>
          <td data-label="نام کلید"><strong>${k.name}</strong></td>
          <td data-label="مقدار مسدود"><bdi class="mono" style="font-size:12.5px;">${k.masked}</bdi></td>
          <td data-label="تاریخ ایجاد" class="num">${k.created}</td>
          <td data-label="آخرین استفاده">${k.used}</td>
          <td data-label="وضعیت"><span class="status-badge ${k.active ? 'status-badge--success' : 'status-badge--error'}">${k.active ? 'فعال' : 'لغوشده'}</span></td>
          <td data-label="عملیات">${k.active ? `<button type="button" class="btn btn--danger-soft btn--xs" data-revoke-key="${env}:${idx}">لغو کلید</button>` : '—'}</td>
        </tr>`,
      )
      .join('');
  };
  document.getElementById('apiEnvSelect').addEventListener('change', renderApiKeys);
  document.getElementById('createApiKeyBtn').addEventListener('click', () => {
    const env = document.getElementById('apiEnvSelect').value;
    const prefix = env === 'sandbox' ? 'tp_test_' : 'tp_live_';
    const tail = Math.random().toString(16).slice(2, 6);
    state.apiKeys[env].unshift({
      name: 'کلید جدید (نمایشی)',
      masked: `${prefix}••••••••••••${tail}`,
      created: 'امروز',
      used: 'هنوز استفاده نشده',
      active: true,
    });
    renderApiKeys();
    showToast('کلید نمایشی جدید ساخته شد');
  });
  document.addEventListener('click', (e) => {
    const rk = e.target.closest('[data-revoke-key]');
    if (rk) {
      const [env, idx] = rk.dataset.revokeKey.split(':');
      state.apiKeys[env][Number(idx)].active = false;
      renderApiKeys();
      showToast('کلید در پیش‌نمایش لغو شد');
    }
  });

  // Webhooks
  const renderWebhooks = () => {
    document.getElementById('webhooksTableBody').innerHTML = state.webhooks
      .map(
        (w) => `<tr>
          <td data-label="نشانی"><bdi class="mono" style="font-size:12px;">${escapeText(w.url)}</bdi></td>
          <td data-label="رویدادها"><bdi class="mono" style="font-size:12px;">${w.events}</bdi></td>
          <td data-label="وضعیت"><span class="status-badge ${w.cls}">${w.status}</span></td>
          <td data-label="آخرین ارسال">${w.last}</td>
          <td data-label="خطاها" class="num">${w.fails}</td>
        </tr>`,
      )
      .join('');

    document.getElementById('webhookLogsBody').innerHTML = state.webhookLogs
      .map(
        (l) => `<tr>
          <td data-label="شناسه رویداد"><bdi class="mono">${l.id}</bdi></td>
          <td data-label="نوع رویداد"><bdi class="mono">${l.event}</bdi></td>
          <td data-label="کد پاسخ"><span class="status-badge status-badge--success">${l.code}</span></td>
          <td data-label="زمان" class="num">${l.time}</td>
        </tr>`,
      )
      .join('');
  };

  document.getElementById('sendTestWebhookBtn').addEventListener('click', () => {
    const id = 'EVT-' + Math.floor(9082 + Math.random() * 900);
    state.webhookLogs.unshift({ id, event: 'payment.test_ping', code: '200 OK', time: 'هم‌اکنون' });
    renderWebhooks();
    showToast('رویداد تستی در پیش‌نمایش ارسال شد');
  });

  // Settings Architecture Controller (Navigation, Dirty/Save/Fail States, Profile, Security, Sessions, Team)
  document.querySelectorAll('.settings-scope-btn[data-mobile-scope]').forEach((sb) => {
    sb.addEventListener('click', () => {
      const targetSection = sb.dataset.mobileScope === 'account' ? 'profile' : 'store-info';
      navigateTo('#/dashboard/settings/' + targetSection);
    });
  });

  document.querySelectorAll('.settings-nav-btn[data-settings-section]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigateTo('#/dashboard/settings/' + btn.dataset.settingsSection);
    });
  });

  const setFormStatus = (form, kind, text) => {
    const slot = form.querySelector('.save-state-slot');
    const cancelBtn = form.querySelector('[data-cancel-form]');
    if (!slot) return;
    if (!kind) {
      slot.innerHTML = '';
      if (cancelBtn) cancelBtn.hidden = true;
      return;
    }
    slot.innerHTML = `<span class="save-status-pill save-status-pill--${kind}">${text}</span>`;
    if (cancelBtn) cancelBtn.hidden = kind !== 'dirty' && kind !== 'error';
  };

  const snapshotDefaults = (form) => {
    const snap = {};
    Array.from(form.elements).forEach((el) => {
      if (!el.id) return;
      snap[el.id] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return snap;
  };

  document.querySelectorAll('form[data-settings-form]').forEach((form) => {
    const formKey = form.dataset.settingsForm;
    let initial = snapshotDefaults(form);

    const markDirty = () => setFormStatus(form, 'dirty', 'تغییرات ذخیره نشده است');
    form.addEventListener('input', markDirty);
    form.addEventListener('change', markDirty);

    const cancelBtn = form.querySelector(`[data-cancel-form="${formKey}"]`);
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        Object.entries(initial).forEach(([id, val]) => {
          const el = document.getElementById(id);
          if (!el) return;
          if (el.type === 'checkbox') el.checked = val;
          else el.value = val;
        });
        form.querySelectorAll('.field-error').forEach((er) => {
          er.hidden = true;
        });
        form.querySelectorAll('.is-invalid').forEach((inp) => inp.classList.remove('is-invalid'));
        setFormStatus(form, null, '');
        if (formKey === 'checkout-appearance') updateCheckoutPreview();
      });
    }

    const failBtn = form.querySelector(`[data-simulate-fail="${formKey}"]`);
    if (failBtn) {
      failBtn.addEventListener('click', () => {
        setFormStatus(form, 'saving', 'در حال ذخیره تغییرات…');
        setTimeout(() => {
          setFormStatus(form, 'error', 'ذخیره تغییرات انجام نشد. دوباره تلاش کنید.');
        }, 350);
      });
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      form.querySelectorAll('.field-error').forEach((er) => {
        er.hidden = true;
      });
      form.querySelectorAll('.is-invalid').forEach((inp) => inp.classList.remove('is-invalid'));

      let ok = true;
      const showErr = (id, cond) => {
        const el = document.getElementById(id);
        const err = form.querySelector(`[data-err-for="${id}"]`);
        if (!cond && el && err) {
          err.hidden = false;
          el.classList.add('is-invalid');
          if (ok) el.focus();
          ok = false;
        }
      };

      if (formKey === 'profile') {
        showErr('profFullName', document.getElementById('profFullName').value.trim().length >= 2);
        showErr('profMobile', /^09\d{9}$/.test(document.getElementById('profMobile').value.trim()));
        showErr(
          'profEmail',
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(document.getElementById('profEmail').value.trim()),
        );
      } else if (formKey === 'account-security') {
        const cur = document.getElementById('secCurPw').value;
        const npw = document.getElementById('secNewPw').value;
        const cpw = document.getElementById('secConfPw').value;
        showErr('secCurPw', cur.length >= 1);
        showErr('secNewPw', npw.length >= 8);
        showErr('secConfPw', cpw === npw && cpw.length > 0);
      } else if (formKey === 'store-info') {
        showErr('stDisplayName', document.getElementById('stDisplayName').value.trim().length >= 2);
        showErr(
          'stWebsite',
          /^https?:\/\/.+/.test(document.getElementById('stWebsite').value.trim()),
        );
      } else if (formKey === 'store-webhooks') {
        showErr('swUrl', /^https?:\/\/.+/.test(document.getElementById('swUrl').value.trim()));
      }

      if (!ok) return;

      setFormStatus(form, 'saving', 'در حال ذخیره تغییرات…');
      setTimeout(() => {
        initial = snapshotDefaults(form);
        setFormStatus(form, 'saved', 'تغییرات با موفقیت ذخیره شد');
        if (formKey === 'profile') {
          document.getElementById('profileSummaryName').textContent = document
            .getElementById('profFullName')
            .value.trim();
          document.getElementById('profileSummaryEmail').textContent = document
            .getElementById('profEmail')
            .value.trim();
          document.getElementById('profileSummaryMobile').textContent = document
            .getElementById('profMobile')
            .value.trim();
        } else if (formKey === 'store-info') {
          const name = document.getElementById('stDisplayName').value.trim();
          if (name) {
            state.merchantName = name;
            state.merchantChar = name.charAt(0);
            syncMerchantIdentity();
          }
        } else if (formKey === 'account-security') {
          form.reset();
          initial = snapshotDefaults(form);
        }
      }, 420);
    });
  });

  document.getElementById('focusProfileEditBtn').addEventListener('click', () => {
    document.getElementById('profFullName').focus();
  });

  let twoFaEnabled = false;
  document.getElementById('toggleTwoFaBtn').addEventListener('click', (e) => {
    twoFaEnabled = !twoFaEnabled;
    const badge = document.getElementById('twoFaBadge');
    badge.className =
      'status-badge ' + (twoFaEnabled ? 'status-badge--success' : 'status-badge--warning');
    badge.textContent = twoFaEnabled ? 'فعال' : 'نیازمند تنظیم';
    e.target.textContent = twoFaEnabled ? 'غیرفعال‌سازی در پیش‌نمایش' : 'فعال‌سازی در پیش‌نمایش';
    showToast(
      twoFaEnabled ? 'تأیید دو مرحله‌ای در پیش‌نمایش فعال شد' : 'تأیید دو مرحله‌ای غیرفعال شد',
    );
  });

  // Swatches & Logo Upload Preview
  document.querySelectorAll('.swatch-btn[data-swatch]').forEach((sw) => {
    sw.addEventListener('click', () => {
      document
        .querySelectorAll('.swatch-btn')
        .forEach((b) => b.classList.toggle('is-active', b === sw));
      const form = sw.closest('form');
      if (form) setFormStatus(form, 'dirty', 'تغییرات ذخیره نشده است');
    });
  });
  document.getElementById('stLogoInput').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      document.getElementById('uploadFileName').textContent = file.name;
      const form = e.target.closest('form');
      if (form) setFormStatus(form, 'dirty', 'تغییرات ذخیره نشده است');
    }
  });

  // Checkout Appearance Live Preview
  const updateCheckoutPreview = () => {
    document.getElementById('caPreviewTitle').textContent =
      document.getElementById('caTitle').value || 'فروشگاه آبان';
    document.getElementById('caPreviewNote').textContent =
      document.getElementById('caNote').value || '';
    document.getElementById('caPreviewBtn').textContent =
      document.getElementById('caBtnText').value || 'ادامه و تأیید پرداخت';
  };
  ['caTitle', 'caNote', 'caBtnText'].forEach((id) =>
    document.getElementById(id).addEventListener('input', updateCheckoutPreview),
  );

  // Sessions & Devices List
  const SESSIONS = [
    {
      id: 'sess-1',
      title: 'مرورگر دسکتاپ — ویندوز',
      meta: 'نشست فعلی · IP نمایشی 198.51.100.14',
      status: 'فعال',
      cls: 'status-badge--success',
      current: true,
    },
    {
      id: 'sess-2',
      title: 'اپلیکیشن اندروید — Pixel 7',
      meta: 'آخرین همگام‌سازی: ۲ دقیقه پیش',
      status: 'فعال',
      cls: 'status-badge--success',
      current: false,
    },
    {
      id: 'sess-3',
      title: 'مرورگر موبایل — نشست قبلی',
      meta: 'هفته گذشته · منقضی',
      status: 'منقضی‌شده',
      cls: 'status-badge--muted',
      current: false,
      expired: true,
    },
  ];
  const renderSessions = () => {
    document.getElementById('sessionsList').innerHTML = SESSIONS.map(
      (s) => `
          <div class="session-row">
            <div>
              <div style="font-size:14px; font-weight:700; color:var(--text-primary);">${s.title}</div>
              <div style="font-size:12.5px; color:var(--text-tertiary);">${s.meta}</div>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="status-badge ${s.cls}">${s.status}</span>
              ${!s.current && !s.expired ? `<button type="button" class="btn btn--danger-soft btn--xs" data-revoke-session="${s.id}">لغو نشست</button>` : ''}
            </div>
          </div>`,
    ).join('');
  };
  renderSessions();
  document.addEventListener('click', (e) => {
    const rs = e.target.closest('[data-revoke-session]');
    if (rs) {
      const item = SESSIONS.find((s) => s.id === rs.dataset.revokeSession);
      if (item) {
        item.expired = true;
        item.status = 'منقضی‌شده';
        item.cls = 'status-badge--muted';
        renderSessions();
        showToast('نشست در پیش‌نمایش لغو شد');
      }
    }
  });

  // Team Members
  const TEAM_MEMBERS = [
    {
      name: 'سارا محمدی',
      email: 'merchant@example.com',
      role: 'مالک حساب',
      status: 'فعال',
      cls: 'status-badge--success',
    },
    {
      name: 'علی رضایی',
      email: 'dev@example.com',
      role: 'توسعه‌دهنده',
      status: 'فعال',
      cls: 'status-badge--success',
    },
  ];
  const renderTeam = () => {
    document.getElementById('teamTableBody').innerHTML = TEAM_MEMBERS.map(
      (m) => `<tr>
          <td data-label="نام"><strong>${escapeText(m.name)}</strong></td>
          <td data-label="ایمیل نمایشی"><bdi class="ltr">${escapeText(m.email)}</bdi></td>
          <td data-label="نقش">${escapeText(m.role)}</td>
          <td data-label="وضعیت"><span class="status-badge ${m.cls}">${m.status}</span></td>
        </tr>`,
    ).join('');
  };
  renderTeam();
  document.getElementById('inviteTeamForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('tmName').value.trim();
    const email = document.getElementById('tmEmail').value.trim();
    const role = document.getElementById('tmRole').value;
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    TEAM_MEMBERS.push({ name, email, role, status: 'نیازمند تنظیم', cls: 'status-badge--warning' });
    renderTeam();
    e.target.reset();
    document.getElementById('teamInviteStatus').innerHTML =
      '<span class="save-status-pill save-status-pill--saved">دعوت‌نامه نمایشی ثبت شد</span>';
  });

  // Support form
  document.getElementById('supportForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const sub = document.getElementById('supSubject').value.trim();
    if (!sub) return;
    const id = '#SUP-' + Math.floor(103 + Math.random() * 80);
    document
      .getElementById('supportTicketsList')
      .insertAdjacentHTML(
        'afterbegin',
        `<div class="mini-match-item"><div><div class="mini-match-title">تیکت <bdi class="ltr">${id}</bdi> · ${escapeText(sub)}</div><div class="mini-match-sub">ثبت‌شده در پیش‌نمایش</div></div><span class="status-badge status-badge--info">ثبت شد</span></div>`,
      );
    e.target.reset();
    showToast('تیکت نمایشی ثبت شد');
  });

  /* ----------------------------------------------------------
         7. Customer Checkout View Logic (Connected to Dashboard!)
      ---------------------------------------------------------- */
  const CHK_STATES = {
    waiting: {
      badge: 'status-badge--info',
      label: 'در انتظار پرداخت',
      title: 'در انتظار انجام واریز توسط مشتری',
      desc: 'برای دیدن نتیجه، یکی از وضعیت‌های نمایشی را انتخاب کنید. وجهی واریز نکنید.',
      dashStatus: 'review',
      dashLabel: 'در حال بررسی',
    },
    detected: {
      badge: 'status-badge--info',
      label: 'واریز شناسایی شد',
      title: 'اعلان واریز دریافت شد',
      desc: 'سیستم اعلان اولیه واریز را دریافت کرده و در حال تطبیق مبلغ با سفارش است.',
      dashStatus: 'review',
      dashLabel: 'در حال بررسی',
    },
    review: {
      badge: 'status-badge--warning',
      label: 'در حال بررسی',
      title: 'نیازمند بررسی بیشتر',
      desc: 'تراکنش در صف کنترل دستی پذیرنده قرار دارد. نتیجه از طریق پنل پیگیری می‌شود.',
      dashStatus: 'review',
      dashLabel: 'در حال بررسی',
    },
    confirmed: {
      badge: 'status-badge--success',
      label: 'پرداخت تأیید شد',
      title: 'پرداخت با موفقیت تأیید شد',
      desc: 'وضعیت سفارش در همین پیش‌نمایش تغییر کرد. این صفحه رسید پرداخت واقعی نیست.',
      dashStatus: 'success',
      dashLabel: 'موفق',
    },
    failed: {
      badge: 'status-badge--error',
      label: 'پرداخت ناموفق',
      title: 'پرداخت تأیید نشد',
      desc: 'واریز با اطلاعات سفارش تطبیق داده نشد. در صورت کسر وجه، مورد از طریق پشتیبانی پذیرنده پیگیری می‌شود.',
      dashStatus: 'failed',
      dashLabel: 'ناموفق',
    },
    expired: {
      badge: 'status-badge--muted',
      label: 'لینک منقضی شد',
      title: 'مهلت لینک پرداخت به پایان رسید',
      desc: 'برای تکمیل خرید، لازم است لینک پرداخت جدیدی از سمت پذیرنده دریافت شود.',
      dashStatus: 'expired',
      dashLabel: 'منقضی‌شده',
    },
  };

  const renderCheckoutStatus = (update = false) => {
    const s = CHK_STATES[state.checkoutState];
    document.getElementById('chkStatusBox').innerHTML = `
          <div style="margin-bottom:12px;"><span class="status-badge ${s.badge}">${s.label}</span></div>
          <h2 style="font-size:19px; font-weight:800; color:var(--brand-navy); margin-bottom:8px;">${s.title}</h2>
          <p style="font-size:13.5px; color:var(--text-secondary); line-height:1.8;">${s.desc}</p>`;

    // Opening a preview must not modify the sample records.
    if (!update) return;
    const link = state.paymentLinks.find((item) => item.order === state.checkoutOrder);
    if (link) {
      link.previewState = state.checkoutState;
      link.status = s.label;
      link.statusClass = s.badge;
      renderLinks();
    }
    const tx = state.transactions.find((t) => t.id === state.checkoutOrder.replace('ORDER-', '#'));
    if (tx) {
      tx.previewState = state.checkoutState;
      tx.method = state.checkoutMethod === 'rial' ? 'ریالی' : 'رمزارزی';
      tx.status = s.dashStatus;
      tx.statusLabel = s.dashLabel;
      renderTransactions();
    }
  };

  document.querySelectorAll('[data-chk-state]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.checkoutState = btn.dataset.chkState;
      document
        .querySelectorAll('[data-chk-state]')
        .forEach((b) => b.classList.toggle('is-active', b === btn));
      renderCheckoutStatus(true);
    });
  });

  document.querySelectorAll('[data-chk-method]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isRial = btn.dataset.chkMethod === 'rial';
      state.checkoutMethod = btn.dataset.chkMethod;
      document
        .querySelectorAll('[data-chk-method]')
        .forEach((b) => b.classList.toggle('is-active', b === btn));
      document.getElementById('chkMethodDetails').innerHTML = isRial
        ? `<div class="bank-dest-row"><span class="bank-dest-label">شماره کارت مقصد (نمایشی)</span><span class="bank-card-num">6037-99**-****-4821</span></div><div class="bank-dest-row"><span class="bank-dest-label">نام دارنده حساب</span><span style="font-weight:600;">حساب نمونه نمایشی</span></div>`
        : `<div class="bank-dest-row"><span class="bank-dest-label">دارایی و شبکه</span><span class="ltr" style="font-weight:700;">USDT · TRC20</span></div><div class="bank-dest-row"><span class="bank-dest-label">آدرس نمایشی (غیرواقعی)</span><span class="mono" style="font-size:11.5px;">TExampleDemoAddress000000</span></div>`;
    });
  });

  /* ----------------------------------------------------------
         8. Unified Accessible Modal System
      ---------------------------------------------------------- */
  const appModal = document.getElementById('appModal');
  const appModalTitle = document.getElementById('appModalTitle');
  const appModalSub = document.getElementById('appModalSub');
  const appModalBody = document.getElementById('appModalBody');
  let lastFocus = null;

  const getFocusable = (el) =>
    Array.from(
      el.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
      ),
    ).filter((n) => n.offsetParent !== null);

  const closeModal = () => {
    if (appModal.hidden) return;
    appModal.classList.remove('is-open');
    setTimeout(() => {
      appModal.hidden = true;
    }, 200);
    document.body.style.overflow = '';
    if (lastFocus) {
      lastFocus.focus();
      lastFocus = null;
    }
  };

  const openModal = (title, sub, html, triggerEl) => {
    lastFocus = triggerEl || document.activeElement;
    appModalTitle.textContent = title;
    appModalSub.textContent = sub || '';
    appModalSub.hidden = !sub;
    appModalBody.innerHTML = html;
    appModal.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      appModal.classList.add('is-open');
      const f = getFocusable(appModal);
      if (f.length) f[0].focus();
    });
  };

  const LEGAL_TEXTS = {
    rules: [
      'قوانین و مقررات',
      'چارچوب قوانین همکاری و ضوابط استفاده از خدمات تژاد پی در نسخه نهایی در این بخش منتشر می‌شود.',
    ],
    privacy: [
      'حریم خصوصی',
      'نحوه نگهداری، حفاظت و دسترسی به داده‌های تراکنش‌ها و اطلاعات پذیرنده مطابق سیاست حریم خصوصی پلتفرم در این صفحه ارائه خواهد شد.',
    ],
    terms: [
      'شرایط استفاده',
      'شرایط استفاده از وب‌سایت، پنل پذیرنده، کلیدهای API و اپلیکیشن اندروید پیش از بهره‌برداری عمومی منتشر می‌گردد.',
    ],
    abuse: [
      'گزارش تخلف',
      'مسیر ثبت و پیگیری گزارش‌های سوءاستفاده از لینک‌های پرداخت در نسخه نهایی در این بخش فعال خواهد شد.',
    ],
  };

  document.addEventListener('click', (e) => {
    const modalBtn = e.target.closest('[data-modal-open]');
    if (modalBtn) {
      const type = modalBtn.dataset.modalOpen;
      if (type === 'contact') {
        openModal(
          modalBtn.dataset.contactTitle || 'ارتباط با ما',
          'فرم تماس اختیاری — نسخه نمایشی',
          `
              <form id="contactModalForm" class="form-grid">
                <div class="field"><label for="cName">نام یا نام کسب‌وکار</label><input type="text" id="cName" required placeholder="مثلاً فروشگاه آبان"></div>
                <div class="field"><label for="cEmail">ایمیل کاری</label><input type="email" id="cEmail" dir="ltr" required placeholder="name@example.com"></div>
                <div class="field"><label for="cMsg">پیام شما</label><textarea id="cMsg" placeholder="نیاز فنی یا سؤال خود را بنویسید"></textarea></div>
                <button type="submit" class="btn btn--primary btn--full">ثبت پیام (نمایشی)</button>
              </form>`,
          modalBtn,
        );
        document.getElementById('contactModalForm').addEventListener('submit', (ev) => {
          ev.preventDefault();
          closeModal();
          showToast('پیام شما در پیش‌نمایش ثبت شد');
        });
      } else if (type === 'docs') {
        openModal(
          'مستندات API تژاد پی',
          'پیش‌نمایش ساختار درخواست و وب‌هوک',
          `
              <div style="display:flex; justify-content:center; margin-bottom:16px;"><img src="/brand/tazhadpay-logo.png" alt="لوگوی رسمی تژاد پی TazhadPAY" style="height:48px; width:auto;"></div>
              <p style="margin-bottom:12px;">نمونه نقطه پایانی ایجاد لینک پرداخت در این پیش‌نمایش روی دامنه رزرو‌شده <bdi class="mono">api.example.com</bdi> قرار دارد:</p>
              <pre class="mono" style="margin:0 0 14px; padding:14px; border-radius:12px; background:#030A1C; color:#E2E8F0; font-size:12px; overflow-x:auto;">POST https://api.example.com/v1/payment-links\n{\n  "base_amount_rial": 8500000,\n  "order_ref": "ORDER-1048",\n  "ttl_seconds": 900\n}</pre>
              <div style="display:flex; gap:10px; flex-wrap:wrap;"><button type="button" class="btn btn--primary btn--sm" data-dash-page="api-keys" data-modal-close>مدیریت کلیدهای API در پنل</button></div>`,
          modalBtn,
        );
      } else if (type === 'legal') {
        const [t, body] = LEGAL_TEXTS[modalBtn.dataset.legalKey] || LEGAL_TEXTS.rules;
        openModal(t, 'پیش‌نمایش بخش قوانین', `<p>${body}</p>`, modalBtn);
      } else if (type === 'addCard') {
        openModal(
          'افزودن کارت نمایشی',
          'فقط شماره مسدود و غیرواقعی ثبت می‌شود',
          `
              <form id="addCardForm" class="form-grid">
                <div class="field"><label for="acBank">نام بانک</label><input type="text" id="acBank" required value="بانک نمونه ملت"></div>
                <div class="field"><label for="acMask">شماره مسدود (۴ رقم آخر)</label><input type="text" id="acMask" dir="ltr" maxlength="4" required value="7712"></div>
                <div class="field"><label for="acOwner">نوع مالکیت</label><select id="acOwner"><option value="متعلق به پذیرنده">متعلق به پذیرنده</option><option value="متعلق به تژاد پی">متعلق به تژاد پی</option></select></div>
                <button type="submit" class="btn btn--primary btn--full">افزودن به جدول نمایشی</button>
              </form>`,
          modalBtn,
        );
        document.getElementById('addCardForm').addEventListener('submit', (ev) => {
          ev.preventDefault();
          state.cards.unshift({
            num: `6104-33**-****-${document.getElementById('acMask').value || '7712'}`,
            bank: document.getElementById('acBank').value,
            owner: document.getElementById('acOwner').value,
            merchant: state.merchantName,
            status: 'فعال',
            statusClass: 'status-badge--success',
            activity: 'هم‌اکنون',
          });
          renderCardsDevices();
          closeModal();
          showToast('کارت نمایشی اضافه شد');
        });
      } else if (type === 'pairDevice') {
        openModal(
          'اتصال دستگاه اندرویدی جدید',
          'پیش‌نمایش کد جفت‌سازی دستگاه',
          `
              <div style="text-align:center; padding:10px 0;">
                <img src="/brand/tazhadpay-emblem.png" alt="نشان رسمی تژاد پی" style="height:40px; width:auto; margin:0 auto 12px;">
                <p style="margin-bottom:12px;">کد نمایشی جفت‌سازی را در اپلیکیشن اندروید وارد کنید:</p>
                <div class="mono" style="padding:12px; border-radius:12px; background:var(--surface-muted); font-size:18px; font-weight:700; color:var(--brand-navy);">TP-PAIR-4829</div>
              </div>`,
          modalBtn,
        );
      } else if (type === 'requestSettlement') {
        openModal(
          'ثبت درخواست تسویه (نمایشی)',
          'هیچ انتقال بانکی واقعی انجام نمی‌شود',
          `
              <form id="reqStlForm" class="form-grid">
                <div class="field"><label for="stlAmt">مبلغ درخواستی (تومان)</label><input type="text" id="stlAmt" value="۳٬۰۰۰٬۰۰۰ تومان" required></div>
                <button type="submit" class="btn btn--primary btn--full">ثبت درخواست در پیش‌نمایش</button>
              </form>`,
          modalBtn,
        );
        document.getElementById('reqStlForm').addEventListener('submit', (ev) => {
          ev.preventDefault();
          state.settlements.unshift({
            id: 'STL-' + Math.floor(404 + Math.random() * 90),
            amount: document.getElementById('stlAmt').value,
            dest: 'حساب نمونه مسدود ****4821',
            status: 'در حال بررسی',
            cls: 'status-badge--warning',
            date: 'هم‌اکنون',
          });
          renderSettlements();
          closeModal();
          showToast('درخواست تسویه در پیش‌نمایش ثبت شد');
        });
      } else if (type === 'addWebhook') {
        openModal(
          'افزودن نشانی وب‌هوک',
          'نشانی نمونه',
          `
              <form id="addWhForm" class="form-grid">
                <div class="field"><label for="whUrl">نشانی <bdi class="ltr">Endpoint</bdi></label><input type="url" id="whUrl" dir="ltr" value="https://api.example.com/webhooks/pay" required></div>
                <button type="submit" class="btn btn--primary btn--full">افزودن</button>
              </form>`,
          modalBtn,
        );
        document.getElementById('addWhForm').addEventListener('submit', (ev) => {
          ev.preventDefault();
          state.webhooks.unshift({
            url: document.getElementById('whUrl').value,
            events: 'payment.verified',
            status: 'فعال',
            cls: 'status-badge--success',
            last: 'ثبت‌شده',
            fails: '۰',
          });
          renderWebhooks();
          closeModal();
          showToast('وب‌هوک نمایشی اضافه شد');
        });
      }
      return;
    }

    const txDetailBtn = e.target.closest('[data-tx-detail]');
    if (txDetailBtn) {
      const tx = state.transactions.find((t) => t.id === txDetailBtn.dataset.txDetail);
      if (tx) {
        openModal(
          `جزئیات سفارش ${escapeText(tx.id)}`,
          'پیش‌نمایش رکورد تراکنش',
          `
              <div class="bank-dest-box">
                <div class="bank-dest-row"><span class="bank-dest-label">شماره سفارش</span><bdi class="ltr"><strong>${escapeText(tx.id)}</strong></bdi></div>
                <div class="bank-dest-row"><span class="bank-dest-label">مبلغ</span><strong class="num">${escapeText(tx.amount)}</strong></div>
                <div class="bank-dest-row"><span class="bank-dest-label">روش پرداخت</span><span>${tx.method}</span></div>
                <div class="bank-dest-row"><span class="bank-dest-label">وضعیت</span>${statusBadgeHtml(tx.status, tx.statusLabel)}</div>
                <div class="bank-dest-row"><span class="bank-dest-label">زمان ثبت</span><span>${tx.time}</span></div>
              </div>
              <button type="button" class="btn btn--primary btn--sm" data-route="#/checkout/${tx.id.replace('#', 'ORDER-')}" data-modal-close>مشاهده در صفحه پرداخت مشتری</button>`,
          txDetailBtn,
        );
      }
      return;
    }

    if (e.target.closest('[data-modal-close]') || e.target === appModal) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!appModal.hidden) closeModal();
      else if (appSidebar.classList.contains('is-open')) closeSidebarMobile();
      else {
        closeTopPopovers();
      }
    } else if (e.key === 'Tab' && !appModal.hidden) {
      const f = getFocusable(appModal);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    }
  });
  renderTransactions();
  renderLinks();
  renderCardsDevices();
  renderSettlements();
  renderApiKeys();
  renderWebhooks();
  handleRoute();
})();
