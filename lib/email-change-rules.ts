// Changing the sign-in email from My profile (Claude Design ProfileEmail,
// EmailConfirm and EmailChangeMessages, v108). Pure functions and texts only,
// so they can be tested without a database.
//
// The rules the design states:
// - the current password is asked first; 3 wrong tries lock the form for 15
//   minutes;
// - the link goes to the new email, works for 24 hours and once, and a new
//   link stops the previous one; at most 3 links an hour;
// - the current email keeps working until the link is opened;
// - the old email is told when the change is asked (with a "This wasn't me"
//   button that stops it) and again once it's done; the new address is masked
//   in those messages;
// - messages go in the person's app language.

export type EmailChangeLang = "ar" | "en";

export const EMAIL_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;
export const EMAIL_CHANGE_TRIES = 3;
export const EMAIL_CHANGE_LOCK_MS = 15 * 60 * 1000;
export const EMAIL_CHANGE_LINKS_PER_HOUR = 3;
// How long "Your new email is confirmed" stays on My profile.
export const CONFIRMED_NOTE_MS = 24 * 60 * 60 * 1000;

export type FieldErrors = { pw?: string; em?: string; form?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalize(email: string): string {
  return email.trim().toLowerCase();
}

// The form's own checks, before the password is tried: both fields filled, a
// valid email, and not the current one.
export function checkForm(input: { password: string; email: string }, current: string, lang: EmailChangeLang): FieldErrors {
  const t = EMAIL_CHANGE_DICTS[lang];
  const out: FieldErrors = {};
  if (!input.password) out.pw = t.errPw;
  const email = normalize(input.email);
  if (!email) out.em = t.errEm;
  else if (!EMAIL_RE.test(email) || email.length > 200) out.em = t.errEmBad;
  else if (email === normalize(current)) out.em = t.errEmSame;
  return out;
}

// After a wrong password: how many tries are left, and whether that locks
// the form now.
export function afterWrongPassword(failsBefore: number): { fails: number; lock: boolean; left: number } {
  const fails = failsBefore + 1;
  if (fails >= EMAIL_CHANGE_TRIES) return { fails: 0, lock: true, left: 0 };
  return { fails, lock: false, left: EMAIL_CHANGE_TRIES - fails };
}

export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return !!lockedUntil && lockedUntil.getTime() > now.getTime();
}

// "karim.fawzy@gmail.com" -> "k•••@gmail.com" (the design's masked address),
// the same masking the set-password page uses.
export { maskEmail } from "./password-link-rules.ts";

export type ChangeFacts = { found: boolean; confirmedAt: Date | null; endedAt: Date | null; expiresAt: Date | null };
export type ConfirmState = "ok" | "expired" | "used" | "old";

// What the confirmation link's page shows before anything changes. A link
// that was replaced, cancelled, stopped or never existed "no longer works".
export function confirmState(c: ChangeFacts, now: Date): ConfirmState {
  if (!c.found) return "old";
  if (c.confirmedAt) return "used";
  if (c.endedAt) return "old";
  if (!c.expiresAt || c.expiresAt.getTime() <= now.getTime()) return "expired";
  return "ok";
}

// "Dec 27, 2026" and "14:05", Cairo time, for the messages.
export function messageDate(d: Date, lang: EmailChangeLang): { date: string; time: string } {
  const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", { timeZone: "Africa/Cairo", day: "numeric", month: lang === "ar" ? "long" : "short", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return { date, time };
}

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? String(o[k]) : m));
}

