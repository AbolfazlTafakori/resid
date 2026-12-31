'use client';

import {
  ArrowLeft,
  ArrowUpLeft,
  BarChart3,
  Banknote,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  CreditCard,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Link2,
  Menu,
  MessageCircle,
  MonitorSmartphone,
  PlugZap,
  QrCode,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WalletCards,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';

type IconType = typeof ArrowLeft;

type Product = {
  title: string;
  description: string;
  icon: IconType;
  tone: 'blue' | 'cyan' | 'navy' | 'violet';
  wide?: boolean;
};

const products: Product[] = [
  {
    title: 'درگاه پرداخت کارت‌به‌کارت',
    description: 'دریافت و تطبیق واریزهای بانکی با اعلان‌های واقعی و کنترل کامل روی هر سفارش.',
    icon: CreditCard,
    tone: 'blue',
    wide: true,
  },
  {
    title: 'لینک پرداخت اختصاصی',
    description: 'برای هر سفارش یک لینک امن و قابل پیگیری بسازید.',
    icon: Link2,
    tone: 'cyan',
  },
  {
    title: 'پرداخت رمزارزی',
    description: 'دریافت دارایی و شبکه‌های تأییدشده با وضعیت شفاف تراکنش.',
    icon: WalletCards,
    tone: 'violet',
  },
  {
    title: 'گزارش و تسویه',
    description: 'فروش، موجودی، کارمزد و درخواست‌های تسویه را یک‌جا ببینید.',
    icon: BarChart3,
    tone: 'navy',
  },
];

const faqs = [
  {
    question: 'چطور می‌توانم درگاه پرداخت دریافت کنم؟',
    answer:
      'حساب پذیرنده را بسازید، اطلاعات کسب‌وکار و مدارک لازم را تکمیل کنید. پس از بررسی و تأیید، کلیدهای دسترسی و تنظیمات اتصال در پنل شما قرار می‌گیرد.',
  },
  {
    question: 'آیا می‌توانم درگاه را به سایت یا ربات متصل کنم؟',
    answer:
      'بله. API و وب‌هوک امضاشده برای سایت، اپلیکیشن و ربات تلگرام در نظر گرفته شده است. برای هر سفارش می‌توانید لینک پرداخت جداگانه بسازید و نتیجه را دریافت کنید.',
  },
  {
    question: 'پرداخت کارت‌به‌کارت چگونه تأیید می‌شود؟',
    answer:
      'اعلان‌های بانکی از دستگاه مجاز دریافت و با سفارش‌های باز تطبیق داده می‌شوند. موارد مبهم یا دارای اختلاف برای بررسی دستی علامت‌گذاری خواهند شد.',
  },
  {
    question: 'پرداخت رمزارزی چه وضعیتی دارد؟',
    answer:
      'پذیرندگان تأییدشده می‌توانند دارایی‌ها و شبکه‌های فعال را طبق تنظیمات مالک انتخاب کنند. تراکنش پس از رسیدن به تأییدهای لازم به سفارش متصل می‌شود.',
  },
  {
    question: 'چطور وضعیت تراکنش و تسویه را پیگیری کنم؟',
    answer:
      'وضعیت لحظه‌ای سفارش، گزارش مالی و سابقهٔ تسویه در پنل نمایش داده می‌شود و از طریق API وضعیت و وب‌هوک نیز قابل دریافت است.',
  },
];

const adminBase = process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3000';
const adminLink = (path: string) => `${adminBase.replace(/\/$/, '')}${path}`;

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className="landing-brand" href="#top" aria-label="صفحه اصلی TazhadPAY">
      <img src="/brand/tazhadpay-logo.png" alt="TazhadPAY" className={compact ? 'landing-brand-image landing-brand-image--compact' : 'landing-brand-image'} />
    </a>
  );
}

