import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { fork } from "node:child_process";
import { zipSync } from "fflate";
import { setTimeout as wait } from "node:timers/promises";
process.env.DATA_DIR = mkdtempSync("/tmp/gospel-");
process.env.MONGODB_URI = "";
process.env.R2_BUCKET = "";
process.env.NODE_ENV = "test";
const { valid, access, today, reserve, plans } = await import("./store.mjs");
const { archive, render } = await import("./media.mjs");
test("leap day, invalid date and year transition", () => {
  assert.ok(valid("2028-02-29"));
  assert.ok(!valid("2027-02-29"));
  assert.ok(valid("2027-01-01"));
  assert.match(today({ zone: "Asia/Kolkata" }), /^20/);
});
test("expired grants and monthly cap", () => {
  let u = {
    zone: "UTC",
    plan: plans[0],
    override: { until: 1, values: { batch: true } },
    ledger: [],
  };
  assert.equal(access(u).batch, false);
  reserve(u, Array(40).fill("a"));
  assert.throws(() => reserve(u, ["extra"]));
});
test("reject traversal, nested archives and compressed bombs", async () => {
  for (let k of ["../evil.png", "inner.zip", "bomb.png"])
    await assert.rejects(
      archive(
        zipSync({ [k]: new Uint8Array(k === "bomb.png" ? 1000000 : 1) }),
        5,
      ),
    );
});
test("private assets, quota race, idempotent import and forged webhook", async (t) => {
  const server = fork("./server.mjs", [], {
    env: {
      ...process.env,
      WORKER: "external",
      PORT: 3197,
      SMTP_URL: "",
      ADMIN_EMAIL: "admin@example.com",
      RAZORPAY_WEBHOOK_SECRET: "test-only",
    },
  });
  t.after(() => server.kill());
  const call = (path, cookie = "", body) =>
    fetch("http://localhost:3197/api/v1/" + path, {
      headers: { cookie, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await call("health")).ok) break;
    } catch {}
    await wait(150);
  }
  async function account(email) {
    return (
      await call("auth/signup", "", { email, password: "example-test-123" })
    ).headers
      .get("set-cookie")
      .split(";")[0];
  }
  let a = await account("a@example.com"),
    b = await account("b@example.com");
  const { get, save, hash } = await import("./store.mjs");
  const { createHmac } = await import("node:crypto");
  const owner = await get("u:" + hash("b@example.com"));
  await save({
    ...owner,
    _id: "u:" + hash("admin@example.com"),
    email: "admin@example.com",
    uid: "admin",
    rev: 0,
    sid: hash("test-admin"),
  });
  const admin = "studio=u:" + hash("admin@example.com") + ".test-admin";
  assert.ok(
    (
      await call("admin/users", admin, {
        email: owner.email,
        plan: "Free",
        reason: "temporary denial",
        generate: false,
        days: 1,
      })
    ).ok,
  );
  assert.equal((await call("jobs", b, {})).status, 403);
  let updated = await get(owner._id);
  assert.equal(updated.audit[0].reason, "temporary denial");
  updated.orders.push({ plan: plans[1], amount: 19900, id: "test-order" });
  await save(updated);
  const body = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "test-payment",
          order_id: "test-order",
          amount: 19900,
          currency: "INR",
        },
      },
    },
  });
  let until;
  for (let i = 0; i < 2; i++) {
    const response = await fetch(
      "http://localhost:3197/api/v1/billing/webhooks/razorpay",
      {
        method: "POST",
        body,
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": createHmac("sha256", "test-only")
            .update(body)
            .digest("hex"),
        },
      },
    );
    assert.equal(response.status, 200);
    let paid = (await get(owner._id)).paid;
    assert.equal(paid.plan.name, "Creator");
    if (i) assert.equal(paid.until, until);
    until = paid.until;
  }
  let p = {
    date: "2028-02-29",
    brand: { name: "Test" },
    style: "Minimal",
    format: "Square",
    verseText: "Be still",
    reference: "Psalm 46:10",
    translation: "KJV",
  };
  let png = await render({}, p),
    z = {
      zip: Buffer.from(zipSync({ "2028-02-29.png": png })).toString("base64"),
      dates: [p.date],
      mode: "variant",
    };
  for (let i = 0; i < 2; i++)
    assert.ok((await call("imports/commit", a, z)).ok);
  let u = await (await call("me", a)).json();
  assert.equal(u.posts.length, 1);
  assert.equal((await call("assets/" + u.posts[0].asset, b)).status, 404);
  assert.equal((await call("admin/users", b)).status, 403);
  assert.equal((await call("posts", b, { id: u.posts[0].id })).status, 404);
  assert.equal((await call("billing/webhooks/razorpay", "", {})).status, 403);
  await call("brand-kits", a, { name: "Test", color: "#000000" });
  let brandId = (await (await call("me", a)).json()).brands[0].id;
  let results = await Promise.all(
    ["one", "two"].map((key) =>
      call("jobs", a, {
        key,
        brandId,
        rows: Array.from({ length: 24 }, (_, i) => ({
          ...p,
          date: "2028-01-" + String(i + 1).padStart(2, "0"),
        })),
      }),
    ),
  );
  assert.equal(results.filter((r) => r.ok).length, 1);
});
test("worker recovers expired lease, preserves input and isolates failed date", async (t) => {
  const { save, get, id } = await import("./store.mjs");
  let input = {
    brand: { name: "Grace" },
    style: "Evergreen",
    format: "Story",
    verseText: "A sunrise over the hills.",
    date: "2028-02-29",
    reference: "Sample",
  };
  let item = {
    id: id(),
    state: "Running",
    lease: "expired",
    until: 1,
    input,
    tries: 1,
  };
  let u = {
    _id: "u:worker",
    uid: id(),
    email: "worker@example.com",
    zone: "UTC",
    jobs: [
      {
        id: id(),
        items: [
          item,
          {
            ...item,
            id: id(),
            tries: 2,
            input: { ...input, style: "Unknown", date: "2028-03-01" },
          },
        ],
      },
    ],
    ledger: [],
    assets: {},
    posts: [],
    notes: [],
    plan: plans[0],
  };
  await save(u);
  let w = fork("./worker.mjs");
  t.after(() => w.kill());
  for (let i = 0; i < 100; i++) {
    u = await get(u._id);
    if (u.notes.length) break;
    await wait(150);
  }
  assert.deepEqual(
    u.jobs[0].items.map((t) => t.state),
    ["Done", "Failed"],
  );
  assert.equal(u.posts.length, 1);
  assert.equal(u.posts[0].verseText, input.verseText);
  assert.equal(u.posts[0].id, item.id);
});
