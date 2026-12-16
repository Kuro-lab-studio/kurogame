import test from "node:test";
import assert from "node:assert/strict";
import {
  handleKuroD1AdminActivity,
  handleKuroD1AdminCheck,
  handleKuroD1SecurityGate
} from "../kuro-security-d1.js";

const handlers = [
  ["admin-activity", handleKuroD1AdminActivity],
  ["admin-check", handleKuroD1AdminCheck],
  ["security-gate", handleKuroD1SecurityGate]
];

for (const [name, handler] of handlers) {
  test(name + " returns a valid KUROLAB CORS preflight without a response body", async () => {
    const response = await handler(new Request("https://api.kurogame.cc.cd/api/kuro-d1/" + name, {
      method: "OPTIONS",
      headers: {
        Origin: "https://kurolab.cc.cd",
        "Access-Control-Request-Method": name === "admin-check" ? "GET" : "POST",
        "Access-Control-Request-Headers": "accept,authorization,content-type"
      }
    }), {});

    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://kurolab.cc.cd");
    assert.equal(response.headers.get("Access-Control-Allow-Methods"), "GET, POST, OPTIONS");
    assert.match(response.headers.get("Access-Control-Allow-Headers") || "", /authorization/i);
    assert.match(response.headers.get("Access-Control-Allow-Headers") || "", /content-type/i);
    assert.match(response.headers.get("Access-Control-Allow-Headers") || "", /accept/i);
    assert.equal(response.headers.get("Vary"), "Origin");
  });

  test(name + " denies CORS preflight from an unlisted origin", async () => {
    const response = await handler(new Request("https://api.kurogame.cc.cd/api/kuro-d1/" + name, {
      method: "OPTIONS",
      headers: {
        Origin: "https://untrusted.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type"
      }
    }), {});

    assert.equal(response.status, 403);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  });
}