function SectionHeading({ eyebrow, title, description, centered = false }: { eyebrow: string; title: string; description: string; centered?: boolean }) {
  return (
    <div className={`landing-section-heading${centered ? ' landing-section-heading--center' : ''}`}>
      <span className="landing-eyebrow"><Sparkles size={15} />{eyebrow}</span>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}

function DashboardPreview() {
  return (
    <div className="dashboard-preview" aria-label="پیش‌نمایش پنل TazhadPAY">
      <div className="dashboard-preview-bar">
        <div className="dashboard-preview-dots"><span /><span /><span /></div>
        <span className="dashboard-preview-url">panel.tazhadpay.com</span>
        <div className="dashboard-preview-avatar">م</div>
      </div>
      <div className="dashboard-preview-body">
        <aside className="dashboard-preview-side">
          <div className="dashboard-mini-brand"><img src="/brand/tazhadpay-emblem.png" alt="" /> <b>TazhadPAY</b></div>
          <div className="dashboard-side-item dashboard-side-item--active"><LayoutDashboard size={15} /> نمای کلی</div>
          <div className="dashboard-side-item"><CreditCard size={15} /> تراکنش‌ها</div>
          <div className="dashboard-side-item"><Link2 size={15} /> لینک پرداخت</div>
          <div className="dashboard-side-item"><BarChart3 size={15} /> گزارش‌ها</div>
        </aside>
        <div className="dashboard-preview-content">
          <div className="dashboard-preview-heading"><div><span>خوش آمدید، مدیر</span><strong>نمای کلی فروشگاه‌ها</strong></div><Bell size={17} /></div>
          <div className="dashboard-stat-grid">
            <div className="dashboard-stat"><span>فروش امروز</span><strong>۸۵۰٬۰۰۰ <small>تومان</small></strong><em><ArrowUpLeft size={13} /> ۱۲٪</em></div>
            <div className="dashboard-stat"><span>تراکنش موفق</span><strong>۱۲۴</strong><em><ArrowUpLeft size={13} /> ۸٪</em></div>
            <div className="dashboard-stat"><span>موجودی قابل تسویه</span><strong>۳۲٫۴ <small>میلیون</small></strong><em className="dashboard-stat-muted">به‌روز</em></div>
          </div>
          <div className="dashboard-lower-grid">
            <div className="dashboard-chart"><div className="dashboard-chart-title"><b>روند فروش</b><span>۷ روز اخیر</span></div><div className="dashboard-bars"><i style={{ height: '45%' }} /><i style={{ height: '62%' }} /><i style={{ height: '54%' }} /><i style={{ height: '78%' }} /><i style={{ height: '64%' }} /><i style={{ height: '88%' }} /><i className="is-today" style={{ height: '96%' }} /></div><div className="dashboard-axis"><span>شنبه</span><span>یکشنبه</span><span>دوشنبه</span><span>امروز</span></div></div>
            <div className="dashboard-orders"><div className="dashboard-chart-title"><b>آخرین تراکنش‌ها</b><span className="dashboard-link">مشاهده همه</span></div>{['فروشگاه آفتاب', 'اشتراک ماهانه', 'ربات فروش'].map((name, index) => <div className="dashboard-order" key={name}><span className={`dashboard-order-icon dashboard-order-icon--${index}`}><Check size={13} /></span><span><b>{name}</b><small>همین الان</small></span><strong>{['۸۵۰٬۰۰۰', '۲۴۰٬۰۰۰', '۱٬۲۰۰٬۰۰۰'][index]} <small>تومان</small></strong></div>)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const closeMenu = () => {
    setMenuOpen(false);
    setProductsOpen(false);
  };

  return (
    <main className="landing-page" id="top">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <Brand />
          <nav className="landing-nav" aria-label="منوی اصلی">
            <div className="landing-nav-products">
              <button type="button" className="landing-nav-link landing-nav-link--button" onClick={() => setProductsOpen((value) => !value)} aria-expanded={productsOpen}>محصولات <ChevronDown size={16} className={productsOpen ? 'is-rotated' : ''} /></button>
              {productsOpen && <div className="landing-dropdown">{products.slice(0, 3).map((product) => <a href="#products" key={product.title} onClick={() => setProductsOpen(false)}><product.icon size={17} /><span><b>{product.title}</b><small>{product.description}</small></span></a>)}</div>}
            </div>
            <a href="#payment-methods" className="landing-nav-link">راهکارها</a>
            <a href="#developers" className="landing-nav-link">توسعه‌دهندگان</a>
            <a href="#pricing" className="landing-nav-link">تعرفه‌ها</a>
            <a href="#faq" className="landing-nav-link">سؤالات متداول</a>
          </nav>
          <div className="landing-header-actions"><a href={adminLink('/login')} className="landing-login-link">ورود</a><a href={adminLink('/login?mode=register')} className="landing-button landing-button--small">شروع همکاری <ArrowLeft size={16} /></a></div>
          <button type="button" className="landing-menu-button" onClick={() => setMenuOpen(true)} aria-label="باز کردن منو"><Menu size={23} /></button>
        </div>
      </header>

      {menuOpen && <div className="landing-mobile-overlay" role="presentation" onClick={closeMenu} />}
      <aside className={`landing-mobile-drawer${menuOpen ? ' is-open' : ''}`} aria-label="منوی موبایل">
        <div className="landing-mobile-head"><Brand compact /><button type="button" onClick={closeMenu} aria-label="بستن منو"><X size={21} /></button></div>
        <div className="landing-mobile-links">
          <button type="button" className="landing-mobile-group" onClick={() => setProductsOpen((value) => !value)}>محصولات <ChevronDown size={17} className={productsOpen ? 'is-rotated' : ''} /></button>
          {productsOpen && <div className="landing-mobile-sub links-animated">{products.map((product) => <a href="#products" key={product.title} onClick={closeMenu}><product.icon size={17} />{product.title}</a>)}</div>}
          <a href="#payment-methods" onClick={closeMenu}>راهکارها</a><a href="#developers" onClick={closeMenu}>توسعه‌دهندگان</a><a href="#android-app" onClick={closeMenu}>اپلیکیشن اندروید</a><a href="#pricing" onClick={closeMenu}>تعرفه‌ها</a><a href="#faq" onClick={closeMenu}>سؤالات متداول</a>
        </div>
        <div className="landing-mobile-actions"><a href={adminLink('/login')} className="landing-button landing-button--outline" onClick={closeMenu}>ورود به پنل</a><a href={adminLink('/login?mode=register')} className="landing-button" onClick={closeMenu}>شروع همکاری <ArrowLeft size={16} /></a></div>
      </aside>

      <section className="landing-hero">
        <div className="landing-hero-glow landing-hero-glow--one" /><div className="landing-hero-glow landing-hero-glow--two" />
        <div className="landing-container landing-hero-grid">
          <div className="landing-hero-copy"><span className="landing-pill"><span className="landing-pill-dot" /> زیرساخت پرداخت برای کسب‌وکارهای آنلاین</span><h1>پرداخت را <strong>هوشمندتر</strong><br />مدیریت کنید</h1><p>از ساخت لینک پرداخت تا تطبیق واریز و تسویه، همه‌چیز را در یک پنل ساده، امن و قابل اتصال کنترل کنید.</p><div className="landing-hero-actions"><a href={adminLink('/login?mode=register')} className="landing-button landing-button--large">ساخت حساب پذیرنده <ArrowLeft size={18} /></a><a href="#how-it-works" className="landing-button landing-button--ghost landing-button--large"><span className="landing-play"><ArrowLeft size={14} /></span> چطور کار می‌کند؟</a></div><div className="landing-trust-row"><span><CheckCircle2 size={16} /> اتصال API</span><i /><span><ShieldCheck size={16} /> کنترل و گزارش</span><i /><span><Zap size={16} /> تأیید خودکار</span></div></div>
          <div className="landing-hero-visual"><div className="landing-grid-pattern" /><div className="landing-toast"><span><Check size={17} /></span><div><b>پرداخت با موفقیت تأیید شد</b><small>۸۵۰٬۰۰۰ تومان · سفارش <bdi dir="ltr">#1048</bdi></small></div></div><DashboardPreview /><div className="landing-payment-float"><span className="landing-payment-float-icon"><QrCode size={18} /></span><div><b>لینک پرداخت آماده است</b><small>برای مشتری ارسال شد</small></div><CheckCircle2 size={19} /></div></div>
        </div>
      </section>

      <section className="landing-section landing-section--soft" id="products"><div className="landing-container"><SectionHeading eyebrow="یک پنل، همهٔ ابزارها" title="هر چیزی که برای پرداخت نیاز دارید" description="از اولین سفارش تا تسویهٔ نهایی، مسیر پرداخت را دقیق و شفاف مدیریت کنید." centered /><div className="landing-product-grid">{products.map((product) => <article className={`landing-product-card landing-product-card--${product.tone}${product.wide ? ' landing-product-card--wide' : ''}`} key={product.title}><span className="landing-product-icon"><product.icon size={22} /></span><h3>{product.title}</h3><p>{product.description}</p><a href={product.title.includes('رمزارزی') ? '#payment-methods' : '#how-it-works'}>بیشتر بدانید <ArrowLeft size={15} /></a></article>)}</div></div></section>

      <section className="landing-section" id="how-it-works"><div className="landing-container"><div className="landing-two-column"><SectionHeading eyebrow="شروع سریع و شفاف" title="در چند قدم به پرداخت برسید" description="لازم نیست زیرساخت پرداخت را از ابتدا بسازید. با یک حساب پذیرنده، ابزارهای اصلی آمادهٔ استفاده‌اند." /><a href={adminLink('/login?mode=register')} className="landing-text-link">ثبت‌نام پذیرنده <ArrowLeft size={16} /></a></div><div className="landing-steps"><div className="landing-step"><span>۰۱</span><div className="landing-step-icon"><FileText size={22} /></div><h3>حساب بسازید</h3><p>اطلاعات پایهٔ کسب‌وکار را تکمیل و درخواست همکاری را ثبت کنید.</p></div><div className="landing-step"><span>۰۲</span><div className="landing-step-icon"><ShieldCheck size={22} /></div><h3>تأیید شوید</h3><p>احراز هویت و بررسی کسب‌وکار با فرایندی روشن انجام می‌شود.</p></div><div className="landing-step"><span>۰۳</span><div className="landing-step-icon"><PlugZap size={22} /></div><h3>متصل کنید</h3><p>API، لینک پرداخت یا ابزار مناسب فروشگاه خود را فعال کنید.</p></div><div className="landing-step"><span>۰۴</span><div className="landing-step-icon"><Rocket size={22} /></div><h3>شروع به فروش کنید</h3><p>سفارش‌ها را ببینید، واریزها را تطبیق دهید و تسویه کنید.</p></div></div></div></section>

      <section className="landing-section landing-section--soft" id="payment-methods"><div className="landing-container"><SectionHeading eyebrow="روش‌های دریافت" title="هر مشتری، روش پرداخت خودش را دارد" description="پرداخت‌های ریالی و رمزارزی را با همان گزارش و کنترل یکپارچه مدیریت کنید." centered /><div className="landing-methods-grid"><article className="landing-method-card landing-method-card--blue"><div className="landing-method-visual"><div className="landing-method-orb"><Banknote size={29} /></div><span className="landing-method-chip landing-method-chip--one">واریز تأیید شد <Check size={14} /></span><span className="landing-method-chip landing-method-chip--two">+ ۲٬۴۵۰٬۰۰۰</span></div><div><span className="landing-method-label">پرداخت ریالی</span><h3>کارت‌به‌کارت با تطبیق هوشمند</h3><p>کارت‌ها و دستگاه‌های دریافت را مدیریت کنید و برای هر فروشگاه تنظیمات جداگانه داشته باشید.</p><a href="#developers" className="landing-text-link">راهنمای اتصال <ArrowLeft size={16} /></a></div></article><article className="landing-method-card landing-method-card--dark"><div className="landing-method-visual landing-method-visual--crypto"><div className="landing-coin landing-coin--eth">Ξ</div><div className="landing-coin landing-coin--usdt">₮</div><div className="landing-coin landing-coin--btc">₿</div><span className="landing-method-chip landing-method-chip--crypto">شبکه تأیید شد <Check size={14} /></span></div><div><span className="landing-method-label">پرداخت رمزارزی</span><h3>دارایی و شبکه را کنترل کنید</h3><p>برای هر پذیرنده دارایی، شبکه و آدرس‌های مجاز را طبق سیاست‌های مالک فعال کنید.</p><a href="#faq" className="landing-text-link landing-text-link--light">جزئیات پرداخت رمزارزی <ArrowLeft size={16} /></a></div></article></div></div></section>

      <section className="landing-section landing-developer-section" id="developers"><div className="landing-container landing-developer-grid"><div><SectionHeading eyebrow="برای توسعه‌دهندگان" title="یک API روشن برای تجربه‌ای سریع" description="درگاه را با چند endpoint به سایت، اپلیکیشن یا ربات خود متصل کنید. وضعیت سفارش و وب‌هوک امضاشده همیشه در دسترس است." /><div className="landing-developer-points"><span><CheckCircle2 size={17} /> کلیدهای جدا برای محیط تست و اصلی</span><span><CheckCircle2 size={17} /> وب‌هوک امن برای تغییر وضعیت</span><span><CheckCircle2 size={17} /> مستندات فارسی و نمونه‌کد</span></div><a href="/docs" className="landing-button landing-button--light">مشاهدهٔ مستندات API <ExternalLink size={16} /></a></div><div className="landing-code-card"><div className="landing-code-head"><span><i /><i /><i /></span><b><Code2 size={15} /> create-payment.ts</b></div><pre dir="ltr"><code><span className="code-purple">const</span> payment = <span className="code-purple">await</span> tazhad.payments.<span className="code-blue">create</span>({'{'}</code>{'\n'}  <span className="code-key">amount</span>: <span className="code-number">850000</span>,{ '\n' }  <span className="code-key">currency</span>: <span className="code-string">&quot;IRR&quot;</span>,{ '\n' }  <span className="code-key">orderId</span>: <span className="code-string">&quot;order_1048&quot;</span>,{ '\n' }  <span className="code-key">callbackUrl</span>: <span className="code-string">&quot;/payments/callback&quot;</span>{'\n'}{' '} {'}'});{ '\n\n' }<span className="code-purple">return</span> payment.<span className="code-blue">checkoutUrl</span>;</pre><div className="landing-code-result"><CheckCircle2 size={16} /><span>https://pay.tazhadpay.com/p/...</span><b>۲۰۰</b></div></div></div></section>

      <section className="landing-section" id="android-app"><div className="landing-container landing-app-grid"><div className="landing-phone-wrap"><div className="landing-phone"><div className="landing-phone-speaker" /><div className="landing-phone-screen"><img src="/brand/tazhadpay-emblem.png" alt="" /><b>TazhadPAY</b><span>دستگاه متصل است</span><div className="landing-phone-status"><CheckCircle2 size={18} /> آمادهٔ دریافت اعلان</div><div className="landing-phone-bars"><i /><i /><i /><i /></div></div></div><span className="landing-phone-orbit landing-phone-orbit--one" /><span className="landing-phone-orbit landing-phone-orbit--two" /></div><div><SectionHeading eyebrow="اپلیکیشن اندروید" title="واریزها را همان لحظه ببینید" description="اپلیکیشن همراه TazhadPAY اعلان‌های بانکی مجاز را دریافت می‌کند تا وضعیت سفارش‌ها با سرعت و دقت بیشتری مشخص شود." /><div className="landing-app-features"><span><span className="landing-app-feature-icon"><Bell size={17} /></span><b>اعلان لحظه‌ای</b><small>دریافت و ثبت امن پیامک‌های مجاز</small></span><span><span className="landing-app-feature-icon"><MonitorSmartphone size={17} /></span><b>چند دستگاه</b><small>اتصال و مدیریت دستگاه‌های فروشگاه</small></span><span><span className="landing-app-feature-icon"><ShieldCheck size={17} /></span><b>امن و کنترل‌شده</b><small>سطح دسترسی و وضعیت همگام‌سازی</small></span></div><a href="/download" className="landing-button landing-button--outline">دریافت اپلیکیشن <Smartphone size={17} /></a></div></div></section>

      <section className="landing-section landing-section--soft" id="security"><div className="landing-container"><SectionHeading eyebrow="شفافیت در هر مرحله" title="کنترل بیشتر، اعتماد بیشتر" description="اطلاعات پرداخت و گزارش‌های مالی را با نقش‌ها، لاگ‌ها و اعلان‌های قابل پیگیری مدیریت کنید." centered /><div className="landing-security-grid"><article><span><ShieldCheck size={22} /></span><h3>امنیت در طراحی</h3><p>کلیدها، وب‌هوک‌ها و دسترسی‌ها با اصول حداقل مجوز و ثبت رویداد مدیریت می‌شوند.</p></article><article><span><BarChart3 size={22} /></span><h3>گزارش قابل اتکا</h3><p>از نمای کلی فروشگاه‌ها تا جزئیات هر سفارش، همه‌چیز با زمان و وضعیت مشخص ثبت می‌شود.</p></article><article><span><MessageCircle size={22} /></span><h3>پشتیبانی انسانی</h3><p>در زمان اختلاف یا ابهام، مسیر بررسی و ارتباط با پشتیبانی شفاف و مشخص است.</p></article></div></div></section>

      <section className="landing-section" id="pricing"><div className="landing-container"><SectionHeading eyebrow="همراه رشد شما" title="تعرفه‌ای متناسب با مدل کسب‌وکار" description="هزینه و شرایط تسویه بر اساس نوع فعالیت، روش دریافت و حجم تراکنش مشخص می‌شود." centered /><div className="landing-pricing-grid"><article className="landing-pricing-card"><span className="landing-pricing-label">برای شروع</span><h3>کسب‌وکارهای آنلاین</h3><p>برای فروشگاه‌های اینترنتی، ربات‌ها و سرویس‌های دیجیتال.</p><ul><li><Check size={17} /> ساخت لینک پرداخت و API</li><li><Check size={17} /> گزارش تراکنش و تسویه</li><li><Check size={17} /> اتصال اپلیکیشن دریافت</li><li><Check size={17} /> پشتیبانی در ساعات کاری</li></ul><a href={adminLink('/login?mode=register')} className="landing-button landing-button--outline">شروع همکاری <ArrowLeft size={16} /></a></article><article className="landing-pricing-card landing-pricing-card--dark"><span className="landing-pricing-label">برای مقیاس بزرگ</span><h3>کسب‌وکارهای سازمانی</h3><p>برای پلتفرم‌های چندسرویسی و تیم‌هایی با نیازهای اختصاصی.</p><ul><li><Check size={17} /> پیکربندی اختصاصی درگاه</li><li><Check size={17} /> مدیریت چند فروشگاه</li><li><Check size={17} /> سطح دسترسی و گزارش پیشرفته</li><li><Check size={17} /> مسیر پشتیبانی اختصاصی</li></ul><a href="#faq" className="landing-button landing-button--light">درخواست مشاوره <ArrowLeft size={16} /></a></article></div></div></section>

      <section className="landing-section landing-section--soft" id="faq"><div className="landing-container landing-faq-container"><SectionHeading eyebrow="پاسخ‌های روشن" title="سؤالات متداول" description="اگر پاسخ موردنظر را پیدا نکردید، از مسیر پشتیبانی با ما در ارتباط باشید." centered /><div className="landing-faq-list">{faqs.map((faq, index) => { const isOpen = openFaq === index; return <div className={`landing-faq-item${isOpen ? ' is-open' : ''}`} key={faq.question}><button type="button" onClick={() => setOpenFaq(isOpen ? null : index)} aria-expanded={isOpen}><span>{faq.question}</span><span className="landing-faq-icon"><ChevronDown size={17} /></span></button>{isOpen && <div className="landing-faq-answer"><p>{faq.answer}</p></div>}</div>; })}</div></div></section>

      <section className="landing-cta"><div className="landing-container landing-cta-inner"><div><span className="landing-eyebrow landing-eyebrow--light"><Sparkles size={15} /> آمادهٔ شروع هستید؟</span><h2>پرداخت بهتر از همین‌جا شروع می‌شود.</h2><p>حساب پذیرندهٔ خود را بسازید و زیرساخت پرداخت را با کنترل بیشتری به کسب‌وکارتان اضافه کنید.</p></div><div className="landing-cta-actions"><a href={adminLink('/login?mode=register')} className="landing-button landing-button--white">ساخت حساب پذیرنده <ArrowLeft size={17} /></a><a href="#top" className="landing-cta-back">بازگشت به بالا <ArrowUpLeft size={16} /></a></div></div></section>

      <footer className="landing-footer"><div className="landing-container"><div className="landing-footer-top"><div><Brand /><p>زیرساخت پرداخت برای کسب‌وکارهای آنلاین، فروشگاه‌ها و ربات‌ها.</p></div><div className="landing-footer-columns"><div><b>محصولات</b><a href="#products">درگاه پرداخت</a><a href="#products">لینک پرداخت</a><a href="#payment-methods">پرداخت رمزارزی</a></div><div><b>منابع</b><a href="/docs">مستندات API</a><a href="/download">اپلیکیشن اندروید</a><a href="#faq">سؤالات متداول</a></div><div><b>ورود به پنل</b><a href={adminLink('/login')}>پنل مالک</a><a href={adminLink('/panel')}>پنل فروشگاه</a><a href={adminLink('/login?mode=register')}>ثبت‌نام پذیرنده</a></div></div></div><div className="landing-footer-bottom"><span>© {new Date().getFullYear()} TazhadPAY. همهٔ حقوق محفوظ است.</span><span>ساخته‌شده برای پرداخت‌های شفاف و قابل اعتماد</span></div></div></footer>
    </main>
  );
}

