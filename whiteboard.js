import { db, start, h, fail, doc, collection, setDoc, deleteDoc, getDocs, onSnapshot } from "./firebase-init.js";

const { user } = await start();
const $ = id => document.getElementById(id);
const bg = $("bg"), ink = $("ink"), bx = bg.getContext("2d"), ix = ink.getContext("2d");
const items = collection(db, "items"), pages = collection(db, "pages");
const W = 1600, cache = new Map();
let all = [], backs = {}, page = 1, tool = "pen", live = null, sent = 0;

const image = src => {
  if (!cache.has(src)) {
    const i = new Image();
    i.onload = () => render(); i.src = src; cache.set(src, i);
  }
  return cache.get(src);
};

function stroke(s) {
  const p = s.pts.split(",").map(Number);
  ix.globalCompositeOperation = s.tool === "erase" ? "destination-out" : "source-over";
  ix.strokeStyle = s.color; ix.lineWidth = s.size; ix.lineCap = ix.lineJoin = "round";
  ix.beginPath(); ix.moveTo(p[0], p[1]);
  for (let i = 0; i < p.length; i += 2) ix.lineTo(p[i], p[i + 1]);
  ix.stroke();
}

function render() {
  const back = backs[page], H = back ? back.h : 1000;
  if (bg.height !== H || bg.width !== W) { bg.width = ink.width = W; bg.height = ink.height = H; }
  bx.fillStyle = "#fff"; bx.fillRect(0, 0, W, H);
  if (back) { const i = image(back.src); if (i.complete) bx.drawImage(i, 0, 0, W, H); }
  ix.clearRect(0, 0, W, H);
  const here = all.filter(s => s.page === page);
  if (live && !here.some(s => s.id === live.id)) here.push(live);
  for (const s of here) {
    if (s.tool === "image") { const i = image(s.src); if (i.complete) bx.drawImage(i, s.x, s.y, s.w, s.h); }
    else stroke(live?.id === s.id ? live : s);
  }
  const last = Math.max(1, ...Object.keys(backs).map(Number));
  $("pageno").textContent = `Page ${page} of ${last}`;
  $("prev").disabled = page <= 1; $("next").disabled = page >= last;
}

onSnapshot(items, s => { all = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.t - b.t); render(); }, fail);
onSnapshot(pages, s => {
  backs = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
  if (page > 1 && !backs[page]) page = 1;
  render();
}, fail);

// Drawing: the stroke is saved every 300 ms while you draw, so others see it live.
const point = e => {
  const r = ink.getBoundingClientRect();
  return [Math.round((e.clientX - r.left) * ink.width / r.width), Math.round((e.clientY - r.top) * ink.height / r.height)];
};
const save = ({ id, ...data }) => setDoc(doc(items, id), data).catch(fail);
const begin = pt => ({ id: doc(items).id, page, tool, color: $("color").value,
  size: +$("size").value * (tool === "erase" ? 3 : 1), pts: pt.join(), by: user, t: Date.now() });

ink.onpointerdown = e => {
  if (e.button) return;
  ink.setPointerCapture(e.pointerId);
  live = begin(point(e)); sent = 0; render();
};
ink.onpointermove = e => {
  if (!live) return;
  const pt = point(e);
  live.pts += "," + pt.join(); render();
  if (live.pts.length > 20000) { save(live); live = begin(pt); }
  else if (Date.now() - sent > 300) { sent = Date.now(); save(live); }
};
ink.onpointerup = ink.onpointercancel = () => {
  if (!live) return;
  const s = live; live = null; save(s); render();
};

// Tools
const pick = t => { tool = t; document.querySelectorAll("[data-tool]").forEach(b => b.classList.toggle("on", b.dataset.tool === t)); };
document.querySelectorAll("[data-tool]").forEach(b => b.onclick = () => pick(b.dataset.tool));
for (const c of ["#111111", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa", "#ffffff"]) {
  const b = h("button", { title: c, onclick: () => { $("color").value = c; pick("pen"); } });
  b.style.background = c; $("swatches").append(b);
}
const wipe = list => Promise.all(list.map(s => deleteDoc(doc(items, s.id)))).catch(fail);
$("undo").onclick = () => { const mine = all.filter(s => s.page === page && s.by === user).at(-1); if (mine) wipe([mine]); };
$("clear").onclick = () => confirm("Clear all drawings and images on this page for everyone?") && wipe(all.filter(s => s.page === page));
$("prev").onclick = () => { page--; render(); };
$("next").onclick = () => { page++; render(); };

// Shrink to a JPEG data URL under ~700 KB (Firestore documents max out at 1 MB).
function compress(source, w, h_) {
  let scale = Math.min(1, W / w), q = .85, url;
  const c = document.createElement("canvas");
  do {
    c.width = Math.round(w * scale); c.height = Math.round(h_ * scale);
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(source, 0, 0, c.width, c.height);
    url = c.toDataURL("image/jpeg", q);
    if (q > .5) q -= .1; else scale *= .8;
  } while (url.length > 700000);
  return url;
}

async function addImage(file) {
  if (!file?.type.startsWith("image/")) return;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, W * .6 / bmp.width, ink.height * .6 / bmp.height);
    const w = Math.round(bmp.width * k), ht = Math.round(bmp.height * k);
    save({ id: doc(items).id, page, tool: "image", src: compress(bmp, bmp.width, bmp.height),
      x: (W - w) / 2, y: (ink.height - ht) / 2, w, h: ht, by: user, t: Date.now() });
  } catch (e) { fail(e); }
}
$("img").onchange = e => { addImage(e.target.files[0]); e.target.value = ""; };
addEventListener("paste", e => addImage([...e.clipboardData.files][0]));
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  f?.type === "application/pdf" ? loadPdf(f) : addImage(f);
});

async function reset() {
  for (const col of [items, pages]) await Promise.all((await getDocs(col)).docs.map(d => deleteDoc(d.ref)));
  page = 1;
}

async function loadPdf(file) {
  if (!file || !confirm("A new PDF replaces the whole board for everyone. Continue?")) return;
  try {
    $("status").textContent = "Reading PDF…";
    const base = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/";
    const pdfjs = await import(base + "pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const count = Math.min(pdf.numPages, 30);
    await reset();
    for (let n = 1; n <= count; n++) {
      $("status").textContent = `Uploading page ${n} of ${count}…`;
      const p = await pdf.getPage(n);
      const vp = p.getViewport({ scale: W / p.getViewport({ scale: 1 }).width });
      const c = h("canvas", { width: W, height: Math.round(vp.height) });
      await p.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
      await setDoc(doc(pages, String(n)), { src: compress(c, c.width, c.height), h: c.height });
    }
    $("status").textContent = pdf.numPages > 30 ? "Only the first 30 pages were added." : "";
  } catch (e) { $("status").textContent = ""; fail(e); }
}
$("pdf").onchange = e => { loadPdf(e.target.files[0]); e.target.value = ""; };
$("nopdf").onclick = () => confirm("Remove the PDF and everything drawn on it, for everyone?") && reset().catch(fail);
