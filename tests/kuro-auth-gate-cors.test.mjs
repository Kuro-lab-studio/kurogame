import test from "node:test";
import assert from "node:assert/strict";
import { handleKuroAuthGate } from "../kuro-auth-gate-d1.js";

test("KuroLab origin receives complete CORS preflight headers for auth gate", async () => {
  const request = new Request("https://api.kurogame.cc.cd/api/kuro-auth/gate", {
    method: "OPTIONS",
    headers: {
      Origin: "https://kurolab.cc.cd",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization,content-type"
    }
  });

  const response = await handleKuroAuthGate(request, {});

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://kurolab.cc.cd");
  assert.equal(response.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");
  assert.match(response.headers.get("Access-Control-Allow-Headers") || "", /authorization/i);
  assert.match(response.headers.get("Access-Control-Allow-Headers") || "", /content-type/i);
  assert.equal(response.headers.get("Vary"), "Origin");
});

test("auth gate does not grant CORS access to an unlisted origin", async () => {
  const request = new Request("https://api.kurogame.cc.cd/api/kuro-auth/gate", {
    method: "OPTIONS",
    headers: {
      Origin: "https://untrusted.example",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization,content-type"
    }
  });

  const response = await handleKuroAuthGate(request, {});

  assert.equal(response.status, 403);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
});
