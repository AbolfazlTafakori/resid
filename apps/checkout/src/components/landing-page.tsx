'use client';
import { useState, useRef, useEffect, type KeyboardEvent } from 'react';
import { ContactDialog } from './landing/contact-dialog';
import { snippets, Sample } from './landing/samples';

type Show = (title: string) => void;

function cycleOptions(e: KeyboardEvent<HTMLDivElement>) {
  const options = Array.from(e.currentTarget.querySelectorAll('button'));
  const current = options.indexOf(e.target as HTMLButtonElement);
  const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
  const dx = rtl ? -1 : 1;
  const index: Record<string, number> = {
    ArrowDown: current + 1,
    ArrowUp: current - 1,
    ArrowRight: current + dx,
    ArrowLeft: current - dx,
    Home: 0,
    End: options.length - 1,
  };
  const next = index[e.key];
  if (next === undefined || current < 0) return;
  e.preventDefault();
  const button = options[(next + options.length) % options.length];
  button?.focus();
  button?.click();
}
function useCopy() {
  const [label, setLabel] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setLabel('کپی شد');
    } catch {
      setLabel('کپی نشد');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLabel(''), 2200);
  }
  return { label, copy };
}
function Navigation({
  panel,
  show,
  setMethod,
}: {
  panel: string;
  show: Show;
  setMethod: (method: string) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dropdown = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 12);
    const outside = (e: PointerEvent) => {
      if (!dropdown.current?.contains(e.target as Node)) setMenu(false);
    };
    const desktop = window.matchMedia('(min-width:1025px)');
    const resize = () => {
      drawer.current?.close();
      setMenu(false);
    };
    scroll();
    window.addEventListener('scroll', scroll, { passive: true });
    document.addEventListener('pointerdown', outside);
    desktop.addEventListener('change', resize);
    return () => {
      window.removeEventListener('scroll', scroll);
      document.removeEventListener('pointerdown', outside);
      desktop.removeEventListener('change', resize);
    };
  }, []);

  return (
    <>
      {' '}
      <header className={'site-header' + (scrolled ? ' is-scrolled' : '')} id="siteHeader">
        <div className="site-container header-inner">
          <a href="#top" aria-label="صفحه اصلی تژاد پی TazhadPAY" className="brand-link">
            <img
              src="/brand/tazhadpay-logo.png"
              alt="لوگوی رسمی تژاد پی TazhadPAY"
              className="brand-img-full brand-full-desktop"
            />
            <span className="brand-mobile-lockup">
              <img
                src="/brand/tazhadpay-emblem.png"
                alt="نشان رسمی تژاد پی"
                className="brand-img-emblem"
              />
            </span>
          </a>
          <nav aria-label="منوی اصلی" className="desktop-nav">
            <div
              ref={dropdown}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setMenu(false);
                  trigger.current?.focus();
                }
              }}
              className="nav-item"
            >
              <button
                ref={trigger}
                onClick={() => setMenu(!menu)}
                aria-expanded={menu}
                type="button"
                id="productsBtn"
                aria-controls="productsMenu"
                className="nav-trigger"
              >
                محصولات
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.85"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6"></path>
                </svg>
              </button>
              <div
                className={'dropdown-panel' + (menu ? ' is-open' : '')}
                onClick={() => setMenu(false)}
                id="productsMenu"
                aria-labelledby="productsBtn"
              >
                <a href="#products" className="dropdown-item">
                  <span aria-hidden="true" className="dropdown-icon">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="5" width="18" height="14" rx="3"></rect>
                      <path d="M3 10h18M7 15h4"></path>
                    </svg>
                  </span>
                  <span>
                    <span className="dropdown-title">درگاه پرداخت</span>
                    <span className="dropdown-desc">دریافت و مدیریت پرداخت‌های مشتریان</span>
                  </span>
                </a>
                <a href="#products" className="dropdown-item">
                  <span aria-hidden="true" className="dropdown-icon">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11 4.93"></path>
                      <path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07L13 19.07"></path>
                    </svg>
                  </span>
                  <span>
                    <span className="dropdown-title">لینک پرداخت</span>
                    <span className="dropdown-desc">ساخت لینک اختصاصی برای هر سفارش</span>
                  </span>
                </a>
                <a
                  onClick={() => setMethod('crypto')}
                  href="#payment-methods"
                  data-open-method="crypto"
                  className="dropdown-item"
                >
                  <span aria-hidden="true" className="dropdown-icon">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="8.5"></circle>
                      <path d="M12 7v10M8.5 10.5 12 7l3.5 3.5M8.5 13.5 12 17l3.5-3.5"></path>
                    </svg>
                  </span>
                  <span>
                    <span className="dropdown-title">پرداخت رمزارزی</span>
                    <span className="dropdown-desc">دریافت رمزارز روی شبکه‌های پشتیبانی‌شده</span>
                  </span>
                </a>
                <a href="#products" className="dropdown-item">
                  <span aria-hidden="true" className="dropdown-icon">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 6h16M4 12h10M4 18h13"></path>
                      <circle cx="18" cy="12" r="2.2"></circle>
                    </svg>
                  </span>
                  <span>
                    <span className="dropdown-title">مدیریت تراکنش‌ها</span>
                    <span className="dropdown-desc">بررسی وضعیت و جزئیات پرداخت‌ها</span>
                  </span>
                </a>
                <a href="#products" className="dropdown-item">
                  <span aria-hidden="true" className="dropdown-icon">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M7 7h12l-3-3M17 17H5l3 3M19 7v4a3 3 0 0 1-3 3H8"></path>
                    </svg>
                  </span>
                  <span>
                    <span className="dropdown-title">تسویه حساب</span>
                    <span className="dropdown-desc">مدیریت درخواست‌ها و سوابق تسویه</span>
                  </span>
                </a>
              </div>
            </div>
            <a href="#payment-methods" data-nav="payment-methods" className="nav-link">
              راهکارها
            </a>
            <a href="#pricing" data-nav="pricing" className="nav-link">
              تعرفه‌ها
            </a>
            <a href="#developers" data-nav="developers" className="nav-link">
              توسعه‌دهندگان
            </a>
            <a href="#security" data-nav="security" className="nav-link">
              درباره ما
            </a>
          </nav>
          <div className="header-actions">
            <a href={panel + '/panel/login'} className="btn btn--nav-ghost">
              ورود به پنل
            </a>
            <button
              onClick={() => show('درخواست همکاری')}
              type="button"
              className="btn btn--primary btn--sm"
            >
              شروع همکاری
            </button>
          </div>
          <button
            onClick={() => {
              drawer.current?.showModal();
              setOpen(true);
            }}
            aria-expanded={open}
            type="button"
            id="mobileMenuBtn"
            aria-label="باز کردن منوی ناوبری"
            aria-controls="mobileDrawer"
            className="mobile-menu-btn"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16"></path>
            </svg>
          </button>
        </div>
      </header>
      <dialog
        ref={drawer}
        onClick={(e) => {
          if (
            e.target === e.currentTarget ||
            (e.target as Element).closest('a, [data-drawer-close]')
          )
            drawer.current?.close();
        }}
        onClose={() => {
          setOpen(false);
          setExpanded(false);
        }}
        id="mobileDrawer"
        aria-label="منوی موبایل"
        className="mobile-drawer"
      >
        <div className="drawer-head">
          <a
            href="#top"
            data-drawer-close=""
            aria-label="صفحه اصلی TazhadPAY"
            className="brand-link"
          >
            <img
              style={{ height: '40px', width: 'auto' }}
              src="/brand/tazhadpay-logo.png"
              alt="لوگوی رسمی تژاد پی TazhadPAY"
            />
          </a>
          <button
            onClick={() => drawer.current?.close()}
            type="button"
            id="drawerClose"
            aria-label="بستن منو"
            className="drawer-close"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18"></path>
            </svg>
          </button>
        </div>
        <div className="drawer-body">
          <button
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            type="button"
            id="drawerProductsBtn"
            aria-controls="drawerProductsList"
            className="drawer-group-btn"
          >
            محصولات
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6"></path>
            </svg>
          </button>
          <div className={'drawer-sublist' + (expanded ? ' is-open' : '')} id="drawerProductsList">
            <a href="#products" data-drawer-close="" className="drawer-sublink">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="5" width="18" height="14" rx="3"></rect>
                <path d="M3 10h18"></path>
              </svg>
              درگاه پرداخت
            </a>
            <a href="#products" data-drawer-close="" className="drawer-sublink">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11 4.93"></path>
              </svg>
              لینک پرداخت
            </a>
            <a
              onClick={() => setMethod('crypto')}
              href="#payment-methods"
              data-drawer-close=""
              data-open-method="crypto"
              className="drawer-sublink"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="8.5"></circle>
                <path d="M12 7v10"></path>
              </svg>
              پرداخت رمزارزی
            </a>
            <a href="#products" data-drawer-close="" className="drawer-sublink">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 6h16M4 12h10M4 18h13"></path>
              </svg>
              مدیریت تراکنش‌ها
            </a>
            <a href="#products" data-drawer-close="" className="drawer-sublink">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M7 7h12l-3-3M17 17H5l3 3"></path>
              </svg>
              تسویه حساب
            </a>
          </div>
          <a href="#payment-methods" data-drawer-close="" className="drawer-link">
            راهکارها
          </a>
          <a href="#pricing" data-drawer-close="" className="drawer-link">
            تعرفه‌ها
          </a>
          <a href="#developers" data-drawer-close="" className="drawer-link">
            توسعه‌دهندگان
          </a>
          <a href="#android-app" data-drawer-close="" className="drawer-link">
            اپلیکیشن اندروید
          </a>
          <a href="#security" data-drawer-close="" className="drawer-link">
            درباره ما
          </a>
          <a href="#faq" data-drawer-close="" className="drawer-link">
            سؤالات متداول
          </a>
        </div>
        <div className="drawer-footer">
          <button
            onClick={() => show('درخواست همکاری')}
            type="button"
            data-drawer-close=""
            className="btn btn--primary btn--full"
          >
            شروع همکاری
          </button>
          <a
            href={panel + '/panel/login'}
            data-drawer-close=""
            className="btn btn--secondary btn--full"
          >
            ورود به پنل
          </a>
        </div>
      </dialog>{' '}
    </>
  );
}
function Hero({ show }: { show: Show }) {
  const [selected, setSelected] = useState('rial');
  return (
    <>
      {' '}
      <section id="top" aria-labelledby="heroHeading" className="hero">
        <div className="site-container hero-grid">
          <div className="hero-copy">
            <div className="eyebrow">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 12h4l3-7 4 14 2-7h3"></path>
              </svg>
              زیرساخت پرداخت برای کسب‌وکارهای آنلاین
            </div>
            <h1 id="heroHeading" className="hero-title">
              پرداخت ساده‌تر،
              <span className="hero-title-accent">مدیریت هوشمندتر</span>
            </h1>
            <p className="hero-desc">
              با تژاد پی، پرداخت‌های سایت، فروشگاه و ربات خود را مدیریت کنید. از ساخت لینک پرداخت تا
              تأیید تراکنش و تسویه، همه‌چیز در یک پنل در دسترس شماست.
            </p>
            <div className="hero-actions">
              <button
                onClick={() => show('درخواست همکاری')}
                type="button"
                className="btn btn--primary btn--lg"
              >
                شروع همکاری
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="arrow-rtl"
                >
                  <path d="M19 12H5m6-6-6 6 6 6"></path>
                </svg>
              </button>
              <a href="/demo/index.html#/dashboard/overview" className="btn btn--secondary btn--lg">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.85"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9"></circle>
                  <path d="m10 8.5 5.5 3.5-5.5 3.5v-7Z"></path>
                </svg>
                مشاهده پنل نمونه
              </a>
            </div>
            <div aria-label="ویژگی‌های کلیدی" className="hero-benefits">
              <span className="hero-benefit">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m8 9-4 3 4 3m8-6 4 3-4 3m-2.5-9-3 12"></path>
                </svg>
                اتصال از طریق <bdi className="ltr">API</bdi>
              </span>
              <span aria-hidden="true" className="hero-benefit-dot"></span>
              <span className="hero-benefit">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="7" height="7" rx="2"></rect>
                  <rect x="14" y="4" width="7" height="7" rx="2"></rect>
                  <rect x="3" y="14" width="18" height="6" rx="2"></rect>
                </svg>
                مدیریت یکپارچه
              </span>
              <span aria-hidden="true" className="hero-benefit-dot"></span>
              <span className="hero-benefit">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 19V9m7 10V5m7 14v-7"></path>
                </svg>
                گزارش تراکنش‌ها
              </span>
            </div>
          </div>
          <div className="hero-visual">
            <div aria-hidden="true" className="hero-tech-grid"></div>
            <div id="heroStage" className="hero-stage is-animated">
              <div className="hero-toast">
                <span aria-hidden="true" className="hero-toast-icon">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                </span>
                <div>
                  <div className="hero-toast-title">پرداخت با موفقیت تأیید شد</div>
                  <div className="hero-toast-meta num">
                    ۸۵۰٬۰۰۰ تومان · سفارش <bdi className="ltr">#1048</bdi>
                  </div>
                </div>
              </div>
              <div aria-label="پیش‌نمایش نمایشی پنل پذیرنده تژاد پی" className="dash-window">
                <div className="dash-inner">
                  <div aria-hidden="true" className="dash-sidebar">
                    <div className="dash-side-brand">
                      <img src="/brand/tazhadpay-emblem.png" alt="نشان رسمی تژاد پی" />
                    </div>
                    <div className="dash-side-nav">
                      <div className="dash-side-item is-active">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
                          <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
                          <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
                          <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
                        </svg>
                        نمای کلی
                      </div>
                      <div className="dash-side-item">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M4 7h16M4 12h10M4 17h13"></path>
                        </svg>
                        تراکنش‌ها
                      </div>
                      <div className="dash-side-item">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M10 13a5 5 0 0 0 7.07 0l2.8-2.8a5 5 0 0 0-7.07-7.07L11 4.9"></path>
                        </svg>
                        لینک‌ها
                      </div>
                      <div className="dash-side-item">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M7 7h12l-3-3M17 17H5l3 3"></path>
                        </svg>
                        تسویه‌ها
                      </div>
                    </div>
                    <div className="dash-side-merchant">
                      <span className="dash-avatar">آ</span>
                      <span className="dash-merchant-name">فروشگاه آبان</span>
                    </div>
                  </div>
                  <div className="dash-main">
                    <div className="dash-topbar">
                      <div>
                        <div className="dash-heading">نمای کلی فروش</div>
                        <div className="dash-sub">فروشگاه آبان</div>
                      </div>
                      <div className="dash-date">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <rect x="3" y="5" width="18" height="16" rx="2"></rect>
                          <path d="M16 3v4M8 3v4M3 10h18"></path>
                        </svg>
                        ۷ روز گذشته
                      </div>
                    </div>
                    <div className="dash-metrics">
                      <div className="dash-metric dash-metric--primary">
                        <div className="dash-metric-label">موجودی قابل تسویه</div>
                        <div className="dash-metric-val num">
                          ۱۲٬۸۵۰٬۰۰۰ <span className="dash-metric-unit">تومان</span>
                        </div>
                      </div>
                      <div className="dash-metric">
                        <div className="dash-metric-label">فروش امروز</div>
                        <div className="dash-metric-val num">
                          ۳٬۴۵۰٬۰۰۰ <span className="dash-metric-unit">تومان</span>
                        </div>
                      </div>
                    </div>
                    <div className="dash-chart-box">
                      <div className="dash-chart-head">
                        <span className="dash-chart-title">روند دریافت‌های هفتگی</span>
                        <span className="dash-chart-legend">
                          <span aria-hidden="true" className="dash-chart-dot"></span>تراکنش‌های
                          تأییدشده
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 400 112"
                        fill="none"
                        role="img"
                        aria-label="نمودار نمایشی روند دریافت‌های هفتگی"
                        className="dash-chart-svg"
                      >
                        <defs>
                          <linearGradient
                            id="chartAreaGrad"
                            x1="0"
                            y1="10"
                            x2="0"
                            y2="92"
                            gradientUnits="userSpaceOnUse"
                          >
                            <stop offset="0%" stopColor="#0055FF" stopOpacity="0.18"></stop>
                            <stop offset="100%" stopColor="#0055FF" stopOpacity="0"></stop>
                          </linearGradient>
                        </defs>
                        <line
                          x1="0"
                          y1="16"
                          x2="400"
                          y2="16"
                          stroke="#EDF1F7"
                          strokeWidth="1"
                        ></line>
                        <line
                          x1="0"
                          y1="42"
                          x2="400"
                          y2="42"
                          stroke="#EDF1F7"
                          strokeWidth="1"
                        ></line>
                        <line
                          x1="0"
                          y1="68"
                          x2="400"
                          y2="68"
                          stroke="#EDF1F7"
                          strokeWidth="1"
                        ></line>
                        <line
                          x1="0"
                          y1="92"
                          x2="400"
                          y2="92"
                          stroke="#DCE4F0"
                          strokeWidth="1"
                        ></line>
                        <path
                          d="M10 74 C44 68, 60 54, 78 56 C106 59, 124 66, 146 52 C172 36, 194 46, 214 40 C242 32, 260 50, 282 38 C306 25, 326 28, 350 22 C366 18, 378 24, 390 19 L390 92 L10 92 Z"
                          fill="url(#chartAreaGrad)"
                        ></path>
                        <path
                          d="M10 74 C44 68, 60 54, 78 56 C106 59, 124 66, 146 52 C172 36, 194 46, 214 40 C242 32, 260 50, 282 38 C306 25, 326 28, 350 22 C366 18, 378 24, 390 19"
                          stroke="#0055FF"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="chart-line-path"
                        ></path>
                        <line
                          x1="350"
                          y1="22"
                          x2="350"
                          y2="92"
                          stroke="#BBD4FF"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        ></line>
                        <circle
                          cx="78"
                          cy="56"
                          r="2.5"
                          fill="#FFFFFF"
                          stroke="#0055FF"
                          strokeWidth="1.8"
                        ></circle>
                        <circle
                          cx="146"
                          cy="52"
                          r="2.5"
                          fill="#FFFFFF"
                          stroke="#0055FF"
                          strokeWidth="1.8"
                        ></circle>
                        <circle
                          cx="214"
                          cy="40"
                          r="2.5"
                          fill="#FFFFFF"
                          stroke="#0055FF"
                          strokeWidth="1.8"
                        ></circle>
                        <circle
                          cx="282"
                          cy="38"
                          r="2.5"
                          fill="#FFFFFF"
                          stroke="#0055FF"
                          strokeWidth="1.8"
                        ></circle>
                        <circle cx="350" cy="22" r="6" fill="#0055FF" fillOpacity="0.16"></circle>
                        <circle
                          cx="350"
                          cy="22"
                          r="3.5"
                          fill="#0055FF"
                          stroke="#FFFFFF"
                          strokeWidth="1.8"
                        ></circle>
                        <g
                          fill="#75839A"
                          fontSize="9.5"
                          fontFamily="Vazirmatn, Tahoma, sans-serif"
                          textAnchor="middle"
                        >
                          <text x="16" y="107">
                            شنبه
                          </text>
                          <text x="78" y="107">
                            یک‌شنبه
                          </text>
                          <text x="146" y="107">
                            دوشنبه
                          </text>
                          <text x="214" y="107">
                            سه‌شنبه
                          </text>
                          <text x="282" y="107">
                            چهارشنبه
                          </text>
                          <text x="350" y="107" fill="#071536" fontWeight="600">
                            پنج‌شنبه
                          </text>
                        </g>
                      </svg>
                    </div>
                    <div className="dash-tx-list">
                      <div className="dash-tx-head">
                        <span>تراکنش‌های اخیر</span>
                        <span className="dash-sub">نمایش نمونه</span>
                      </div>
                      <div className="dash-tx-row is-highlight">
                        <span className="dash-tx-order">
                          سفارش <bdi className="ltr">#1048</bdi>
                        </span>
                        <span className="dash-tx-amount num">۸۵۰٬۰۰۰ تومان</span>
                        <span className="status-badge status-badge--success">موفق</span>
                      </div>
                      <div className="dash-tx-row">
                        <span className="dash-tx-order">
                          سفارش <bdi className="ltr">#1047</bdi>
                        </span>
                        <span className="dash-tx-amount num">۱٬۲۰۰٬۰۰۰ تومان</span>
                        <span className="status-badge status-badge--warning">در حال بررسی</span>
                      </div>
                      <div className="dash-tx-row">
                        <span className="dash-tx-order">
                          سفارش <bdi className="ltr">#1046</bdi>
                        </span>
                        <span className="dash-tx-amount num">۴۵۰٬۰۰۰ تومان</span>
                        <span className="status-badge status-badge--success">موفق</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div aria-label="پیش‌نمایش صفحه پرداخت مشتری" className="hero-checkout">
                <div className="hc-top">
                  <span className="hc-merchant">فروشگاه آبان</span>
                  <span className="hc-order">
                    سفارش <bdi className="ltr">#1048</bdi>
                  </span>
                </div>
                <div className="hc-amount-label">مبلغ قابل پرداخت</div>
                <div className="hc-amount num">
                  ۸۵۰٬۰۰۰ <span>تومان</span>
                </div>
                <div className="hc-method-label">انتخاب روش پرداخت</div>
                <div
                  onKeyDown={cycleOptions}
                  role="radiogroup"
                  aria-label="روش پرداخت در پیش‌نمایش"
                  className="hc-methods"
                >
                  <button
                    className={'hc-method' + (selected === 'rial' ? ' is-selected' : '')}
                    aria-checked={selected === 'rial'}
                    onClick={() => setSelected('rial')}
                    tabIndex={selected === 'rial' ? 0 : -1}
                    type="button"
                    role="radio"
                  >
                    <span>پرداخت ریالی</span>
                    <span aria-hidden="true" className="hc-radio"></span>
                  </button>
                  <button
                    className={'hc-method' + (selected === 'crypto' ? ' is-selected' : '')}
                    aria-checked={selected === 'crypto'}
                    onClick={() => setSelected('crypto')}
                    tabIndex={selected === 'crypto' ? 0 : -1}
                    type="button"
                    role="radio"
                  >
                    <span>پرداخت رمزارزی</span>
                    <span aria-hidden="true" className="hc-radio"></span>
                  </button>
                </div>
                <a
                  href={'/demo/index.html#/checkout/ORDER-1048/' + selected}
                  className="hc-pay-btn"
                >
                  ادامه پرداخت
                </a>
              </div>
              <div className="preview-caption">
                <span aria-hidden="true" className="preview-caption-dot"></span>
                پیش‌نمایش محصول با داده‌های نمایشی
              </div>
            </div>
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function Products() {
  const { copy, label } = useCopy();
  return (
    <>
      {' '}
      <section id="products" aria-labelledby="productsHeading" className="section section-soft">
        <div className="site-container">
          <div className="section-head">
            <h2 id="productsHeading" className="section-title">
              هر آنچه برای مدیریت پرداخت نیاز دارید
            </h2>
            <p className="section-desc">
              از دریافت اولین پرداخت تا مدیریت تراکنش‌ها و تسویه، ابزارهای مورد نیاز کسب‌وکار شما در
              تژاد پی کنار هم قرار گرفته‌اند.
            </p>
          </div>
          <div className="bento-grid">
            <article className="bento-card bento-span-7">
              <div>
                <div aria-hidden="true" className="bento-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11 4.93"></path>
                    <path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07L13 19.07"></path>
                  </svg>
                </div>
                <h3 className="bento-title">درگاه پرداخت اختصاصی</h3>
                <p className="bento-desc">
                  برای هر سفارش، یک لینک پرداخت منحصربه‌فرد بسازید و نتیجه پرداخت را در سیستم خود
                  دریافت کنید. مناسب فروشگاه‌های آنلاین، سرویس‌های اشتراکی و ربات‌های تلگرام.
                </p>
              </div>
              <div className="bento-visual">
                <div className="mini-link-card">
                  <div className="mini-row-between">
                    <div>
                      <div className="mini-match-title">
                        سفارش <bdi className="ltr">#1048</bdi> — فروشگاه آبان
                      </div>
                      <div className="mini-match-sub num">
                        مبلغ ثابت: ۸۵۰٬۰۰۰ تومان · اعتبار ۱۵ دقیقه
                      </div>
                    </div>
                    <span className="mini-chip">لینک آماده</span>
                  </div>
                  <div className="mini-url-bar">
                    <span style={{ fontSize: '12px' }} className="mono">
                      /demo/index.html#/checkout/ORDER-1048
                    </span>
                    <button
                      style={{ fontSize: '12.5px', minHeight: '28px' }}
                      onClick={() =>
                        copy(
                          new URL('/demo/index.html#/checkout/ORDER-1048', window.location.href)
                            .href,
                        )
                      }
                      type="button"
                      className="btn--link"
                    >
                      {label || 'کپی لینک'}
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <a href="/demo/index.html#/checkout/ORDER-1048" className="btn--link">
                  مشاهده صفحه پرداخت مشتری
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="arrow-rtl"
                  >
                    <path d="M19 12H5m6-6-6 6 6 6"></path>
                  </svg>
                </a>
              </div>
            </article>
            <article className="bento-card bento-span-5">
              <div>
                <div aria-hidden="true" className="bento-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M9 12.5 11.2 14.7 15.5 9.8"></path>
                    <circle cx="12" cy="12" r="8.5"></circle>
                  </svg>
                </div>
                <h3 className="bento-title">بررسی هوشمند واریزها</h3>
                <p className="bento-desc">
                  واریزهای دریافتی را با سفارش‌ها تطبیق دهید و موارد نیازمند بررسی را بدون ابهام
                  مدیریت کنید.
                </p>
              </div>
              <div className="bento-visual">
                <div className="mini-match-list">
                  <div className="mini-match-item">
                    <div>
                      <div className="mini-match-title">
                        سفارش <bdi className="ltr">#1048</bdi>
                      </div>
                      <div className="mini-match-sub num">۸۵۰٬۰۰۰ تومان · تطبیق با اعلان</div>
                    </div>
                    <span className="status-badge status-badge--success">تأیید شده</span>
                  </div>
                  <div className="mini-match-item">
                    <div>
                      <div className="mini-match-title">
                        سفارش <bdi className="ltr">#1047</bdi>
                      </div>
                      <div className="mini-match-sub num">۱٬۲۰۰٬۰۰۰ تومان · اختلاف مبلغ</div>
                    </div>
                    <span className="status-badge status-badge--warning">بررسی دستی</span>
                  </div>
                </div>
              </div>
            </article>
            <article className="bento-card bento-span-5">
              <div>
                <div aria-hidden="true" className="bento-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 19V11m7 8V5m7 14v-6M3 19h18"></path>
                  </svg>
                </div>
                <h3 className="bento-title">گزارش‌های مالی شفاف</h3>
                <p className="bento-desc">
                  فروش، کارمزد و وضعیت تراکنش‌های خود را در بازه‌های زمانی مختلف بررسی کنید.
                </p>
              </div>
              <div className="bento-visual">
                <div className="mini-bars">
                  <div className="mini-bar-row">
                    <div className="mini-bar-meta">
                      <span>دریافت‌های تأییدشده (نمونه)</span>
                      <span className="num">۱۲٬۸۵۰٬۰۰۰ تومان</span>
                    </div>
                    <div className="mini-bar-track">
                      <div style={{ width: '82%' }} className="mini-bar-fill"></div>
                    </div>
                  </div>
                  <div className="mini-bar-row">
                    <div className="mini-bar-meta">
                      <span>فروش امروز (نمونه)</span>
                      <span className="num">۳٬۴۵۰٬۰۰۰ تومان</span>
                    </div>
                    <div className="mini-bar-track">
                      <div
                        style={{ width: '46%' }}
                        className="mini-bar-fill mini-bar-fill--navy"
                      ></div>
                    </div>
                  </div>
                  <div className="mini-bar-row">
                    <div className="mini-bar-meta">
                      <span>در انتظار بررسی</span>
                      <span className="num">۱٬۲۰۰٬۰۰۰ تومان</span>
                    </div>
                    <div className="mini-bar-track">
                      <div
                        style={{ width: '22%' }}
                        className="mini-bar-fill mini-bar-fill--soft"
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </article>
            <article className="bento-card bento-span-7">
              <div>
                <div aria-hidden="true" className="bento-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M7 7h12l-3-3M17 17H5l3 3M19 7v4a3 3 0 0 1-3 3H8"></path>
                  </svg>
                </div>
                <h3 className="bento-title">مدیریت تسویه‌ها</h3>
                <p className="bento-desc">
                  موجودی قابل برداشت، درخواست‌های تسویه و سوابق پرداخت به حساب خود را در یک نمای
                  منظم دنبال کنید.
                </p>
              </div>
              <div className="bento-visual">
                <table aria-label="نمونه جدول سوابق تسویه" className="mini-table">
                  <thead>
                    <tr>
                      <th>شناسه درخواست</th>
                      <th>تاریخ ثبت</th>
                      <th>مبلغ</th>
                      <th>وضعیت</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <bdi style={{ fontSize: '12px' }} className="mono">
                          STL-402
                        </bdi>
                      </td>
                      <td style={{ color: 'var(--text-tertiary)' }}>امروز</td>
                      <td style={{ fontWeight: '700' }} className="num">
                        ۵٬۰۰۰٬۰۰۰ تومان
                      </td>
                      <td>
                        <span className="status-badge status-badge--info">ثبت شده</span>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <bdi style={{ fontSize: '12px' }} className="mono">
                          STL-401
                        </bdi>
                      </td>
                      <td style={{ color: 'var(--text-tertiary)' }}>هفته گذشته</td>
                      <td style={{ fontWeight: '700' }} className="num">
                        ۷٬۴۰۰٬۰۰۰ تومان
                      </td>
                      <td>
                        <span className="status-badge status-badge--success">تکمیل‌شده</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div>
                <a href="/demo/index.html#/dashboard/settlement" className="btn--link">
                  مشاهده نمونهٔ تسویه
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="arrow-rtl"
                  >
                    <path d="M19 12H5m6-6-6 6 6 6"></path>
                  </svg>
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function Steps() {
  return (
    <>
      {' '}
      <section id="how-it-works" aria-labelledby="howHeading" className="section">
        <div className="site-container">
          <div className="section-head">
            <h2 id="howHeading" className="section-title">
              شروع همکاری با تژاد پی
            </h2>
            <p className="section-desc">
              مسیر شفاف راه‌اندازی درگاه برای فروشگاه‌های آنلاین، اپلیکیشن‌ها و ربات‌های تلگرام.
            </p>
          </div>
          <ol className="steps-grid">
            <li className="step-card">
              <div className="step-top">
                <div aria-hidden="true" className="step-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="8" r="4"></circle>
                    <path d="M4.5 20a7.5 7.5 0 0 1 15 0"></path>
                  </svg>
                </div>
                <div aria-hidden="true" className="step-line"></div>
              </div>
              <div className="step-body">
                <span className="step-num">01</span>
                <h3 className="step-title">درخواست همکاری</h3>
                <p className="step-desc">اطلاعات اولیه را برای بررسی و احراز هویت به مدیر بدهید.</p>
              </div>
            </li>
            <li className="step-card">
              <div className="step-top">
                <div aria-hidden="true" className="step-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 10h16l-1.5-5h-13L4 10Zm1.5 0v9a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-9m-9 10v-5h5v5"></path>
                  </svg>
                </div>
                <div aria-hidden="true" className="step-line"></div>
              </div>
              <div className="step-body">
                <span className="step-num">02</span>
                <h3 className="step-title">ثبت کسب‌وکار</h3>
                <p className="step-desc">مشخصات فروشگاه، سایت یا ربات خود را وارد کنید.</p>
              </div>
            </li>
            <li className="step-card">
              <div className="step-top">
                <div aria-hidden="true" className="step-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m8 9-4 3 4 3m8-6 4 3-4 3m-2.5-9-3 12"></path>
                  </svg>
                </div>
                <div aria-hidden="true" className="step-line"></div>
              </div>
              <div className="step-body">
                <span className="step-num">03</span>
                <h3 className="step-title">اتصال به درگاه</h3>
                <p className="step-desc">
                  کلیدهای دسترسی را دریافت و درگاه را به سیستم خود متصل کنید.
                </p>
              </div>
            </li>
            <li className="step-card">
              <div className="step-top">
                <div aria-hidden="true" className="step-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="5" width="18" height="14" rx="3"></rect>
                    <path d="m8 12.5 2.5 2.5L16 9.5"></path>
                  </svg>
                </div>
                <div aria-hidden="true" className="step-line"></div>
              </div>
              <div className="step-body">
                <span className="step-num">04</span>
                <h3 className="step-title">دریافت و مدیریت پرداخت</h3>
                <p className="step-desc">پرداخت مشتریان را پیگیری و گزارش فروش را بررسی کنید.</p>
              </div>
            </li>
          </ol>
        </div>
      </section>{' '}
    </>
  );
}

const assets = {
  USDT: { amount: '8.50 USDT', networks: ['TRC20', 'ERC20', 'BEP20'] },
  BTC: { amount: '0.00009 BTC', networks: ['Bitcoin'] },
  ETH: { amount: '0.0026 ETH', networks: ['ERC20'] },
  BNB: { amount: '0.0135 BNB', networks: ['BEP20'] },
  DOGE: { amount: '26.4 DOGE', networks: ['Dogecoin'] },
  TRX: { amount: '35.8 TRX', networks: ['TRC20'] },
  GRAM: { amount: 'منوط به تأیید', networks: ['TON'] },
} as const;
function Methods({ method, setMethod }: { method: string; setMethod: (v: string) => void }) {
  const [origin, setOrigin] = useState('iran');
  const [asset, setAsset] = useState<keyof typeof assets>('USDT');
  const [network, setNetwork] = useState('TRC20');

  return (
    <>
      {' '}
      <section
        id="payment-methods"
        aria-labelledby="methodsHeading"
        className="section section-soft"
      >
        <div className="site-container">
          <div className="section-head section-head--center">
            <h2 id="methodsHeading" className="section-title">
              روش‌های پرداخت متناسب با کسب‌وکار شما
            </h2>
            <p className="section-desc">
              تجربه پرداخت مشتری را در هر دو حالت ریالی و رمزارزی، به‌صورت تعاملی بررسی کنید.
            </p>
          </div>
          <div className="method-tabs-wrap">
            <div
              onKeyDown={cycleOptions}
              role="tablist"
              aria-label="انتخاب روش پرداخت"
              className="segmented-tabs"
            >
              <button
                aria-selected={method === 'rial'}
                tabIndex={method === 'rial' ? 0 : -1}
                onClick={() => setMethod('rial')}
                type="button"
                role="tab"
                id="tab-rial"
                aria-controls="panel-rial"
                className="seg-tab"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="14" rx="3"></rect>
                  <path d="M3 10h18"></path>
                </svg>
                پرداخت ریالی
              </button>
              <button
                aria-selected={method === 'crypto'}
                tabIndex={method === 'crypto' ? 0 : -1}
                onClick={() => setMethod('crypto')}
                type="button"
                role="tab"
                id="tab-crypto"
                aria-controls="panel-crypto"
                className="seg-tab"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="8.5"></circle>
                  <path d="M12 7v10m-3-7 3-3 3 3m-6 4 3 3 3-3"></path>
                </svg>
                پرداخت رمزارزی
              </button>
            </div>
          </div>
          <div
            hidden={method !== 'rial'}
            id="panel-rial"
            role="tabpanel"
            aria-labelledby="tab-rial"
            className="method-panel"
          >
            <div className="method-surface">
              <div>
                <h3 className="method-info-title">پرداخت ریالی با پیگیری منظم واریزها</h3>
                <p className="method-info-desc">
                  مشتری مبلغ سفارش را به مقصد نمایش‌داده‌شده در صفحه پرداخت واریز می‌کند. با کمک
                  اپلیکیشن اندروید متصل به پنل، اعلان‌های بانکی مجاز برای بررسی و تطبیق با سفارش‌ها
                  پردازش می‌شوند.
                </p>
                <ul className="check-list">
                  <li>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4.5 4.5L19 7"></path>
                    </svg>
                    <span>نمایش مبلغ دقیق، شماره سفارش و مهلت پرداخت در صفحه تسویه</span>
                  </li>
                  <li>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4.5 4.5L19 7"></path>
                    </svg>
                    <span>تطبیق اعلان‌های دریافتی از دستگاه اندرویدی با سفارش‌های باز</span>
                  </li>
                  <li>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4.5 4.5L19 7"></path>
                    </svg>
                    <span>صف بررسی دستی برای واریزهای دارای اختلاف مبلغ یا تأخیر</span>
                  </li>
                </ul>
                <div className="note-box">
                  اطلاعات کارت و نام دارنده حساب در این بخش کاملاً نمایشی و ساختگی است و برای هیچ
                  تراکنش واقعی قابل استفاده نیست.
                </div>
              </div>
              <div className="checkout-demo-frame">
                <div aria-label="پیش‌نمایش نمایشی صفحه پرداخت ریالی" className="rial-card">
                  <div className="rial-card-head">
                    <div>
                      <div
                        style={{
                          fontSize: '15px',
                          fontWeight: '700',
                          color: 'var(--text-primary)',
                        }}
                      >
                        فروشگاه آبان
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                        سفارش <bdi className="ltr">#1048</bdi> · پرداخت ریالی
                      </div>
                    </div>
                    <div className="rial-timer num">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="9"></circle>
                        <path d="M12 7v5l3 2"></path>
                      </svg>
                      مهلت: ۱۴:۳۲
                    </div>
                  </div>
                  <div className="rial-amount-box">
                    <span
                      style={{ fontSize: '13px', color: 'var(--brand-800)', fontWeight: '600' }}
                    >
                      مبلغ قابل پرداخت
                    </span>
                    <span className="rial-amount-val num">
                      ۸۵۰٬۰۰۰{' '}
                      <span
                        style={{
                          fontSize: '12.5px',
                          fontWeight: '500',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        تومان
                      </span>
                    </span>
                  </div>
                  <div className="bank-dest-box">
                    <div className="bank-dest-row">
                      <span className="bank-dest-label">شماره کارت مقصد (نمایشی)</span>
                      <span className="bank-card-num">6037-99**-****-4821</span>
                    </div>
                    <div className="bank-dest-row">
                      <span className="bank-dest-label">نام دارنده حساب</span>
                      <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                        حساب نمونه نمایشی
                      </span>
                    </div>
                    <div className="bank-dest-row">
                      <span className="bank-dest-label">وضعیت بررسی</span>
                      <span className="status-badge status-badge--info">در انتظار واریز مشتری</span>
                    </div>
                  </div>
                  <a
                    href="/demo/index.html#/checkout/ORDER-1048"
                    className="btn btn--primary btn--sm btn--full"
                  >
                    باز کردن صفحه پرداخت تعاملی
                  </a>
                </div>
              </div>
            </div>
          </div>
          <div
            hidden={method !== 'crypto'}
            id="panel-crypto"
            role="tabpanel"
            aria-labelledby="tab-crypto"
            className="method-panel"
          >
            <div className="method-surface">
              <div>
                <h3 className="method-info-title">پرداخت رمزارزی برای پذیرندگان تأییدشده</h3>
                <p className="method-info-desc">
                  مشتری در یک جریان شفاف، مبدا صرافی، رمزارز و شبکه مورد نظر را انتخاب می‌کند و مبلغ
                  و مقصد نمایشی را مشاهده می‌نماید.
                </p>
                <ul className="check-list">
                  <li>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4.5 4.5L19 7"></path>
                    </svg>
                    <span>
                      پشتیبانی از انتخاب شبکه متناسب با دارایی (برای نمونه{' '}
                      <bdi className="ltr">TRC20</bdi>، <bdi className="ltr">ERC20</bdi> و{' '}
                      <bdi className="ltr">BEP20</bdi>)
                    </span>
                  </li>
                  <li>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4.5 4.5L19 7"></path>
                    </svg>
                    <span>جداسازی شفاف شناسه دارایی، شبکه و مبلغ قابل پرداخت</span>
                  </li>
                  <li>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12 4.5 4.5L19 7"></path>
                    </svg>
                    <span>
                      فعال‌سازی رمزارزها منوط به تأیید مالک برای هر درگاه و پیکربندی دارایی‌های
                      پشتیبانی‌شده
                    </span>
                  </li>
                </ul>
                <div className="note-box">
                  انتخاب نوع صرافی توسط مشتری به‌تنهایی اثبات‌کننده مبدا وجوه نیست. این بخش صرفاً
                  پیش‌نمایش رابط کاربری است و آدرس نمایش‌داده‌شده غیرواقعی و غیرقابل استفاده است.
                </div>
              </div>
              <div className="checkout-demo-frame">
                <div aria-label="پیش‌نمایش تعاملی پرداخت رمزارزی" className="crypto-demo-card">
                  <div>
                    <div className="crypto-step-label">
                      <span className="crypto-step-num">1</span>مبدا صرافی
                    </div>
                    <div role="group" aria-label="انتخاب مبدا صرافی" className="origin-grid">
                      <button
                        className={'origin-btn' + (origin === 'iran' ? ' is-active' : '')}
                        aria-pressed={origin === 'iran'}
                        onClick={() => setOrigin('iran')}
                        type="button"
                      >
                        <span>صرافی ایرانی</span>
                        <span aria-hidden="true" className="hc-radio"></span>
                      </button>
                      <button
                        className={'origin-btn' + (origin === 'global' ? ' is-active' : '')}
                        aria-pressed={origin === 'global'}
                        onClick={() => setOrigin('global')}
                        type="button"
                      >
                        <span>صرافی خارجی</span>
                        <span aria-hidden="true" className="hc-radio"></span>
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="crypto-step-label">
                      <span className="crypto-step-num">2</span>انتخاب رمزارز
                    </div>
                    <div
                      id="assetGrid"
                      role="group"
                      aria-label="انتخاب رمزارز"
                      className="asset-grid"
                    >
                      <button
                        className={'asset-btn' + (asset === 'USDT' ? ' is-active' : '')}
                        aria-pressed={asset === 'USDT'}
                        onClick={() => {
                          setAsset('USDT');
                          setNetwork(assets.USDT.networks[0]);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true" className="asset-check">
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m5 12 4.5 4.5L19 7"></path>
                          </svg>
                        </span>
                        <span aria-hidden="true" className="asset-logo">
                          <svg viewBox="0 0 32 32">
                            <circle cx="16" cy="16" r="16" fill="#26A17B"></circle>
                            <path
                              d="M17.92 17.38c-.11.01-.68.04-1.95.04-1.01 0-1.72-.03-1.97-.04-3.89-.17-6.79-.85-6.79-1.66 0-.81 2.9-1.49 6.79-1.66v2.64c.26.02.98.06 1.99.06 1.21 0 1.82-.05 1.93-.06v-2.64c3.88.17 6.77.85 6.77 1.66 0 .81-2.89 1.49-6.77 1.66zm0-3.59V11.4h5.42V7.8H8.62v3.6h5.38v2.38c-4.39.2-7.69 1.07-7.69 2.11s3.3 1.91 7.69 2.11v7.55h3.92v-7.55c4.38-.2 7.67-1.07 7.67-2.11s-3.29-1.91-7.67-2.11z"
                              fill="#fff"
                            ></path>
                          </svg>
                        </span>
                        <span className="asset-symbol">USDT</span>
                        <span className="asset-name">تتر</span>
                      </button>
                      <button
                        className={'asset-btn' + (asset === 'BTC' ? ' is-active' : '')}
                        aria-pressed={asset === 'BTC'}
                        onClick={() => {
                          setAsset('BTC');
                          setNetwork(assets.BTC.networks[0]);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true" className="asset-check">
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m5 12 4.5 4.5L19 7"></path>
                          </svg>
                        </span>
                        <span aria-hidden="true" className="asset-logo">
                          <svg viewBox="0 0 32 32">
                            <circle cx="16" cy="16" r="16" fill="#F7931A"></circle>
                            <path
                              d="M21.4 13.7c.28-1.88-1.15-2.89-3.11-3.56l.64-2.55-1.55-.39-.62 2.48c-.41-.1-.83-.2-1.24-.29l.62-2.5-1.55-.39-.64 2.55c-.34-.08-.67-.15-.99-.23l-2.14-.53-.41 1.66s1.15.26 1.13.28c.63.16.74.57.72.9l-.72 2.9c.04.01.1.03.16.05l-.16-.04-1.01 4.05c-.08.19-.27.47-.71.36.02.02-1.13-.28-1.13-.28l-.77 1.78 2.02.5c.38.09.75.19 1.11.28l-.64 2.58 1.55.39.64-2.55c.42.11.83.22 1.24.32l-.63 2.54 1.55.39.64-2.57c2.65.5 4.64.3 5.48-2.1.68-1.93-.03-3.05-1.43-3.78 1.02-.24 1.78-.9 1.99-2.29zm-3.56 5c-.48 1.93-3.73.89-4.79.62l.85-3.42c1.06.26 4.44.79 3.94 2.8zm.48-5.03c-.44 1.76-3.15.86-4.03.65l.77-3.1c.88.22 3.72.63 3.26 2.45z"
                              fill="#fff"
                            ></path>
                          </svg>
                        </span>
                        <span className="asset-symbol">BTC</span>
                        <span className="asset-name">بیت‌کوین</span>
                      </button>
                      <button
                        className={'asset-btn' + (asset === 'ETH' ? ' is-active' : '')}
                        aria-pressed={asset === 'ETH'}
                        onClick={() => {
                          setAsset('ETH');
                          setNetwork(assets.ETH.networks[0]);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true" className="asset-check">
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m5 12 4.5 4.5L19 7"></path>
                          </svg>
                        </span>
                        <span aria-hidden="true" className="asset-logo">
                          <svg viewBox="0 0 32 32">
                            <circle cx="16" cy="16" r="16" fill="#627EEA"></circle>
                            <path
                              d="M16 5.5v7.78l6.58 2.94L16 5.5z"
                              fill="#fff"
                              fillOpacity=".65"
                            ></path>
                            <path d="M16 5.5L9.42 16.22 16 13.28V5.5z" fill="#fff"></path>
                            <path
                              d="M16 21.37v5.13l6.58-9.11L16 21.37z"
                              fill="#fff"
                              fillOpacity=".65"
                            ></path>
                            <path d="M16 26.5v-5.13l-6.58-3.98L16 26.5z" fill="#fff"></path>
                            <path
                              d="M16 20.14l6.58-3.92L16 13.28v6.86z"
                              fill="#fff"
                              fillOpacity=".35"
                            ></path>
                            <path
                              d="M9.42 16.22L16 20.14v-6.86l-6.58 2.94z"
                              fill="#fff"
                              fillOpacity=".75"
                            ></path>
                          </svg>
                        </span>
                        <span className="asset-symbol">ETH</span>
                        <span className="asset-name">اتریوم</span>
                      </button>
                      <button
                        className={'asset-btn' + (asset === 'BNB' ? ' is-active' : '')}
                        aria-pressed={asset === 'BNB'}
                        onClick={() => {
                          setAsset('BNB');
                          setNetwork(assets.BNB.networks[0]);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true" className="asset-check">
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m5 12 4.5 4.5L19 7"></path>
                          </svg>
                        </span>
                        <span aria-hidden="true" className="asset-logo">
                          <svg viewBox="0 0 32 32">
                            <circle cx="16" cy="16" r="16" fill="#F0B90B"></circle>
                            <path
                              d="M12.1 14.4L16 10.5l3.9 3.9 2.27-2.27L16 5.96 9.83 12.13l2.27 2.27zM5.96 16l2.27-2.27L10.5 16l-2.27 2.27L5.96 16zm6.14 1.6L16 21.5l3.9-3.9 2.27 2.27L16 26.04l-6.17-6.17 2.27-2.27zM21.5 16l2.27-2.27L26.04 16l-2.27 2.27L21.5 16zm-3.2 0L16 13.7 13.7 16l2.3 2.3 2.3-2.3z"
                              fill="#fff"
                            ></path>
                          </svg>
                        </span>
                        <span className="asset-symbol">BNB</span>
                        <span className="asset-name">بی‌ان‌بی</span>
                      </button>
                      <button
                        className={'asset-btn' + (asset === 'DOGE' ? ' is-active' : '')}
                        aria-pressed={asset === 'DOGE'}
                        onClick={() => {
                          setAsset('DOGE');
                          setNetwork(assets.DOGE.networks[0]);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true" className="asset-check">
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m5 12 4.5 4.5L19 7"></path>
                          </svg>
                        </span>
                        <span aria-hidden="true" className="asset-logo">
                          <svg viewBox="0 0 32 32">
                            <circle cx="16" cy="16" r="16" fill="#C2A633"></circle>
                            <path
                              d="M11 8.5h5.2c4.4 0 7.3 2.9 7.3 7.5s-2.9 7.5-7.3 7.5H11V8.5zm3 2.8v3.4h3.5v2.4H14v3.6h2.2c2.7 0 4.3-1.8 4.3-4.7s-1.6-4.7-4.3-4.7H14z"
                              fill="#fff"
                            ></path>
                            <rect
                              x="8.8"
                              y="14.7"
                              width="7.2"
                              height="2.4"
                              rx="1"
                              fill="#fff"
                            ></rect>
                          </svg>
                        </span>
                        <span className="asset-symbol">DOGE</span>
                        <span className="asset-name">دوج‌کوین</span>
                      </button>
                      <button
                        className={'asset-btn' + (asset === 'TRX' ? ' is-active' : '')}
                        aria-pressed={asset === 'TRX'}
                        onClick={() => {
                          setAsset('TRX');
                          setNetwork(assets.TRX.networks[0]);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true" className="asset-check">
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m5 12 4.5 4.5L19 7"></path>
                          </svg>
                        </span>
                        <span aria-hidden="true" className="asset-logo">
                          <svg viewBox="0 0 32 32">
                            <circle cx="16" cy="16" r="16" fill="#EF0027"></circle>
                            <path
                              d="M8.5 9.2l14.6 2.7-1.6 1.5-4.3 9.7L8.5 9.2zm2.9 2.2l5.7 8.4 2.1-6.9-7.8-1.5zm9.1 1.6l-1.9 1.7-1.3 4.4 3.2-6.1z"
                              fill="#fff"
                              stroke="#fff"
                              strokeWidth="0.4"
                              strokeLinejoin="round"
                            ></path>
                          </svg>
                        </span>
                        <span className="asset-symbol">TRX</span>
                        <span className="asset-name">ترون</span>
                      </button>
                      <button
                        className={'asset-btn' + (asset === 'GRAM' ? ' is-active' : '')}
                        aria-pressed={asset === 'GRAM'}
                        onClick={() => {
                          setAsset('GRAM');
                          setNetwork(assets.GRAM.networks[0]);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true" className="asset-check">
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m5 12 4.5 4.5L19 7"></path>
                          </svg>
                        </span>
                        <span aria-hidden="true" className="asset-logo">
                          <svg viewBox="0 0 32 32">
                            <circle cx="16" cy="16" r="16" fill="#0098EA"></circle>
                            <path
                              d="M16 7.8L24 21H8L16 7.8zm0 4.3L11.9 19h8.2L16 12.1z"
                              fill="#fff"
                            ></path>
                          </svg>
                        </span>
                        <span className="asset-symbol">GRAM</span>
                        <span className="asset-name">منوط به تأیید</span>
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="crypto-step-label">
                      <span className="crypto-step-num">3</span>انتخاب شبکه بلاکچین
                    </div>
                    <div
                      id="networkRow"
                      role="group"
                      aria-label="انتخاب شبکه بلاکچین"
                      className="network-row"
                    >
                      {assets[asset].networks.map((net) => (
                        <button
                          type="button"
                          className={'net-pill' + (network === net ? ' is-active' : '')}
                          key={net}
                          aria-pressed={network === net}
                          onClick={() => setNetwork(net)}
                        >
                          {net}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="crypto-summary">
                    <div style={{ fontSize: '13px' }} className="mini-row-between">
                      <span style={{ color: 'var(--text-tertiary)' }}>مبلغ سفارش (نمایشی)</span>
                      <span
                        style={{ fontWeight: '800', color: 'var(--brand-navy)' }}
                        id="cryptoAmountOut"
                      >
                        <bdi dir="ltr">{assets[asset].amount}</bdi> (نرخ فرضی)
                      </span>
                    </div>
                    <div style={{ fontSize: '12px' }} className="mini-row-between">
                      <span style={{ color: 'var(--text-tertiary)' }}>مقصد انتخاب‌شده</span>
                      <span
                        style={{ fontWeight: '600', color: 'var(--text-secondary)' }}
                        id="cryptoMetaOut"
                      >
                        {origin === 'iran' ? 'صرافی ایرانی' : 'صرافی خارجی'} · شبکه{' '}
                        <bdi dir="ltr">{network}</bdi>
                      </span>
                    </div>
                    <div className="crypto-addr-box">
                      <span id="cryptoAddrOut" className="crypto-addr-text">
                        DEMO-{origin}-{asset}-{network}
                      </span>
                      <span
                        style={{
                          background: 'var(--surface-muted)',
                          color: 'var(--text-secondary)',
                        }}
                        className="mini-chip"
                      >
                        غیرواقعی
                      </span>
                    </div>
                    <div className="qr-placeholder">
                      <svg
                        style={{ flexShrink: '0' }}
                        width="28"
                        height="28"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#94A3B8"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="3" y="3" width="7" height="7" rx="1"></rect>
                        <rect x="14" y="3" width="7" height="7" rx="1"></rect>
                        <rect x="3" y="14" width="7" height="7" rx="1"></rect>
                        <path d="M14 14h3v3h-3zM19 14v7M14 20h3"></path>
                      </svg>
                      <span>
                        نمونه نمایشی مقصد پرداخت — فاقد کد <bdi className="ltr">QR</bdi> قابل اسکن
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function Developers() {
  const [language, setLanguage] = useState<keyof typeof snippets>('curl');
  const { label, copy } = useCopy();
  return (
    <>
      {' '}
      <section id="developers" aria-labelledby="devHeading" className="section section-dark">
        <div className="site-container dev-grid">
          <div>
            <div className="eyebrow eyebrow--dark">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m8 9-4 3 4 3m8-6 4 3-4 3m-2.5-9-3 12"></path>
              </svg>
              تجربه توسعه‌دهنده
            </div>
            <h2 id="devHeading" className="section-title">
              برای توسعه‌دهندگان ساخته شده
            </h2>
            <p className="section-desc">
              با استفاده از <bdi className="ltr">API</bdi> تژاد پی، برای سفارش‌های خود لینک پرداخت
              بسازید و نتیجه تراکنش را مستقیماً در سیستم خود دریافت کنید. نمونه‌ها را روی سرور اجرا
              کنید. نشانی API، شناسه و کلید محرمانه را از متغیرهای محیطی بخوانید.
            </p>
            <div className="dev-features">
              <span className="dev-chip">
                <span aria-hidden="true" className="dev-chip-dot"></span>REST API
              </span>
              <span className="dev-chip">
                <span aria-hidden="true" className="dev-chip-dot"></span>Signed Webhooks
              </span>
              <span className="dev-chip">
                <span aria-hidden="true" className="dev-chip-dot"></span>TypeScript SDK
              </span>
              <span className="dev-chip">
                <span aria-hidden="true" className="dev-chip-dot"></span>Python SDK
              </span>
              <span className="dev-chip">
                <span aria-hidden="true" className="dev-chip-dot"></span>Payment Status API
              </span>
            </div>
            <a href="/docs" className="btn btn--primary">
              مشاهده مستندات <bdi className="ltr">API</bdi>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="arrow-rtl"
              >
                <path d="M19 12H5m6-6-6 6 6 6"></path>
              </svg>
            </a>
          </div>
          <div className="code-window">
            <div className="code-toolbar">
              <div
                onKeyDown={cycleOptions}
                role="tablist"
                aria-label="زبان نمونه کد"
                className="code-tabs"
              >
                <button
                  aria-selected={language === 'curl'}
                  onClick={() => setLanguage('curl')}
                  tabIndex={language === 'curl' ? 0 : -1}
                  type="button"
                  role="tab"
                  aria-controls="codeDisplay"
                  id="lang-curl"
                  className="code-tab"
                >
                  cURL
                </button>
                <button
                  aria-selected={language === 'js'}
                  onClick={() => setLanguage('js')}
                  tabIndex={language === 'js' ? 0 : -1}
                  type="button"
                  role="tab"
                  aria-controls="codeDisplay"
                  id="lang-js"
                  className="code-tab"
                >
                  JavaScript
                </button>
                <button
                  aria-selected={language === 'py'}
                  onClick={() => setLanguage('py')}
                  tabIndex={language === 'py' ? 0 : -1}
                  type="button"
                  role="tab"
                  aria-controls="codeDisplay"
                  id="lang-py"
                  className="code-tab"
                >
                  Python
                </button>
              </div>
              <button
                onClick={() => copy(snippets[language])}
                type="button"
                id="copyCodeBtn"
                aria-label="کپی نمونه کد"
                className="code-copy-btn"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="9" width="11" height="11" rx="2"></rect>
                  <path d="M5 15V6a2 2 0 0 1 2-2h9"></path>
                </svg>
                <span id="copyCodeLabel">{label || 'کپی کد'}</span>
              </button>
            </div>
            <pre
              aria-labelledby={'lang-' + language}
              id="codeDisplay"
              tabIndex={0}
              role="tabpanel"
              className="code-body"
            >
              <code>
                <Sample code={snippets[language]} />
              </code>
            </pre>
            <div className="code-endpoint-bar">
              <span>
                <span className="http-post">POST</span>$RESID_API_URL/v1/payment-links
              </span>
              <span className="webhook-badge">
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m5 12 4.5 4.5L19 7"></path>
                </svg>
                Signed Webhook Ready
              </span>
            </div>
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function Android() {
  return (
    <>
      {' '}
      <section id="android-app" aria-labelledby="androidHeading" className="section">
        <div className="site-container android-grid">
          <div className="phone-stage">
            <div aria-label="پیش‌نمایش نمایشی اپلیکیشن اندروید تژاد پی" className="phone-frame">
              <div className="phone-screen">
                <div aria-hidden="true" className="phone-statusbar">
                  <span>09:41</span>
                  <span className="phone-camera"></span>
                  <span>5G · 92%</span>
                </div>
                <div className="phone-app-header">
                  <div style={{ padding: '0' }} className="dash-side-brand">
                    <img src="/brand/tazhadpay-emblem.png" alt="نشان رسمی تژاد پی" />
                  </div>
                  <span
                    style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', fontWeight: '600' }}
                  >
                    دستگاه پذیرنده
                  </span>
                </div>
                <div className="phone-content">
                  <div className="phone-status-card">
                    <div className="phone-conn-left">
                      <span aria-hidden="true" className="conn-dot-wrap">
                        <span className="conn-dot"></span>
                      </span>
                      <div>
                        <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)' }}>
                          وضعیت اتصال
                        </div>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: '800',
                            color: 'var(--success-text)',
                          }}
                        >
                          متصل به سرور
                        </div>
                      </div>
                    </div>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#64748B"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 12a9 9 0 0 1-15.5 6.3M3 12a9 9 0 0 1 15.5-6.3M3 18v-5h5m13-7v5h-5"></path>
                    </svg>
                  </div>
                  <div style={{ padding: '11px 14px' }} className="phone-status-card">
                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                      آخرین همگام‌سازی
                    </span>
                    <span
                      style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-primary)' }}
                    >
                      ۲ دقیقه پیش
                    </span>
                  </div>
                  <div className="phone-kpis">
                    <div className="phone-kpi">
                      <div className="phone-kpi-label">پیام‌های در انتظار ارسال</div>
                      <div className="phone-kpi-val num">
                        ۳{' '}
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '500',
                            color: 'var(--text-tertiary)',
                          }}
                        >
                          پیام
                        </span>
                      </div>
                    </div>
                    <div className="phone-kpi">
                      <div className="phone-kpi-label">تراکنش‌های امروز</div>
                      <div className="phone-kpi-val num">
                        ۲۴{' '}
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '500',
                            color: 'var(--text-tertiary)',
                          }}
                        >
                          تراکنش
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="phone-activity-card">
                    <div
                      style={{
                        fontSize: '11.5px',
                        fontWeight: '700',
                        color: 'var(--text-primary)',
                      }}
                    >
                      فعالیت اخیر دستگاه
                    </div>
                    <div className="phone-act-row">
                      <div>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                          سفارش <bdi className="ltr">#1048</bdi>
                        </div>
                        <div
                          style={{ color: 'var(--text-tertiary)', fontSize: '10px' }}
                          className="num"
                        >
                          ۸۵۰٬۰۰۰ تومان · ارسال شد
                        </div>
                      </div>
                      <span
                        style={{ fontSize: '10px', padding: '2px 6px' }}
                        className="status-badge status-badge--success"
                      >
                        تطبیق
                      </span>
                    </div>
                    <div className="phone-act-row">
                      <div>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                          اعلان در صف ارسال
                        </div>
                        <div style={{ color: 'var(--text-tertiary)', fontSize: '10px' }}>
                          تلاش مجدد خودکار
                        </div>
                      </div>
                      <span
                        style={{ fontSize: '10px', padding: '2px 6px' }}
                        className="status-badge status-badge--warning"
                      >
                        معطل
                      </span>
                    </div>
                    <div className="phone-act-row">
                      <div>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                          سفارش <bdi className="ltr">#1046</bdi>
                        </div>
                        <div
                          style={{ color: 'var(--text-tertiary)', fontSize: '10px' }}
                          className="num"
                        >
                          ۴۵۰٬۰۰۰ تومان · ارسال شد
                        </div>
                      </div>
                      <span
                        style={{ fontSize: '10px', padding: '2px 6px' }}
                        className="status-badge status-badge--success"
                      >
                        تطبیق
                      </span>
                    </div>
                  </div>
                </div>
                <div aria-hidden="true" className="phone-bottom-nav">
                  <div className="phone-nav-btn is-active">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z"></path>
                    </svg>
                    وضعیت
                  </div>
                  <div className="phone-nav-btn">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 6h16M4 12h12M4 18h14"></path>
                    </svg>
                    گزارش
                  </div>
                  <div className="phone-nav-btn">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="3"></circle>
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"></path>
                    </svg>
                    تنظیمات
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div>
            <div className="eyebrow">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="7" y="2.5" width="10" height="19" rx="2.5"></rect>
                <path d="M11 18.5h2"></path>
              </svg>
              اپلیکیشن همراه
            </div>
            <h2 id="androidHeading" className="section-title">
              پیگیری واریزها از طریق اپلیکیشن اندروید
            </h2>
            <p className="section-desc">
              با اتصال دستگاه اندرویدی به پنل، اعلان‌های بانکی مجاز را برای بررسی و تطبیق با
              سفارش‌ها ارسال کنید. وضعیت اتصال، صف پیام‌ها و گزارش فعالیت همیشه در دسترس است.
            </p>
            <div className="android-features">
              <div className="af-item">
                <span aria-hidden="true" className="af-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="7" y="2.5" width="10" height="19" rx="2.5"></rect>
                    <path d="M10 10h4m-4 3.5h2.5"></path>
                  </svg>
                </span>
                <span className="af-text">مدیریت اتصال دستگاه</span>
              </div>
              <div className="af-item">
                <span aria-hidden="true" className="af-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 12a9 9 0 0 1-15.5 6.3M3 12a9 9 0 0 1 15.5-6.3M3 18v-5h5m13-7v5h-5"></path>
                  </svg>
                </span>
                <span className="af-text">بررسی وضعیت همگام‌سازی</span>
              </div>
              <div className="af-item">
                <span aria-hidden="true" className="af-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 12h14m-5-5 5 5-5 5"></path>
                  </svg>
                </span>
                <span className="af-text">ارسال مجدد پیام‌های معطل</span>
              </div>
              <div className="af-item">
                <span aria-hidden="true" className="af-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 6h16M4 12h12M4 18h14"></path>
                  </svg>
                </span>
                <span className="af-text">مشاهده گزارش فعالیت</span>
              </div>
            </div>
            <a href="/download" className="btn btn--primary">
              دریافت اپلیکیشن اندروید
            </a>
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function Security() {
  return (
    <>
      {' '}
      <section id="security" aria-labelledby="securityHeading" className="section section-soft">
        <div className="site-container">
          <div className="section-head">
            <h2 id="securityHeading" className="section-title">
              کنترل بیشتر، شفافیت بیشتر
            </h2>
            <p className="section-desc">
              تمرکز تژاد پی بر ابزارهای عملیاتی روشن، ثبت سوابق و کنترل دقیق دسترسی‌ها در هر مرحله
              از جریان پرداخت است.
            </p>
          </div>
          <div className="trust-grid">
            <div className="trust-list">
              <div className="trust-item">
                <span aria-hidden="true" className="trust-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="8" cy="15" r="4"></circle>
                    <path d="m10.85 12.15 8.15-8.15M15.5 7.5l2 2"></path>
                  </svg>
                </span>
                <div>
                  <h3 className="trust-item-title">
                    مدیریت دسترسی و کلیدهای <bdi className="ltr">API</bdi>
                  </h3>
                  <p className="trust-item-desc">
                    تعریف و چرخش کلیدهای دسترسی برای جداسازی محیط‌های اتصال فروشگاه یا ربات.
                  </p>
                </div>
              </div>
              <div className="trust-item">
                <span aria-hidden="true" className="trust-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m4 12 4-4 4 4-4 4-4-4Zm8 0 4-4 4 4-4 4-4-4Z"></path>
                  </svg>
                </span>
                <div>
                  <h3 className="trust-item-title">وب‌هوک‌های امضاشده</h3>
                  <p className="trust-item-desc">
                    امکان راستی‌آزمایی پیام‌های دریافتی روی سرور پذیرنده پیش از تحویل سفارش.
                  </p>
                </div>
              </div>
              <div className="trust-item">
                <span aria-hidden="true" className="trust-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M14 3v4a1 1 0 0 0 1 1h4"></path>
                    <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2Z"></path>
                    <path d="M9 13h6M9 17h4"></path>
                  </svg>
                </span>
                <div>
                  <h3 className="trust-item-title">ثبت سوابق تغییرات</h3>
                  <p className="trust-item-desc">
                    نگهداری تاریخچه تغییرات وضعیت سفارش‌ها، درخواست‌های تسویه و اقدامات انجام‌شده.
                  </p>
                </div>
              </div>
              <div className="trust-item">
                <span aria-hidden="true" className="trust-icon">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="7"></circle>
                    <path d="m20 20-3.5-3.5M8.5 11.5l1.7 1.7 3.6-4"></path>
                  </svg>
                </span>
                <div>
                  <h3 className="trust-item-title">پیگیری وضعیت و بررسی استثناها</h3>
                  <p className="trust-item-desc">
                    دسترسی شفاف به وضعیت هر تراکنش و مسیر مشخص برای بررسی مواردی که نیاز به تأیید
                    دستی دارند.
                  </p>
                </div>
              </div>
            </div>
            <div className="flow-diagram-card">
              <div className="flow-diagram-head">
                <h3 className="flow-diagram-title">جریان داده و تأیید پرداخت</h3>
                <span className="flow-diagram-sub">نمودار معماری نمایشی</span>
              </div>
              <div
                role="group"
                aria-label="جریان داده بین سیستم پذیرنده، هسته TazhadPAY و فرآیند بررسی پرداخت"
                className="flow-canvas"
              >
                <div className="flow-nodes-grid">
                  <div className="flow-node">
                    <div>
                      <div aria-hidden="true" className="flow-node-icon">
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.85"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M4 10h16l-1.5-5h-13L4 10Zm1.5 0v9a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-9"></path>
                        </svg>
                      </div>
                    </div>
                    <div>
                      <div className="flow-node-title">سیستم پذیرنده</div>
                      <div className="flow-node-desc">سایت، اپلیکیشن یا ربات تلگرام</div>
                    </div>
                    <span className="flow-node-tag">POST API</span>
                  </div>

                  <div aria-hidden="true" className="flow-connector">
                    <span className="flow-connector-arrow">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M19 12H5m6-6-6 6 6 6"></path>
                      </svg>
                    </span>
                    <span style={{ fontSize: '9.5px' }} className="mono">
                      API
                    </span>
                    <span className="flow-connector-arrow flow-connector-arrow--return">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 12h14m-6-6 6 6-6 6"></path>
                      </svg>
                    </span>
                  </div>

                  <div className="flow-node flow-node--core">
                    <div className="flow-node-core-badge">
                      <img src="/brand/tazhadpay-emblem.png" alt="نشان رسمی تژاد پی" />
                    </div>
                    <div>
                      <div className="flow-node-title">هسته پردازش پرداخت</div>
                      <div className="flow-node-desc">مدیریت لینک، تطبیق سفارش و امضای وب‌هوک</div>
                    </div>
                    <span className="flow-node-tag">HMAC Sign</span>
                  </div>

                  <div aria-hidden="true" className="flow-connector">
                    <span className="flow-connector-arrow">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M19 12H5m6-6-6 6 6 6"></path>
                      </svg>
                    </span>
                    <span style={{ fontSize: '10px' }}>تطبیق</span>
                    <span className="flow-connector-arrow flow-connector-arrow--return">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 12h14m-6-6 6 6-6 6"></path>
                      </svg>
                    </span>
                  </div>

                  <div className="flow-node flow-node--success">
                    <div>
                      <div aria-hidden="true" className="flow-node-icon">
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="m5 12 4.5 4.5L19 7"></path>
                        </svg>
                      </div>
                    </div>
                    <div>
                      <div className="flow-node-title">فرآیند بررسی واریز</div>
                      <div className="flow-node-desc">تطبیق اعلان و کنترل موارد دستی</div>
                    </div>
                    <span className="flow-node-tag">Verified</span>
                  </div>
                </div>
                <div className="flow-footer-note">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M14 3v4a1 1 0 0 0 1 1h4"></path>
                    <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2Z"></path>
                    <path d="M9 13h6M9 17h4"></path>
                  </svg>
                  <span>ثبت سوابق وضعیت تراکنش‌ها و تغییرات برای پیگیری شفاف پذیرنده</span>
                </div>
              </div>
              <div aria-label="خلاصه لایه‌های کنترل" className="flow-summary-grid">
                <div className="flow-summary-item">
                  <div className="flow-summary-label">تفکیک محیط اجرا</div>
                  <div className="flow-summary-desc">
                    جداسازی کلیدهای آزمایشی و عملیاتی برای کنترل دسترسی پذیرنده
                  </div>
                </div>
                <div className="flow-summary-item">
                  <div className="flow-summary-label">اعتبارسنجی پیام</div>
                  <div className="flow-summary-desc">
                    امضای دیجیتال <bdi className="ltr">HMAC</bdi> پیش از تغییر وضعیت سفارش
                  </div>
                </div>
                <div className="flow-summary-item">
                  <div className="flow-summary-label">ردپای ممیزی روشن</div>
                  <div className="flow-summary-desc">
                    ثبت زمان‌بندی رویدادها و پیگیری شفاف موارد دستی
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function Pricing({ show }: { show: Show }) {
  return (
    <>
      {' '}
      <section id="pricing" aria-labelledby="pricingHeading" className="section">
        <div className="site-container">
          <div className="section-head section-head--center">
            <h2 id="pricingHeading" className="section-title">
              تعرفه‌ای متناسب با کسب‌وکار شما
            </h2>
            <p className="section-desc">
              مدل همکاری تژاد پی با توجه به نوع فعالیت، روش‌های پرداخت مورد نیاز و ساختار عملیاتی
              شما تنظیم می‌شود.
            </p>
          </div>
          <div className="pricing-grid">
            <div className="pricing-card">
              <div className="pricing-tier-label">فروشگاه‌ها، ربات‌ها و سرویس‌های دیجیتال</div>
              <h3 className="pricing-title">کسب‌وکارهای آنلاین</h3>
              <p className="pricing-desc">
                مناسب فروشگاه‌های اینترنتی، ربات‌های تلگرام، پلتفرم‌های اشتراکی و کسب‌وکارهای مستقل.
              </p>
              <ul className="pricing-list">
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>درگاه پرداخت و ساخت لینک پرداخت اختصاصی</span>
                </li>
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>
                    اتصال از طریق <bdi className="ltr">REST API</bdi> و وب‌هوک‌های امضاشده
                  </span>
                </li>
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>گزارش تراکنش‌ها و پیگیری تسویه</span>
                </li>
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>دسترسی به اپلیکیشن همراه برای همگام‌سازی اعلان‌ها</span>
                </li>
              </ul>
              <button
                onClick={() => show('درخواست همکاری')}
                type="button"
                className="btn btn--primary btn--full"
              >
                شروع همکاری
              </button>
            </div>
            <div className="pricing-card pricing-card--enterprise">
              <div className="pricing-tier-label">پلتفرم‌های بزرگ و نیازمندی‌های اختصاصی</div>
              <h3 className="pricing-title">کسب‌وکارهای سازمانی</h3>
              <p className="pricing-desc">
                مناسب پلتفرم‌های چندسرویسی و تیم‌هایی که به پیکربندی فنی و هماهنگی اختصاصی نیاز
                دارند.
              </p>
              <ul className="pricing-list">
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>تمامی قابلیت‌های مسیر کسب‌وکارهای آنلاین</span>
                </li>
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>شخصی‌سازی بیشتر تجربه صفحه پرداخت پذیرنده</span>
                </li>
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>بررسی فعال‌سازی روش‌های پرداخت رمزارزی مطابق شرایط</span>
                </li>
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4.5 4.5L19 7"></path>
                  </svg>
                  <span>هماهنگی فنی اختصاصی برای اتصال به سیستم‌های داخلی</span>
                </li>
              </ul>
              <button
                onClick={() => show('مشاوره با تیم فروش')}
                type="button"
                className="btn btn--dark-ghost btn--full"
              >
                مشاوره با تیم فروش
              </button>
            </div>
          </div>
          <p className="pricing-note">
            کارمزد و شرایط تسویه بر اساس نوع فعالیت، روش دریافت و شرایط همکاری مشخص می‌شود.
          </p>
        </div>
      </section>{' '}
    </>
  );
}
const questions = [
  [
    'چطور می‌توانم درگاه پرداخت دریافت کنم؟',
    'از گزینهٔ شروع همکاری، مشخصات فروشگاه و راه ارتباطی خود را آماده کنید. پس از بررسی و احراز هویت، مدیر برای شما حساب پذیرنده ایجاد می‌کند. در نخستین ورود، رمز موقت را تغییر دهید و ورود دومرحله‌ای را فعال کنید.',
  ],
  [
    'برای شروع همکاری چه اطلاعاتی لازم است؟',
    'اطلاعات پایه حساب، مدارک هویتی مورد نیاز برای احراز هویت و مشخصات کسب‌وکار شامل آدرس وب‌سایت، فروشگاه یا ربات و شرح کوتاهی از نوع خدمات یا محصولات شما دریافت می‌شود.',
  ],
  [
    'آیا امکان اتصال درگاه به ربات تلگرام وجود دارد؟',
    'بله. ساختار لینک پرداخت و REST API به گونه‌ای طراحی شده است که ربات‌های تلگرام بتوانند برای هر سفارش لینک منحصربه‌فرد بسازند و نتیجه پرداخت را از طریق وب‌هوک امضاشده دریافت کنند.',
  ],
  [
    'تأیید پرداخت چگونه انجام می‌شود؟',
    'پس از انجام واریز توسط مشتری، اطلاعات اعلان‌های بانکی مجاز ارسال‌شده از اپلیکیشن اندروید متصل به پنل با سفارش‌های باز تطبیق داده می‌شود. در صورت وجود اختلاف یا ابهام، تراکنش برای بررسی دستی علامت‌گذاری خواهد شد.',
  ],
  [
    'آیا امکان دریافت پرداخت رمزارزی وجود دارد؟',
    'قابلیت دریافت رمزارز برای پذیرندگان تأییدشده و بر اساس پیکربندی شبکه‌ها و دارایی‌های پشتیبانی‌شده در نظر گرفته شده است. جزئیات فعال‌سازی در زمان بررسی درخواست همکاری مشخص می‌شود.',
  ],
  [
    'چطور می‌توانم وضعیت تراکنش را پیگیری کنم؟',
    'وضعیت هر تراکنش هم از طریق پنل مدیریت پذیرنده و گزارش‌های مالی قابل مشاهده است و هم می‌توان آن را از طریق API وضعیت پرداخت و اعلان‌های وب‌هوک در سیستم خود دریافت کرد.',
  ],
  [
    'درخواست تسویه چگونه ثبت می‌شود؟',
    'شرایط و زمان تسویه به توافق با پذیرنده بستگی دارد. برای بررسی وضعیت، گزارش فروش را با مدیر تطبیق دهید. در پنل نمونه می‌توانید مراحل درخواست و پیگیری تسویه را ببینید.',
  ],
  [
    'اگر پرداخت مشتری تأیید نشد چه کاری انجام دهم؟',
    'ابتدا وضعیت همگام‌سازی اپلیکیشن اندروید و جزئیات تراکنش را در بخش بررسی موارد استثنا مشاهده کنید. در صورت وجود اختلاف مبلغ یا پیام معطل، می‌توانید پس از تطبیق مستندات واریز، وضعیت سفارش را به‌صورت کنترل‌شده تعیین تکلیف نمایید.',
  ],
] as const;
function Faq() {
  const [faq, setFaq] = useState<number | null>(null);
  return (
    <>
      {' '}
      <section id="faq" aria-labelledby="faqHeading" className="section section-soft">
        <div className="site-container">
          <div className="section-head section-head--center">
            <h2 id="faqHeading" className="section-title">
              سؤالات متداول
            </h2>
          </div>
          <div className="faq-wrap">
            {questions.map(([question, answer], index) => (
              <div className="faq-item" key={question}>
                <button
                  type="button"
                  className="faq-trigger"
                  id={'faq-btn-' + String(index)}
                  aria-expanded={faq === index}
                  aria-controls={'faq-' + String(index)}
                  onClick={() => setFaq(faq === index ? null : index)}
                >
                  <span>{question}</span>
                  <span className="faq-icon" aria-hidden="true" />
                </button>
                <div
                  className={'faq-panel' + (faq === index ? ' is-open' : '')}
                  id={'faq-' + String(index)}
                  role="region"
                  aria-labelledby={'faq-btn-' + String(index)}
                  aria-hidden={faq !== index}
                >
                  <div className="faq-panel-inner">
                    <p className="faq-answer">{answer}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function CallToAction({ show }: { show: Show }) {
  return (
    <>
      {' '}
      <section aria-labelledby="ctaHeading" className="section cta-section">
        <div className="site-container">
          <div className="cta-card">
            <img
              src="/brand/tazhadpay-emblem.png"
              alt=""
              aria-hidden="true"
              className="cta-artwork"
            />
            <div className="cta-content">
              <h2 id="ctaHeading" className="cta-title">
                آماده‌اید پرداخت‌های خود را ساده‌تر کنید؟
              </h2>
              <p className="cta-desc">
                مسیر دریافت و مدیریت پرداخت‌های کسب‌وکارتان را با تژاد پی آغاز کنید.
              </p>
            </div>
            <div className="cta-actions">
              <button
                onClick={() => show('درخواست همکاری')}
                type="button"
                className="btn btn--primary btn--lg"
              >
                شروع همکاری
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="arrow-rtl"
                >
                  <path d="M19 12H5m6-6-6 6 6 6"></path>
                </svg>
              </button>
              <button
                onClick={() => show('ارتباط با تیم تژاد پی')}
                type="button"
                className="btn btn--dark-ghost btn--lg"
              >
                ارتباط با ما
              </button>
            </div>
          </div>
        </div>
      </section>{' '}
    </>
  );
}
function Footer({
  show,
  panel,
  setMethod,
}: {
  show: Show;
  panel: string;
  setMethod: (v: string) => void;
}) {
  return (
    <>
      {' '}
      <footer className="site-footer">
        <div className="site-container">
          <div className="footer-grid">
            <div className="footer-brand-col">
              <a href="#top" aria-label="بازگشت به بالای صفحه TazhadPAY" className="brand-link">
                <img
                  style={{ height: '54px', width: 'auto' }}
                  src="/brand/tazhadpay-logo.png"
                  alt="لوگوی رسمی تژاد پی TazhadPAY"
                />
              </a>
              <p className="footer-brand-desc">
                پلتفرم زیرساخت پرداخت برای مدیریت یکپارچه دریافت‌ها، تطبیق تراکنش‌ها و تسویه حساب
                کسب‌وکارهای آنلاین.
              </p>
              <button
                onClick={() => show('ارتباط با تیم تژاد پی')}
                type="button"
                className="btn btn--secondary btn--sm"
              >
                ارسال درخواست تماس
              </button>
            </div>
            <div>
              <h3 className="footer-col-title">محصول</h3>
              <ul className="footer-links">
                <li>
                  <a href="#products" className="footer-link">
                    درگاه پرداخت
                  </a>
                </li>
                <li>
                  <a href="#products" className="footer-link">
                    لینک پرداخت
                  </a>
                </li>
                <li>
                  <a
                    onClick={() => setMethod('crypto')}
                    href="#payment-methods"
                    data-open-method="crypto"
                    className="footer-link"
                  >
                    پرداخت رمزارزی
                  </a>
                </li>
                <li>
                  <a href="/demo/index.html#/dashboard/transactions" className="footer-link">
                    مدیریت تراکنش‌ها
                  </a>
                </li>
                <li>
                  <a href="#android-app" className="footer-link">
                    اپلیکیشن اندروید
                  </a>
                </li>
                <li>
                  <a className="footer-link" href={panel + '/panel'}>
                    پنل پذیرنده
                  </a>
                </li>
                <li>
                  <a className="footer-link" href={panel + '/login'}>
                    ورود مدیر
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="footer-col-title">توسعه‌دهندگان</h3>
              <ul className="footer-links">
                <li>
                  <a href="/docs" className="footer-link">
                    مستندات <bdi className="ltr">API</bdi>
                  </a>
                </li>
                <li>
                  <a className="footer-link" href="/demo/index.html#/auth/register">
                    نمونهٔ ثبت‌نام
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="footer-link">
                    راهنمای اتصال
                  </a>
                </li>
                <li>
                  <a href="/demo/index.html#/dashboard/webhooks" className="footer-link">
                    وب‌هوک‌ها
                  </a>
                </li>
                <li>
                  <a href="/demo/index.html#/dashboard/cards-devices" className="footer-link">
                    وضعیت دستگاه‌ها
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="footer-col-title">شرکت</h3>
              <ul className="footer-links">
                <li>
                  <a href="#security" className="footer-link">
                    درباره تژاد پی
                  </a>
                </li>
                <li>
                  <button onClick={() => show('تماس با ما')} type="button" className="footer-link">
                    تماس با ما
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => show('درخواست همکاری')}
                    type="button"
                    className="footer-link"
                  >
                    همکاری با ما
                  </button>
                </li>
                <li>
                  <a href="#faq" className="footer-link">
                    سؤالات متداول
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="footer-col-title">قوانین</h3>
              <ul className="footer-links">
                <li>
                  <button onClick={() => show('rules')} type="button" className="footer-link">
                    قوانین و مقررات
                  </button>
                </li>
                <li>
                  <button onClick={() => show('privacy')} type="button" className="footer-link">
                    حریم خصوصی
                  </button>
                </li>
                <li>
                  <button onClick={() => show('terms')} type="button" className="footer-link">
                    شرایط استفاده
                  </button>
                </li>
                <li>
                  <button onClick={() => show('abuse')} type="button" className="footer-link">
                    گزارش تخلف
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="footer-bottom">
            <span>
              © <bdi className="ltr">2026 TazhadPAY</bdi> — تژاد پی. تمامی حقوق محفوظ است.
            </span>
            <span className="footer-lang">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9"></circle>
                <path d="M3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"></path>
              </svg>
              فارسی (<bdi className="ltr">FA</bdi>)
            </span>
          </div>
        </div>
      </footer>{' '}
    </>
  );
}

export default function LandingPage({ panel, email }: { panel: string; email: string }) {
  const [method, setMethod] = useState('rial');
  const [topic, show] = useState('');
  return (
    <div className="tp-site">
      <a href="#main-content" className="skip-link">
        رفتن به محتوای اصلی
      </a>
      <Navigation panel={panel} show={show} setMethod={setMethod} />
      <main id="main-content">
        <Hero show={show} />
        <Products />
        <Steps />
        <Methods method={method} setMethod={setMethod} />
        <Developers />
        <Android />
        <Security />
        <Pricing show={show} />
        <Faq />
        <CallToAction show={show} />
      </main>
      <Footer setMethod={setMethod} show={show} panel={panel} />
      {topic && <ContactDialog topic={topic} email={email} onClose={() => show('')} />}
    </div>
  );
}
