import { E, users, check } from "./store.mjs";
check(E.RAZORPAY_KEY_ID && E.RAZORPAY_SECRET, "Set Razorpay credentials");
let failed = 0;
for (let u of await users())
  for (let o of u.orders) {
    if (o.refunded) continue;
    let res = await fetch(
      "https://api.razorpay.com/v1/orders/" +
        encodeURIComponent(o.id) +
        "/payments",
      {
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(E.RAZORPAY_KEY_ID + ":" + E.RAZORPAY_SECRET).toString(
              "base64",
            ),
        },
      },
    );
    check(res.ok, "Order reconciliation request failed");
    let { items } = await res.json();
    if (
      items.some(
        (i) =>
          (i.status === "captured" && !o.payment) ||
          (i.status === "refunded" && !o.refunded),
      )
    ) {
      console.error("Replay signed payment event for order", o.id);
      failed++;
    }
  }
console.log({ unmatched: failed });
process.exitCode = failed ? 1 : 0;
