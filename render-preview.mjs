import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
const require = createRequire(import.meta.url);
const feed = process.env.FANPAGE_FEED_URL || "https://script.google.com/macros/s/AKfycbxXneh0wUXOu-aUpV2tOWdCGJC2roDLXGP0pzxnueZ4XGmKhRW7rxtK-Ug7BkBdomFl/exec";
if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(feed)) throw new Error("URL Apps Script không hợp lệ.");
const publishedFeed = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTnG1GHsSpbD-0Zl48oUGA8I4UhmEBXzZXRQiSQqvJPPRWgPq3yLOZaxYbu588j_Y837zqc0Ig07TI4/pub?gid=1070253891&single=true&output=csv";

function parseCsv(csv) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < csv.length; index++) {
    const char = csv[index];
    if (char === '"') {
      if (quoted && csv[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && (char === "," || char === "\n")) {
      row.push(field.replace(/\r$/, ""));
      field = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else {
      field += char;
    }
  }
  if (row.length || field) rows.push([...row, field.replace(/\r$/, "")]);
  return rows;
}


async function readFeed(url, format) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error("Nguồn dữ liệu trả HTTP " + response.status);
  return response[format]();
}

async function loadPages() {
  try {
    const data = await readFeed(feed, "json");
    if (data.ok && Array.isArray(data.entries) && data.entries.length) {
      return data.entries.slice(0, 10);
    }
  } catch (error) {
    console.warn("Không đọc được Apps Script:", error.message);
  }

  const rows = parseCsv(await readFeed(publishedFeed, "text"));
  const headerIndex = rows.findIndex((row) => row[0] === "#" && row.includes("TÊN PAGE") && row.includes("FOLLOW"));
  if (headerIndex < 0) throw new Error("Thiếu các cột danh mục trong Google Sheet.");
  const headers = rows[headerIndex];
  const titleColumn = headers.indexOf("TÊN PAGE");
  const followersColumn = headers.indexOf("FOLLOW");
  const pages = rows.slice(headerIndex + 1)
    .filter((row) => /^\d+$/.test(row[0]) && row[titleColumn]?.trim())
    .slice(0, 10)
    .map((row) => {
      const count = (row[followersColumn] || "").replace(/[.,\s]/g, "");
      return { title: row[titleColumn].trim(), followers: /^\d+$/.test(count) ? Number(count) : null };
    });
  if (!pages.length) throw new Error("Không có dữ liệu Fanpage để tạo ảnh.");
  console.warn("Dùng dữ liệu Google Sheet công khai để tạo ảnh.");
  return pages;
}

const pages = await loadPages();
for (const page of pages) {
  if (!page || typeof page.title !== "string" || !page.title.trim() ||
      !(page.followers == null || (Number.isSafeInteger(page.followers) && page.followers >= 0))) {
    throw new Error("Dòng dữ liệu ảnh xem trước không hợp lệ.");
  }
}
const font = readFileSync(new URL("./fonts/BeVietnamPro-Bold.ttf", import.meta.url));
await initWasm(readFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm")));
const esc = (text) => text.replace(/[&<>]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character]);
const f = new Intl.NumberFormat("vi-VN");
const rows = pages.map((page, i) => {
  const y = 141 + i * 40;
  const name = Array.from(page.title);
  const preview = esc(name.length > 33 ? name.slice(0, 32).join("") + "…" : page.title);
  return `<rect x="48" y="${y}" width="1104" height="40" fill="${i % 2 ? "#eef4fa" : "#ffffff"}"/>
  <path d="M48 ${y + 40}h1104" stroke="#d5e1ed"/>
  <text x="72" y="${y + 26}" fill="#46617a" font-size="16">${i + 1}</text>
  <text x="132" y="${y + 27}" fill="#163857" font-size="22">${preview}</text>
  <text x="888" y="${y + 27}" text-anchor="end" fill="#a32438" font-size="22">${page.followers == null ? "—" : f.format(page.followers)}</text>
  <text x="1032" y="${y + 27}" fill="#176e45" font-size="19">Còn</text>`;
}).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#eaf1f8"/>
  <rect width="1200" height="88" fill="#164f9f"/>
  <g font-family="Be Vietnam Pro" font-weight="700">
    <text x="48" y="56" fill="white" font-size="35">TONGKHOPAGE.COM</text>
    <text x="1152" y="55" fill="white" font-size="21" text-anchor="end">DANH MỤC FANPAGE</text>
    <rect x="48" y="100" width="1104" height="41" fill="#d8e8f6"/>
    <text x="72" y="127" fill="#123658" font-size="17">#</text>
    <text x="132" y="127" fill="#123658" font-size="18">TÊN PAGE</text>
    <text x="888" y="127" text-anchor="end" fill="#123658" font-size="18">NGƯỜI THEO DÕI</text>
    <text x="1032" y="127" fill="#123658" font-size="18">TRẠNG THÁI</text>
    ${rows || '<text x="132" y="185" fill="#163857" font-size="22">Hiện chưa có Fanpage.</text>'}
    <path d="M48 100v441h1104V100M111 100v441m558-441v441m296-441v441" fill="none" stroke="#d1deeb" stroke-width="2"/>
    <text x="48" y="592" fill="#294966" font-size="20">Giao Dịch An Toàn - Uy Tín</text>
    <text x="1152" y="592" text-anchor="end" fill="#234d78" font-size="20">CALL/ZALO: 0937.798.123</text>
  </g>
</svg>`;
const renderer = new Resvg(svg, { font: { fontBuffers: [font], loadSystemFonts: false } });
const png = renderer.render();
const bytes = Buffer.from(png.asPng());
const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
const filename = "fanpage-" + hash + ".png";
mkdirSync("preview", { recursive: true });
writeFileSync("preview/" + filename, bytes);
console.log(filename);
png.free();
renderer.free();
