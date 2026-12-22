import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, collection, onSnapshot } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
export * from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

export const db = getFirestore(initializeApp({
  apiKey: "AIzaSyD_UwKcp54RN4nIH120_YDswxl6e9Pa7Ag",
  authDomain: "ia-class-assignment-tracker.firebaseapp.com",
  projectId: "ia-class-assignment-tracker",
  storageBucket: "ia-class-assignment-tracker.firebasestorage.app",
  messagingSenderId: "266671821877",
  appId: "1:266671821877:web:800235a5b26ddac71b0d7c"
}));

export const fail = e => alert("Something went wrong: " + e.message);

// Tiny element builder. Text is always inserted as text, never HTML.
export function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
}

const logout = () => { localStorage.removeItem("user"); location.reload(); };

async function allowed(name) {
  return name === "onyx" || (await getDoc(doc(db, "users", name))).exists();
}

function login() {
  const input = h("input", { placeholder: "Your username", required: true });
  const msg = h("span", { className: "help" });
  const form = h("form", { method: "dialog" }, h("h2", { textContent: "Sign in" }), input,
    h("button", { className: "main", textContent: "Sign in" }), msg);
  const box = h("dialog", {}, form);
  box.oncancel = e => e.preventDefault();
  document.body.append(box);
  box.showModal();
  return new Promise(resolve => form.onsubmit = async e => {
    e.preventDefault();
    const name = input.value.trim().toLowerCase();
    if (!name || name.includes("/")) return;
    try {
      if (!await allowed(name)) return msg.textContent = "That name isn't on the list. Ask onyx to add you.";
      box.remove(); resolve(name);
    } catch (err) { msg.textContent = err.message; }
  });
}

function manageUsers() {
  const list = h("div");
  const input = h("input", { placeholder: "New username", required: true });
  const form = h("form", { className: "row" }, input, h("button", { textContent: "Add user" }));
  const box = h("dialog", {}, h("h2", { textContent: "Manage users" }), form, list,
    h("button", { textContent: "Close", onclick: () => box.close() }));
  document.body.append(box);
  form.onsubmit = e => {
    e.preventDefault();
    const name = input.value.trim().toLowerCase();
    if (!name || name.includes("/")) return alert("Use a name without slashes.");
    setDoc(doc(db, "users", name), { name }).catch(fail);
    form.reset();
  };
  onSnapshot(collection(db, "users"), s => list.replaceChildren(...s.docs.map(d =>
    h("p", { className: "row" }, d.id, h("button", { textContent: "Remove", onclick: () => deleteDoc(d.ref).catch(fail) })))), fail);
  return box;
}

export async function start() {
  let user = localStorage.getItem("user");
  try { if (user && !await allowed(user)) user = null; } catch (e) { fail(e); throw e; }
  user ||= await login();
  localStorage.setItem("user", user);
  const admin = user === "onyx";
  const here = location.pathname.endsWith("whiteboard.html") ? 1 : 0;
  const nav = document.getElementById("nav");
  nav.append(...["Assignments", "Whiteboard"].map((t, i) =>
    h("a", { href: ["index.html", "whiteboard.html"][i], textContent: t, className: i === here ? "on" : "" })));
  if (admin) {
    const box = manageUsers();
    nav.append(h("button", { textContent: "Manage users", onclick: () => box.showModal() }));
  } else {
    onSnapshot(doc(db, "users", user), s => { if (!s.exists() && !s.metadata.fromCache) logout(); });
  }
  nav.append(h("span", { className: "who", textContent: user }), h("button", { textContent: "Log out", onclick: logout }));
  document.getElementById("app").hidden = false;
  return { user, admin };
}
