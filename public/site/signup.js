!(function () {
  "use strict";
  var e = {
      en: {
        dir: "ltr",
        other: "عربي",
        title: "Start your free trial · Omnirent",
        have: "Already have an account?",
        signin: "Sign in",
        eyebrow: "{n}-day free trial",
        head: "Your calendars, in sync, by this afternoon.",
        sub: "Sign up with your mobile number. No card needed.",
        sub_card:
          "Sign up with your mobile number. A card is needed, but nothing is charged until day {n}.",
        li1: "Every feature of the {plan} plan for {n} days",
        li2: "Connect Airbnb and 50+ booking platforms",
        li3: "Help in Arabic on WhatsApp",
        step: "Step {a} of {b}",
        m_h: "Start your free trial",
        m_lead: "We’ll send a 6-digit code to this number on WhatsApp.",
        m_lbl: "Mobile number",
        m_ph: "010 1234 5678",
        m_terms: "I agree to the Terms and the Privacy policy.",
        m_go: "Send code on WhatsApp",
        m_go_sms: "Send code by SMS",
        e_mobile: "Enter a valid mobile number, like 010 1234 5678.",
        e_terms: "Tick the box to agree to the Terms.",
        o_h: "Enter the code",
        o_lead: "We sent a 6-digit code on {c} to {p}.",
        o_wa: "WhatsApp",
        o_sms: "SMS",
        o_lbl: "6-digit code",
        o_go: "Verify",
        o_resend: "Send the code again",
        o_resend_in: "Send again in {s}s",
        o_sms_link: "Didn’t get it on WhatsApp? Send by SMS",
        o_wa_link: "Send on WhatsApp instead",
        o_change: "Change number",
        o_expiry: "The code works for 10 minutes.",
        e_code: "Wrong code. {k} tries left.",
        e_code_short: "Enter all 6 digits.",
        o_sent: "New code sent.",
        e_expired: "This code has expired. Send a new one.",
        e_rate:
          "You asked for too many codes. Try again in 15 minutes, or contact us on WhatsApp.",
        e_email_taken:
          "This email is already used by another account. Sign in, or use another email.",
        back: "Back",
        lock_h: "Too many wrong codes",
        lock_lead:
          "For your security, try again in 15 minutes, or contact us on WhatsApp.",
        lock_back: "Back to start",
        ex_h: "This number already has an account",
        ex_lead:
          "{p} is already registered. Sign in instead, or use another number.",
        ex_signin: "Sign in",
        ex_other: "Use another number",
        d_h: "About you",
        d_lead: "This is how your account and your team will see you.",
        d_name: "Full name",
        d_email: "Email",
        d_email_hint:
          "We’ll send a link here to set your password. We also use it for receipts and a copy of booking alerts.",
        d_go: "Continue",
        e_name: "Enter your full name.",
        e_email: "Enter a valid email, like name@example.com.",
        p_h: "About your apartments",
        p_lead:
          "We use this to set up your account. You can change everything later.",
        p_units: "How many apartments?",
        p_city: "Where are they?",
        p_plats: "Where do you list them today?",
        p_go: "Start my free trial",
        e_units: "Choose how many apartments.",
        e_city: "Choose a city.",
        p_type: "What do you rent?",
        types: ["Apartments or chalets", "Hostel"],
        p_units_beds: "How many beds?",
        units_beds: ["Up to 20", "21 to 50", "51 to 100", "More than 100"],
        done_hostel:
          "Next in your hostel set-up: add your rooms and how many beds each dorm has, then connect Hostelworld.",
        units: ["1", "2 to 5", "6 to 30", "More than 30"],
        plats: [
          "Airbnb",
          "Booking.com",
          "Agoda",
          "Expedia",
          "Vrbo",
          "Trip.com",
          "Hostelworld",
          "Other",
          "Not listed yet",
        ],
        cities: [
          "Cairo and Giza",
          "North Coast (Sahel)",
          "Alexandria",
          "Red Sea (Hurghada, El Gouna)",
          "South Sinai (Sharm, Dahab)",
          "Ain Sokhna",
          "Luxor and Aswan",
          "Another city",
        ],
        choose: "Choose…",
        c_h: "Add a card to start",
        c_lead:
          "Nothing is charged until {d}. Cancel before then and you pay nothing.",
        c_secure:
          "You enter the card on our payment provider’s secure page. Omnirent never sees the full card number.",
        c_go: "Add card securely",
        c_later: "Pay by wallet or Fawry? Talk to us",
        done_h: "Your free trial has started",
        done_lead:
          "You have every feature of the {plan} plan until {d}. We’ll remind you {r} days before it ends.",
        done_next: "Your first steps",
        t1: "Connect Airbnb",
        t1d: "Import your listings with photos and prices.",
        t2: "Add a second platform",
        t2d: "Choose from 50+ platforms, with our guide.",
        t3: "Set your prices",
        t3d: "Seasons, weekends and minimum stay.",
        pw_h: "Set your password",
        pw_sent:
          "We sent a link to {e} to set your password. It works for 24 hours. You’re already signed in on this device, so you can start now.",
        pw_resend: "Send the link again",
        pw_resent: "Link sent again to {e}.",
        pw_change: "Wrong email? Change it",
        pw_save: "Save and send the link",
        pw_cancel: "Cancel",
        h1: "Add your rooms and beds",
        h1d: "Private rooms and dorms, with the number of beds in each.",
        h2: "Connect Hostelworld",
        h2d: "And Booking.com or any of 50+ platforms, with our guide.",
        h3: "Set your bed prices",
        h3d: "Per bed or per person, by season and weekend.",
        done_go: "Open my dashboard",
        done_big:
          "With more than 30 apartments, our team can set things up with you.",
        done_talk: "Book a set-up call",
        proto:
          "Test mode: no WhatsApp or SMS message is sent. Your code is {c}.",
        err_net: "Something went wrong. Check your connection and try again.",
        back: "Back",
        and: "and",
      },
      ar: {
        dir: "rtl",
        other: "English",
        title: "ابدأ تجربتك المجانية · أومني رنت",
        have: "لديك حساب؟",
        signin: "تسجيل الدخول",
        eyebrow: "تجربة مجانية {n} يوماً",
        head: "تقويماتك متزامنة قبل نهاية اليوم.",
        sub: "سجّل برقم موبايلك. بدون بطاقة.",
        sub_card: "سجّل برقم موبايلك. تُطلب بطاقة، ولا يُخصم شيء قبل اليوم {n}.",
        li1: "كل مزايا باقة {plan} لمدة {n} يوماً",
        li2: "اربط Airbnb وأكثر من 50 منصة حجز",
        li3: "مساعدة بالعربية على واتساب",
        step: "الخطوة {a} من {b}",
        m_h: "ابدأ تجربتك المجانية",
        m_lead: "سنرسل كوداً من 6 أرقام إلى هذا الرقم على واتساب.",
        m_lbl: "رقم الموبايل",
        m_ph: "010 1234 5678",
        m_terms: "أوافق على الشروط وسياسة الخصوصية.",
        m_go: "أرسل الكود على واتساب",
        m_go_sms: "أرسل الكود برسالة SMS",
        e_mobile: "أدخل رقم موبايل صحيحاً، مثل 010 1234 5678.",
        e_terms: "علّم المربع للموافقة على الشروط.",
        o_h: "أدخل الكود",
        o_lead: "أرسلنا كوداً من 6 أرقام على {c} إلى {p}.",
        o_wa: "واتساب",
        o_sms: "رسالة SMS",
        o_lbl: "الكود المكوّن من 6 أرقام",
        o_go: "تأكيد",
        o_resend: "أرسل الكود مرة أخرى",
        o_resend_in: "إعادة الإرسال بعد {s} ث",
        o_sms_link: "لم يصلك على واتساب؟ أرسله برسالة SMS",
        o_wa_link: "أرسله على واتساب بدلاً من ذلك",
        o_change: "تغيير الرقم",
        o_expiry: "الكود صالح لمدة 10 دقائق.",
        e_code: "الكود غير صحيح. باقٍ {k} محاولات.",
        e_code_short: "أدخل الأرقام الستة.",
        o_sent: "أُرسل كود جديد.",
        e_expired: "انتهت صلاحية هذا الكود. اطلب كوداً جديداً.",
        e_rate:
          "طلبت أكواداً كثيرة. حاول مرة أخرى بعد 15 دقيقة، أو تواصل معنا على واتساب.",
        e_email_taken:
          "هذا البريد مستخدم في حساب آخر. سجّل الدخول، أو استخدم بريداً آخر.",
        back: "رجوع",
        lock_h: "محاولات خاطئة كثيرة",
        lock_lead:
          "لحماية حسابك، حاول مرة أخرى بعد 15 دقيقة، أو تواصل معنا على واتساب.",
        lock_back: "العودة للبداية",
        ex_h: "هذا الرقم مسجّل بالفعل",
        ex_lead: "الرقم {p} لديه حساب. سجّل الدخول، أو استخدم رقماً آخر.",
        ex_signin: "تسجيل الدخول",
        ex_other: "استخدم رقماً آخر",
        d_h: "بياناتك",
        d_lead: "هكذا سيظهر اسمك في حسابك ولفريقك.",
        d_name: "الاسم بالكامل",
        d_email: "البريد الإلكتروني",
        d_email_hint:
          "سنرسل إليه رابطاً لتعيين كلمة المرور، ونستخدمه أيضاً للإيصالات ونسخة من تنبيهات الحجز.",
        d_go: "متابعة",
        e_name: "اكتب اسمك بالكامل.",
        e_email: "أدخل بريداً صحيحاً، مثل name@example.com.",
        p_h: "عن شققك",
        p_lead: "نستخدم هذا لتجهيز حسابك، ويمكنك تغيير كل شيء لاحقاً.",
        p_units: "كم شقة لديك؟",
        p_city: "أين هي؟",
        p_plats: "أين تعرضها اليوم؟",
        p_go: "ابدأ تجربتي المجانية",
        e_units: "اختر عدد الشقق.",
        e_city: "اختر المدينة.",
        p_type: "ماذا تؤجّر؟",
        types: ["شقق أو شاليهات", "هوستل"],
        p_units_beds: "كم سريراً لديك؟",
        units_beds: ["حتى 20", "من 21 إلى 50", "من 51 إلى 100", "أكثر من 100"],
        done_hostel:
          "الخطوة التالية للهوستل: أضف غرفك وعدد الأسرّة في كل غرفة مشتركة، ثم اربط Hostelworld.",
        units: ["1", "من 2 إلى 5", "من 6 إلى 30", "أكثر من 30"],
        plats: [
          "Airbnb",
          "Booking.com",
          "Agoda",
          "Expedia",
          "Vrbo",
          "Trip.com",
          "Hostelworld",
          "منصة أخرى",
          "لم أعرضها بعد",
        ],
        cities: [
          "القاهرة والجيزة",
          "الساحل الشمالي",
          "الإسكندرية",
          "البحر الأحمر (الغردقة، الجونة)",
          "جنوب سيناء (شرم، دهب)",
          "العين السخنة",
          "الأقصر وأسوان",
          "مدينة أخرى",
        ],
        choose: "اختر…",
        c_h: "أضف بطاقة للبدء",
        c_lead: "لا يُخصم شيء قبل {d}. ألغِ قبلها ولن تدفع شيئاً.",
        c_secure:
          "تُدخل البطاقة في الصفحة الآمنة لمزوّد الدفع. أومني رنت لا يرى رقم البطاقة كاملاً.",
        c_go: "أضف البطاقة بأمان",
        c_later: "تدفع بالمحفظة أو فوري؟ تواصل معنا",
        done_h: "بدأت تجربتك المجانية",
        done_lead:
          "لديك كل مزايا باقة {plan} حتى {d}. سنذكّرك قبل انتهائها بـ {r} أيام.",
        done_next: "خطواتك الأولى",
        t1: "اربط Airbnb",
        t1d: "استورد إعلاناتك بالصور والأسعار.",
        t2: "أضف منصة ثانية",
        t2d: "اختر من أكثر من 50 منصة، مع دليلنا.",
        t3: "اضبط أسعارك",
        t3d: "المواسم والويك إند وأقل مدة إقامة.",
        pw_h: "عيّن كلمة المرور",
        pw_sent:
          "أرسلنا رابطاً إلى {e} لتعيين كلمة المرور، وهو صالح لمدة 24 ساعة. أنت مسجّل الدخول بالفعل على هذا الجهاز، فيمكنك البدء الآن.",
        pw_resend: "أرسل الرابط مرة أخرى",
        pw_resent: "أُعيد إرسال الرابط إلى {e}.",
        pw_change: "البريد غير صحيح؟ غيّره",
        pw_save: "احفظ وأرسل الرابط",
        pw_cancel: "إلغاء",
        h1: "أضف غرفك وأسرّتك",
        h1d: "الغرف الخاصة والغرف المشتركة، وعدد الأسرّة في كل منها.",
        h2: "اربط Hostelworld",
        h2d: "وBooking.com أو أي منصة من أكثر من 50 منصة، مع دليلنا.",
        h3: "اضبط أسعار الأسرّة",
        h3d: "لكل سرير أو لكل شخص، حسب الموسم والويك إند.",
        done_go: "افتح لوحة التحكم",
        done_big: "مع أكثر من 30 شقة، يمكن لفريقنا تجهيز الحساب معك.",
        done_talk: "احجز مكالمة إعداد",
        proto:
          "وضع تجريبي: لا تُرسل رسالة واتساب أو SMS. الكود هو {c}.",
        err_net: "حدث خطأ. تحقق من الاتصال وحاول مرة أخرى.",
        back: "رجوع",
        and: "و",
      },
    },
    t = {
      trialDays: 14,
      trialPlan: "growth",
      cardRequired: !1,
      reminderDays: [7, 3, 1],
      plans: [],
      appUrl: "#",
      signInUrl: "#",
      apiBase: "",
    },
    n = function (e) {
      try {
        return localStorage.getItem(e);
      } catch (e) {
        return null;
      }
    },
    a = function (e, t) {
      try {
        localStorage.setItem(e, t);
      } catch (e) {}
    },
    o = new URLSearchParams(location.search),
    i =
      "en" === o.get("lang")
        ? "en"
        : "ar" === o.get("lang")
          ? "ar"
          : n("omni_lang") || "ar",
    r = {
      step: "mobile",
      cc: "+20",
      mobile: "",
      terms: !1,
      channel: "whatsapp",
      code: "",
      tries: 5,
      resendAt: 0,
      name: "",
      pw: "",
      email: "",
      ptype: "hostel" === o.get("type") ? "1" : "0",
      units: "",
      city: "",
      plats: [],
      showPw: !1,
      err: {},
      busy: !1,
      msg: "",
    },
    s = function (e) {
      return document.querySelector(e);
    },
    l = function (e) {
      return Array.prototype.slice.call(document.querySelectorAll(e));
    };
  function c(n) {
    var a,
      o,
      s = e[i][n];
    return "string" != typeof s
      ? s
      : s.replace(/\{n\}/g, t.trialDays).replace(
          "{plan}",
          ((a =
            r && "1" === r.ptype && t.hostelTrialPlan
              ? t.hostelTrialPlan
              : t.trialPlan),
          (o = t.plans.filter(function (e) {
            return e.id === a;
          })[0])
            ? o[i]
            : ""),
        );
  }
  function d(e) {
    return String(e).replace(/[&<>"]/g, function (e) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[e];
    });
  }
  function p() {
    return new Date(Date.now() + 864e5 * t.trialDays).toLocaleDateString(
      "ar" === i ? "ar-EG" : "en-GB",
      { day: "numeric", month: "long", year: "numeric" },
    );
  }
  function u() {
    var e = r.mobile.replace(/\D/g, "");
    return ("+20" === r.cc && (e = e.replace(/^20/, "").replace(/^0/, "")), e);
  }
  function m() {
    return '<span dir="ltr">' + d(r.cc + " " + u()) + "</span>";
  }
  var h =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  function b() {
    var n = t.cardRequired
        ? ["mobile", "otp", "details", "property", "card"]
        : ["mobile", "otp", "details", "property"],
      a = n.indexOf(r.step);
    return a < 0
      ? ""
      : '<div class="stepn">' +
          d(e[i].step.replace("{a}", a + 1).replace("{b}", n.length)) +
          '</div><div class="prog" aria-hidden="true">' +
          n
            .map(function (e, t) {
              return '<i class="' + (t <= a ? "on" : "") + '"></i>';
            })
            .join("") +
          "</div>";
  }
  function _(e, t, n, a, o) {
    return (
      '<div class="fld' +
      (!!r.err[a] ? " bad" : "") +
      '"><label for="' +
      e +
      '">' +
      d(t) +
      "</label>" +
      n +
      (o
        ? '<small style="color:var(--n600);font-size:13px">' + d(o) + "</small>"
        : "") +
      '<span class="err" id="' +
      e +
      'Err">' +
      d(r.err[a] || "") +
      "</span></div>"
    );
  }
  function g(e, n) {
    return t.apiBase
      ? fetch(t.apiBase + e, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(n),
        }).then(function (e) {
          return e
            .json()
            .catch(function () {
              return {};
            })
            .then(function (t) {
              if (!(e.ok || t.error || t.rateLimited || t.expired || t.exists))
                throw new Error("http " + e.status);
              // Staging test mode: the code comes back to show in the test note.
              if (t.testCode) f = t.testCode;
              return t;
            });
        })
      : new Promise(function (a) {
          setTimeout(function () {
            a(
              (function (e, n) {
                if ("/auth/otp" === e)
                  return "+201000000000" === n.phone
                    ? { exists: !0 }
                    : ++v > 5
                      ? { rateLimited: !0, retryIn: 900 }
                      : ((f = String(Math.floor(1e5 + 9e5 * Math.random()))),
                        (y = Date.now()),
                        { sent: !0 });
                if ("/auth/verify" === e)
                  return Date.now() - y > (window.__otpTtl || 6e5)
                    ? { expired: !0 }
                    : { ok: n.code === f };
                if ("/auth/password-link" === e) return { sent: !0 };
                if ("/signup" === e && "taken@example.com" === n.email)
                  return { error: "email_taken" };
                if ("/signup" === e)
                  return {
                    ok: !0,
                    trialEndsAt: new Date(
                      Date.now() + 864e5 * t.trialDays,
                    ).toISOString(),
                  };
                return {};
              })(e, n),
            );
          }, 350);
        });
  }
  var f = "",
    y = 0,
    v = 0;
  function k() {
    return r.cc + u();
  }
  function w() {
    var n,
      a = r.step,
      o = "";
    if (
      ("mobile" === a &&
        (o =
          b() +
          "<h1>" +
          d(c("m_h")) +
          '</h1><p class="lead">' +
          d(c("m_lead")) +
          '</p><form id="f" class="stack" novalidate>' +
          _(
            "mob",
            c("m_lbl"),
            '<div class="tel"><select id="cc" aria-label="Country code"><option value="+20">🇪🇬 +20</option><option value="+966">🇸🇦 +966</option><option value="+971">🇦🇪 +971</option><option value="+965">🇰🇼 +965</option></select><input id="mob" type="tel" maxlength="16" inputmode="tel" autocomplete="tel-national" placeholder="' +
              d(c("m_ph")) +
              '" value="' +
              d(r.mobile) +
              '" aria-describedby="mobErr"></div>',
            "mobile",
          ) +
          '<div class="fld' +
          (r.err.terms ? " bad" : "") +
          '"><label class="check"><input type="checkbox" id="terms"' +
          (r.terms ? " checked" : "") +
          ' aria-describedby="termsErr"><span>' +
          d(c("m_terms")) +
          '</span></label><p style="margin:6px 0 0;font-size:13px"><a href="terms.html?lang=' +
          i +
          '" target="_blank" rel="noopener">' +
          ("ar" === i ? "اقرأ الشروط" : "Read the Terms") +
          '</a> · <a href="privacy.html?lang=' +
          i +
          '" target="_blank" rel="noopener">' +
          ("ar" === i ? "سياسة الخصوصية" : "Privacy policy") +
          '</a></p><span class="err" id="termsErr">' +
          d(r.err.terms || "") +
          "</span></div>" +
          (r.msg ? '<p class="warn">' + d(r.msg) + "</p>" : "") +
          '<button class="btn btn-pri" type="submit"' +
          (r.busy ? " disabled" : "") +
          ">" +
          d(c("m_go")) +
          '</button><div class="links"><button type="button" class="linkbtn" id="viaSms">' +
          d(c("m_go_sms")) +
          "</button></div></form>"),
      "otp" === a)
    ) {
      var y = Math.max(0, Math.ceil((r.resendAt - Date.now()) / 1e3));
      o =
        b() +
        "<h1>" +
        d(c("o_h")) +
        '</h1><p class="lead">' +
        c("o_lead")
          .replace("{c}", d(c("sms" === r.channel ? "o_sms" : "o_wa")))
          .replace("{p}", m()) +
        "</p>" +
        (t.apiBase && !f
          ? ""
          : '<p class="proto" style="margin-bottom:16px">' +
            d(c("proto").replace("{c}", f)) +
            "</p>") +
        '<form id="f" class="stack" novalidate><fieldset style="border:0;padding:0;margin:0"><legend class="lbl" style="font-weight:600;font-size:14px;margin-bottom:8px">' +
        d(c("o_lbl")) +
        '</legend><div class="otp' +
        (r.err.code ? " bad" : "") +
        '">' +
        [0, 1, 2, 3, 4, 5]
          .map(function (e) {
            return (
              '<input inputmode="numeric" autocomplete="' +
              (0 === e ? "one-time-code" : "off") +
              '" maxlength="1" aria-label="' +
              (e + 1) +
              '" data-i="' +
              e +
              '" value="' +
              (r.code[e] || "") +
              '">'
            );
          })
          .join("") +
        '</div></fieldset><span class="err' +
        (r.err.code ? " show" : "") +
        '" role="alert" style="text-align:center">' +
        d(r.err.code || "") +
        "</span>" +
        (r.msg
          ? '<p class="note" style="text-align:center">' + d(r.msg) + "</p>"
          : "") +
        '<button class="btn btn-pri" type="submit"' +
        (r.busy ? " disabled" : "") +
        ">" +
        d(c("o_go")) +
        '</button><p style="text-align:center;font-size:13px;color:var(--n600)">' +
        d(c("o_expiry")) +
        '</p><div class="links"><button type="button" class="linkbtn" id="resend"' +
        (y ? " disabled" : "") +
        ">" +
        d(y ? c("o_resend_in").replace("{s}", y) : c("o_resend")) +
        '</button><button type="button" class="linkbtn" id="swap">' +
        d(c("sms" === r.channel ? "o_wa_link" : "o_sms_link")) +
        '</button><button type="button" class="linkbtn" id="change">' +
        d(c("o_change")) +
        "</button></div></form>";
    }
    if (
      ("locked" === a &&
        (o =
          "<h1>" +
          d(c("lock_h")) +
          '</h1><p class="lead">' +
          d(c("lock_lead")) +
          '</p><button class="btn btn-sec" id="restart" style="width:100%">' +
          d(c("lock_back")) +
          "</button>"),
      "exists" === a &&
        (o =
          "<h1>" +
          d(c("ex_h")) +
          '</h1><p class="lead">' +
          c("ex_lead").replace("{p}", m()) +
          '</p><div class="stack"><a class="btn btn-pri" href="' +
          d(t.signInUrl) +
          '">' +
          d(c("ex_signin")) +
          '</a><button class="btn btn-sec" id="restart">' +
          d(c("ex_other")) +
          "</button></div>"),
      "details" === a &&
        (o =
          b() +
          "<h1>" +
          d(c("d_h")) +
          '</h1><p class="lead">' +
          d(c("d_lead")) +
          '</p><form id="f" class="stack" novalidate>' +
          _(
            "name",
            c("d_name"),
            '<input id="name" maxlength="80" autocomplete="name" value="' +
              d(r.name) +
              '" aria-describedby="nameErr">',
            "name",
          ) +
          _(
            "email",
            c("d_email"),
            '<input id="email" type="email" maxlength="120" autocomplete="email" dir="ltr" value="' +
              d(r.email) +
              '" aria-describedby="emailErr">',
            "email",
            c("d_email_hint"),
          ) +
          '<button class="btn btn-pri" type="submit">' +
          d(c("d_go")) +
          "</button></form>"),
      "property" === a)
    ) {
      var v = "1" === r.ptype,
        B = e[i][v ? "units_beds" : "units"],
        W = e[i].cities,
        j = e[i].plats;
      o =
        b() +
        "<h1>" +
        d(c("p_h")) +
        '</h1><p class="lead">' +
        d(c("p_lead")) +
        '</p><form id="f" class="stack" novalidate><div class="fld"><span class="lbl" id="tLbl">' +
        d(c("p_type")) +
        '</span><div class="choice" role="radiogroup" aria-labelledby="tLbl">' +
        e[i].types
          .map(function (e, t) {
            return (
              '<button type="button" role="radio" aria-checked="' +
              (r.ptype === String(t)) +
              '" aria-pressed="' +
              (r.ptype === String(t)) +
              '" data-ty="' +
              t +
              '">' +
              d(e) +
              "</button>"
            );
          })
          .join("") +
        '</div></div><div class="fld' +
        (r.err.units ? " bad" : "") +
        '"><span class="lbl" id="uLbl">' +
        d(c(v ? "p_units_beds" : "p_units")) +
        '</span><div class="choice" role="radiogroup" aria-labelledby="uLbl">' +
        B.map(function (e, t) {
          return (
            '<button type="button" role="radio" aria-checked="' +
            (r.units === String(t)) +
            '" aria-pressed="' +
            (r.units === String(t)) +
            '" data-u="' +
            t +
            '">' +
            d(e) +
            "</button>"
          );
        }).join("") +
        '</div><span class="err' +
        (r.err.units ? " show" : "") +
        '">' +
        d(r.err.units || "") +
        "</span></div>" +
        _(
          "city",
          c("p_city"),
          '<select id="city"><option value="">' +
            d(c("choose")) +
            "</option>" +
            W.map(function (e, t) {
              return (
                '<option value="' +
                t +
                '"' +
                (r.city === String(t) ? " selected" : "") +
                ">" +
                d(e) +
                "</option>"
              );
            }).join("") +
            "</select>",
          "city",
        ) +
        '<div class="fld"><span class="lbl">' +
        d(c("p_plats")) +
        '</span><div class="pills">' +
        j
          .map(function (e, t) {
            return (
              '<button type="button" class="pill" aria-pressed="' +
              (r.plats.indexOf(t) >= 0) +
              '" data-p="' +
              t +
              '">' +
              d(e) +
              "</button>"
            );
          })
          .join("") +
        "</div></div>" +
        (r.msg ? '<p class="warn">' + d(r.msg) + "</p>" : "") +
        '<button class="btn btn-pri" type="submit"' +
        (r.busy ? " disabled" : "") +
        ">" +
        d(t.cardRequired ? c("d_go") : c("p_go")) +
        '</button><div class="links"><button type="button" class="linkbtn" id="goBack">' +
        d(c("back")) +
        "</button></div></form>";
    }
    if (
      ("card" === a &&
        (o =
          b() +
          "<h1>" +
          d(c("c_h")) +
          '</h1><p class="lead">' +
          d(c("c_lead").replace("{d}", p())) +
          '</p><div class="stack"><p class="note">' +
          d(c("c_secure")) +
          '</p><button class="btn btn-pri" id="addCard">' +
          d(c("c_go")) +
          '</button><a class="linkbtn" style="text-align:center" href="index.html?lang=' +
          i +
          '#pricing">' +
          d(c("c_later")) +
          '</a><div class="links"><button type="button" class="linkbtn" id="goBack">' +
          d(c("back")) +
          "</button></div></div>"),
      "done" === a)
    ) {
      var M = (t.reminderDays || [])
        .slice()
        .sort(function (e, t) {
          return t - e;
        })
        .join("ar" === i ? " و" : ", ");
      o =
        '<span class="done" style="padding:0;align-items:flex-start"><span class="big">' +
        h.replace("<svg", '<svg width="30" height="30"') +
        '</span></span><h1 style="margin-top:14px">' +
        d(c("done_h")) +
        '</h1><p class="lead">' +
        d(c("done_lead").replace("{d}", p()).replace("{r}", M)) +
        "</p>" +
        ((n = '<b dir="ltr">' + d(r.email.trim()) + "</b>"),
        (r.editEmail
          ? '<form id="pwf" class="stack" novalidate style="padding:14px;border:1px solid var(--g200);border-radius:12px;background:var(--g100)">' +
            _(
              "email2",
              c("d_email"),
              '<input id="email2" type="email" autocomplete="email" dir="ltr" value="' +
                d(r.email2 || r.email) +
                '" aria-describedby="email2Err">',
              "email2",
            ) +
            '<div style="display:flex;gap:8px"><button class="btn btn-pri btn-sm" type="submit" style="flex:1">' +
            d(c("pw_save")) +
            '</button><button class="btn btn-sec btn-sm" type="button" id="pwCancel">' +
            d(c("pw_cancel")) +
            "</button></div></form>"
          : '<div style="display:flex;flex-direction:column;gap:6px;padding:14px;border:1px solid var(--g200);border-radius:12px;background:var(--g100);color:var(--g900);font-size:14px;line-height:1.6"><b style="font-size:15px">' +
            d(c("pw_h")) +
            "</b><span>" +
            d(c("pw_sent")).replace("{e}", n) +
            "</span>" +
            (r.msg
              ? '<span role="status" style="font-weight:600">' +
                r.msg +
                "</span>"
              : "") +
            (t.apiBase && !t.emailTestMode
              ? ""
              : '<span class="proto">' +
                d(
                  "ar" === i
                    ? "نموذج تجريبي: لا يُرسل أي بريد."
                    : "Prototype: no email is sent.",
                ) +
                "</span>") +
            '<div class="links" style="justify-content:flex-start"><button type="button" class="linkbtn" id="pwResend">' +
            d(c("pw_resend")) +
            '</button><button type="button" class="linkbtn" id="pwChange">' +
            d(c("pw_change")) +
            "</button></div></div>") +
          '<h2 style="font-size:16px;margin:20px 0 10px">') +
        d(c("done_next")) +
        '</h2><ol class="cl">' +
        [1, 2, 3]
          .map(function (e) {
            var t = ("1" === r.ptype ? "h" : "t") + e;
            return (
              '<li><span class="n">' +
              e +
              "</span><span><b>" +
              d(c(t)) +
              "</b><small>" +
              d(c(t + "d")) +
              "</small></span></li>"
            );
          })
          .join("") +
        "</ol>" +
        ("1" !== r.ptype && "3" === r.units
          ? '<p class="note" style="margin-top:16px">' +
            d(c("done_big")) +
            ' <a href="index.html?lang=' +
            i +
            '">' +
            d(c("done_talk")) +
            "</a></p>"
          : "") +
        '<a class="btn btn-pri" style="width:100%;margin-top:18px" id="openDash" href="' +
        d(t.appUrl) +
        (r.welcomeToken
          ? "/auth/welcome?token=" + encodeURIComponent(r.welcomeToken)
          : "/?welcome=1" + ("1" === r.ptype ? "&type=hostel" : "")) +
        '">' +
        d(c("done_go")) +
        "</a>";
    }
    ((s("#card").innerHTML = o),
      (function () {
        var e = s("#f");
        if ("mobile" === r.step) {
          ((s("#cc").value = r.cc),
            (s("#cc").onchange = function (e) {
              r.cc = e.target.value;
            }),
            (s("#mob").oninput = function (e) {
              ((r.mobile = e.target.value), (r.err.mobile = ""));
            }),
            (s("#terms").onchange = function (e) {
              r.terms = e.target.checked;
            }));
          var n = function (e) {
            r.channel = e;
            var t,
              n = {};
            if (
              ((t = u()),
              ("+20" === r.cc
                ? /^1[0125]\d{8}$/.test(t)
                : t.length >= 8 && t.length <= 10) ||
                (n.mobile = c("e_mobile")),
              r.terms || (n.terms = c("e_terms")),
              n.mobile || n.terms)
            )
              return S(n);
            ((r.busy = !0),
              (r.msg = ""),
              w(),
              g("/auth/otp", { phone: k(), channel: e, lang: i })
                .then(function (e) {
                  ((r.busy = !1),
                    e.exists
                      ? (r.step = "exists")
                      : e.rateLimited
                        ? (r.msg = c("e_rate"))
                        : ((r.step = "otp"),
                          (r.code = ""),
                          (r.tries = 5),
                          (r.resendAt = Date.now() + 6e4),
                          (r.err = {}),
                          (r.msg = "")),
                    w(),
                    A());
                })
                .catch(function () {
                  ((r.busy = !1), (r.msg = c("err_net")), w());
                }));
          };
          ((e.onsubmit = function (e) {
            (e.preventDefault(), n("whatsapp"));
          }),
            (s("#viaSms").onclick = function () {
              n("sms");
            }));
        }
        if ("otp" === r.step) {
          var a = l(".otp input");
          function m(e) {
            ((e = e.replace(/\D/g, "").slice(0, 6)),
              a.forEach(function (t, n) {
                t.value = e[n] || "";
              }),
              (r.code = e),
              6 === e.length ? E() : a[Math.min(e.length, 5)].focus());
          }
          (a.forEach(function (e, t) {
            ((e.oninput = function () {
              var n = e.value.replace(/\D/g, "");
              n.length > 1
                ? m(n)
                : ((e.value = n),
                  (r.code = a
                    .map(function (e) {
                      return e.value;
                    })
                    .join("")),
                  (r.err.code = ""),
                  n && t < 5 && a[t + 1].focus(),
                  6 === r.code.length && E());
            }),
              (e.onkeydown = function (n) {
                "Backspace" === n.key && !e.value && t > 0 && a[t - 1].focus();
              }),
              (e.onpaste = function (e) {
                (e.preventDefault(),
                  m((e.clipboardData || window.clipboardData).getData("text")));
              }));
          }),
            (e.onsubmit = function (e) {
              (e.preventDefault(), E());
            }),
            (s("#resend").onclick = function () {
              D(r.channel);
            }),
            (s("#swap").onclick = function () {
              D("sms" === r.channel ? "whatsapp" : "sms");
            }),
            (s("#change").onclick = function () {
              ((r.step = "mobile"), (r.err = {}), (r.msg = ""), w());
            }),
            clearInterval(window._tick),
            (window._tick = setInterval(function () {
              var e = s("#resend");
              if (e) {
                var t = Math.max(0, Math.ceil((r.resendAt - Date.now()) / 1e3));
                ((e.disabled = !!t),
                  (e.textContent = t
                    ? c("o_resend_in").replace("{s}", t)
                    : c("o_resend")));
              } else clearInterval(window._tick);
            }, 1e3)));
        }
        if ("locked" === r.step || "exists" === r.step) {
          var o = s("#restart");
          o &&
            (o.onclick = function () {
              ((r.step = "mobile"), (r.mobile = ""), (r.err = {}), w());
            });
        }
        "details" === r.step &&
          ((s("#name").oninput = function (e) {
            r.name = e.target.value;
          }),
          (s("#email").oninput = function (e) {
            r.email = e.target.value;
          }),
          (e.onsubmit = function (e) {
            e.preventDefault();
            var t = {};
            if (
              ((r.name.trim().length < 3 || r.name.trim().indexOf(" ") < 0) &&
                (t.name = c("e_name")),
              /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(r.email.trim()) ||
                (t.email = c("e_email")),
              Object.keys(t).length)
            )
              return S(t);
            ((r.err = {}), (r.step = "property"), w());
          }));
        "property" === r.step &&
          (l("[data-ty]").forEach(function (e) {
            e.onclick = function () {
              (r.ptype !== e.dataset.ty &&
                ((r.ptype = e.dataset.ty), (r.units = "")),
                T(),
                w());
            };
          }),
          l("[data-u]").forEach(function (e) {
            e.onclick = function () {
              ((r.units = e.dataset.u), (r.err.units = ""), w());
            };
          }),
          l("[data-p]").forEach(function (e) {
            e.onclick = function () {
              var t = +e.dataset.p,
                n = r.plats.indexOf(t);
              (n >= 0 ? r.plats.splice(n, 1) : r.plats.push(t),
                e.setAttribute("aria-pressed", n < 0));
            };
          }),
          (s("#city").onchange = function (e) {
            ((r.city = e.target.value), (r.err.city = ""));
          }),
          (e.onsubmit = function (e) {
            e.preventDefault();
            var n = {};
            return (
              "" === r.units && (n.units = c("e_units")),
              "" === r.city && (n.city = c("e_city")),
              Object.keys(n).length
                ? S(n)
                : r.busy
                  ? void 0
                  : t.cardRequired
                    ? ((r.step = "card"), w())
                    : void C()
            );
          }));
        "card" === r.step &&
          (s("#addCard").onclick = function () {
            C();
          });
        "done" === r.step &&
          (function () {
            var e = s("#pwResend");
            e &&
              (e.onclick = function () {
                g("/auth/password-link", {
                  phone: k(),
                  email: r.email.trim(),
                  lang: i,
                }).then(function () {
                  ((r.msg = d(c("pw_resent")).replace(
                    "{e}",
                    '<span dir="ltr">' + d(r.email.trim()) + "</span>",
                  )),
                    w());
                });
              });
            var t = s("#pwChange");
            t &&
              (t.onclick = function () {
                ((r.editEmail = !0),
                  (r.email2 = r.email),
                  (r.msg = ""),
                  (r.err = {}),
                  w());
                var e = s("#email2");
                e && e.focus();
              });
            var n = s("#pwCancel");
            n &&
              (n.onclick = function () {
                ((r.editEmail = !1), (r.err = {}), w());
              });
            var a = s("#pwf");
            a &&
              ((s("#email2").oninput = function (e) {
                r.email2 = e.target.value;
              }),
              (a.onsubmit = function (e) {
                e.preventDefault();
                var t = (r.email2 || "").trim();
                if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(t))
                  return S({ email2: c("e_email") });
                ((r.email = t),
                  (r.editEmail = !1),
                  (r.err = {}),
                  g("/auth/password-link", {
                    phone: k(),
                    email: t,
                    lang: i,
                  }).then(function (e) {
                    if (e && "email_taken" === e.error)
                      return (
                        (r.editEmail = !0),
                        (r.email2 = t),
                        S({ email2: c("e_email_taken") })
                      );
                    ((r.msg = d(c("pw_resent")).replace(
                      "{e}",
                      '<span dir="ltr">' + d(t) + "</span>",
                    )),
                      w());
                  }));
              }));
          })();
        var p = s("#goBack");
        p &&
          (p.onclick = function () {
            ((r.err = {}),
              (r.msg = ""),
              (r.step = "card" === r.step ? "property" : "details"),
              w());
          });
      })(),
      (function () {
        try {
          if (["details", "property", "card", "done"].indexOf(r.step) < 0)
            return void sessionStorage.removeItem(x);
          var e = {};
          ([
            "step",
            "cc",
            "mobile",
            "channel",
            "name",
            "email",
            "ptype",
            "units",
            "city",
            "plats",
          ].forEach(function (t) {
            e[t] = r[t];
          }),
            (e.at = Date.now()),
            sessionStorage.setItem(x, JSON.stringify(e)));
        } catch (e) {}
      })());
  }
  var x = "omni_signup";
  function S(e) {
    ((r.err = e || {}), w());
    var t = document.querySelector(
      ".fld.bad input, .fld.bad select, .fld.bad button, .otp.bad input",
    );
    t && t.focus();
  }
  function A() {
    var e = document.querySelector(".otp input");
    e && e.focus();
  }
  function D(e) {
    ((r.channel = e),
      (r.msg = ""),
      g("/auth/otp", { phone: k(), channel: e, lang: i })
        .then(function (e) {
          if (e.rateLimited)
            return (
              (r.err = { code: c("e_rate") }),
              (r.resendAt = Date.now() + 1e3 * (e.retryIn || 900)),
              w()
            );
          ((r.resendAt = Date.now() + 6e4),
            (r.code = ""),
            (r.err = {}),
            (r.msg = c("o_sent")),
            w(),
            A());
        })
        .catch(function () {
          ((r.err = { code: c("err_net") }), w());
        }));
  }
  function E() {
    if (r.code.length < 6)
      return ((r.err.code = c("e_code_short")), w(), void A());
    ((r.busy = !0),
      g("/auth/verify", { phone: k(), code: r.code })
        .then(function (e) {
          if (((r.busy = !1), e.ok)) {
            ((r.step = "details"), (r.err = {}), (r.msg = ""), w());
            var t = s("#name");
            t && t.focus();
          } else {
            if (e.expired)
              return (
                (r.code = ""),
                (r.msg = ""),
                (r.err = { code: c("e_expired") }),
                (r.resendAt = 0),
                void w()
              );
            if (e.locked) return ((r.step = "locked"), w());
            if ((r.tries--, r.tries <= 0)) return ((r.step = "locked"), w());
            ((r.code = ""),
              (r.msg = ""),
              (r.err = { code: c("e_code").replace("{k}", r.tries) }),
              w(),
              A());
          }
        })
        .catch(function () {
          ((r.busy = !1), (r.err = { code: c("err_net") }), w());
        }));
  }
  function C() {
    var n, a, s;
    ((r.busy = !0),
      (r.msg = ""),
      w(),
      g("/signup", {
        phone: k(),
        name: r.name.trim(),
        email: r.email.trim(),
        type: e.en.types[+r.ptype],
        units: e.en["1" === r.ptype ? "units_beds" : "units"][+r.units],
        city: e.en.cities[+r.city],
        platforms: r.plats.map(function (t) {
          return e.en.plats[t];
        }),
        plan:
          ((n = o.get("plan")),
          (a = (t.plans || []).filter(function (e) {
            return e.id === n;
          })[0]),
          (s = "1" === r.ptype),
          a && ("bed" === a.unit) === s
            ? a.id
            : s && t.hostelTrialPlan
              ? t.hostelTrialPlan
              : t.trialPlan),
        lang: i,
      })
        .then(function (e) {
          return (
            (r.busy = !1),
            "email_taken" === e.error
              ? ((r.step = "details"),
                (r.msg = ""),
                S({ email: c("e_email_taken") }))
              : e.exists
                ? ((r.step = "exists"), w())
                : e.ok
                  ? ((r.step = "done"),
                    (r.msg = ""),
                    (r.welcomeToken = e.welcomeToken || ""),
                    void w())
                  : ((r.msg = c("err_net")), w())
          );
        })
        .catch(function () {
          ((r.busy = !1), (r.msg = c("err_net")), w());
        }));
  }
  function T() {
    ((document.documentElement.lang = i),
      (document.documentElement.dir = e[i].dir),
      (document.title = e[i].title),
      (s("#langBtn").textContent = e[i].other),
      (s("#haveAcc").textContent = c("have")),
      (s("#signin").textContent = c("signin")),
      (s("#signin").href = t.signInUrl),
      (s("#sEyebrow").textContent = c("eyebrow")),
      (s("#sHead").textContent = c("head")),
      (s("#sSub").textContent = c(t.cardRequired ? "sub_card" : "sub")),
      (s("#sList").innerHTML = ["li1", "li2", "li3"]
        .map(function (e) {
          return "<li>" + h + "<span>" + d(c(e)) + "</span></li>";
        })
        .join("")));
  }
  ((s("#langBtn").onclick = function () {
    (a("omni_lang", (i = "ar" === i ? "en" : "ar")),
      (r.err = {}),
      (r.msg = ""),
      T(),
      w());
  }),
    (function () {
      try {
        var e = JSON.parse(sessionStorage.getItem(x) || "null");
        e && Date.now() - e.at < 18e5 && (delete e.at, Object.assign(r, e));
      } catch (e) {}
    })(),
    fetch("config.json", { cache: "no-store" })
      .then(function (e) {
        return e.json();
      })
      .then(function (e) {
        (t = Object.assign(t, e)).trialDays > 0 || (t.trialDays = 14);
      })
      .catch(function () {})
      .then(function () {
        (T(), w());
      }));
})();
