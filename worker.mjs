import {
  users,
  get,
  save,
  id,
  put,
  post,
  E,
  access,
  today,
  count,
  used,
} from "./store.mjs";
import { render } from "./media.mjs";
import { setTimeout as sleep } from "node:timers/promises";
function clock(u) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: u.zone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}
async function notify(u, message) {
  let time = clock(u),
    a = u.quietStart,
    b = u.quietEnd;
  if (a && b && (a < b ? time >= a && time < b : time >= a || time < b)) return;
  if (!E.FIREBASE_SERVICE_ACCOUNT || !u.tokens?.length) return;
  try {
    const a = await import("firebase-admin/app"),
      m = await import("firebase-admin/messaging");
    if (!a.getApps().length)
      a.initializeApp({
        credential: a.cert(JSON.parse(E.FIREBASE_SERVICE_ACCOUNT)),
      });
    let result = await m.getMessaging().sendEachForMulticast({
      tokens: u.tokens,
      notification: { title: "Gospel Studio", body: message },
    });
    let previous = u.tokens;
    u.tokens = u.tokens.filter(
      (_, i) => !result.responses[i].error?.code.includes("not-registered"),
    );
    if (previous.length !== u.tokens.length) await save(u);
  } catch {
    console.warn("Push failed");
  }
}
async function step(u) {
  if (u.disabled) return;
  for (let j of u.jobs) {
    let t = j.items.find(
      (x) => ["Queued", "Running"].includes(x.state) && !(x.until > Date.now()),
    );
    if (!t) continue;
    t.state = "Running";
    t.until = Date.now() + 45000;
    t.lease = id();
    t.tries++;
    let month = today(u).slice(0, 7);
    if (u.aiUsage?.month !== month) u.aiUsage = { month, calls: 0 };
    const aiAllowed =
      j.ai &&
      access(u).ai &&
      E.GEMINI_KEY &&
      E.GEMINI_MODEL &&
      u.aiUsage.calls < Number(E.GEMINI_MONTHLY_LIMIT || 0);
    if (aiAllowed) u.aiUsage.calls++;
    await save(u);
    let p = { ...t.input, id: t.id, source: "Studio" },
      err;
    try {
      {
        if (!access(u).generate)
          throw Object.assign(Error("Generation disabled"), { status: 403 });
      }
      let b = await render(u, p);
      p.asset = await put(u, b);
      p.bytes = b.length;
      if (j.ai && !aiAllowed)
        p.warning = "AI unavailable or quota reached. Using local caption.";
      if (aiAllowed) {
        try {
          let r = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/" +
              E.GEMINI_MODEL +
              ":generateContent",
            {
              method: "POST",
              headers: {
                "x-goog-api-key": E.GEMINI_KEY,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      {
                        text:
                          "Write a short " +
                          p.tone +
                          " social reflection without quoting scripture in " +
                          p.brand.language +
                          " about " +
                          p.verseText,
                      },
                    ],
                  },
                ],
                generationConfig: {
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: "OBJECT",
                    properties: { reflection: { type: "STRING" } },
                    required: ["reflection"],
                  },
                },
              }),
              signal: AbortSignal.timeout(15000),
            },
          );
          let s = JSON.parse(
            (await r.json()).candidates[0].content.parts[0].text,
          ).reflection;
          if (typeof s !== "string" || s.length > 600) throw Error();
          p.caption += "\n" + s;
        } catch {
          p.warning = "AI unavailable. Using local caption.";
        }
      }
    } catch (e) {
      err = e.status ? e.message : "Rendering or storage failed";
    }
    let fresh = await get(u._id),
      job = fresh.jobs.find((a) => a.id === j.id),
      item = job.items.find((a) => a.id === t.id);
    if (item.lease !== t.lease) return true;
    if (err) {
      item.error = err;
      item.state = t.tries < 3 ? "Queued" : "Failed";
      item.until = Date.now() + 1000 * 2 ** t.tries;
    } else if (
      !fresh.assets[p.asset] &&
      used(fresh) + p.bytes > access(fresh).storage * 1048576
    ) {
      item.state = "Failed";
      item.error = "Storage full";
    } else {
      fresh.assets[p.asset] = p.bytes;
      post(fresh, p, "variant");
      item.state = "Done";
      delete item.error;
    }
    let done = job.items.every((x) => !["Queued", "Running"].includes(x.state));
    if (done) {
      let msg =
        "Generation finished · " +
        job.items.filter((x) => x.state === "Done").length +
        " of " +
        job.items.length +
        " rendered";
      fresh.notes.unshift(msg);
      if (count(fresh) >= access(fresh).limit * 0.9)
        fresh.notes.unshift("Monthly usage at or above 90%");
    }
    await save(fresh);
    if (done) await notify(fresh, fresh.notes[0]);
    return true;
  }
}
let nextReminder = 0;
while (true) {
  let busy = false;
  try {
    if (Date.now() > nextReminder) {
      nextReminder = Date.now() + 60000;
      for (let u of await users())
        if (
          !u.disabled &&
          u.reminder &&
          clock(u) >= u.reminder &&
          u.lastReminder !== today(u)
        ) {
          u.lastReminder = today(u);
          u.notes.unshift("Review your verse for " + u.lastReminder);
          await save(u);
          await notify(u, u.notes[0]);
        }
    }
    for (let u of await users(true)) if (await step(u)) busy = true;
  } catch (e) {
    console.error("worker", e.status || e.name);
  }
  await sleep(busy ? 40 : 1500);
}
