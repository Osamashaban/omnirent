// What the owner's "reset password" page shows when its link can't be used
// (Claude Design OwnerResetLink, 2026-12-26): expired, already used, broken,
// and "Check your email" after a new link goes out. Pure functions and
// texts only, so they can be tested without a database.

export type ResetLang = "ar" | "en";
export type ResetLinkState = "form" | "expired" | "used" | "broken";

// From this page at most 3 new links an hour, as the design says.
export const RESET_LINKS_PER_HOUR = 3;

// A newer request marks older unused links as used in the same database
// write, so a "used" link whose replacement was made within this window was
// replaced, not used to change the password.
export const REPLACED_WITHIN_MS = 5_000;

export type ResetTokenFacts = {
  found: boolean;
  type: string; // "RESET", "INVITE", ...
  expired: boolean;
  usedAt: Date | null;
  // createdAt of the next reset link for the same person, if any.
  nextLinkAt: Date | null;
  accountActive: boolean; // the person and their company are both active
};

export function resetLinkState(f: ResetTokenFacts): ResetLinkState {
  if (!f.found || f.type !== "RESET" || !f.accountActive) return "broken";
  if (f.usedAt) {
    const replaced = !!f.nextLinkAt && Math.abs(f.nextLinkAt.getTime() - f.usedAt.getTime()) <= REPLACED_WITHIN_MS;
    return replaced ? "expired" : "used";
  }
  return f.expired ? "expired" : "form";
}

export type ResendResult = "sent" | "limit" | "failed";

const en = {
  expiredTitle: "This reset link has expired",
  expiredBody: "Reset links work for 60 minutes and only once. We can send a new one to",
  usedTitle: "This link was already used",
  usedBody: "The password was already changed with this link. Sign in with your new password. If this wasn’t you, send a new link and change it now.",
  brokenTitle: "This link doesn’t work",
  brokenBody: "Part of the link may be missing. Enter your email and we’ll send you a new one.",
  email: "Email",
  emailError: "Enter a valid email.",
  sentTitle: "Check your email",
  sentKnown: "We sent a new link to {e}. It works for 60 minutes. Can’t find it? Check your spam folder.",
  sentTyped: "If an account uses {e}, we sent a new link to it. It works for 60 minutes. Can’t find it? Check your spam folder.",
  sendNew: "Send a new link",
  sending: "Sending…",
  sendAgain: "Send it again",
  signIn: "Sign in",
  backToSignIn: "Back to sign in",
  limit: "We sent 3 links in the last hour. Use the newest link in your email, or wait an hour and try again.",
  failed: "We couldn’t send the link. Check your connection and try again.",
  resent: "We sent a new link. The previous one no longer works.",
};

export type ResetDict = typeof en;

const ar: ResetDict = {
  expiredTitle: "انتهت صلاحية رابط إعادة التعيين",
  expiredBody: "روابط إعادة التعيين تعمل لمدة 60 دقيقة ومرة واحدة فقط. يمكننا إرسال رابط جديد إلى",
  usedTitle: "هذا الرابط استُخدم من قبل",
  usedBody: "غُيّرت كلمة المرور بهذا الرابط بالفعل. سجّل الدخول بكلمة المرور الجديدة. إن لم تكن أنت، أرسل رابطاً جديداً وغيّرها الآن.",
  brokenTitle: "هذا الرابط لا يعمل",
  brokenBody: "قد يكون جزء من الرابط ناقصاً. اكتب بريدك ونرسل لك رابطاً جديداً.",
  email: "البريد الإلكتروني",
  emailError: "اكتب بريداً صحيحاً.",
  sentTitle: "راجع بريدك",
  sentKnown: "أرسلنا رابطاً جديداً إلى {e}، يعمل لمدة 60 دقيقة. لا تجده؟ راجع مجلد الرسائل غير المرغوبة.",
  sentTyped: "إن كان هناك حساب بهذا البريد {e}، أرسلنا إليه رابطاً جديداً يعمل لمدة 60 دقيقة. لا تجده؟ راجع مجلد الرسائل غير المرغوبة.",
  sendNew: "أرسل رابطاً جديداً",
  sending: "جارٍ الإرسال…",
  sendAgain: "أرسله مرة أخرى",
  signIn: "تسجيل الدخول",
  backToSignIn: "العودة لتسجيل الدخول",
  limit: "أرسلنا 3 روابط خلال الساعة الأخيرة. استخدم أحدث رابط في بريدك، أو انتظر ساعة وحاول مرة أخرى.",
  failed: "تعذّر إرسال الرابط. تحقق من الاتصال وحاول مرة أخرى.",
  resent: "أرسلنا رابطاً جديداً. الرابط السابق لم يعد يعمل.",
};

export const RESET_DICTS: Record<ResetLang, ResetDict> = { en, ar };

// "{e}" in a sentence -> before and after parts, so the email can be shown
// in bold, left to right, inside Arabic text.
export function splitAround(sentence: string): [string, string] {
  const i = sentence.indexOf("{e}");
  return i < 0 ? [sentence, ""] : [sentence.slice(0, i), sentence.slice(i + 3)];
}