const en = {
  // My profile (ProfileEmail)
  signInEmail: "Sign-in email",
  change: "Change email",
  pendingTitle: "Waiting for you to confirm your new email",
  pendingBody: "We sent a link to {n}. Until you open it, keep signing in with {c}. The link works for 24 hours.",
  resend: "Resend link",
  cancelChange: "Cancel change",
  confirmedNote: "Your new email is confirmed. Sign in with {c} from now on. We sent a notice to your old email.",
  dlgTitle: "Change sign-in email",
  dlgBody: "For your security, enter your current password. We send a confirmation link to the new email, and your current email keeps working until you confirm it.",
  currentPw: "Current password",
  newEmail: "New email",
  cancel: "Cancel",
  send: "Send confirmation link",
  cancelTitle: "Cancel the email change?",
  cancelBody: "The link we sent stops working, and your sign-in email stays the same.",
  back: "Back",
  errPw: "Enter your current password.",
  errEm: "Enter the new email.",
  errEmBad: "Enter a valid email, like name@example.com.",
  errEmSame: "This is already your sign-in email.",
  errEmTaken: "This email is used by another Omnirent account.",
  errWrong: "That password isn’t right. {n} tries left.",
  errLock: "Too many wrong tries. Try again in 15 minutes, or use Forgot password.",
  errSend: "We couldn’t send the link. Check your connection and try again.",
  errLimit: "We sent 3 links in the last hour. Use the newest one, or wait an hour and try again.",
  tSent: "We sent a confirmation link to {n}. We also told {o} about this change.",
  tResent: "We sent a new link to {n}. The previous one no longer works.",
  tCancelled: "Email change cancelled. The link no longer works.",
  // The link's page (EmailConfirm)
  okTitle: "Your email is changed",
  okBody: "From now on, sign in with {e}. For your safety we signed you out on other devices and sent a notice to your old email.",
  signIn: "Sign in",
  expiredTitle: "This link has expired",
  expiredBody: "Email confirmation links work for 24 hours. Your sign-in email hasn’t changed. Ask for a new link from My profile.",
  openProfile: "Open My profile",
  usedTitle: "This link was already used",
  usedBody: "Your new email was already confirmed with this link. Sign in with it.",
  oldTitle: "This link no longer works",
  oldBody: "A newer link was sent, or the change was cancelled. Use our newest email, or start again from My profile.",
  stopTitle: "We stopped the email change",
  stopBody: "Your sign-in email stays {e}, and the link sent to the other email no longer works. To be safe, change your password now, and message us on WhatsApp if you need help.",
  changePassword: "Change password",
  working: "One moment…",
  // The messages (EmailChangeMessages)
  m1Subject: "Confirm your new Omnirent email",
  m1Title: "Confirm your new email",
  hi: "Hi {f},",
  m1Body: "You asked to use this email to sign in to Omnirent ({c}). Confirm it within 24 hours.",
  m1Button: "Confirm my new email",
  m1Foot: "Didn’t ask for this? Ignore this email and nothing changes.",
  needHelp: "Need help? Message us on WhatsApp {w}.",
  m2Subject: "Your Omnirent sign-in email is being changed",
  m2Title: "A request to change your sign-in email",
  m2Body: "Someone asked to change the sign-in email of your Omnirent account ({c}) to {m} on {d} at {t}. Until the new email is confirmed, keep signing in with this one.",
  m2Button: "This wasn’t me, cancel it",
  m2Foot: "If this wasn’t you, cancel the change and change your password.",
  m3Subject: "Your Omnirent sign-in email was changed",
  m3Title: "Your sign-in email was changed",
  m3Body: "The sign-in email of your Omnirent account ({c}) is now {m} since {d} at {t}. This email can no longer be used to sign in.",
  m3Foot: "If this wasn’t you, message us right away on WhatsApp {w}.",
  m3FootNoWa: "If this wasn’t you, reply to our team right away.",
  footer: "Omnirent · Broker dashboard<br>You got this email because it is linked to an Omnirent account.",
  plainLink: "If the button doesn’t work, copy this link into your browser:",
};

export type EmailChangeDict = typeof en;

