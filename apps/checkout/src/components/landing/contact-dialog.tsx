import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const info: Record<string, [string, string]> = {
  rules: [
    'قوانین و مقررات',
    'فعال‌سازی درگاه به بررسی کسب‌وکار و تأیید مدیر نیاز دارد. قبل از شروع فعالیت، شرایط همکاری و مدارک لازم را از مدیر دریافت کنید.',
  ],
  privacy: [
    'حریم خصوصی',
    'فرم درخواست در مرورگر شما آماده می‌شود. در صورت ارسال ایمیل، اطلاعاتی که وارد کرده‌اید در اختیار گیرنده قرار می‌گیرد. اطلاعات بانکی، مدارک هویتی و رمز را در پیام ننویسید.',
  ],
  terms: [
    'شرایط استفاده',
    'شرایط تسویه و کارمزد بر اساس توافق با پذیرنده تعیین می‌شود. داده‌های پنل نمونه صرفاً برای نمایش هستند و ارزش مالی ندارند.',
  ],
};

export function ContactDialog({
  topic,
  email,
  onClose,
}: {
  topic: string;
  email: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const title = info[topic]?.[0] ?? (topic === 'abuse' ? 'گزارش تخلف' : topic);
  const business = topic === 'درخواست همکاری';
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="contact"
      aria-labelledby="dialog-heading"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
    >
      <div className="contact-body">
        <header>
          <h2 id="dialog-heading">{title}</h2>
          <button type="button" aria-label="بستن" onClick={() => ref.current?.close()}>
            <X size={20} />
          </button>
        </header>
        {info[topic] ? (
          <p>{info[topic][1]}</p>
        ) : (
          <>
            <p>
              {business
                ? 'پس از بررسی مشخصات و احراز هویت، مدیر برای شما دعوت‌نامهٔ ورود صادر می‌کند. '
                : ''}
              {email
                ? 'پیام را آماده و از طریق ایمیل خود ارسال کنید.'
                : 'ایمیل مقصد هنوز تنظیم نشده است. متن را کپی کنید و در اختیار مدیر قرار دهید.'}
            </p>
            <form
              hidden={Boolean(draft)}
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                setCopied(false);
                const fields = new FormData(e.currentTarget);
                setDraft(
                  [
                    title,
                    ...Array.from(fields, ([key, value]) =>
                      typeof value === 'string' && value.trim() ? key + ' — ' + value.trim() : '',
                    ),
                  ]
                    .filter(Boolean)
                    .join('\n'),
                );
              }}
            >
              <label>
                نام و نام خانوادگی
                <input name="نام" required pattern=".*\S.*" maxLength={70} />
              </label>
              <label>
                ایمیل تماس
                <input name="ایمیل" type="email" dir="ltr" required maxLength={100} />
              </label>
              {business && (
                <>
                  <label>
                    نام کسب‌وکار
                    <input name="کسب‌وکار" required pattern=".*\S.*" maxLength={90} />
                  </label>
                  <label>
                    آدرس سایت یا شناسهٔ ربات
                    <input
                      name="نشانی"
                      dir="ltr"
                      required
                      maxLength={128}
                      placeholder="example.com / @shop_bot"
                    />
                  </label>
                </>
              )}
              <label>
                {business ? 'شرح فعالیت' : 'متن پیام'}
                <textarea name="توضیحات" required maxLength={500} rows={3} />
              </label>
              <small>رمز، کد تأیید یا اطلاعات بانکی را وارد نکنید.</small>
              <button type="submit" className="btn btn--primary">
                آماده‌سازی پیام
              </button>
            </form>
            {draft && (
              <div className="draft">
                <textarea
                  readOnly
                  aria-label="متن درخواست"
                  rows={6}
                  value={draft}
                  onFocus={(e) => e.target.select()}
                />
                {email && (
                  <a
                    href={
                      'mailto:' +
                      email +
                      '?subject=' +
                      encodeURIComponent(title) +
                      '&body=' +
                      encodeURIComponent(draft)
                    }
                    className="btn btn--primary"
                  >
                    باز کردن ایمیل
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(draft);
                      setCopied(true);
                    } catch {
                      ref.current?.querySelector<HTMLTextAreaElement>('.draft textarea')?.select();
                    }
                  }}
                >
                  {copied ? 'کپی شد' : 'کپی متن'}
                </button>
                <button type="button" className="btn btn--secondary" onClick={() => setDraft('')}>
                  ویرایش پیام
                </button>
                <p>هنوز پیامی ارسال نشده است.</p>
              </div>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
