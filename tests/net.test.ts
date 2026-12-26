import assert from "node:assert/strict";
import { test } from "node:test";
import { privateIp, publicUrl } from "../lib/net.ts";
import { isOfficial, isOld } from "../lib/official.ts";

test("our server only opens public https pages", async () => {
  for (const bad of ["http://example.com", "https://localhost", "https://127.0.0.1", "https://[::1]/", "https://10.0.0.8/x", "https://user:pw@example.com", "https://example.com:8443", "https://intranet", "https://db.internal/", "ftp://example.com"]) {
    await assert.rejects(publicUrl(bad), Error, bad);
  }
});

test("private addresses are spotted, whatever they're dressed as", () => {
  for (const ip of ["10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1", "0.0.0.0"]) assert.ok(privateIp(ip), ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.ok(!privateIp(ip), ip);
});

test("the provider's own pages count, forums and strangers don't", () => {
  assert.ok(isOfficial("https://developer.xero.com/pricing", "xero"));
  assert.ok(isOfficial("https://learn.microsoft.com/en-us/linkedin/shared/x", "linkedin"));
  assert.ok(isOfficial("https://procore.github.io/documentation/x", "procore"));
  assert.ok(isOfficial("https://platform.text.com/docs/getting-started", "livechat"));
  assert.ok(isOfficial("https://meta-docs.readme.io/x", "facebook"));
  assert.ok(!isOfficial("https://metabase.github.io/x", "facebook"));
  assert.ok(!isOfficial("https://community.docusign.com/go-live-70/x", "docusign"));
  assert.ok(!isOfficial("https://devcommunity.pipedrive.com/t/review/20214", "pipedrive"));
  assert.ok(!isOfficial("https://github.com/someone/xero-client", "xero"));
  assert.ok(!isOfficial("https://docs.apideck.com/connectors/xero", "xero"));
});

test("docs for an old API version don't count", () => {
  const today = new Date("2026-12-26");
  assert.ok(isOld("https://docs.gusto.com/app-integrations/v2024-04-01/docs/security-review", today));
  assert.ok(!isOld("https://docs.gusto.com/app-integrations/v2026-06-15/docs/security-review", today));
  assert.ok(!isOld("https://docs.gusto.com/app-integrations/docs/security-review", today));
  assert.ok(isOld("https://developer.spotify.com/blog/2021-05-27-improving-the-developer-experience", today));
  assert.ok(isOld("https://example.com/blog/2024/03/12/new-limits", today));
  assert.ok(!isOld("https://developer.spotify.com/blog/2026-07-23-web-api-quota-updates", today));
});
