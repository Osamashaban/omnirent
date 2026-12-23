// Forwarding info@getomnirent.com: only Resend's signed calls are trusted,
// only mail to our forwarded addresses goes on, and "Reply" reaches the
// original sender.

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import { webhookSignatureOk, forwardableId, buildForward, forwardReceived } from "../lib/email-forward.ts";

const secretBytes = Buffer.from("super-secret-signing-key-123456");
const secret = `whsec_${secretBytes.toString("base64")}`;
const sign = (id, ts, body, key = secretBytes) => `v1,${createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64")}`;

test("webhook: only a fresh call signed with our secret is accepted", () => {
  const body = '{"type":"email.received"}';
  const now = 1_800_000_000;
  const ok = { id: "msg_1", timestamp: String(now), signature: sign("msg_1", now, body) };
  assert.equal(webhookSignatureOk(body, ok, secret, now), true);
  assert.equal(webhookSignatureOk(body, { ...ok, signature: `v1,bogus ${ok.signature}` }, secret, now), true);
  assert.equal(webhookSignatureOk(body + " ", ok, secret, now), false);
  assert.equal(webhookSignatureOk(body, { ...ok, id: "msg_2" }, secret, now), false);
  assert.equal(webhookSignatureOk(body, { ...ok, signature: sign("msg_1", now, body, Buffer.from("other")) }, secret, now), false);
  assert.equal(webhookSignatureOk(body, { ...ok, signature: ok.signature.replace("v1,", "v2,") }, secret, now), false);
  assert.equal(webhookSignatureOk(body, ok, secret, now + 301), false);
  assert.equal(webhookSignatureOk(body, ok, undefined, now), false);
  assert.equal(webhookSignatureOk(body, { ...ok, signature: null }, secret, now), false);
});

test("only mail to info@ (or the listed addresses) is forwarded", () => {
  const ev = (to, type = "email.received", id = "abc-123") => ({ type, data: { email_id: id, to } });
  assert.equal(forwardableId(ev(["info@getomnirent.com"])), "abc-123");
  assert.equal(forwardableId(ev(["Omnirent <INFO@getomnirent.com>"])), "abc-123");
  assert.equal(forwardableId(ev(["sales@getomnirent.com"])), null);
  assert.equal(forwardableId(ev(["info@getomnirent.com.evil.io"])), null);
  assert.equal(forwardableId(ev(["info@getomnirent.com"], "email.sent")), null);
  assert.equal(forwardableId(ev(["info@getomnirent.com"], "email.received", "../x")), null);
  assert.equal(forwardableId(ev(["sales@getomnirent.com"]), "info@getomnirent.com, sales@getomnirent.com"), "abc-123");
  assert.equal(forwardableId(null), null);
});

test("forwarded message keeps the content, says who wrote, replies to the sender", () => {
  const f = buildForward(
    { from: "Guest <guest@example.com>", subject: "Question\r\nBcc: x@y.z", html: "<p>Hi</p>", text: "Hi" },
    [{ filename: "a.pdf", download_url: "https://files.resend.com/a" }, { filename: "b.pdf", download_url: "http://insecure" }],
    "owner@example.com",
  );
  assert.equal(f.to, "owner@example.com");
  assert.equal(f.subject, "Fwd: Question Bcc: x@y.z");
  assert.equal(f.replyTo, "Guest <guest@example.com>");
  assert.match(f.text, /From: Guest <guest@example\.com>\n\nHi$/);
  assert.match(f.html, /<p>Hi<\/p>$/);
  assert.match(f.html, /From: Guest &lt;guest@example\.com&gt;/);
  assert.deepEqual(f.attachments, [{ filename: "a.pdf", path: "https://files.resend.com/a" }]);
  assert.equal(buildForward({ subject: "Fwd: x" }, [], "o@e.com").subject, "Fwd: x");
  assert.equal(buildForward({}, [], "o@e.com").replyTo, undefined);
});

const saved = { ...process.env };
const realFetch = globalThis.fetch;
afterEach(() => {
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
  globalThis.fetch = realFetch;
});

test("forwarding reads the mail with the receiving key and sends it on", async () => {
  process.env.RESEND_RECEIVING_API_KEY = "re_full";
  process.env.RESEND_API_KEY = "re_send";
  process.env.FORWARD_TO_EMAIL = "owner@example.com";
  process.env.VERCEL_ENV = "production";
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), auth: init.headers?.Authorization, body: init.body ? JSON.parse(init.body) : null });
    if (String(url).endsWith("/attachments")) return Response.json({ data: [] });
    if (String(url).includes("/emails/receiving/")) return Response.json({ from: "g@example.com", subject: "Hello", text: "Body" });
    return Response.json({ id: "sent1" });
  };
  assert.equal(await forwardReceived("abc"), "forwarded");
  assert.equal(calls[0].url, "https://api.resend.com/emails/receiving/abc");
  assert.equal(calls[0].auth, "Bearer re_full");
  const send = calls.find((c) => c.url === "https://api.resend.com/emails");
  assert.equal(send.auth, "Bearer re_send");
  assert.deepEqual(send.body.to, ["owner@example.com"]);
  assert.equal(send.body.reply_to, "g@example.com");
  assert.equal(send.body.subject, "Fwd: Hello");

  delete process.env.FORWARD_TO_EMAIL;
  assert.equal(await forwardReceived("abc"), "notSetUp");
});
