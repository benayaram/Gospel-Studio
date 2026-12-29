import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { createHmac, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { fork } from "node:child_process";
import {
  erase,
  get,
  save,
  users,
  access,
  plans,
  today,
  count,
  reserve,
  file,
  put,
  used,
  valid,
  post,
  check,
  id,
  hash,
  E,
} from "./store.mjs";
import { styles, heights } from "./art.mjs";
import { render, archive, png } from "./media.mjs";
const app = express(),
  api = express.Router(),
  admin = (u) => !!E.ADMIN_EMAIL && u.email === E.ADMIN_EMAIL;
const catalog = async () =>
  (await get("catalog")) || { _id: "catalog", plans, history: [] };
const str = (x, n = 200) => (typeof x === "string" ? x.trim().slice(0, n) : "");
function fields(x) {
  let o = {};
  check(
    typeof x.verseText !== "string" || x.verseText.length <= 500,
    "Verse exceeds 500 characters",
  );
  for (let k of [
    "verseText",
    "reference",
    "translation",
    "caption",
    "hashtags",
    "title",
    "altText",
    "keywords",
    "platform",
    "url",
    "tone",
    "license",
  ])
    o[k] = str(x[k], k === "caption" ? 2200 : 500);
  o.title ||= o.reference;
  o.caption ||= [o.verseText, o.reference, o.translation].join(" ");
  o.altText ||= o.caption;
  o.hashtags ||= "#DailyVerse #Faith";
  o.keywords ||= "Bible, daily verse";
  return o;
}
function design(x) {
  check(
    styles.includes(x.style) &&
      Object.hasOwn(heights, x.format) &&
      str(x.verseText) &&
      str(x.reference) &&
      str(x.translation),
    "Enter a verse, reference and translation",
  );
  return { ...fields(x), format: x.format, style: x.style };
}
function signed(raw, key, sig) {
  if (!key || !/^[a-f0-9]{64}$/.test(sig || "")) return false;
  return timingSafeEqual(
    createHmac("sha256", key).update(raw).digest(),
    Buffer.from(sig, "hex"),
  );
}
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "img-src": ["'self'", "data:", "blob:"],
        "upgrade-insecure-requests": null,
      },
    },
  }),
);
app.use("/api/v1", api);
api.use((req, res, next) => {
  req.rid = id();
  res.set("X-Request-ID", req.rid).set("Cache-Control", "no-store");
  next();
});
api.get("/health", async (req, res) => {
  await catalog();
  res.json({ ok: true });
});
api.post(
  "/billing/webhooks/razorpay",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    check(
      signed(
        req.body,
        E.RAZORPAY_WEBHOOK_SECRET,
        req.get("x-razorpay-signature"),
      ),
      "Invalid signature",
      403,
    );
    let { event, payload } = JSON.parse(req.body),
      entity = payload.payment?.entity,
      refund = payload.refund?.entity;
    if (
      ["payment.captured", "payment.refunded", "refund.processed"].includes(
        event,
      )
    ) {
      let u = (await users()).find((u) =>
        u.orders.some(
          (o) =>
            o.id === entity?.order_id ||
            (o.payment && o.payment === refund?.payment_id),
        ),
      );
      check(u, "Unknown order", 404);
      let order = u.orders.find(
        (o) =>
          o.id === entity?.order_id ||
          (o.payment && o.payment === refund?.payment_id),
      );
      if (event === "payment.captured" && !order.payment && !order.refunded) {
        check(order.amount === entity.amount && entity.currency === "INR");
        order.payment = entity.id;
        order.invoice = entity.invoice_id;
        u.paid = {
          plan: order.plan,
          id: order.id,
          until: Math.max(Date.now(), u.paid?.until || 0) + 2592000000,
        };
        u.notes.unshift("Payment received");
        await save(u);
      } else if (event !== "payment.captured" && !order.refunded) {
        order.refunded = true;
        if (u.paid?.id === order.id) delete u.paid;
        await save(u);
      }
    }
    res.json({ ok: true });
  },
);
api.use((req, res, next) => {
  if (req.method !== "GET")
    check(
      req.is("application/json") &&
        (!req.headers.origin ||
          req.headers.origin === (E.APP_URL || "http://" + req.headers.host)),
      "Invalid origin",
      403,
    );
  next();
});
if (E.NODE_ENV === "production") app.set("trust proxy", 1);
api.use("/auth", rateLimit({ windowMs: 60000, limit: 35 }));
api.use("/imports", rateLimit({ windowMs: 60000, limit: 12 }));
api.use(express.json({ limit: "29mb" }));
api.get("/plans", async (req, res) => res.json((await catalog()).plans));
api.post("/auth/:action", async (req, res) => {
  let { action } = req.params,
    { email, password, token } = req.body;
  email = str(email).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Invalid email");
  let key = "u:" + hash(email),
    u = await get(key);
  if (["signup", "reset", "login"].includes(action))
    check(
      typeof password === "string" &&
        password.length >= 10 &&
        Buffer.byteLength(password) <= 72,
      "Use 10–72 bytes for your password",
    );
  if (action === "signup") {
    check(!u, "Email already registered");
    let zone = str(req.body.zone) || "UTC";
    today({ zone });
    u = {
      _id: key,
      email,
      uid: id(),
      zone,
      name: str(req.body.name) || email.split("@")[0],
      password: await bcrypt.hash(password, 12),
      plan: (await catalog()).plans[0],
      brands: [],
      ledger: [],
      assets: {},
      jobs: [],
      orders: [],
      notes: [],
      posts: [],
      imports: [],
      audit: [],
      verified: !E.SMTP_URL,
    };
    check(
      u.verified === false || !admin(u),
      "Admin registration requires mail verification",
    );
  } else if (action === "login")
    check(
      u && (await bcrypt.compare(password, u.password)),
      "Invalid login",
      401,
    );
  else if (["reset", "verify"].includes(action)) {
    check(
      u?.code === hash(str(token)) &&
        u.expires > Date.now() &&
        u.intent === action,
      "Link expired or invalid",
    );
    if (action === "reset") u.password = await bcrypt.hash(password, 12);
    u.verified = true;
    delete u.code;
  } else check(action === "forgot", "Unknown action");
  if (action === "forgot" || !u.verified) {
    if (u && E.SMTP_URL) {
      let secret = id();
      u.code = hash(secret);
      u.intent = action === "forgot" ? "reset" : "verify";
      u.expires = Date.now() + 1800000;
      await nodemailer.createTransport(E.SMTP_URL).sendMail({
        from: E.MAIL_FROM,
        to: email,
        subject: "Gospel Studio account",
        text:
          E.APP_URL +
          "/#" +
          new URLSearchParams({ action: u.intent, email, token: secret }),
      });
      await save(u);
    }
    return res.json({
      message: E.SMTP_URL
        ? "Check your email for a link."
        : "Mail is disabled locally.",
    });
  }
  check(!u.disabled, "Account suspended", 403);
  let sid = id();
  u.sid = hash(sid);
  u.exp = Date.now() + 604800000;
  await save(u);
  res
    .cookie("studio", key + "." + sid, {
      httpOnly: true,
      secure: E.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 604800000,
    })
    .json({ ok: true });
});
api.use(async (req, res, next) => {
  let [key, sid] = (
    req.headers.cookie?.match(/(?:^|; )studio=([^;]+)/)?.[1] || ""
  ).split(".");
  key = key.replace("u%3A", "u:");
  let u = key.startsWith("u:") && (await get(key));
  check(
    u && sid && u.sid === hash(sid) && u.exp > Date.now() && !u.disabled,
    "Sign in required",
    401,
  );
  req.u = u;
  next();
});
api.get("/me", (req, res) => {
  let u = req.u;
  let { email, name, zone, brands, jobs, notes, posts, imports, orders } = u;
  res.json({
    email,
    name,
    zone,
    brands,
    jobs,
    notes,
    posts,
    imports,
    orders,
    admin: admin(u),
    reminder: u.reminder,
    quietStart: u.quietStart,
    quietEnd: u.quietEnd,
    plan: access(u),
    count: count(u),
    used: used(u),
    today: today(u),
    ai:
      !!E.GEMINI_KEY && !!E.GEMINI_MODEL && Number(E.GEMINI_MONTHLY_LIMIT) > 0,
    billing: !!E.RAZORPAY_KEY_ID,
    push: !!u.tokens?.length,
  });
});
api.get("/assets/:key", async (req, res) => {
  check(Object.hasOwn(req.u.assets, req.params.key), "Unknown image", 404);
  res.type("png").send(await file(req.u, req.params.key));
});
api.get("/account/export", (req, res) => {
  let { password, code, sid, tokens, ...data } = req.u;
  res.attachment("gospel-studio.json").json(data);
});
api.get("/posts/export", async (req, res) => {
  let u = req.u;
  check(access(u).batch, "Batch export disabled", 403);
  let { zipSync } = await import("fflate"),
    entries = {},
    size = 0;
  for (let p of u.posts.filter(
    (p) => p.date.startsWith(str(req.query.month)) && p.status !== "Archived",
  )) {
    size += u.assets[p.asset];
    check(size < 80000000, "Batch too large");
    entries[p.date + "-" + p.id + ".png"] = await file(u, p.asset);
  }
  res.type("zip").send(Buffer.from(zipSync(entries, { level: 0 })));
});
api.get("/admin/users", async (req, res) => {
  check(admin(req.u), "Forbidden", 403);
  res.json(
    (await users()).map((u) => ({
      email: u.email,
      plan: access(u),
      disabled: u.disabled,
      audit: u.audit,
      posts: u.posts.length,
      jobs: u.jobs.length,
      imports: u.imports.length,
    })),
  );
});
api.post("/{*path}", async (req, res) => {
  let u = req.u,
    x = req.body,
    a = req.path.slice(1),
    plan = access(u),
    out = { ok: true };
  if (a === "delete-account") {
    check(
      !admin(u) && !u.orders.length,
      "Contact support for administrator or billing retention review",
    );
    check(
      typeof x.password === "string" &&
        (await bcrypt.compare(x.password, u.password)),
      "Invalid credentials",
      403,
    );
    await erase(u);
    res.clearCookie("studio");
    return res.json(out);
  }
  if (a === "logout") {
    delete u.sid;
    res.clearCookie("studio");
  } else if (a === "profile") {
    u.name = str(x.name);
    u.zone = str(x.zone);
    today(u);
    for (let k of ["reminder", "quietStart", "quietEnd"]) u[k] = str(x[k], 5);
  } else if (a === "notifications/subscribe") {
    u.tokens = x.token
      ? [...new Set([...(u.tokens || []), str(x.token, 4096)])].slice(-5)
      : [];
  } else if (a === "brand-kits") {
    let b = u.brands.find((b) => b.id === x.id);
    if (!b) {
      check(u.brands.length < plan.brands, "Brand limit reached");
      b = { id: id() };
      u.brands.push(b);
    }
    check(
      str(x.name) && /^#[\da-f]{6}$/i.test(x.color),
      "Name and color required",
    );
    for (let k of ["name", "language", "translation", "color"])
      b[k] = str(x[k], 80);
    b.font = x.font === "sans-serif" ? x.font : "serif";
    for (let k of ["logo", "speaker"])
      if (x[k] !== b[k]) {
        if (x[k]) {
          check(
            x.rights && x[k].length < 4000000,
            "Confirm rights and use an image under 3 MB",
          );
          b[k] = await put(u, await png(Buffer.from(x[k], "base64")));
        } else delete b[k];
      }
  } else if (a === "jobs") {
    check(plan.generate, "Generation disabled", 403);
    let brand = u.brands.find((b) => b.id === x.brandId);
    check(brand, "Save a brand first");
    check(
      Array.isArray(x.rows) && x.rows.length && x.rows.length <= 366,
      "Select 1–366 days",
    );
    if (u.jobs.some((j) => j.key === str(x.key))) return res.json(out);
    check(
      str(x.key) && (!x.ai || (plan.ai && E.GEMINI_KEY)),
      "Check your plan",
    );
    let items = x.rows.map((r) => {
      check(valid(r.date), "Invalid schedule date");
      return {
        id: id(),
        state: "Queued",
        tries: 0,
        input: { ...design(r), brand, date: r.date, zone: u.zone },
      };
    });
    check(
      new Set(items.map((t) => t.input.date)).size === items.length,
      "Duplicate dates",
    );
    reserve(
      u,
      items.map((t) => t.id),
    );
    u.jobs.unshift({
      id: id(),
      key: str(x.key),
      items,
      ai: !!x.ai,
      created: Date.now(),
    });
  } else if (["jobs/cancel", "jobs/retry"].includes(a)) {
    let j = u.jobs.find((j) => j.id === x.id);
    check(j, "Unknown job", 404);
    for (let t of j.items)
      if (!x.item || x.item === t.id) {
        if (a.endsWith("cancel") && t.state === "Queued") {
          t.state = "Cancelled";
          u.ledger = u.ledger.filter((l) => l.key !== t.id);
        }
        if (a.endsWith("retry") && t.state === "Failed") {
          check(plan.generate);
          Object.assign(t, { state: "Queued", tries: 0, until: 0 });
        }
      }
  } else if (a === "posts") {
    let p = u.posts.find((p) => p.id === x.id);
    check(p, "Unknown post", 404);
    let old = { ...p };
    delete old.history;
    if (x.status === "Ready")
      check(x.rights, "Verify quotation and usage rights");
    check(
      ["Ready", "Review", "Draft", "Posted", "Archived"].includes(x.status),
    );
    if (x.status === "Posted")
      check(
        p.status === "Ready" && str(x.platform),
        "Approve first and specify platform",
      );
    if (x.status === "Posted")
      check(
        [
          "verseText",
          "reference",
          "translation",
          "style",
          "format",
          "asset",
          "caption",
          "hashtags",
        ].every((k) => p[k] === x[k]),
        "Approve changes first",
      );
    if (
      p.source === "Studio" &&
      ["verseText", "reference", "translation", "style", "format"].some(
        (k) => x[k] !== p[k],
      )
    ) {
      check(plan.generate);
      Object.assign(p, design(x));
      p.asset = await put(u, await render(u, p));
      check(x.status !== "Posted");
    }
    Object.assign(p, fields(x), { status: x.status });
    p.history.unshift(old);
    p.history.length = Math.min(15, p.history.length);
    if (p.status === "Archived") {
      p.primary = false;
      let other = u.posts.find(
        (o) => o.date === p.date && o.status !== "Archived",
      );
      if (other && !u.posts.some((o) => o.date === p.date && o.primary))
        other.primary = true;
    } else if (x.primary)
      for (let o of u.posts) if (o.date === p.date) o.primary = o.id === p.id;
  } else if (a.startsWith("imports/")) {
    check(plan.imports, "Imports disabled", 403);
    let buf = Buffer.from(x.zip, "base64"),
      key = hash(buf);
    if (a === "imports/commit" && u.imports.some((r) => r.key === key))
      return res.json(out);
    let rows = await archive(buf, plan.zip);
    if (a === "imports/preview")
      return res.json(rows.map(({ data, row, ...r }) => r));
    check(["skip", "replace", "variant"].includes(x.mode));
    let keys = [];
    for (let [i, r] of rows.entries()) {
      let date = x.dates[i];
      if (!date || r.missing) continue;
      check(valid(date));
      if (
        x.mode === "skip" &&
        u.posts.some((p) => p.date === date && p.primary)
      )
        continue;
      let asset = await put(u, r.data),
        pid = id();
      keys.push(pid);
      post(
        u,
        { ...fields(r.row), date, asset, id: pid, source: "ZIP", zone: u.zone },
        x.mode,
      );
    }
    check(keys.length, "No new images selected");
    reserve(u, keys);
    u.imports.unshift({ key, count: keys.length, created: Date.now() });
  } else if (a === "admin/users" || a === "admin/plans") {
    check(admin(u) && str(x.reason), "Admin and reason required", 403);
    let c = await catalog(),
      event = { actor: u.email, reason: str(x.reason), time: Date.now() };
    if (a === "admin/plans") {
      let p = c.plans.find((p) => p.name === x.name);
      check(p);
      c.history.push({ ...event, previous: { ...p } });
      for (let k of ["limit", "brands", "zip", "storage", "price"]) {
        check(Number.isInteger(x[k]) && x[k] >= 0);
        p[k] = x[k];
      }
      for (let k of ["batch", "imports", "generate", "ai"]) p[k] = !!x[k];
      p.version = (p.version || 1) + 1;
      await save(c);
      return res.json(out);
    }
    u = await get("u:" + hash(str(x.email)));
    check(u);
    let p = c.plans.find((p) => p.name === x.plan);
    check(p);
    u.plan = p;
    u.disabled = !!x.disabled;
    let values = {};
    for (let k of ["generate", "batch", "imports", "ai"])
      if (typeof x[k] === "boolean") values[k] = x[k];
    if (x.bonus) {
      check(Number.isInteger(x.bonus) && x.bonus > 0);
      values.limit = p.limit + x.bonus;
    }
    u.override = {
      values,
      until: Date.now() + 86400000 * Math.min(365, Number(x.days) || 30),
    };
    u.audit.unshift({
      ...event,
      plan: p.name,
      disabled: u.disabled,
      override: u.override,
    });
  } else if (a === "billing/checkout") {
    let p = (await catalog()).plans.find((p) => p.name === x.name);
    check(
      p?.price && E.RAZORPAY_KEY_ID && E.RAZORPAY_SECRET,
      "Payments unavailable",
    );
    let amount = p.price * 100,
      r = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(E.RAZORPAY_KEY_ID + ":" + E.RAZORPAY_SECRET).toString(
              "base64",
            ),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount, currency: "INR", receipt: id() }),
      });
    check(r.ok, "Order failed");
    let order = await r.json();
    u.orders.push({ id: order.id, plan: p, amount });
    out = {
      order_id: order.id,
      amount,
      key: E.RAZORPAY_KEY_ID,
      currency: "INR",
    };
  } else if (a === "billing/verify") {
    check(
      u.orders.some((o) => o.id === x.razorpay_order_id) &&
        signed(
          x.razorpay_order_id + "|" + x.razorpay_payment_id,
          E.RAZORPAY_SECRET,
          x.razorpay_signature,
        ),
      "Invalid signature",
    );
    return res.json({ message: "Awaiting payment confirmation" });
  } else check(false, "Unknown action", 404);
  await save(u);
  res.json(out);
});
app.use(express.static("dist"));
app.use((err, req, res, next) => {
  console.error(req.rid, err.name, err.status || 500);
  res.status(err.status || 500).json({
    message: err.status
      ? err.message
      : "Service unavailable. Check server settings.",
    requestId: req.rid,
  });
});
app.listen(E.PORT || 3000, () =>
  console.log("Studio listening", E.PORT || 3000),
);
if (E.WORKER !== "external") {
  let child = fork("./worker.mjs");
  process.on("exit", () => child.kill());
  process.on("SIGTERM", () => process.exit());
  process.on("SIGINT", () => process.exit());
  child.on("exit", () => process.exit(1));
}
