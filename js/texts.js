// What the person reads: on the screen turned to them and on the printed sheet.
// The Arabic, Farsi and Russian texts still need a native speaker.

export const LANGUAGES = ['de', 'en', 'ar', 'fa', 'ru'];

export const TEXTS = {
  de: {
    name: 'Deutsch',
    dir: 'ltr',
    title: 'Ihre Antragsmappe',
    steps: ['Behördenhelfer öffnen', '„Code scannen“ antippen', 'Handy auf den Code halten'],
    contains: 'Im Code stehen',
    parts: { forms: 'Anträge', name: 'Name', birthDate: 'Geburtsdatum', address: 'Anschrift', due: 'Frist' },
    fillIn: 'Diese Anträge ausfüllen',
    fillInBy: 'Ausfüllen bis {date}',
    documents: 'Diese Unterlagen bereitlegen',
  },
  en: {
    name: 'English',
    dir: 'ltr',
    title: 'Your application folder',
    steps: ['Open the Behördenhelfer app', 'Tap “Scan code”', 'Point your phone at the code'],
    contains: 'The code contains',
    parts: { forms: 'forms', name: 'name', birthDate: 'date of birth', address: 'address', due: 'deadline' },
    fillIn: 'Fill in these forms',
    fillInBy: 'Fill in by {date}',
    documents: 'Get these documents ready',
  },
  ar: {
    name: 'العربية',
    dir: 'rtl',
    title: 'ملف طلباتك',
    steps: ['افتح تطبيق Behördenhelfer', 'اضغط على «مسح الرمز»', 'وجّه الهاتف نحو الرمز'],
    contains: 'يحتوي الرمز على',
    parts: { forms: 'الطلبات', name: 'الاسم', birthDate: 'تاريخ الميلاد', address: 'العنوان', due: 'الموعد النهائي' },
    fillIn: 'املأ هذه الطلبات',
    fillInBy: 'املأ الطلبات حتى {date}',
    documents: 'جهّز هذه المستندات',
  },
  fa: {
    name: 'فارسی',
    dir: 'rtl',
    title: 'پوشهٔ درخواست‌های شما',
    steps: ['برنامهٔ Behördenhelfer را باز کنید', 'روی «اسکن کد» بزنید', 'گوشی را روبه‌روی کد بگیرید'],
    contains: 'در کد آمده است',
    parts: { forms: 'درخواست‌ها', name: 'نام', birthDate: 'تاریخ تولد', address: 'نشانی', due: 'مهلت' },
    fillIn: 'این درخواست‌ها را پر کنید',
    fillInBy: 'درخواست‌ها را تا {date} پر کنید',
    documents: 'این مدارک را آماده کنید',
  },
  ru: {
    name: 'Русский',
    dir: 'ltr',
    title: 'Ваша папка с заявлениями',
    steps: ['Откройте приложение Behördenhelfer', 'Нажмите «Сканировать код»', 'Наведите телефон на код'],
    contains: 'В коде указаны',
    parts: { forms: 'заявления', name: 'имя', birthDate: 'дата рождения', address: 'адрес', due: 'срок' },
    fillIn: 'Заполните эти заявления',
    fillInBy: 'Заполните до {date}',
    documents: 'Подготовьте эти документы',
  },
};
