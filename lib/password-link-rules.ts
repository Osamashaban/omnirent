// What the "set your password" page shows when its link can't be used
// (Claude Design App_Set_Password, v96), in both languages. Pure functions
// only, so they can be tested without a database.

export type LinkLang = "ar" | "en";
export type LinkState = "expired" | "sent" | "used" | "invalid" | "limit";

// The password link works for 24 hours and only once; at most 3 new links
// an hour can be sent from this page.
export const LINKS_PER_HOUR = 3;

export type TokenFacts = {
  found: boolean;
  type: string; // "INVITE", "SETUP", ...
  expired: boolean;
  used: boolean; // used, or replaced by a newer link
  hasPassword: boolean;
  brokerActive: boolean;
  userActive: boolean;
};

// "form" = the link works; "inviteExpired" = an Ops invite ran out (the
// existing "ask us on WhatsApp" screen); anything else is a v96 state.
export function linkState(f: TokenFacts): "form" | "inviteExpired" | LinkState {
  if (!f.found || !f.brokerActive || (f.type !== "INVITE" && f.type !== "SETUP")) return "invalid";
  if (f.hasPassword) return "used";
  if (!f.expired && !f.used && (f.type === "SETUP" ? f.userActive : !f.userActive)) return "form";
  return f.type === "INVITE" ? "inviteExpired" : "expired";
}

// "karim@nilestays.com" -> "k•••@nilestays.com"
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  return `${email[0]}•••${email.slice(at)}`;
}

const en = {
  title: "Set your password",
  expiredTitle: "This link has expired",
  expiredBody: "Password links work for 24 hours and only once. Send a new link to your email:",
  sending: "Sending…",
  sendNew: "Send a new link",
  orCode: "Or sign in with your mobile and a code, then set a password in Settings.",
  signIn: "Sign in",
  sentTitle: "We sent a new link",
  sentBefore: "Open",
  sentAfter: "and tap the link within 24 hours. Can’t find it? Check your spam folder.",
  sendAgain: "Send it again",
  usedTitle: "Your password is already set",
  usedBody: "This link was already used. Sign in with your password, or with your mobile and a code.",
  forgot: "Forgot your password?",
  invalidTitle: "This link doesn’t work",
  invalidBody: "It may have been copied only in part. Open it straight from the email, or sign in with your mobile and a code.",
  limitTitle: "Too many requests",
  limitBody: "We sent 3 links in the last hour. Use the newest link in your email, or wait an hour and try again.",
  help: "Need help? WhatsApp",
  failed: "Something went wrong. Try again.",
};

export type LinkDict = typeof en;

const ar: LinkDict = {
  title: "كلمة المرور",
  expiredTitle: "انتهت صلاحية الرابط",
  expiredBody: "رابط تعيين كلمة المرور يعمل 24 ساعة ومرة واحدة فقط. أرسل رابطاً جديداً إلى بريدك:",
  sending: "جارٍ الإرسال…",
  sendNew: "أرسل رابطاً جديداً",
  orCode: "أو سجّل الدخول برقم جوالك ورمز التحقق، ثم عيّن كلمة المرور من الإعدادات.",
  signIn: "تسجيل الدخول",
  sentTitle: "أرسلنا رابطاً جديداً",
  sentBefore: "افتح بريدك",
  sentAfter: "واضغط الرابط خلال 24 ساعة. لا تجده؟ تحقق من الرسائل غير المرغوبة.",
  sendAgain: "أرسل مرة أخرى",
  usedTitle: "كلمة المرور معيّنة بالفعل",
  usedBody: "هذا الرابط استُخدم من قبل. سجّل الدخول بكلمة المرور، أو برقم جوالك ورمز التحقق.",
  forgot: "نسيت كلمة المرور؟",
  invalidTitle: "هذا الرابط لا يعمل",
  invalidBody: "ربما نُسخ ناقصاً. افتحه مباشرة من البريد، أو سجّل الدخول برقم جوالك ورمز التحقق.",
  limitTitle: "طلبات كثيرة",
  limitBody: "أرسلنا 3 روابط خلال الساعة الأخيرة. استخدم آخر رابط في بريدك، أو انتظر ساعة وحاول مرة أخرى.",
  help: "تحتاج مساعدة؟ واتساب",
  failed: "حدث خطأ. حاول مرة أخرى.",
};

export const LINK_DICTS = { ar, en };
