import { db, start, h, fail, doc, collection, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, arrayUnion, arrayRemove } from "./firebase-init.js";

const { user, admin } = await start();
const form = document.getElementById("edit"), list = document.getElementById("list");
const col = collection(db, "assignments");
let editing = null;

form.hidden = !admin;
form.onreset = () => editing = null;
form.onsubmit = e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  (editing ? updateDoc(doc(col, editing), data) : addDoc(col, { ...data, done: [], help: [] })).catch(fail);
  form.reset();
};

onSnapshot(query(col, orderBy("due")), snap => {
  if (!snap.size) return list.replaceChildren(h("p", { textContent: admin ? "No assignments yet. Add the first one above." : "No assignments yet." }));
  list.replaceChildren(...snap.docs.map(card));
}, fail);

function card(d) {
  const a = d.data(), done = a.done || [], help = a.help || [], mine = done.includes(user);
  const btn = (textContent, onclick, className = "") => h("button", { textContent, onclick, className });
  const update = data => updateDoc(d.ref, data).catch(fail);
  const actions = h("div", { className: "row" },
    btn(mine ? "Move back to To Do" : "Mark as Done", () => update({ done: mine ? arrayRemove(user) : arrayUnion(user) }), mine ? "" : "main"),
    btn("Request help", () => {
      const text = prompt("What do you need help with?")?.trim().slice(0, 300);
      if (text) update({ help: arrayUnion({ by: user, text, at: Date.now() }) });
    }));
  if (admin) actions.append(
    btn("Edit", () => {
      editing = d.id;
      for (const k of ["title", "desc", "due"]) form.elements[k].value = a[k];
      form.scrollIntoView();
    }),
    btn("Delete", () => confirm(`Delete "${a.title}"?`) && deleteDoc(d.ref).catch(fail)));
  const due = new Date(a.due + "T00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return h("article", { className: "item" + (help.length ? " flag" : "") },
    h("h2", { textContent: a.title }),
    h("div", { textContent: `Due ${due}. You: ${mine ? "Done" : "To Do"}` }),
    h("p", { textContent: a.desc }),
    h("div", { className: "ok", textContent: done.length ? "Finished: " + done.join(", ") : "" }),
    ...help.map(q => {
      const row = h("p", { className: "help", textContent: `${q.by} needs help: ${q.text} ` });
      if (admin || q.by === user) row.append(btn("Resolve", () => update({ help: arrayRemove(q) })));
      return row;
    }),
    actions);
}
