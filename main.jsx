import React, { useState as S, useEffect as effect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces";
import {
  Sunrise,
  LayoutDashboard,
  CalendarDays,
  Palette,
  Layers,
  Activity,
  Settings,
  ShieldCheck,
  Bell,
  Plus,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Upload,
  Download,
  Share2,
  Copy,
  Check,
  X,
  LogOut,
  Sparkles,
  Menu,
  Image as Picture,
  BookOpen,
  CalendarCheck,
} from "lucide-react";
import Papa from "papaparse";
import { draw, styles, heights } from "./art.mjs";
import "./style.css";
const base = "/api/v1/",
  asset = (k) => base + "assets/" + k;
const sample = {
  verseText: "Be still, and know that I am God.",
  reference: "Psalm 46:10a",
  translation: "KJV",
  style: "Dawn",
  format: "Square",
  tone: "Warm",
};
const blank = {
  name: "",
  color: "#28271f",
  language: "English",
  translation: "KJV",
  font: "serif",
};
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const iso = (d) => d.toISOString().slice(0, 10),
  plus = (s, n) => iso(new Date(+new Date(s) + n * 86400000)),
  fmt = (s, options = { month: "long", year: "numeric" }) =>
    new Date(s).toLocaleString("en-US", { timeZone: "UTC", ...options });
const read = (file) =>
  new Promise((resolve) => {
    let r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.readAsDataURL(file);
  });
let toast;
async function api(path, data) {
  let r = await fetch(
    base + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  let o = await r.json();
  if (!r.ok) throw Error(o.message || "Request failed");
  return o;
}
function Form({ pair, fields }) {
  let [x, set] = pair;
  return fields.map((f) => {
    let [k, label, opts] =
      typeof f === "string"
        ? [f, f.replace(/[A-Z]/g, (m) => " " + m.toLowerCase())]
        : f;
    let props = {
      value: x[k] ?? "",
      onChange: (e) =>
        set({
          ...x,
          [k]: opts === "number" ? +e.target.value : e.target.value,
        }),
    };
    return (
      <label key={k}>
        {label}
        {Array.isArray(opts) ? (
          <select {...props}>
            {opts.map((o) => (
              <option key={o.id || o} value={o.id || o}>
                {o.name || o}
              </option>
            ))}
          </select>
        ) : opts === "area" ? (
          <textarea {...props} />
        ) : opts === "check" ? (
          <input
            type="checkbox"
            checked={!!x[k]}
            onChange={(e) => set({ ...x, [k]: e.target.checked })}
          />
        ) : (
          <input type={opts || "text"} {...props} />
        )}
      </label>
    );
  });
}
function Art({ p = sample, b = blank }) {
  let ref = useRef(),
    [error, set] = S("");
  effect(() => {
    let active = true;
    async function paint() {
      let images = {};
      for (let k of ["logo", "speaker"])
        if (b[k]) {
          let img = new Image();
          img.src =
            b[k].length === 64 ? asset(b[k]) : "data:image/png;base64," + b[k];
          await img.decode();
          images[k] = img;
        }
      if (active) {
        draw(ref.current, p, b, images);
        set("");
      }
    }
    paint().catch((e) => set(e.message));
    return () => {
      active = false;
    };
  }, [JSON.stringify([p, b])]);
  return (
    <>
      {error && <p>{error}</p>}
      <canvas ref={ref} />
    </>
  );
}
const logo = (
  <strong className="logo">
    <Sunrise size={32} />
    Gospel Studio
  </strong>
);
function Auth({ plans, refresh }) {
  let link = Object.fromEntries(new URLSearchParams(location.hash.slice(1))),
    [mode, M] = S(link.action || "home"),
    pair = S({ ...link, zone }),
    [x] = pair;
  let titles = {
    login: "Sign in",
    signup: "Create workspace",
    forgot: "Send reset link",
    reset: "Reset password",
    verify: "Verify email",
  };
  return (
    <div className="landing">
      <header>
        {logo}
        <button onClick={() => M("login")}>Sign in</button>
      </header>
      <main>
        <section>
          <small>DAILY VERSE PLANNER</small>
          {mode === "home" ? (
            <>
              <h1>
                Scripture for
                <br />
                every <i>day.</i>
              </h1>
              <p>
                Turn a verse into a beautifully branded post. Plan a month,
                review every design and share it with your community.
              </p>
              <button className="solid" onClick={() => M("signup")}>
                Start creating free <ArrowRight />
              </button>
            </>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                let r = await api("auth/" + mode, x);
                if (r.message) return toast(r.message);
                location.hash = "";
                refresh();
              }}
            >
              <h2>{titles[mode]}</h2>
              <Form
                pair={pair}
                fields={[
                  ...(mode === "signup"
                    ? [
                        ["name", "Your name"],
                        ["zone", "Time zone"],
                      ]
                    : []),
                  ["email", "Email", "email"],
                  ...(["forgot", "verify"].includes(mode)
                    ? []
                    : [
                        [
                          "password",
                          "Password · 10 characters minimum",
                          "password",
                        ],
                      ]),
                ]}
              />
              <button className="solid">
                {titles[mode]} <ArrowRight />
              </button>{" "}
              <button type="button" onClick={() => M("home")}>
                Back
              </button>
              {mode === "login" && (
                <button type="button" onClick={() => M("forgot")}>
                  Forgot password
                </button>
              )}
            </form>
          )}
        </section>
        <div className="stack">
          <Art p={{ ...sample, style: "Dusk" }} />
          <Art p={{ ...sample, style: "Evergreen" }} />
          <Art b={{ name: "Grace Fellowship" }} />
        </div>
      </main>
      <aside>
        {plans.map((p) => (
          <div key={p.name}>
            <b>{p.name}</b> · ₹{p.price} / 30 days
            <p>
              {p.limit} posts per month · {p.brands} brand kits
            </p>
          </div>
        ))}
      </aside>
      <details>
        <summary>FAQ · Terms · Privacy · Contact</summary>
        <p>
          Generate from your own schedule or import dated images. Publishing is
          manual. Verify your translation license and media rights before
          sharing. Your email, content and account activity are stored to
          provide the service. Optional AI sends verse text to Google. Contact{" "}
          {import.meta.env.VITE_CONTACT || "your workspace operator"} for access
          or deletion.
        </p>
      </details>
    </div>
  );
}
const nav = {
  Overview: LayoutDashboard,
  Planner: CalendarDays,
  Templates: Layers,
  "Brand kits": Palette,
  Jobs: Activity,
  Account: Settings,
  Admin: ShieldCheck,
};
function Studio({ u, refresh, plans }) {
  let [page, P] = S(u.brands.length ? "Overview" : "Brand kits"),
    [modal, M] = S(""),
    [month, Mo] = S(u.today.slice(0, 7)),
    [list, L] = S(false),
    [open, O] = S(false),
    [x, X] = S({}),
    [b, B] = S(u.brands[0] || blank),
    [filters, F] = S({}),
    [rows, R] = S([]),
    [zip, Z] = S(""),
    [schedule, Q] = S([]),
    [admins, A] = S([]),
    [busy, W] = S(false);
  let pair = [x, X],
    plan = u.plan,
    first = month + "-01",
    last = iso(new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0))),
    posts = u.posts.filter((p) => p.date.startsWith(month)),
    pending = posts.filter((p) => p.status === "Review"),
    current = u.posts.find((p) => p.date === u.today && p.primary);
  let brand = u.brands.find((o) => o.id === x.brandId) || u.brands[0];
  async function act(path, data = x) {
    if (busy) return;
    W(true);
    try {
      let r = await api(path, data);
      await refresh();
      M("");
      toast(r.message || "Saved");
      if (page === "Admin") A(await api("admin/users"));
      return true;
    } finally {
      W(false);
    }
  }
  function go(p) {
    if (p === "Overview") {
      Mo(u.today.slice(0, 7));
      F({});
      L(false);
    }
    P(p);
    M("");
    O(false);
    scrollTo(0, 0);
    if (p === "Admin") api("admin/users").then(A);
  }
  function generate(date = u.today, style = "Dawn", prior) {
    if (!brand) return go("Brand kits");
    Q([]);
    X({
      ...sample,
      translation: u.brands[0].translation,
      ...prior,
      style,
      date,
      end: date,
      brandId: prior?.brand?.id || u.brands[0].id,
      key: crypto.randomUUID(),
    });
    M("Create posts");
  }
  let batch = schedule.length
    ? schedule
    : x.date && x.end
      ? Array.from(
          {
            length: Math.max(
              0,
              Math.min(
                367,
                (Date.parse(x.end) - Date.parse(x.date)) / 86400000 + 1,
              ),
            ),
          },
          (_, i) => ({ date: plus(x.date, i) }),
        )
      : [];
  batch = batch.map((r) => ({
    verseText: x.verseText,
    reference: x.reference,
    translation: x.translation,
    tone: x.tone,
    format: x.format,
    ...r,
    style:
      x.style === "Random"
        ? styles[(Date.parse(r.date) / 86400000) % 4]
        : x.style,
  }));
  function edit(p) {
    X({ ...p, rights: false });
    M("Post details");
  }
  function copy(s) {
    navigator.clipboard.writeText(s).then(() => toast("Copied"));
  }
  function day(date) {
    let a = u.posts.filter((p) => p.date === date);
    if (a.length) edit(a.find((p) => p.primary) || a[0]);
    else generate(date);
  }
  function card(p) {
    return (
      <button key={p.id} className="tile" onClick={() => edit(p)}>
        <img src={asset(p.asset)} />
        <b>{p.reference || p.date}</b>
        <span>
          {p.date} · {p.status}
        </span>
      </button>
    );
  }
  let visible = posts
    .filter((p) =>
      Object.keys(filters).every(
        (k) =>
          !filters[k] ||
          filters[k] === "All" ||
          filters[k] === (k === "brand" ? p.brand?.name : p[k]),
      ),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  let active = u.jobs.some((j) =>
    j.items.some((t) => ["Queued", "Running"].includes(t.state)),
  );
  effect(() => {
    if (active) {
      let n = setInterval(refresh, 1800);
      return () => clearInterval(n);
    }
  }, [active]);
  let calendar = (
    <section className="box">
      <header>
        <h2>{fmt(first)}</h2>
        <button
          aria-label="Previous month"
          onClick={() => Mo(plus(first, -1).slice(0, 7))}
        >
          <ChevronLeft />
        </button>
        <button
          aria-label="Next month"
          onClick={() => Mo(plus(last, 1).slice(0, 7))}
        >
          <ChevronRight />
        </button>
        <button onClick={() => Mo(u.today.slice(0, 7))}>Today</button>
        <button onClick={() => L(!list)}>{list ? "Month" : "List"}</button>
      </header>
      {page === "Planner" && (
        <div className="row">
          <Form
            pair={[filters, F]}
            fields={["status", "brand", "source", "platform"].map((k) => [
              k,
              k,
              [
                "All",
                ...new Set(
                  posts
                    .map((p) => (k === "brand" ? p.brand?.name : p[k]))
                    .filter(Boolean),
                ),
              ],
            ])}
          />
          {plan.batch && (
            <a
              href={base + "posts/export?month=" + month}
              download={month + ".zip"}
            >
              Download ZIP
            </a>
          )}
        </div>
      )}
      {list ? (
        <div className="tiles">
          {visible.map(card)}
          {!visible.length && "No matching posts"}
        </div>
      ) : (
        <div className="grid">
          {"Sun Mon Tue Wed Thu Fri Sat".split(" ").map((s) => (
            <small key={s}>{s}</small>
          ))}
          {Array.from({ length: new Date(first).getUTCDay() }, (_, i) => (
            <div key={i} />
          ))}
          {Array.from({ length: +last.slice(-2) }, (_, i) => {
            let date = plus(first, i),
              a = visible.filter((p) => p.date === date),
              p = a.find((p) => p.primary) || a[0];
            return (
              <button
                key={date}
                className={u.today === date ? "today" : ""}
                onClick={() => (p ? edit(p) : generate(date))}
              >
                {i + 1}
                {p ? (
                  <>
                    <img loading="lazy" src={asset(p.asset)} />
                    <span>
                      {p.status} {a.length > 1 ? "+" + (a.length - 1) : ""}
                    </span>
                  </>
                ) : (
                  <Plus />
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
  let controls = [
      ["style", "Template", styles],
      ["format", "Format", Object.keys(heights)],
    ],
    verse = [["verseText", "Verse text", "area"], "reference", "translation"];
  return (
    <>
      <nav className={open ? "open" : ""}>
        {logo}
        <small>WORKSPACE</small>
        {Object.entries(nav).map(
          ([name, Icon]) =>
            (name !== "Admin" || u.admin) && (
              <button
                key={name}
                className={page === name ? "selected" : ""}
                onClick={() => go(name)}
              >
                <Icon />
                {name}
                {name === "Jobs" && active && " •"}
              </button>
            ),
        )}
        <footer>
          <b>{plan.name} plan</b>
          <progress value={u.count} max={plan.limit} />
          <span>
            {u.count} of {plan.limit} posts used
          </span>
        </footer>
        <button onClick={() => act("logout", {})}>
          <LogOut />
          Sign out
        </button>
      </nav>
      <div className="workspace">
        <header className="bar">
          <button className="menu" onClick={() => O(!open)}>
            <Menu />
          </button>
          <b>{u.brands[0]?.name || "My workspace"}</b>
          <button aria-label="Notifications" onClick={() => M("Notifications")}>
            <Bell />
            {u.notes.length || ""}
          </button>
          <button
            className="avatar"
            onClick={() => {
              X(u);
              go("Account");
            }}
          >
            {u.name[0]?.toUpperCase()}
          </button>
        </header>
        <article>
          <header>
            <div>
              <small>
                {fmt(u.today, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                }).toUpperCase()}
              </small>
              <h1>
                {page === "Overview"
                  ? "Welcome, " + u.name.split(" ")[0]
                  : page}
              </h1>
            </div>
            {brand && (
              <>
                <button
                  onClick={() => {
                    R([]);
                    X({ mode: "skip" });
                    M("Import ZIP");
                  }}
                >
                  <Upload />
                  Import ZIP
                </button>
                <button className="solid" onClick={() => generate()}>
                  <Plus />
                  Create posts
                </button>
              </>
            )}
          </header>
          {page === "Overview" && (
            <>
              <div className="hero">
                <div className="feature">
                  {current ? (
                    <img src={asset(current.asset)} />
                  ) : (
                    <Art b={brand} />
                  )}
                  <div>
                    <small>
                      {current ? "TODAY’S VERSE" : "FEATURED DESIGN"}
                    </small>
                    <h2>{current?.reference || sample.reference}</h2>
                    <p>{current?.verseText || sample.verseText}</p>
                    <button onClick={() => day(u.today)}>
                      {current ? "Review post" : "Plan today"} <ArrowRight />
                    </button>
                  </div>
                </div>
                <div className="box stats">
                  <h3>This month</h3>
                  {[
                    [Picture, "Posts created", posts.length, "Planner"],
                    [BookOpen, "Awaiting review", pending.length, "Planner"],
                    [
                      CalendarCheck,
                      "Ready to share",
                      posts.filter((p) => p.status === "Ready").length,
                      "Planner",
                    ],
                  ].map(([Icon, label, n, target]) => (
                    <button
                      key={label}
                      onClick={() => {
                        F(
                          label === "Awaiting review"
                            ? { status: "Review" }
                            : label === "Ready to share"
                              ? { status: "Ready" }
                              : {},
                        );
                        go(target);
                      }}
                    >
                      <Icon />
                      {label}
                      <b>{n}</b>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {["Planner", "Overview"].includes(page) && calendar}
          {page === "Templates" && (
            <div className="tiles">
              {styles.map((style) => (
                <button
                  className="tile"
                  key={style}
                  onClick={() => generate(u.today, style)}
                >
                  <Art p={{ ...sample, style }} b={brand} />
                  {style} +
                </button>
              ))}
            </div>
          )}
          {page === "Brand kits" && (
            <section className="box">
              <header>
                {u.brands.map((o) => (
                  <button key={o.id} onClick={() => B(o)}>
                    {o.name}
                  </button>
                ))}
                {plan.brands > u.brands.length && (
                  <button onClick={() => B(blank)}>+ New brand</button>
                )}
              </header>
              <div className="split">
                <div>
                  <Form
                    pair={[b, B]}
                    fields={[
                      ["name", "Ministry or creator name"],
                      "language",
                      "translation",
                      ["font", "Typography", ["serif", "sans-serif"]],
                      ["color", "Verse color", "color"],
                    ]}
                  />
                  {["logo", "speaker"].map((k) => (
                    <label key={k}>
                      {k} image
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) =>
                          B({ ...b, [k]: await read(e.target.files[0]) })
                        }
                      />
                      {b[k] && (
                        <button onClick={() => B({ ...b, [k]: "" })}>
                          Remove
                        </button>
                      )}
                    </label>
                  ))}
                  <Form
                    pair={[b, B]}
                    fields={[
                      [
                        "rights",
                        "I have permission to use these images",
                        "check",
                      ],
                    ]}
                  />
                  <button
                    className="solid"
                    onClick={async () => {
                      if (await act("brand-kits", b)) go("Overview");
                    }}
                  >
                    Save brand
                  </button>
                </div>
                <Art
                  p={{
                    ...sample,
                    style: b.speaker ? "Portrait" : "Dawn",
                    translation: b.translation,
                  }}
                  b={b}
                />
              </div>
            </section>
          )}
          {page === "Jobs" && (
            <>
              {!u.jobs.length && <p>No generation jobs yet.</p>}
              {u.jobs.map((j) => {
                let done = j.items.filter((t) => t.state === "Done").length;
                return (
                  <section className="box" key={j.id}>
                    <header>
                      <h3>
                        {j.items[0].input.date} · {done} / {j.items.length}{" "}
                        rendered
                      </h3>
                      <button onClick={() => act("jobs/cancel", { id: j.id })}>
                        Cancel queued
                      </button>
                      <button
                        onClick={() => {
                          Mo(j.items[0].input.date.slice(0, 7));
                          go("Planner");
                        }}
                      >
                        View calendar
                      </button>
                    </header>
                    <progress max={j.items.length} value={done} />
                    <details>
                      <summary>Daily results</summary>
                      {j.items.map((t) => (
                        <p key={t.id}>
                          {t.input.date} · {t.state} {t.error}
                          {t.state === "Failed" && (
                            <button
                              onClick={() =>
                                act("jobs/retry", { id: j.id, item: t.id })
                              }
                            >
                              Retry
                            </button>
                          )}
                        </p>
                      ))}
                    </details>
                  </section>
                );
              })}
              {u.imports.map((r) => (
                <p key={r.key}>
                  {new Date(r.created).toLocaleString()} · Imported {r.count}{" "}
                  images
                </p>
              ))}
            </>
          )}
          {page === "Account" && <Account {...{ u, act, plans }} />}
          {page === "Admin" && (
            <section className="box">
              {admins.map((a) => (
                <button
                  key={a.email}
                  onClick={() => {
                    X({ ...a, plan: a.plan.name, days: 30 });
                    M("Manage user");
                  }}
                >
                  {a.email} · {a.plan.name} · {a.posts} posts · {a.jobs} jobs
                </button>
              ))}
              <h3>Plan versions</h3>
              {plans.map((p) => (
                <button
                  key={p.name}
                  onClick={() => {
                    X(p);
                    M("Edit plan");
                  }}
                >
                  {p.name} v{p.version || 1}
                </button>
              ))}
            </section>
          )}
        </article>
      </div>
      {modal && (
        <div className="veil">
          <section className="box modal">
            <header>
              <h2>{modal}</h2>
              <button aria-label="Close" onClick={() => M("")}>
                <XIcon />
              </button>
            </header>
            {modal === "Notifications" &&
              (u.notes.length
                ? u.notes.map((n, i) => <p key={i}>{n}</p>)
                : "All caught up")}
            {modal === "Create posts" && (
              <div className="split">
                <div>
                  <Form
                    pair={pair}
                    fields={[
                      ["brandId", "Brand", u.brands],
                      ["style", "Design", ["Random", ...styles]],
                      controls[1],
                      ["tone", "Tone", ["Warm", "Reflective", "Joyful"]],
                    ]}
                  />
                  {!schedule.length && (
                    <>
                      <div className="row">
                        <Form
                          pair={pair}
                          fields={[
                            ["date", "Start date", "date"],
                            ["end", "End date", "date"],
                          ]}
                        />
                      </div>
                      <button
                        onClick={() => X({ ...x, date: first, end: last })}
                      >
                        Full month
                      </button>{" "}
                      <button
                        onClick={() =>
                          X({
                            ...x,
                            date: first.slice(0, 4) + "-01-01",
                            end: first.slice(0, 4) + "-12-31",
                          })
                        }
                      >
                        Full year
                      </button>
                      <Form pair={pair} fields={verse} />
                    </>
                  )}
                  <label>
                    Schedule · CSV or JSON array
                    <input
                      type="file"
                      accept=".csv,.json"
                      onChange={async (e) => {
                        let f = e.target.files[0],
                          s = await f.text(),
                          a = f.name.endsWith(".json")
                            ? JSON.parse(s)
                            : Papa.parse(s, {
                                header: true,
                                skipEmptyLines: true,
                              }).data;
                        if (
                          !Array.isArray(a) ||
                          !a.every(
                            (r) => r?.date && typeof r.verseText === "string",
                          )
                        )
                          throw Error("Invalid schedule");
                        Q(a);
                      }}
                    />
                  </label>
                  <span>date, verseText, reference, translation</span>
                  {schedule.length > 0 && (
                    <button onClick={() => Q([])}>Clear schedule</button>
                  )}
                  {u.ai && plan.ai && (
                    <Form
                      pair={pair}
                      fields={[["ai", "Use Gemini reflections", "check"]]}
                    />
                  )}
                </div>
                <div>
                  {batch[0] && <Art p={batch[0]} b={brand} />}
                  <h3>
                    {batch.length} posts · {plan.limit - u.count} remaining
                  </h3>
                  <p>
                    {schedule.length
                      ? "Using schedule"
                      : "The same verse will repeat on each selected day."}
                  </p>
                  <button
                    disabled={
                      busy ||
                      !batch.length ||
                      batch.length > 366 ||
                      batch.length > plan.limit - u.count
                    }
                    className="solid"
                    onClick={async () => {
                      if (
                        await act("jobs", {
                          brandId: x.brandId,
                          key: x.key,
                          rows: batch,
                          ai: x.ai,
                        })
                      )
                        go("Jobs");
                    }}
                  >
                    <Sparkles />
                    Generate {batch.length}
                  </button>
                </div>
              </div>
            )}
            {modal === "Post details" && (
              <div className="split">
                <div>
                  <img src={asset(x.asset)} />
                  <p>
                    {x.date} · {x.status} · {x.history.length} revisions
                  </p>
                  {x.warning}
                  <div className="row">
                    <a href={asset(x.asset)} download={x.date + ".png"}>
                      <Download /> PNG
                    </a>
                    <button onClick={() => copy(x.caption + " " + x.hashtags)}>
                      <Copy />
                      Copy caption
                    </button>
                    <button onClick={() => copy(x.altText)}>Copy alt</button>
                    {navigator.share && (
                      <button
                        onClick={async () => {
                          let f = new File(
                            [await (await fetch(asset(x.asset))).blob()],
                            x.date + ".png",
                            { type: "image/png" },
                          );
                          await navigator.share({
                            text: x.caption,
                            files: [f],
                          });
                        }}
                      >
                        <Share2 />
                        Share
                      </button>
                    )}
                  </div>
                  <h3>Variants</h3>
                  {u.posts
                    .filter((p) => p.date === x.date)
                    .map((p, i) => (
                      <button key={p.id} onClick={() => edit(p)}>
                        {i + 1} · {p.status}
                      </button>
                    ))}
                  <button
                    onClick={() => generate(x.date, x.style || "Dawn", x)}
                  >
                    + New
                  </button>
                </div>
                <div>
                  <Form
                    pair={pair}
                    fields={[
                      ...(x.source === "Studio" ? controls : []),
                      ...verse,
                      "title",
                      ["caption", "Caption", "area"],
                      "hashtags",
                      "altText",
                      "keywords",
                      "license",
                      "platform",
                      "url",
                      ["primary", "Primary variant", "check"],
                      ["rights", "I verified the verse and rights", "check"],
                    ]}
                  />
                  <button
                    onClick={() => act("posts", { ...x, status: "Draft" })}
                  >
                    Save draft
                  </button>{" "}
                  <button
                    className="solid"
                    onClick={() => act("posts", { ...x, status: "Ready" })}
                  >
                    <Check />
                    Approve
                  </button>
                  {x.status === "Ready" && (
                    <button
                      onClick={() => act("posts", { ...x, status: "Posted" })}
                    >
                      Mark posted
                    </button>
                  )}{" "}
                  <button
                    onClick={() => act("posts", { ...x, status: "Archived" })}
                  >
                    Archive
                  </button>
                </div>
              </div>
            )}
            {modal === "Import ZIP" && (
              <>
                <p>
                  Use YYYY-MM-DD image names, manifest.json or metadata.csv · up
                  to {plan.zip} MB
                </p>
                <input
                  type="file"
                  accept=".zip"
                  onChange={async (e) => {
                    R([]);
                    let f = e.target.files[0];
                    if (f.size > plan.zip * 1048576)
                      throw Error("ZIP too large");
                    let zip = await read(f);
                    Z(zip);
                    R(await api("imports/preview", { zip }));
                  }}
                />
                {rows.length > 0 && (
                  <>
                    <Form
                      pair={pair}
                      fields={[
                        ["mode", "On conflict", ["skip", "replace", "variant"]],
                      ]}
                    />
                    {rows.map((r, i) => (
                      <div className="row" key={i}>
                        {r.missing ? (
                          "Missing"
                        ) : (
                          <img
                            style={{ width: 64 }}
                            src={"data:image/jpeg;base64," + r.thumb}
                          />
                        )}
                        {r.path}
                        {!r.missing && (
                          <input
                            type="date"
                            value={r.date}
                            onChange={(e) =>
                              R(
                                rows.map((o) =>
                                  o === r ? { ...o, date: e.target.value } : o,
                                ),
                              )
                            }
                          />
                        )}
                        {!r.date
                          ? "Skipped"
                          : u.posts.some((p) => p.date === r.date) ||
                              rows.filter((a) => a.date === r.date).length > 1
                            ? "Conflict"
                            : "New"}
                      </div>
                    ))}
                    <p>
                      {Math.ceil(
                        rows.reduce((n, r) => n + (r.bytes || 0), 0) / 1024,
                      )}{" "}
                      KB
                    </p>
                    <button
                      className="solid"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await act("imports/commit", {
                            zip,
                            dates: rows.map((r) => r.date),
                            mode: x.mode,
                          })
                        ) {
                          Mo(
                            rows.find((r) => r.date)?.date.slice(0, 7) || month,
                          );
                          go("Planner");
                        }
                      }}
                    >
                      Import images
                    </button>
                  </>
                )}
              </>
            )}
            {modal === "Manage user" && (
              <>
                <h3>{x.email}</h3>
                <Form
                  pair={pair}
                  fields={[
                    ["plan", "Complimentary plan", plans.map((p) => p.name)],
                    ["disabled", "Suspend account", "check"],
                    ["bonus", "Bonus posts", "number"],
                    ["days", "Override days", "number"],
                    "reason",
                  ]}
                />
                {["generate", "imports", "batch", "ai"].map((k) => (
                  <label key={k}>
                    {k}
                    <select
                      onChange={(e) =>
                        X({
                          ...x,
                          [k]: [undefined, true, false][e.target.selectedIndex],
                        })
                      }
                    >
                      <option>Plan default</option>
                      <option>Allow</option>
                      <option>Deny</option>
                    </select>
                  </label>
                ))}
                <button onClick={() => act("admin/users")}>
                  Apply changes
                </button>
                <h3>Audit log</h3>
                {x.audit.map((o) => (
                  <p key={o.time}>{JSON.stringify(o)}</p>
                ))}
              </>
            )}
            {modal === "Edit plan" && (
              <>
                <Form
                  pair={pair}
                  fields={[
                    ...["limit", "brands", "zip", "storage", "price"].map(
                      (k) => [k, k, "number"],
                    ),
                    ...["generate", "batch", "imports", "ai"].map((k) => [
                      k,
                      k,
                      "check",
                    ]),
                    "reason",
                  ]}
                />
                <button onClick={() => act("admin/plans")}>
                  Publish version
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
const XIcon = X;
function Account({ u, act, plans }) {
  let [password, setPassword] = S("");
  let pair = S({
    name: u.name,
    zone: u.zone,
    reminder: u.reminder || "",
    quietStart: u.quietStart || "",
    quietEnd: u.quietEnd || "",
  });
  return (
    <section className="box">
      <h2>{u.email}</h2>
      <Form
        pair={pair}
        fields={[
          "name",
          "zone",
          ["reminder", "Daily reminder", "time"],
          ["quietStart", "Quiet from", "time"],
          ["quietEnd", "Quiet until", "time"],
        ]}
      />
      <button onClick={() => act("profile", pair[0])}>Save profile</button>{" "}
      <button
        onClick={() =>
          api("auth/forgot", { email: u.email }).then((o) => toast(o.message))
        }
      >
        Reset password
      </button>
      <button
        onClick={async () => {
          let token = "";
          if (!u.push) {
            if (!import.meta.env.VITE_FIREBASE_CONFIG)
              throw Error("Firebase is not configured");
            let { initializeApp } = await import("firebase/app"),
              { getMessaging, getToken } = await import("firebase/messaging");
            if ((await Notification.requestPermission()) !== "granted")
              throw Error("Permission required");
            let serviceWorkerRegistration =
              await navigator.serviceWorker.register("/push.js");
            token = await getToken(
              getMessaging(
                initializeApp(JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG)),
              ),
              {
                serviceWorkerRegistration,
                vapidKey: import.meta.env.VITE_VAPID_KEY,
              },
            );
          }
          await act("notifications/subscribe", { token });
        }}
      >
        {u.push ? "Disable" : "Enable"} push
      </button>
      <h2>
        {u.plan.name} · {(u.used / 1048576).toFixed(1)} / {u.plan.storage} MB
      </h2>
      {plans.map((p) => (
        <button
          key={p.name}
          disabled={!u.billing || !p.price}
          onClick={async () => {
            let opts = await api("billing/checkout", { name: p.name });
            let s = document.createElement("script");
            s.src = "https://checkout.razorpay.com/v1/checkout.js";
            s.onload = () =>
              new window.Razorpay({
                ...opts,
                handler: (r) => act("billing/verify", r),
              }).open();
            document.head.append(s);
          }}
        >
          {p.name} · ₹{p.price} / 30 days
        </button>
      ))}
      {!u.billing && (
        <p>
          Checkout disabled · contact your administrator for a complimentary
          plan.
        </p>
      )}
      {u.orders.map((o) => (
        <p key={o.id}>
          {o.id} · {o.refunded ? "Refunded" : o.payment ? "Paid" : "Pending"}
        </p>
      ))}
      <hr />
      <a href={base + "account/export"}>Export account JSON</a>
      <details>
        <summary>Delete account</summary>
        <p>
          Permanent deletion includes your images. Download them individually
          before continuing.
        </p>
        <input
          type="password"
          placeholder="Current password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          onClick={() =>
            confirm("Permanently delete all workspace data?") &&
            act("delete-account", { password })
          }
        >
          Permanently delete
        </button>
      </details>
    </section>
  );
}
function App() {
  let [u, U] = S(null),
    [msg, T] = S(""),
    [plans, H] = S([]),
    timer = useRef();
  toast = (m) => {
    T(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => T(""), 3400);
  };
  async function refresh() {
    H(await api("plans"));
    try {
      U(await api("me"));
    } catch {
      U(null);
    }
  }
  effect(() => {
    refresh();
    window.onunhandledrejection = (e) => toast(e.reason.message);
  }, []);
  return (
    <>
      {u ? (
        <Studio {...{ u, refresh, plans }} />
      ) : (
        <Auth {...{ plans, refresh }} />
      )}
      {msg && <div role="alert">{msg}</div>}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
