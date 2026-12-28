// The three email-change messages (Claude Design EmailChangeMessages, v108),
// in the person's app language, from Omnirent <no-reply@getomnirent.com>.
// They reuse the broker emails' layout.

import type { Email } from "./email";
import { button, esc, h1, layout, p } from "./broker-emails.ts";
import { EMAIL_CHANGE_DICTS, fill, maskEmail, messageDate, type EmailChangeLang } from "./email-change-rules.ts";

type Base = { lang: EmailChangeLang; firstName: string; company: string; whatsapp: string };

const FROM = "Omnirent <no-reply@getomnirent.com>";
const small = (html: string) => `<p style="margin:0 0 18px;font-size:14px;line-height:1.7;color:#4B5563">${html}</p>`;
const ltr = (s: string) => `<strong dir="ltr" style="color:#111827;unicode-bidi:isolate">${esc(s)}</strong>`;
const wa = (s: string) => `<span dir="ltr" style="unicode-bidi:isolate">${esc(s)}</span>`;

function plain(lang: EmailChangeLang, href: string) {
  const t = EMAIL_CHANGE_DICTS[lang];
  return `<div style="padding-top:16px;border-top:1px solid #E5E7EB;font-size:13px;color:#6B7280">${t.plainLink}<br><span dir="ltr" style="color:#3B6D11;word-break:break-all">${esc(href)}</span></div>`;
}

function wrap(lang: EmailChangeLang, body: string) {
  return layout(lang, body, false, EMAIL_CHANGE_DICTS[lang].footer);
}

// 1. To the new email: the confirmation link.
export function confirmNewEmail(o: Base & { to: string; link: string }): Email {
  const t = EMAIL_CHANGE_DICTS[o.lang];
  const help = o.whatsapp ? ` ${fill(esc(t.needHelp), { w: wa(o.whatsapp) })}` : "";
  const html = wrap(
    o.lang,
    h1(t.m1Title) +
      p(esc(fill(t.hi, { f: o.firstName }))) +
      p(fill(esc(t.m1Body), { c: `<strong style="color:#111827">${esc(o.company)}</strong>` })) +
      button(o.link, t.m1Button) +
      small(esc(t.m1Foot) + help) +
      plain(o.lang, o.link),
  );
  const text = `${fill(t.hi, { f: o.firstName })}\n${fill(t.m1Body, { c: o.company })}\n${o.link}\n\n${t.m1Foot}${o.whatsapp ? ` ${fill(t.needHelp, { w: o.whatsapp })}` : ""}`;
  return { to: o.to, from: FROM, subject: t.m1Subject, html, text };
}

// 2. To the old email when the change is asked, with "This wasn't me".
export function changeRequested(o: Base & { to: string; newEmail: string; at: Date; stopLink: string }): Email {
  const t = EMAIL_CHANGE_DICTS[o.lang];
  const { date, time } = messageDate(o.at, o.lang);
  const masked = maskEmail(o.newEmail);
  const help = o.whatsapp ? ` ${fill(esc(t.needHelp), { w: wa(o.whatsapp) })}` : "";
  const html = wrap(
    o.lang,
    h1(t.m2Title) +
      p(esc(fill(t.hi, { f: o.firstName }))) +
      p(fill(esc(t.m2Body), { c: esc(o.company), m: ltr(masked), d: esc(date), t: esc(time) })) +
      button(o.stopLink, t.m2Button) +
      small(esc(t.m2Foot) + help) +
      plain(o.lang, o.stopLink),
  );
  const text = `${fill(t.hi, { f: o.firstName })}\n${fill(t.m2Body, { c: o.company, m: masked, d: date, t: time })}\n\n${t.m2Button}: ${o.stopLink}\n\n${t.m2Foot}${o.whatsapp ? ` ${fill(t.needHelp, { w: o.whatsapp })}` : ""}`;
  return { to: o.to, from: FROM, subject: t.m2Subject, html, text };
}

// 3. To the old email once the new one is confirmed.
export function changeDone(o: Base & { to: string; newEmail: string; at: Date }): Email {
  const t = EMAIL_CHANGE_DICTS[o.lang];
  const { date, time } = messageDate(o.at, o.lang);
  const masked = maskEmail(o.newEmail);
  const foot = o.whatsapp ? fill(esc(t.m3Foot), { w: wa(o.whatsapp) }) : esc(t.m3FootNoWa);
  const html = wrap(o.lang, h1(t.m3Title) + p(esc(fill(t.hi, { f: o.firstName }))) + p(fill(esc(t.m3Body), { c: esc(o.company), m: ltr(masked), d: esc(date), t: esc(time) })) + small(foot));
  const text = `${fill(t.hi, { f: o.firstName })}\n${fill(t.m3Body, { c: o.company, m: masked, d: date, t: time })}\n\n${o.whatsapp ? fill(t.m3Foot, { w: o.whatsapp }) : t.m3FootNoWa}`;
  return { to: o.to, from: FROM, subject: t.m3Subject, html, text };
}
