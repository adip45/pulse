import assert from "node:assert/strict";
const base = process.env.TEST_BASE_URL || "http://localhost:3000";
const unique = Date.now() + "-" + Math.random().toString(36).slice(2, 8);
async function request(path, { method = "GET", cookie, body } = {}) {
  const response = await fetch(base + path, { method, headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
}
async function register(label) {
  const result = await request("/api/auth/register", { method: "POST", body: { name: `${label} Owner`, email: `${label}-${unique}@example.test`, password: "TestPassword!123", gymName: `${label} Fitness` } });
  assert.equal(result.status, 201, JSON.stringify(result.body)); assert.ok(result.cookie); return result.cookie;
}
const first = await register("first");
const second = await register("second");
const firstOverview = await request("/api/workspace/overview", { cookie: first });
assert.equal(firstOverview.status, 200);
assert.equal(firstOverview.body.stats.total, 0);
const planId = firstOverview.body.plans[0].id;
const member = await request("/api/workspace/members", { method: "POST", cookie: first, body: { name: "Casey Rivera", phone: "5551239876", planId } });
assert.equal(member.status, 201, JSON.stringify(member.body));
const memberId = member.body.id;
const token = member.body.qrToken;
const payment = await request("/api/workspace/payments", { method: "POST", cookie: first, body: { memberId, amount: 1500, method: "upi" } });
assert.equal(payment.status, 201, JSON.stringify(payment.body));
const checkin = await request("/api/workspace/attendance", { method: "POST", cookie: first, body: { token } });
assert.equal(checkin.status, 201, JSON.stringify(checkin.body));
const duplicate = await request("/api/workspace/attendance", { method: "POST", cookie: first, body: { token } });
assert.equal(duplicate.status, 409);
const renewal = await request("/api/workspace/renew", { method: "POST", cookie: first, body: { memberId, planId } });
assert.equal(renewal.status, 201, JSON.stringify(renewal.body));
const otherMember = await request(`/api/workspace/member?id=${memberId}`, { cookie: second });
assert.equal(otherMember.status, 404);
const otherPlan = await request("/api/workspace/members", { method: "POST", cookie: second, body: { name: "Cross Tenant", phone: "5551239999", planId } });
assert.equal(otherPlan.status, 404);
const otherPayment = await request("/api/workspace/payments", { method: "POST", cookie: second, body: { memberId, amount: 99, method: "cash" } });
assert.equal(otherPayment.status, 404);
const otherCheckin = await request("/api/workspace/attendance", { method: "POST", cookie: second, body: { token } });
assert.equal(otherCheckin.status, 404);
const secondOverview = await request("/api/workspace/overview", { cookie: second });
assert.equal(secondOverview.body.stats.total, 0);
console.log("PASS: registration, membership, payment, QR check-in, duplicate prevention, renewal, cross-tenant isolation");