const ar: EmailChangeDict = {
  signInEmail: "بريد تسجيل الدخول",
  change: "تغيير البريد",
  pendingTitle: "بانتظار تأكيدك للبريد الجديد",
  pendingBody: "أرسلنا رابطاً إلى {n}. إلى أن تفتحه، استمر في تسجيل الدخول بـ {c}. الرابط يعمل لمدة 24 ساعة.",
  resend: "أعد إرسال الرابط",
  cancelChange: "إلغاء التغيير",
  confirmedNote: "تأكّد بريدك الجديد. سجّل الدخول من الآن بـ {c}. أرسلنا تنبيهاً إلى بريدك القديم.",
  dlgTitle: "تغيير بريد تسجيل الدخول",
  dlgBody: "للحماية، اكتب كلمة المرور الحالية. نرسل رابط تأكيد للبريد الجديد، ويبقى بريدك الحالي يعمل حتى تؤكده.",
  currentPw: "كلمة المرور الحالية",
  newEmail: "البريد الجديد",
  cancel: "إلغاء",
  send: "أرسل رابط التأكيد",
  cancelTitle: "إلغاء تغيير البريد؟",
  cancelBody: "يتوقف الرابط المرسل عن العمل، ويبقى بريد الدخول كما هو.",
  back: "رجوع",
  errPw: "اكتب كلمة المرور الحالية.",
  errEm: "اكتب البريد الجديد.",
  errEmBad: "اكتب بريداً صحيحاً، مثل name@example.com.",
  errEmSame: "هذا هو بريد الدخول الحالي بالفعل.",
  errEmTaken: "هذا البريد مستخدم في حساب Omnirent آخر.",
  errWrong: "كلمة المرور غير صحيحة. باقٍ {n} محاولة.",
  errLock: "محاولات خاطئة كثيرة. جرّب مرة أخرى بعد 15 دقيقة، أو استخدم «نسيت كلمة المرور».",
  errSend: "تعذّر إرسال الرابط. تحقق من الاتصال وحاول مرة أخرى.",
  errLimit: "أرسلنا 3 روابط خلال الساعة الأخيرة. استخدم أحدثها، أو انتظر ساعة وحاول مرة أخرى.",
  tSent: "أرسلنا رابط تأكيد إلى {n}، وأبلغنا {o} بهذا التغيير.",
  tResent: "أرسلنا رابطاً جديداً إلى {n}. الرابط السابق لم يعد يعمل.",
  tCancelled: "أُلغي تغيير البريد. الرابط لم يعد يعمل.",
  okTitle: "تغيّر بريدك",
  okBody: "سجّل الدخول من الآن بـ {e}. للحماية سجّلنا خروجك من الأجهزة الأخرى، وأرسلنا تنبيهاً إلى بريدك القديم.",
  signIn: "تسجيل الدخول",
  expiredTitle: "انتهت صلاحية هذا الرابط",
  expiredBody: "روابط تأكيد البريد تعمل لمدة 24 ساعة. بريد الدخول لم يتغير. اطلب رابطاً جديداً من ملفك الشخصي.",
  openProfile: "افتح ملفي الشخصي",
  usedTitle: "هذا الرابط استُخدم من قبل",
  usedBody: "تأكّد بريدك الجديد بهذا الرابط بالفعل. سجّل الدخول به.",
  oldTitle: "هذا الرابط لم يعد يعمل",
  oldBody: "أُرسل رابط أحدث، أو أُلغي التغيير. استخدم أحدث رسالة منا، أو ابدأ من ملفك الشخصي.",
  stopTitle: "أوقفنا تغيير البريد",
  stopBody: "بريد الدخول يبقى {e}، والرابط المرسل للبريد الآخر لم يعد يعمل. للحماية، غيّر كلمة المرور الآن، وراسلنا على واتساب إن احتجت مساعدة.",
  changePassword: "غيّر كلمة المرور",
  working: "لحظة…",
  m1Subject: "أكّد بريدك الجديد في Omnirent",
  m1Title: "أكّد بريدك الجديد",
  hi: "مرحباً {f}،",
  m1Body: "طلبت استخدام هذا البريد لتسجيل الدخول إلى Omnirent ({c}). أكّده خلال 24 ساعة.",
  m1Button: "أكّد بريدي الجديد",
  m1Foot: "لم تطلب هذا؟ تجاهل الرسالة ولن يتغير شيء.",
  needHelp: "تحتاج مساعدة؟ راسلنا على واتساب {w}.",
  m2Subject: "يجري تغيير بريد الدخول لحسابك في Omnirent",
  m2Title: "طلب تغيير بريد الدخول",
  m2Body: "طُلب تغيير بريد الدخول لحسابك في Omnirent ({c}) إلى {m} يوم {d} الساعة {t}. إلى أن يتأكد البريد الجديد، استمر في تسجيل الدخول بهذا البريد.",
  m2Button: "لم أطلب هذا، ألغِ التغيير",
  m2Foot: "إن لم تكن أنت، ألغِ التغيير وغيّر كلمة المرور.",
  m3Subject: "تغيّر بريد الدخول لحسابك في Omnirent",
  m3Title: "تغيّر بريد الدخول",
  m3Body: "أصبح بريد الدخول لحسابك في Omnirent ({c}) {m} منذ {d} الساعة {t}. هذا البريد لم يعد يُستخدم لتسجيل الدخول.",
  m3Foot: "إن لم تكن أنت، راسلنا فوراً على واتساب {w}.",
  m3FootNoWa: "إن لم تكن أنت، تواصل مع فريقنا فوراً.",
  footer: "Omnirent · لوحة الوسيط<br>وصلتك هذه الرسالة لأن هذا البريد مرتبط بحساب على Omnirent.",
  plainLink: "إذا لم يعمل الزر، انسخ هذا الرابط في المتصفح:",
};

export const EMAIL_CHANGE_DICTS: Record<EmailChangeLang, EmailChangeDict> = { ar, en };
