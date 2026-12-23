// Live email, WhatsApp alerts and sign-up codes: staging never messages real
// people, production sends for real, and a code that can't be sent in
// production is an error (never shown on the page).

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

import { emailAllowed, sendEmail } from "../lib/email.ts";
import { sendCodeTemplate, TEMPLATES } from "../lib/whatsapp.ts";
import { deliverCode, codeTestMode } from "../lib/signup-codes.ts";

const saved = { ...process.env };
const realFetch = globalThis.fetch;
afterEach(() => {
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
  globalThis.fetch = realFetch;
});

function captureFetch(reply = { messages: [{ id: "wamid.1" }] }, status = 200) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return new Response(JSON.stringify(reply), { status });
  };
  return calls;
}

test("email: staging only emails allow-listed addresses, production everyone", () => {
  const env = { VERCEL_ENV: "preview", EMAIL_TEST_ALLOWLIST: " Owner@Example.com , @test.getomnirent.com" };
  assert.equal(emailAllowed("owner@example.com", env), true);
  assert.equal(emailAllowed("OWNER@example.com ", env), true);
  assert.equal(emailAllowed("qa-broker@test.getomnirent.com", env), true);
  assert.equal(emailAllowed("someone@gmail.com", env), false);
  assert.equal(emailAllowed("x@eviltest.getomnirent.com", env), false);
  assert.equal(emailAllowed("owner@example.com.evil.io", env), false);
  assert.equal(emailAllowed("someone@gmail.com", { VERCEL_ENV: "preview" }), false);
  assert.equal(emailAllowed("someone@gmail.com", {}), false);
  assert.equal(emailAllowed("someone@gmail.com", { VERCEL_ENV: "production" }), true);
});

test("email: a staging address off the list never reaches Resend", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.VERCEL_ENV = "preview";
  process.env.EMAIL_TEST_ALLOWLIST = "ok@example.com";
  const calls = captureFetch({ id: "e1" });
  await sendEmail({ to: "real.person@gmail.com", subject: "s", html: "<p>h</p>", text: "h" });
  assert.equal(calls.length, 0);
  await sendEmail({ to: "ok@example.com", subject: "s", html: "<p>h</p>", text: "h" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.deepEqual(calls[0].body.to, ["ok@example.com"]);
});

test("codes: authentication template with the code in body and copy button", async () => {
  process.env.WHATSAPP_TOKEN = "t";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  process.env.VERCEL_ENV = "production";
  const calls = captureFetch();
  const r = await sendCodeTemplate({ to: "+966 50 111 2222", code: "482913", lang: "ar" });
  assert.deepEqual(r, { status: "sent", id: "wamid.1" });
  const b = calls[0].body;
  assert.equal(calls[0].url, "https://graph.facebook.com/v21.0/123/messages");
  assert.equal(b.to, "966501112222");
  assert.equal(b.template.name, TEMPLATES.code);
  assert.equal(b.template.language.code, "ar");
  assert.deepEqual(b.template.components[0].parameters, [{ type: "text", text: "482913" }]);
  assert.equal(b.template.components[1].sub_type, "url");
  assert.deepEqual(b.template.components[1].parameters, [{ type: "text", text: "482913" }]);
});

test("codes: staging sends only to the test number and still shows the code", async () => {
  process.env.WHATSAPP_TOKEN = "t";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  process.env.VERCEL_ENV = "preview";
  process.env.WHATSAPP_TEST_NUMBER = "+20 100 000 1111";
  const calls = captureFetch();
  assert.equal(codeTestMode(), true);
  const r = await deliverCode("+966501112222", "whatsapp", "111222", "en");
  assert.deepEqual(r, { testCode: "111222" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.to, "201000001111");

  delete process.env.WHATSAPP_TEST_NUMBER;
  const none = captureFetch();
  assert.deepEqual(await deliverCode("+966501112222", "sms", "333444"), { testCode: "333444" });
  assert.equal(none.length, 0);
});

test("codes: production never hands the code back, and fails loudly when not sent", async () => {
  process.env.VERCEL_ENV = "production";
  delete process.env.WHATSAPP_TOKEN;
  delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  await assert.rejects(deliverCode("+966501112222", "whatsapp", "123456"));

  process.env.WHATSAPP_TOKEN = "t";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  captureFetch({ error: { message: "template not approved" } }, 400);
  await assert.rejects(deliverCode("+966501112222", "whatsapp", "123456"), /template not approved/);

  captureFetch();
  assert.deepEqual(await deliverCode("+966501112222", "sms", "123456"), {});
});
