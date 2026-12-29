import "dotenv/config";
import { DatabaseSync } from "node:sqlite";
import { MongoClient } from "mongodb";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import fs from "node:fs";
import { createHash, randomUUID } from "node:crypto";
export const E = process.env,
  id = randomUUID,
  hash = (b) => createHash("sha256").update(b).digest("hex");
export function check(ok, message = "Invalid input", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
const dir = E.DATA_DIR || ".data";
if (
  E.NODE_ENV === "production" &&
  (!E.MONGODB_URI ||
    !E.R2_BUCKET ||
    !E.R2_ACCESS_KEY_ID ||
    !E.R2_SECRET_ACCESS_KEY ||
    !E.R2_ENDPOINT ||
    !E.MAIL_FROM ||
    !E.APP_URL ||
    !E.SMTP_URL)
)
  throw Error("Missing production settings");
fs.mkdirSync(dir, { recursive: true });
const db = E.MONGODB_URI
  ? new MongoClient(E.MONGODB_URI).db().collection("studio")
  : null;
const sql = db ? null : new DatabaseSync(dir + "/studio.db");
sql?.exec(
  "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records(k TEXT PRIMARY KEY,r INTEGER,v TEXT)",
);
if (db) await db.createIndex({ queued: 1 });
if (db) await db.createIndex({ email: 1 }, { unique: true, sparse: true });
export async function get(k) {
  return db
    ? db.findOne({ _id: k })
    : JSON.parse(
        sql.prepare("SELECT v FROM records WHERE k=?").get(k)?.v || "null",
      );
}
export async function users(work = false) {
  return db
    ? db.find(work ? { queued: true } : { email: { $exists: true } }).toArray()
    : sql
        .prepare("SELECT v FROM records WHERE k LIKE 'u:%'")
        .all()
        .map((a) => JSON.parse(a.v));
}
export async function save(u) {
  if (u.email) {
    u.queued = u.jobs.some((j) =>
      j.items.some((t) => ["Queued", "Running"].includes(t.state)),
    );
    check(
      Buffer.byteLength(JSON.stringify(u)) < 12000000,
      "Workspace metadata limit reached",
      413,
    );
  }
  let r = u.rev || 0;
  u.rev = r + 1;
  try {
    if (db) {
      if (!r) return await db.insertOne(u);
      check(
        (await db.replaceOne({ _id: u._id, rev: r }, u)).matchedCount,
        "Data changed, retry",
        409,
      );
    } else
      check(
        (r
          ? sql
              .prepare("UPDATE records SET r=?,v=? WHERE k=? AND r=?")
              .run(u.rev, JSON.stringify(u), u._id, r)
          : sql
              .prepare("INSERT OR IGNORE INTO records VALUES(?,?,?)")
              .run(u._id, 1, JSON.stringify(u))
        ).changes,
        "Data changed, retry",
        409,
      );
  } catch (e) {
    if (e.code === 11000) check(false, "Already registered", 409);
    throw e;
  }
}
const s3 =
  E.R2_BUCKET &&
  new S3Client({
    endpoint: E.R2_ENDPOINT,
    region: "auto",
    credentials: {
      accessKeyId: E.R2_ACCESS_KEY_ID,
      secretAccessKey: E.R2_SECRET_ACCESS_KEY,
    },
  });
export async function file(u, key, b) {
  check(/^[a-f0-9]{64}$/.test(key), "Missing asset", 404);
  let path = dir + "/" + u.uid + "-" + key;
  let args = { Bucket: E.R2_BUCKET, Key: u.uid + "/" + key };
  if (b)
    return s3
      ? s3.send(
          new PutObjectCommand({ ...args, Body: b, ContentType: "image/png" }),
        )
      : fs.promises.writeFile(path, b);
  return s3
    ? Buffer.from(
        await (
          await s3.send(new GetObjectCommand(args))
        ).Body.transformToByteArray(),
      )
    : fs.promises.readFile(path);
}
export async function put(u, b) {
  let k = hash(b);
  if (!u.assets[k]) {
    check(
      used(u) + b.length <= access(u).storage * 1048576,
      "Storage quota reached",
    );
    await file(u, k, b);
    u.assets[k] = b.length;
  }
  return k;
}
export const used = (u) => Object.values(u.assets).reduce((a, b) => a + b, 0);
export function today(u) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: u.zone }).format(
    new Date(),
  );
}
export function valid(d) {
  return (
    typeof d === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(d) &&
    !isNaN(Date.parse(d)) &&
    new Date(d).toISOString().startsWith(d)
  );
}
export const plans = [
  {
    name: "Free",
    limit: 40,
    brands: 1,
    storage: 50,
    zip: 5,
    batch: false,
    generate: true,
    imports: true,
    ai: false,
    price: 0,
  },
  {
    name: "Creator",
    limit: 400,
    brands: 5,
    storage: 500,
    zip: 15,
    batch: true,
    generate: true,
    imports: true,
    ai: true,
    price: 199,
  },
  {
    name: "Ministry",
    limit: 800,
    brands: 10,
    storage: 1000,
    zip: 20,
    batch: true,
    generate: true,
    imports: true,
    ai: true,
    price: 499,
  },
];
export function access(u) {
  let p = { ...(u.paid?.until > Date.now() ? u.paid.plan : u.plan) };
  if (u.override?.until > Date.now()) Object.assign(p, u.override.values);
  return p;
}
export function count(u) {
  return u.ledger.filter((a) => a.month === today(u).slice(0, 7)).length;
}
export function reserve(u, keys) {
  check(count(u) + keys.length <= access(u).limit, "Monthly quota exceeded");
  for (let key of keys) u.ledger.push({ key, month: today(u).slice(0, 7) });
}
export function post(u, p, mode) {
  let prev = u.posts.filter((x) => x.date === p.date && x.primary);
  if (prev.length && mode === "skip") return;
  if (mode === "replace")
    for (let x of prev) {
      x.primary = false;
      x.status = "Archived";
    }
  u.posts.unshift({
    ...p,
    primary: mode === "replace" || !prev.length,
    status: "Review",
    history: [],
    created: Date.now(),
  });
}

export async function erase(u) {
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  check(
    !u.jobs.some((j) => j.items.some((t) => t.state === "Running")),
    "Wait for the running jobs to finish",
  );
  u.disabled = true;
  delete u.sid;
  await save(u);
  for (let key of Object.keys(u.assets)) {
    if (s3)
      await s3.send(
        new DeleteObjectCommand({
          Bucket: E.R2_BUCKET,
          Key: u.uid + "/" + key,
        }),
      );
    else await fs.promises.rm(dir + "/" + u.uid + "-" + key, { force: true });
  }
  if (db) await db.deleteOne({ _id: u._id, rev: u.rev });
  else sql.prepare("DELETE FROM records WHERE k=? AND r=?").run(u._id, u.rev);
}
