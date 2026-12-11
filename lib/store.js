import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const file = path.join(process.cwd(), ".vivacanvas-data.json");
const sessions = new Map();
const blank = { users: [], notes: [], messages: [] };
function read() { try { return { ...blank, ...JSON.parse(fs.readFileSync(file, "utf8")) }; } catch { return structuredClone(blank); } }
function write(data) { fs.writeFileSync(file, JSON.stringify(data, null, 2)); }
function hash(password, salt = crypto.randomBytes(16).toString("hex")) { return { salt, digest: crypto.scryptSync(password, salt, 64).toString("hex") }; }
function validPassword(password, user) { return crypto.timingSafeEqual(Buffer.from(hash(password, user.salt).digest), Buffer.from(user.digest)); }
export function createUser(email, password, style = {}) { const data = read(); const normalized = email.trim().toLowerCase(); if (!normalized || password.length < 8) throw Error("credentials"); if (data.users.some((u) => u.email === normalized)) throw Error("exists"); const secret = hash(password); const user = { id: crypto.randomUUID(), email: normalized, ...secret, style, created: new Date().toISOString() }; data.users.push(user); write(data); return publicUser(user); }
export function signIn(email, password) { const user = read().users.find((u) => u.email === email.trim().toLowerCase()); if (!user || !validPassword(password, user)) throw Error("credentials"); return publicUser(user); }
export function publicUser(user) { return { id: user.id, email: user.email, style: user.style || {} }; }
export function updateStyle(id, style) { const data = read(); const user = data.users.find((u) => u.id === id); if (!user) throw Error("user"); user.style = style; write(data); return publicUser(user); }
export function session(user) { const token = crypto.randomBytes(32).toString("hex"); sessions.set(token, user.id); return token; }
export function userFor(token) { const id = sessions.get(token); return id ? read().users.find((u) => u.id === id) : null; }
export function listNotes(userId) { return read().notes.filter((n) => n.userId === userId); }
export function saveNote(userId, note) { const data = read(); const item = { ...note, id: note.id || crypto.randomUUID(), userId, updated: new Date().toISOString() }; data.notes = [item, ...data.notes.filter((n) => !(n.userId === userId && n.id === item.id))]; write(data); return item; }
export function addMessage(userId, noteId, message) { const data = read(); const item = { id: crypto.randomUUID(), userId, noteId, ...message, created: new Date().toISOString() }; data.messages.push(item); write(data); return item; }
export function listMessages(userId, noteId) { return read().messages.filter((m) => m.userId === userId && m.noteId === noteId); }
