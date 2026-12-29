export const styles = ["Dawn", "Evergreen", "Dusk", "Minimal", "Portrait"];
export const heights = { Square: 1080, Portrait: 1350, Story: 1920 };
export function draw(canvas, p, brand = {}, images = {}) {
  const h = heights[p.format] || 1080;
  canvas.width = 1080;
  canvas.height = h;
  const c = canvas.getContext("2d"),
    i = styles.indexOf(p.style);
  let seed = 68;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const colors =
    [
      ["#f1ba91", "#fff2cc", "#e8ad79", "#bc7658", "#874e43", "#502f31"],
      ["#9ac4bd", "#fff7d5", "#8cab95", "#528377", "#255957", "#103834"],
      ["#b7b6e2", "#ffe1d6", "#ce9fb6", "#886d98", "#564875", "#312844"],
      ["#faf5e8", "#f8eedb", "#efe0c8", "#cc966b", "#cc966b", "#cc966b"],
      ["#e4cbad", "#fff4dc", "#d4a273", "#ad7754", "#70483a", "#422f2a"],
    ][i] || [];
  if (!colors.length) throw Error("Choose a design");
  let g = c.createLinearGradient(0, 0, 0, h * 0.8);
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.73, colors[1]);
  g.addColorStop(1, colors[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, 1080, h);
  function circle(x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  if (i !== 3) {
    circle(540, h * 0.68, 104, "#fffbe2");
    for (let j = 0; j < 4; j++) {
      let y = 0;
      for (let x = 0; x < 1080; x++) {
        y = y * 0.985 + rnd() * 5 - 2.5;
        let top =
          h * (0.67 + 0.09 * j) +
          Math.sin(x / 148 + j * 4) * 44 +
          Math.sin(x / 59 + j) * 15 +
          y -
          100 * Math.pow(Math.abs(x - 540) / 540, 2);
        c.fillStyle = colors[2 + j];
        c.fillRect(x, top, 2, h);
        if (j >= 2 && rnd() < 0.06) {
          let size =
            (15 + rnd() * Math.pow(Math.abs(x - 540) / 540, 2) * 175) *
            (j - 1) *
            0.58;
          for (let k = 0; k < size; k += 2) {
            let w = k * (0.07 + rnd() * 0.14);
            c.fillRect(x - w, top - size + k, 2 * w + 1, 4);
          }
        }
      }
    }
    for (let n = 0; n < 52000; n++) {
      c.fillStyle = rnd() > 0.5 ? "#fff1" : "#0000000c";
      c.fillRect(rnd() * 1080, rnd() * h, 2, 2);
    }
  } else {
    c.strokeStyle = "#af804c";
    c.lineWidth = 3;
    c.strokeRect(42, 42, 996, h - 84);
  }
  if (i === 4 && images.speaker) {
    let a = images.speaker,
      w = Math.min(600, (h * 0.42 * a.width) / a.height);
    c.drawImage(
      a,
      540 - w / 2,
      h - (w * a.height) / a.width,
      w,
      (w * a.height) / a.width,
    );
  }
  c.textAlign = "center";
  c.fillStyle = brand.color || "#29241e";
  if (images.logo) {
    let a = images.logo,
      s = Math.min(140 / a.width, 90 / a.height);
    c.drawImage(a, 540 - (a.width * s) / 2, 45, a.width * s, a.height * s);
  } else {
    c.fillRect(536, 64, 8, 62);
    c.fillRect(517, 83, 46, 7);
  }
  function line(text, y, size, font = "sans-serif", width = 880) {
    c.font = size + "px " + font;
    c.fillText(text, 540, y, width);
  }
  let size = 94,
    lines;
  do {
    size -= 2;
    c.font = size + "px " + (brand.font || "serif");
    lines = [""];
    for (const w of p.verseText.trim().split(/\s+/)) {
      let t = (lines.at(-1) + " " + w).trim();
      if (c.measureText(t).width > 865 && lines.at(-1)) lines.push(w);
      else lines[lines.length - 1] = t;
    }
  } while (lines.length * size * 1.18 > h * 0.3 && size > 24);
  if (
    lines.length * size * 1.18 > h * 0.32 ||
    lines.some((l) => c.measureText(l).width > 900)
  )
    throw Error("Verse too long for this design");
  let y =
    h * (i === 3 ? 0.47 : 0.34) - (lines.length - 1) * size * 0.59 + size * 0.3;
  for (let l of lines) {
    c.fillText(l, 540, y);
    y += size * 1.18;
  }
  line(
    [p.reference, p.translation].filter(Boolean).join("  ·  ").toUpperCase(),
    y + 12,
    30,
  );
  if (i !== 3) c.fillStyle = "#fff";
  line((brand.name || "Gospel Studio").toUpperCase(), h - 82, 28);
}
