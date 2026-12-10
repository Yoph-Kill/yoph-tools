/* End-to-end tests for the API, run against a real Postgres compiled to
 * WebAssembly (PGlite) so the SQL is exercised, not mocked.
 *
 *   deno test --allow-net --allow-env --allow-read
 */

import { PGlite } from "npm:@electric-sql/pglite@0.2.17";
import { createApi } from "./api.ts";
import { ADMIN_USER_ID, ApiError, RawReply, bytesToBase64, type Db, type Env } from "./lib.ts";

const MIGRATIONS = [
  new URL("../../migrations/20261201000000_yoph_cloud.sql", import.meta.url),
  new URL("../../migrations/20261204000000_chat_messages.sql", import.meta.url),
  new URL("../../migrations/20261205000000_form_links.sql", import.meta.url),
  new URL("../../migrations/20261206000000_ai_chat_app.sql", import.meta.url),
  new URL("../../migrations/20261207000000_admin_popup.sql", import.meta.url),
  new URL("../../migrations/20261208000000_drive_images.sql", import.meta.url),
  new URL("../../migrations/20261209000000_chat_file_json.sql", import.meta.url),
  new URL("../../migrations/20261209010000_profile_images.sql", import.meta.url),
  new URL("../../migrations/20261210000000_hotfix.sql", import.meta.url),
  new URL("../../migrations/20261211000000_service_status.sql", import.meta.url),
];

type Caller = {
  call: (action: string, body?: Record<string, unknown>) => Promise<any>;
};

async function makeWorld(env: Partial<Env> = {}) {
  const pg = new PGlite();
  for (const migration of MIGRATIONS) {
    await pg.exec(await Deno.readTextFile(migration));
  }
  const db: Db = {
    async query<T>(text: string, params: unknown[] = []): Promise<T[]> {
      const result = await pg.query(text, params as never[]);
      return result.rows as T[];
    },
  };
  const settings: Env = {
    archiveUrl: "",
    archiveKey: "",
    archiveAfterDays: 30,
    driveUrl: "",
    driveKey: "",
    aiKey: "",
    aiDaily: 300,
    rawKey: "test-raw-key",
    ...env,
  };
  const api = createApi(db, settings);
  const caller = (token = ""): Caller => ({
    call: async (action, body = {}) => {
      try {
        return await api.handle(action, body, token);
      } catch (err) {
        if (err instanceof ApiError) {
          return { error: { code: err.code, message: err.message } };
        }
        throw err;
      }
    },
  });
  return { pg, db, api, settings, caller };
}

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error("Assertion failed: " + message);
}

function equal<T>(actual: T, expected: T, message: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message}\n  got:      ${a}\n  expected: ${b}`);
  }
}

async function newUser(
  world: Awaited<ReturnType<typeof makeWorld>>,
  username: string,
) {
  const out = await world.caller().call("auth.register", {
    username,
    password: "testing1234",
    displayName: username[0].toUpperCase() + username.slice(1),
  });
  assert(!out.error, "register " + username + ": " + JSON.stringify(out));
  return {
    token: out.token as string,
    user: out.user,
    call: world.caller(out.token).call,
  };
}

Deno.test("an account gets an icon from its name, not a picker", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "ada");
  equal(
    person.user.avatar.emoji,
    "A",
    "the icon letter is the first letter of the name",
  );
  assert(
    /^#[0-9a-f]{6}$/.test(person.user.avatar.color),
    "the icon has a colour",
  );
  equal(person.user.displayName, "Ada", "display name is kept");
});

Deno.test("sign up, sign in, session and duplicate names", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "grace");
  const again = await world.caller().call("auth.register", {
    username: "grace",
    password: "testing1234",
  });
  equal(again.error.code, 409, "a taken username is refused");

  const wrong = await world.caller().call("auth.login", {
    username: "grace",
    password: "nope-nope",
  });
  equal(wrong.error.code, 401, "a wrong password is refused");

  const login = await world.caller().call("auth.login", {
    username: "grace",
    password: "testing1234",
  });
  assert(login.token, "login returns a token");

  const session = await world.caller(login.token).call("auth.session");
  equal(session.user.username, "grace", "the session knows the user");
  assert(session.user.hash === undefined, "the hash never leaves the server");

  const anonymous = await world.caller().call("files.list");
  equal(anonymous.error.code, 401, "a call without a token is refused");
  assert(person.token, "the first token exists");
});

Deno.test("files: create, read, conflict and quota", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "linus");
  const docs = await person.call("files.mkdir", {
    name: "documents",
    parentId: "",
  });
  const folderId = docs.file.id;
  equal(
    docs.file.path,
    "/documents",
    "the folder path is built from its parent",
  );

  const made = await person.call("files.put", {
    files: [{
      name: "note.yophdoc",
      parentId: folderId,
      app: "word",
      content: "<h1>One</h1>",
    }],
  });
  const file = made.files[0];
  assert(!file.error, "the file was written: " + JSON.stringify(file));
  equal(
    file.path,
    "/documents/note.yophdoc",
    "the file path is built from its parent",
  );

  const listed = await person.call("files.list", { content: true });
  equal(listed.files.length, 2, "folder and file are listed");
  const found = listed.files.find((row: any) => row.id === file.id);
  equal(found.content, "<h1>One</h1>", "the text comes back with the list");
  equal(found.access, "owner", "the owner owns it");

  /* A client that still holds the old revision must be told, not overwritten. */
  const stale = await person.call("files.put", {
    files: [{ id: file.id, baseRev: 99, content: "stale" }],
  });
  equal(
    stale.files[0].conflict.rev,
    1,
    "a stale write is reported as a conflict",
  );

  const fresh = await person.call("files.put", {
    files: [{ id: file.id, baseRev: 1, content: "<h1>Two</h1>" }],
  });
  equal(fresh.files[0].rev, 2, "a current write bumps the revision");

  /* The cap is 400 MB per account, across every file. A metadata row is
     enough to test the accounting without writing 400 MB through the API. */
  await world.pg.query(
    `insert into files (id, owner_id, parent_id, name, path, type, app, content, size, rev, storage, mime, created_at, updated_at)
     values ($1, $2, null, $3, $4, 'file', '', '', $5, 1, 'supabase', 'text/plain', now(), now())`,
    ["f_full", person.user.id, "full.txt", "/full.txt", 400 * 1024 * 1024],
  );
  const second = await person.call("files.put", {
    files: [{ name: "small.txt", parentId: "", content: "one more byte" }],
  });
  assert(
    /full/.test(second.files[0].error || ""),
    "the account is full at 400 MB: " + JSON.stringify(second.files[0]),
  );
});

Deno.test("deleting a folder deletes what is inside it", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "margaret");
  const folder = await person.call("files.mkdir", {
    name: "drawings",
    parentId: "",
  });
  await person.call("files.put", {
    files: [{ name: "a.yophpaint", parentId: folder.file.id, content: "{}" }],
  });
  await person.call("files.put", {
    files: [{ name: "b.yophpaint", parentId: folder.file.id, content: "{}" }],
  });

  const before = await person.call("files.list");
  equal(before.files.length, 3, "two drawings in a folder");

  const gone = await person.call("files.delete", { ids: [folder.file.id] });
  equal(gone.deleted, 1, "one call deleted the folder");
  const after = await person.call("files.list");
  equal(after.files.length, 0, "the folder took its children with it");
});

Deno.test("sharing: link, accept, read-only, then leave", async () => {
  const world = await makeWorld();
  const owner = await newUser(world, "owner");
  const guest = await newUser(world, "guest");

  const folder = await owner.call("files.mkdir", {
    name: "documents",
    parentId: "",
  });
  const made = await owner.call("files.put", {
    files: [{
      name: "plan.yophdoc",
      parentId: folder.file.id,
      content: "hello",
    }],
  });
  const fileId = made.files[0].id;

  const link = await owner.call("shares.create", { fileId, mode: "view" });
  assert(link.link.token, "a link token comes back");

  const peek = await world.caller().call("shares.peek", {
    token: link.link.token,
  });
  equal(peek.file.name, "plan.yophdoc", "the link knows the file name");
  equal(peek.mode, "view", "the link knows the mode");
  equal(peek.owner.username, "owner", "the link knows the owner");

  const accepted = await guest.call("shares.accept", {
    token: link.link.token,
  });
  equal(accepted.fileId, fileId, "accepting returns the file");
  const guestList = await guest.call("files.list", { content: true });
  const shared = guestList.files.find((row: any) => row.id === fileId);
  assert(shared, "the shared file is in the guest list");
  equal(shared.access, "view", "the guest sees it as view only");
  equal(shared.owner.username, "owner", "the guest sees the owner");
  equal(shared.content, "hello", "the guest can read it");

  const refused = await guest.call("files.put", {
    files: [{ id: fileId, content: "edit!" }],
  });
  assert(
    /read only/i.test(refused.files[0].error || ""),
    "a view share cannot be written: " + JSON.stringify(refused.files[0]),
  );

  /* The owner makes the link editable and the guest opens it again: the grant
     they already hold is upgraded to edit and the write is allowed. */
  await owner.call("shares.create", { fileId, mode: "edit" });
  await guest.call("shares.accept", { token: link.link.token });
  const shares = await owner.call("shares.list", { fileId });
  equal(shares.people.length, 1, "the guest is listed as a person");
  equal(shares.people[0].mode, "edit", "with the new mode");
  const allowed = await guest.call("files.put", {
    files: [{ id: fileId, content: "edited" }],
  });
  assert(
    !allowed.files[0].error,
    "an edit share can be written: " + JSON.stringify(allowed.files[0]),
  );

  /* Deleting it from the guest list drops the share, not the file. */
  await guest.call("files.delete", { ids: [fileId] });
  const ownerList = await owner.call("files.list", { content: true });
  const still = ownerList.files.find((row: any) => row.id === fileId);
  assert(still, "the owner still has the file");
  equal(still.content, "edited", "with the guest edit in it");
  const guestAgain = await guest.call("files.list");
  equal(
    guestAgain.files.filter((row: any) => row.id === fileId).length,
    0,
    "the guest lost access",
  );
});

Deno.test("sharing a folder shares what is inside it", async () => {
  const world = await makeWorld();
  const owner = await newUser(world, "keeper");
  const guest = await newUser(world, "reader");
  const folder = await owner.call("files.mkdir", {
    name: "drawings",
    parentId: "",
  });
  await owner.call("files.put", {
    files: [{
      name: "sketch.yophpaint",
      parentId: folder.file.id,
      content: '{"a":1}',
    }],
  });
  const link = await owner.call("shares.create", {
    fileId: folder.file.id,
    mode: "view",
  });
  await guest.call("shares.accept", { token: link.link.token });
  const list = await guest.call("files.list", { content: true });
  const child = list.files.find((row: any) =>
    row.path === "/drawings/sketch.yophpaint"
  );
  assert(child, "the file inside the shared folder is visible");
  equal(child.access, "view", "it inherits the folder mode");
});

Deno.test("renaming and moving a folder takes its children along", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "mover");
  const folder = await person.call("files.mkdir", {
    name: "old",
    parentId: "",
  });
  await person.call("files.put", {
    files: [{ name: "inside.txt", parentId: folder.file.id, content: "x" }],
  });
  await person.call("files.rename", { id: folder.file.id, name: "new" });
  let list = await person.call("files.list");
  assert(
    list.files.some((row: any) => row.path === "/new/inside.txt"),
    "the child moved with the folder",
  );

  const other = await person.call("files.mkdir", {
    name: "other",
    parentId: "",
  });
  await person.call("files.move", {
    id: folder.file.id,
    parentId: other.file.id,
  });
  list = await person.call("files.list");
  assert(
    list.files.some((row: any) => row.path === "/other/new/inside.txt"),
    "the subtree moved",
  );
});

Deno.test("settings live on the account", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "setter");
  await person.call("settings.set", {
    settings: { prefs: { theme: "dark", time24: "on" } },
  });
  const got = await person.call("settings.get");
  equal(got.settings.prefs.theme, "dark", "the theme is stored");
  await person.call("settings.set", { settings: { ai: { access: "read" } } });
  const both = await person.call("settings.get");
  equal(both.settings.prefs.time24, "on", "a second save keeps the first");
  equal(both.settings.ai.access, "read", "and adds the new key");
});

Deno.test("a settings row bloated by an older build is read back and repaired", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "bloated");

  /* What the old code left behind: a JSON string whose characters were
     spread into a map, wrapped in a second such map, then saved. */
  const prefs = { prefs: { theme: "dark", text: "large" } };
  const spread = (text: string) => {
    const out: Record<string, string> = {};
    [...text].forEach((ch, i) => { out[String(i)] = ch; });
    return out;
  };
  const blob = JSON.stringify(
    spread(JSON.stringify(spread(JSON.stringify(spread(JSON.stringify(prefs)))))),
  );
  assert(blob.length > 4096, "the sample is big enough to look bloated");
  await world.db.query("update users set settings = $2::jsonb where id = $1", [
    person.user.id,
    JSON.stringify(blob),
  ]);

  const got = await person.call("settings.get");
  equal(got.settings, prefs, "the character maps unwrap to the preferences");

  const rows = await world.db.query<{ n: number }>(
    "select length(settings::text) as n from users where id = $1",
    [person.user.id],
  );
  assert(Number(rows[0].n) < 200, "the stored row is rewritten small");

  /* And a save after that keeps working normally: a top-level key replaces
     the old one, which is what the settings page sends. */
  await person.call("settings.set", { settings: { prefs: { theme: "light" } } });
  const after = await person.call("settings.get");
  equal(after.settings, { prefs: { theme: "light" } }, "saves replace a whole key");
});

Deno.test("a chat message does not make the file tree look changed", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "stamper");
  const chat = await makeChat(person, "Quiet group", "g_quiet");

  const first = await person.call("files.list", { stamp: "" });
  assert(first.stamp, "a stamp comes back");
  await person.call("chats.send", { fileId: chat.id, clientId: "c1", text: "psst" });
  const again = await person.call("files.list", { stamp: first.stamp });
  equal(again.noChanges, true, "the tree is untouched by the message");

  /* A real edit still shows up. */
  await person.call("files.put", {
    files: [{ name: "note.txt", parentId: "", content: "hello" }],
  });
  const changed = await person.call("files.list", { stamp: first.stamp });
  equal(changed.noChanges, undefined, "a new file is a change");
  assert(changed.files.some((row: any) => row.path === "/note.txt"), "and it is listed");
});

Deno.test("a profile photo is kept as a file and referred to by id", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "photo");
  const image = "data:image/webp;base64," + btoa("RIFFxxxxWEBP");
  const saved = await alice.call("account.update", { avatarImage: image });
  assert(
    /^file:f_[a-z0-9]+$/.test(saved.user.avatar.image),
    "the account answers with a reference, not the bytes: " + saved.user.avatar.image,
  );
  const id = saved.user.avatar.image.replace("file:", "");

  const got = await alice.call("files.get", { ids: [id] });
  equal(got.files[0].content, image, "the bytes live in one file");
  const tree = await alice.call("files.list", { content: false });
  const row = tree.files.find((file: any) => file.id === id);
  equal(row.path, "/Images/avatar-photo.webp", "the file sits in /Images");
  equal(row.app, "profile", "and is marked as a profile image");

  const session = await alice.call("auth.session");
  equal(session.user.avatar.image, saved.user.avatar.image, "the session carries the same reference");

  const bad = await alice.call("account.update", {
    avatarImage: "data:image/png;base64,AAAA",
  });
  equal(bad.error.code, 400, "only WebP profile images are accepted");
});

Deno.test("no reply repeats a profile photo", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "quiet");
  const image = "data:image/webp;base64," + btoa("RIFF" + "x".repeat(4000) + "WEBP");
  await alice.call("account.update", { avatarImage: image });
  await alice.call("files.put", {
    files: Array.from({ length: 20 }, (_, i) => ({ name: "doc" + i + ".txt", content: "hello " + i })),
  });

  const tree = await alice.call("files.list", { content: false });
  const text = JSON.stringify(tree);
  assert(!text.includes("data:image/"), "a tree reply carries no image bytes");
  for (const file of tree.files) {
    assert(file.owner.avatar.image.startsWith("file:"), "each row carries the reference");
  }

  const chat = await makeChat(alice, "Quiet", "g_quiet");
  const sent = await alice.call("chats.send", { fileId: chat.id, text: "Hello" });
  assert(sent.message.avatar.image.startsWith("file:"), "a message carries the reference");
  const listed = await alice.call("chats.list");
  assert(!JSON.stringify(listed).includes("data:image/"), "the chat list carries no image bytes");
  const messages = await alice.call("chats.messages", { fileId: chat.id, after: 0, limit: 50 });
  assert(!JSON.stringify(messages).includes("data:image/"), "the messages carry no image bytes");
});

Deno.test("a photo stored the old way moves to a file on the next session", async () => {
  const world = await makeWorld();
  const bob = await newUser(world, "legacy");
  const image = "data:image/webp;base64," + btoa("RIFFlegacyWEBP");
  await world.pg.query("update users set avatar_image = $1 where username = $2", [image, "legacy"]);

  const before = await bob.call("files.list", { content: false });
  assert(!JSON.stringify(before).includes("data:image/"), "the tree never carries it, even before the move");

  const session = await bob.call("auth.session");
  assert(/^file:f_/.test(session.user.avatar.image), "the session moves it: " + session.user.avatar.image);
  const row = await world.pg.query("select avatar_image from users where username = 'legacy'");
  assert(/^file:f_/.test((row.rows[0] as any).avatar_image), "the row keeps the reference now");
  const id = session.user.avatar.image.replace("file:", "");
  const got = await bob.call("files.get", { ids: [id] });
  equal(got.files[0].content, image, "the photo itself survived the move");
});

Deno.test("a cold load reads only the text that can fit in the reply", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "reader");
  await alice.call("files.put", {
    files: [
      { name: "small.txt", content: "tiny" },
      { name: "empty.txt", content: "" },
      { name: "big.txt", content: "x".repeat(250 * 1024) },
    ],
  });
  const me = (await alice.call("auth.session")).user.id as string;
  const rows = await world.api.store.listContents(me, 200 * 1024, 600 * 1024);
  assert(!rows.some((row: any) => row.content.length > 200 * 1024), "a file over the inline cap is not read");
  const bytes = rows.reduce((sum: number, row: any) => sum + row.content.length, 0);
  assert(bytes <= 600 * 1024, "and the rest stays inside the budget: " + bytes);
  assert(rows.some((row: any) => row.content === "tiny"), "the small file still comes back");

  const tree = await alice.call("files.list", { content: true });
  const big = tree.files.find((file: any) => file.name === "big.txt");
  equal(big.content, undefined, "the big file's text is not in the reply either");
  const empty = tree.files.find((file: any) => file.name === "empty.txt");
  equal(empty.content, "", "a file that really is empty still says so");
});

Deno.test("the notification watch list carries only what a notification needs", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "watcher");
  const chat = await makeChat(alice, "Watch", "g_watch");
  await alice.call("chats.send", { fileId: chat.id, text: "Hello there" });

  const watch = await alice.call("chats.watch");
  equal(watch.chats.length, 1, "one chat is watched");
  const entry = watch.chats[0];
  equal(entry.fileId, chat.id, "the file id comes back");
  equal(entry.name, "Watch", "the name is there for the notification title");
  assert(String(entry.path).endsWith(".json"), "the path is there for the link: " + entry.path);
  assert(entry.lastMessage && entry.lastMessage.id, "the last message is there to spot something new");
  assert(!("icon" in entry) && !("owner" in entry) && !("lastMessage" in entry && !entry.lastMessage.id),
    "nothing the worker does not read");

  const listed = await alice.call("chats.list");
  assert(
    JSON.stringify(watch).length * 2 < JSON.stringify(listed).length,
    "the watch list is less than half the chat list: " + JSON.stringify(watch).length
      + " vs " + JSON.stringify(listed).length,
  );
});

Deno.test("a chat icon becomes a file, and a legacy inline one is bounded", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "icons");
  const big = "data:image/webp;base64," + btoa("RIFF" + "y".repeat(6000) + "WEBP");
  const chat = await makeChat(alice, "Icons", "g_icons");
  const updated = await alice.call("chats.update", {
    fileId: chat.id,
    name: "Icons",
    icon: { color: "#dd7e6b", emoji: "P", image: big },
  });
  assert(/^file:f_/.test(updated.chat.icon.image), "the icon became a file: " + updated.chat.icon.image);
  const listed = await alice.call("chats.list");
  assert(!JSON.stringify(listed).includes("data:image/"), "the chat list stays free of bytes");

  /* Icons written by an older build sit in the chat file itself. A small one
     may keep travelling; a large one is dropped rather than repeated. */
  const legacy = (image: string) => world.pg.query("update files set content = $1 where id = $2", [
    JSON.stringify({ app: "yoph-chats", version: 2, id: chat.id, name: "Icons", icon: { color: "#dd7e6b", emoji: "P", image } }),
    chat.id,
  ]);
  const small = "data:image/webp;base64," + btoa("RIFFtinyWEBP");
  await legacy(small);
  equal((await alice.call("chats.list")).chats[0].icon.image, small, "a small legacy icon still shows");
  await legacy(big);
  equal((await alice.call("chats.list")).chats[0].icon.image, "", "a large legacy icon is not repeated");
});


Deno.test("an idle account is archived to the sheet and comes back on sign in", async () => {
  /* A tiny stand-in for the Apps Script archive, so the real fetch path runs. */
  const stored = new Map<string, unknown>();
  const server = Deno.serve({ port: 0, onListen() {} }, async (req) => {
    const body = await req.json();
    if (body.key !== "test-key") {
      return Response.json({ error: { code: 403, message: "no" } });
    }
    if (body.action === "archive.put") {
      stored.set(body.username, body.blob);
      return Response.json({
        ok: true,
        bytes: JSON.stringify(body.blob).length,
      });
    }
    if (body.action === "archive.get") {
      return Response.json({ blob: stored.get(body.username) || null });
    }
    if (body.action === "archive.delete") {
      stored.delete(body.username);
      return Response.json({ ok: true });
    }
    return Response.json({ error: { code: 404, message: "unknown" } });
  });
  const url = "http://localhost:" + (server.addr as Deno.NetAddr).port + "/";

  try {
    const world = await makeWorld({
      archiveUrl: url,
      archiveKey: "test-key",
      archiveAfterDays: 0,
    });
    const person = await newUser(world, "sleepy");
    await person.call("files.put", {
      files: [{ name: "note.txt", parentId: "", content: "keep me" }],
    });
    await person.call("settings.set", { settings: { prefs: { theme: "dark" } } });

    /* Nothing signed in for a while: the sweep moves the account out. */
    await world.pg.query(
      "update sessions set seen_at = now() - interval '400 days'",
    );
    await world.pg.query(
      "update users set seen_at = now() - interval '400 days'",
    );
    await world.pg.query("delete from meta where key = 'archiveSweep'");
    const health = await world.caller().call("health");
    assert(!health.error, "health answers: " + JSON.stringify(health));
    /* The sweep runs after the reply so a page never waits for it; give it a
       moment to land. */
    for (let i = 0; i < 100 && !stored.has("sleepy"); i += 1) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert(stored.has("sleepy"), "the sheet holds a copy");
    const live = await world.caller().call("files.list");
    equal(live.error.code, 401, "the live tables are empty of that account");

    /* Signing in brings it back, files and all. */
    const back = await world.caller().call("auth.login", {
      username: "sleepy",
      password: "testing1234",
    });
    assert(back.token, "the account came back: " + JSON.stringify(back));
    const list = await world.caller(back.token).call("files.list", {
      content: true,
    });
    const note = list.files.find((row: any) => row.path === "/note.txt");
    assert(note, "the file came back with it");
    equal(note.content, "keep me", "with its text");
    const prefs = await world.caller(back.token).call("settings.get");
    equal(prefs.settings.prefs.theme, "dark", "and its preferences");

    /* A deleted account must not come back from the archive. */
    const removed = await world.caller(back.token).call("account.delete", {
      password: "testing1234",
    });
    assert(!removed.error, "the account was deleted");
    equal(stored.has("sleepy"), false, "the archived copy went too");
  } finally {
    await server.shutdown();
  }
});

Deno.test("the built-in assistant runs on the server key, within a daily cap", async () => {
  const world = await makeWorld({ aiKey: "server-key", aiDaily: 2 });
  const person = await newUser(world, "asker");
  const seen: { url: string; key: string | null; body: any }[] = [];
  const real = globalThis.fetch;
  /* Stand in for Google so the real request path runs without a network. */
  globalThis.fetch = (async (input: any, init: any = {}) => {
    seen.push({
      url: String(input),
      key: init.headers["x-goog-api-key"],
      body: JSON.parse(String(init.body)),
    });
    return Response.json({
      candidates: [{ content: { parts: [{ text: "hello" }] } }],
    });
  }) as typeof fetch;
  try {
    const body = { contents: [{ role: "user", parts: [{ text: "hi" }] }] };
    const first = await person.call("ai.generate", {
      model: "gemini-3.5-flash-lite",
      body,
    });
    equal(
      first.candidates[0].content.parts[0].text,
      "hello",
      "the answer comes back",
    );
    equal(seen[0].key, "server-key", "the server adds the key");
    assert(
      seen[0].url.endsWith("/models/gemini-3.5-flash-lite:generateContent"),
      "the model is in the url",
    );
    equal(
      seen[0].body.contents[0].parts[0].text,
      "hi",
      "the body is passed through",
    );

    const refused = await person.call("ai.generate", { model: "gpt-4o", body });
    equal(refused.error.code, 400, "a model outside the list is refused");

    await person.call("ai.generate", { model: "gemini-3.8-flash", body });
    const over = await person.call("ai.generate", {
      model: "gemini-3.8-flash",
      body,
    });
    equal(over.error.code, 429, "the third call of a two-call day is refused");

    const stranger = await world.caller().call("ai.generate", {
      model: "gemini-3.5-flash-lite",
      body,
    });
    equal(stranger.error.code, 401, "no session, no assistant");
  } finally {
    globalThis.fetch = real;
  }
});

Deno.test("the assistant says so when the server has no key", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "keyless");
  const out = await person.call("ai.generate", {
    model: "gemini-3.5-flash-lite",
    body: { contents: [] },
  });
  equal(out.error.code, 501, "no key means a clear 501");
});

Deno.test("what you put in someone else's folder is yours and survives its delete", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const bob = await newUser(world, "bob");

  const folder =
    (await alice.call("files.mkdir", { name: "Shared work" })).file;
  await alice.call("files.put", {
    files: [{ name: "plan.txt", parentId: folder.id, content: "alice plan" }],
  });
  await alice.call("shares.create", {
    fileId: folder.id,
    targetUserId: bob.user.id,
    mode: "edit",
  });

  const seen = await bob.call("files.list");
  assert(
    seen.files.some((f: any) => f.name === "Shared work"),
    "bob sees the folder",
  );

  const put = await bob.call("files.put", {
    files: [{
      name: "bob notes.txt",
      parentId: folder.id,
      content: "bob keeps this",
    }],
  });
  assert(
    !put.files[0].error,
    "bob writes into the shared folder: " + JSON.stringify(put),
  );

  /* The words are bob's, so they come out of bob's space and only bob can
     delete them. */
  const bobsList = (await bob.call("files.list")).files;
  const hisRow = bobsList.find((f: any) => f.name === "bob notes.txt");
  equal(hisRow.owner.username, "bob", "bob owns what he wrote");

  await alice.call("files.delete", { ids: [folder.id] });

  const after = (await bob.call("files.list")).files;
  const kept = after.find((f: any) => f.name === "bob notes.txt");
  assert(
    kept,
    "bob still has his file: " + JSON.stringify(after.map((f: any) => f.path)),
  );
  equal(kept.path, "/bob notes.txt", "it moved to the top of bobs tree");
  equal(kept.parentId, "", "and no longer points at a folder that is gone");
  const read = await bob.call("files.get", { ids: [kept.id] });
  equal(read.files[0].content, "bob keeps this", "the words are still there");

  assert(
    !after.some((f: any) => f.name === "plan.txt"),
    "alices own file went with the folder",
  );
});

Deno.test("a folder full of someone else's work keeps its shape when it moves", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const bob = await newUser(world, "bob");

  const shared = (await alice.call("files.mkdir", { name: "Project" })).file;
  await alice.call("shares.create", {
    fileId: shared.id,
    targetUserId: bob.user.id,
    mode: "edit",
  });

  const mine =
    (await bob.call("files.mkdir", { name: "Chapters", parentId: shared.id }))
      .file;
  await bob.call("files.put", {
    files: [{ name: "one.txt", parentId: mine.id, content: "first" }],
  });
  await bob.call("files.put", {
    files: [{ name: "two.txt", parentId: mine.id, content: "second" }],
  });

  await alice.call("files.delete", { ids: [shared.id] });

  const paths = (await bob.call("files.list")).files.map((f: any) => f.path)
    .sort();
  equal(
    paths,
    ["/Chapters", "/Chapters/one.txt", "/Chapters/two.txt"],
    "bobs folder came out whole",
  );
});

Deno.test("giving up a shared folder keeps the files you put in it", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const bob = await newUser(world, "bob");

  const folder = (await alice.call("files.mkdir", { name: "Swap" })).file;
  await alice.call("shares.create", {
    fileId: folder.id,
    targetUserId: bob.user.id,
    mode: "edit",
  });
  await bob.call("files.put", {
    files: [{
      name: "mine.txt",
      parentId: folder.id,
      content: "bob wrote this",
    }],
  });

  await bob.call("shares.leave", { fileId: folder.id });

  const after = (await bob.call("files.list")).files;
  assert(
    !after.some((f: any) => f.name === "Swap"),
    "the folder is gone from bobs list",
  );
  const kept = after.find((f: any) => f.name === "mine.txt");
  assert(
    kept,
    "but his file is still there: " +
      JSON.stringify(after.map((f: any) => f.path)),
  );
  equal(kept.path, "/mine.txt", "at the top of his tree");
});

Deno.test("taking a share back does not hide what the other person put there", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const bob = await newUser(world, "bob");

  const folder = (await alice.call("files.mkdir", { name: "Handover" })).file;
  const share = (await alice.call("shares.create", {
    fileId: folder.id,
    targetUserId: bob.user.id,
    mode: "edit",
  })).share;
  await bob.call("files.put", {
    files: [{ name: "notes.txt", parentId: folder.id, content: "bob notes" }],
  });

  await alice.call("shares.revoke", { shareId: share.id });

  const after = (await bob.call("files.list")).files;
  const kept = after.find((f: any) => f.name === "notes.txt");
  assert(
    kept,
    "bob keeps his file after a revoke: " +
      JSON.stringify(after.map((f: any) => f.path)),
  );
  equal(kept.path, "/notes.txt", "at the top of his tree");
});

async function makeChat(
  person: any,
  name: string,
  id: string,
  messages: unknown[] = [],
) {
  const content = JSON.stringify({
    app: "yoph-chats",
    version: 2,
    id,
    name,
    icon: { color: "#dd7e6b", emoji: "G" },
    adminId: person.user.id,
    adminName: person.user.displayName,
    createdAt: 1,
    updatedAt: 1,
    messages,
  });
  const made = await person.call("files.put", {
    files: [{ name: id + ".json", app: "yoph-chats", content }],
  });
  assert(
    !made.files[0].error,
    "chat file created: " + JSON.stringify(made.files[0]),
  );
  return made.files[0];
}

Deno.test("chat messages append, list and reply without rewriting the file", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const bob = await newUser(world, "bob");
  const chat = await makeChat(alice, "Test group", "g_test");

  const first = await alice.call("chats.send", {
    fileId: chat.id,
    clientId: "c1",
    text: "Hello",
  });
  assert(!first.error, "first message: " + JSON.stringify(first));
  equal(first.message.text, "Hello", "the text is kept");
  equal(first.message.authorName, "Alice", "the server sets the author");
  equal(first.message.clientId, "c1", "the client id comes back");

  const listed = await alice.call("chats.list");
  equal(listed.chats.length, 1, "the chat is listed");
  equal(listed.chats[0].id, "g_test", "the chat id is the JSON id");
  equal(listed.chats[0].fileId, chat.id, "the file id is separate");
  equal(
    listed.chats[0].lastMessage.text,
    "Hello",
    "the list carries the last message",
  );

  const denied = await bob.call("chats.send", {
    fileId: chat.id,
    text: "nope",
  });
  equal(denied.error.code, 404, "someone outside the chat cannot write");

  await alice.call("shares.create", {
    fileId: chat.id,
    targetUserId: bob.user.id,
    mode: "edit",
  });
  const bobList = await bob.call("chats.list");
  equal(bobList.chats.length, 1, "a member sees the chat");

  const second = await bob.call("chats.send", {
    fileId: chat.id,
    clientId: "c2",
    text: "Hi",
    replyTo: first.message.id,
  });
  equal(second.message.authorName, "Bob", "the second author is Bob");
  equal(second.message.replyTo, first.message.id, "the reply target is stored");

  const initial = await alice.call("chats.messages", {
    fileId: chat.id,
    after: 0,
  });
  equal(initial.messages.length, 2, "both messages come back");
  equal(initial.messages[1].text, "Hi", "in send order");

  const after = await alice.call("chats.messages", {
    fileId: chat.id,
    after: first.message.seq,
  });
  equal(after.messages.length, 1, "after returns only the newer message");
  equal(after.messages[0].text, "Hi", "the newer message is the reply");

  const retry = await alice.call("chats.send", {
    fileId: chat.id,
    clientId: "c1",
    text: "Hello again",
  });
  equal(retry.message.id, first.message.id, "the same client id is idempotent");
  const all = await alice.call("chats.messages", { fileId: chat.id, after: 0 });
  equal(all.messages.length, 2, "a retry does not add a duplicate");

  const raw = await alice.call("files.get", { ids: [chat.id] });
  const saved = JSON.parse(raw.files[0].content);
  equal(saved.messages.length, 0, "the chat file stays metadata only");

  const updated = await alice.call("chats.update", {
    fileId: chat.id,
    name: "Renamed group",
    icon: { color: "#4db6ac", emoji: "R" },
    background: "#f2b880",
  });
  equal(updated.chat.name, "Renamed group", "the admin can rename the chat");
  equal(updated.chat.background, "#f2b880", "the background is stored");
  const renamed = await alice.call("chats.list");
  equal(
    renamed.chats[0].name,
    "Renamed group",
    "the list carries the new name",
  );
  equal(
    renamed.chats[0].background,
    "#f2b880",
    "the list carries the background",
  );
  const deniedUpdate = await bob.call("chats.update", {
    fileId: chat.id,
    name: "Not mine",
  });
  equal(deniedUpdate.error.code, 403, "a member cannot customise the chat");
});

Deno.test("assistant chats stay out of the group chat list", async () => {
  const world = await makeWorld();
  const owner = await newUser(world, "assistantowner");
  const chats = await owner.call("files.mkdir", {
    name: "chats",
    parentId: "",
  });
  const content = JSON.stringify({
    app: "yoph-chats",
    version: 2,
    id: "ai_chat",
    title: "Assistant chat",
    icon: { color: "#dd7e6b", emoji: "A" },
    messages: [{ role: "user", text: "Hello" }],
  });
  const made = await owner.call("files.put", {
    files: [{
      name: "assistant.yophchat",
      parentId: chats.file.id,
      app: "yoph-chats",
      content,
    }],
  });
  const file = made.files[0];
  equal(
    file.path,
    "/chats/assistant.yophchat",
    "the assistant chat lives in /chats",
  );

  const listed = await owner.call("chats.list");
  equal(listed.chats.length, 0, "the assistant chat is not a group chat");
  const refused = await owner.call("chats.send", {
    fileId: file.id,
    text: "wrong app",
  });
  equal(refused.error.code, 404, "group chat actions refuse an assistant chat");
});

Deno.test("a chat file without the app tag is still a chat", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const data = await alice.call("files.mkdir", { name: "data", parentId: "" });
  const chats = await alice.call("files.mkdir", {
    name: "chats",
    parentId: data.file.id,
  });
  const content = JSON.stringify({
    app: "yoph-chats",
    version: 2,
    id: "g_legacy",
    name: "Legacy group",
    icon: { color: "#dd7e6b", emoji: "L" },
    adminId: alice.user.id,
    adminName: alice.user.displayName,
    createdAt: 1,
    updatedAt: 1,
    messages: [],
  });
  const made = await alice.call("files.put", {
    files: [{ name: "g_legacy.json", parentId: chats.file.id, content }],
  });
  const chat = made.files[0];
  equal(chat.path, "/data/chats/g_legacy.json", "the chat keeps its path");

  const listed = await alice.call("chats.list");
  equal(listed.chats.length, 1, "the path marks it as a chat");
  equal(listed.chats[0].id, "g_legacy", "with its JSON id");

  const sent = await alice.call("chats.send", {
    fileId: chat.id,
    text: "Still works.",
  });
  assert(!sent.error, "a message can be sent: " + JSON.stringify(sent));
  equal(sent.message.text, "Still works.", "the message is stored");
});

Deno.test("old chat files migrate their message list once", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const old = [{
    id: "m_old",
    at: 1700000000000,
    authorId: alice.user.id,
    authorName: "Alice",
    authorUsername: "alice",
    kind: "text",
    text: "from the old file",
  }];
  const chat = await makeChat(alice, "Old group", "g_old", old);

  const messages = await alice.call("chats.messages", {
    fileId: chat.id,
    after: 0,
  });
  equal(messages.messages.length, 1, "the old message moved across");
  equal(messages.messages[0].text, "from the old file", "with its text");

  const raw = await alice.call("files.get", { ids: [chat.id] });
  const saved = JSON.parse(raw.files[0].content);
  equal(saved.messages.length, 0, "the old list is cleared from the file");
  equal(saved.version, 2, "the file is marked as the new shape");
});

Deno.test("chat system and AI messages keep their own identity", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "alice");
  const chat = await makeChat(alice, "Helpers", "g_ai");

  const sys = await alice.call("chats.system", {
    fileId: chat.id,
    text: "Alice created the group.",
  });
  equal(sys.message.kind, "system", "system messages are marked");
  equal(sys.message.authorName, "System", "and signed by the system");

  const ai = await alice.call("chats.ai", {
    fileId: chat.id,
    text: "Hello from Yoph AI.",
  });
  equal(ai.message.kind, "ai", "AI messages are marked");
  equal(ai.message.authorId, "ai", "with the AI identity");
  equal(ai.message.avatar.color, "#dd7e6b", "and the accent colour");
});

Deno.test("forms: a fill link accepts answers without exposing the responses", async () => {
  const world = await makeWorld();
  const owner = await newUser(world, "formowner");
  const guest = await newUser(world, "formguest");
  const folder = await owner.call("files.mkdir", {
    name: "Forms",
    parentId: "",
  });
  const content = JSON.stringify({
    app: "yoph-form",
    version: 1,
    title: "Feedback",
    description: "Tell us.",
    accepting: true,
    questions: [{ id: "q1", type: "text", label: "Your name", required: true }],
    responses: [],
  });
  const made = await owner.call("files.put", {
    files: [{
      name: "feedback.yophform",
      parentId: folder.file.id,
      app: "yoph-form",
      content,
    }],
  });
  const fileId = made.files[0].id;

  const link = await owner.call("forms.link", { fileId });
  assert(link.token, "the owner gets a fill token");
  const again = await owner.call("forms.link", { fileId });
  equal(again.token, link.token, "asking again reuses the same token");

  const pub = await world.caller().call("forms.public", { token: link.token });
  equal(pub.form.title, "Feedback", "the public form shows its title");
  equal(pub.form.questions.length, 1, "with its questions");
  assert(
    pub.form.responses === undefined,
    "the public form never exposes responses",
  );

  const missing = await world.caller().call("forms.submit", {
    token: link.token,
    answers: {},
  });
  equal(missing.error.code, 400, "a required answer is enforced");

  const anon = await world.caller().call("forms.submit", {
    token: link.token,
    answers: { q1: "Ada" },
  });
  assert(
    !anon.error,
    "a signed-out person can answer: " + JSON.stringify(anon),
  );
  const signed = await guest.call("forms.submit", {
    token: link.token,
    answers: { q1: "Grace" },
  });
  assert(
    !signed.error,
    "a signed-in person can answer: " + JSON.stringify(signed),
  );

  const got = await owner.call("forms.get", { fileId });
  equal(got.form.responses.length, 2, "the owner sees both responses");
  equal(
    got.form.responses[0].user,
    null,
    "the signed-out response has no account",
  );
  equal(
    got.form.responses[1].user.username,
    "formguest",
    "the signed-in response keeps its author",
  );

  const stranger = await guest.call("forms.get", { fileId });
  equal(stranger.error.code, 404, "a fill link is not a file share");

  const share = await owner.call("shares.create", { fileId, mode: "view" });
  await guest.call("shares.accept", { token: share.link.token });
  const shared = await guest.call("forms.get", { fileId });
  equal(
    shared.access,
    "view",
    "a normal file share opens the responses read only",
  );
  equal(shared.form.responses.length, 2, "with both answers");
});

Deno.test("shares.create repairs a tokenless link from an older row", async () => {
  const world = await makeWorld();
  const owner = await newUser(world, "repairer");
  const made = await owner.call("files.put", {
    files: [{ name: "old.txt", parentId: "", content: "old" }],
  });
  const fileId = made.files[0].id;
  await world.pg.query(
    "insert into shares (id, file_id, owner_id, mode, token) values ('old-share', $1, $2, 'view', null)",
    [fileId, owner.user.id],
  );
  const link = await owner.call("shares.create", { fileId, mode: "view" });
  assert(link.link.token, "the existing row gets a token");
  const peek = await world.caller().call("shares.peek", {
    token: link.link.token,
  });
  equal(peek.file.name, "old.txt", "the repaired token resolves to the file");
});

async function fixedUser(
  world: Awaited<ReturnType<typeof makeWorld>>,
  id: string,
  username: string,
) {
  await world.db.query(
    "insert into users (id, username, display_name, salt, hash) values ($1, $2, $3, $4, $5)",
    [
      id,
      username,
      username[0].toUpperCase() + username.slice(1),
      "salt",
      "hash",
    ],
  );
  const token = await world.api.store.createSession(id, "test");
  return { token, user: { id, username }, call: world.caller(token).call };
}

Deno.test("admin: owner is permanent, other admins can be added and removed", async () => {
  const world = await makeWorld();
  const owner = await fixedUser(world, ADMIN_USER_ID, "yoph");
  const person = await newUser(world, "helper");

  const session = await owner.call("auth.session");
  equal(session.admin, true, "the fixed owner id is an admin");
  const users = await owner.call("admin.users");
  assert(
    users.users.some((row: any) => row.user.id === person.user.id),
    "the admin sees every account",
  );

  const refused = await person.call("admin.users");
  equal(
    refused.error.code,
    403,
    "a normal account cannot open the admin panel",
  );

  const added = await owner.call("admin.admins.add", { username: "helper" });
  assert(
    !added.error,
    "the owner can add another admin: " + JSON.stringify(added),
  );
  const helperSession = await person.call("auth.session");
  equal(helperSession.admin, true, "the new admin gets the flag immediately");
  const helperUsers = await person.call("admin.users");
  assert(helperUsers.users, "the new admin can read accounts");

  const permanent = await owner.call("admin.admins.remove", {
    userId: ADMIN_USER_ID,
  });
  equal(permanent.error.code, 403, "the fixed owner cannot be removed");

  const removed = await owner.call("admin.admins.remove", {
    userId: person.user.id,
  });
  assert(!removed.error, "an added admin can be removed");
  const after = await person.call("admin.users");
  equal(after.error.code, 403, "removal takes effect immediately");
});

Deno.test("an admin can take the site offline until an end time", async () => {
  const world = await makeWorld();
  const owner = await fixedUser(world, ADMIN_USER_ID, "yoph");
  const person = await newUser(world, "visitor");

  const refused = await person.call("admin.status.save", {
    offline: true,
    message: "Back soon",
    until: new Date(Date.now() + 3600000).toISOString(),
  });
  equal(refused.error.code, 403, "only an admin can change the outage");

  const past = await owner.call("admin.status.save", {
    offline: true,
    message: "Back soon",
    until: new Date(Date.now() - 60000).toISOString(),
  });
  equal(past.error.code, 400, "the end time must be in the future");

  const until = new Date(Date.now() + 3600000).toISOString();
  const saved = await owner.call("admin.status.save", {
    offline: true,
    message: "We are moving the database.",
    until,
  });
  assert(!saved.error, "the admin can save an outage: " + JSON.stringify(saved));
  equal(saved.offline, true, "the saved status is offline");

  const publicStatus = await world.caller().call("status.get");
  equal(publicStatus.offline, true, "the public page sees the outage");
  equal(publicStatus.message, "We are moving the database.", "with its message");
  equal(publicStatus.until, until, "and its end time");

  /* A page learns the state from the call it already makes. */
  const publicHealth = await world.caller().call("health");
  equal(publicHealth.offline, true, "health carries the outage too");
  equal(publicHealth.message, "We are moving the database.", "with the same message");
  equal(publicHealth.until, until, "and the same end time");

  await world.pg.query("update service_status set until = now() - interval '1 minute' where id = 'service'");
  const expired = await world.caller().call("status.get");
  equal(expired.offline, false, "the site returns by itself after the end time");

  const back = await owner.call("admin.status.save", { offline: false, message: "", until: "" });
  assert(!back.error, "the admin can bring the site back");
  equal((await world.caller().call("status.get")).offline, false, "it stays online");
  equal((await world.caller().call("health")).offline, false, "and health says so too");
});

Deno.test("admin: files and chats are readable without a share", async () => {
  const world = await makeWorld();
  const owner = await fixedUser(world, ADMIN_USER_ID, "yoph");
  const person = await newUser(world, "debugme");

  const data = await person.call("files.mkdir", { name: "data", parentId: "" });
  const chats = await person.call("files.mkdir", {
    name: "chats",
    parentId: data.file.id,
  });
  const chat = await person.call("files.put", {
    files: [{
      name: "debug.yophchat",
      parentId: chats.file.id,
      app: "yoph-chats",
      content: JSON.stringify({
        app: "yoph-chats",
        version: 2,
        name: "Debug chat",
        messages: [],
      }),
    }],
  });
  const chatId = chat.files[0].id;
  await person.call("chats.send", {
    fileId: chatId,
    text: "only for debugging",
  });

  const files = await owner.call("admin.files", { userId: person.user.id });
  assert(
    files.files.some((row: any) => row.id === chatId),
    "the admin sees the account files",
  );
  const opened = await owner.call("admin.file", { fileId: chatId });
  assert(/Debug chat/.test(opened.content), "the admin can read file contents");

  const chatList = await owner.call("admin.chats", { userId: person.user.id });
  const listed = chatList.chats.find((row: any) => row.id === chatId);
  assert(listed, "the admin sees the account chats");
  equal(listed.messageCount, 1, "the chat count comes from the message table");

  const messages = await owner.call("admin.chat", { fileId: chatId });
  equal(messages.format, "group", "a group chat is marked as such");
  equal(
    messages.messages[0].text,
    "only for debugging",
    "the admin reads the message",
  );
  equal(messages.file.access, "owner", "admin access is not a share");

  const refused = await person.call("admin.files", { userId: person.user.id });
  equal(
    refused.error.code,
    403,
    "a normal account cannot use the debug reader",
  );
});

Deno.test("popup: users see it once, edits do not repeat, delete stops it", async () => {
  const world = await makeWorld();
  const owner = await fixedUser(world, ADMIN_USER_ID, "yoph");
  const one = await newUser(world, "popone");
  const two = await newUser(world, "poptwo");

  const made = await owner.call("admin.popup.save", {
    title: "Maintenance",
    body: "Back at six.",
  });
  assert(made.popup.id, "the admin creates a popup");
  const first = await one.call("popup.current");
  equal(first.popup.title, "Maintenance", "a signed-in user receives it");
  equal(first.popup.body, "Back at six.", "the contents travel with it");

  await one.call("popup.dismiss", { id: made.popup.id });
  const again = await one.call("popup.current");
  equal(again.popup, null, "a dismissed popup does not return");

  const second = await two.call("popup.current");
  equal(
    second.popup.title,
    "Maintenance",
    "another user still sees the live popup",
  );

  await owner.call("admin.popup.save", {
    title: "Updated",
    body: "New words.",
  });
  const dismissedAgain = await one.call("popup.current");
  equal(
    dismissedAgain.popup,
    null,
    "editing the same popup does not show it again",
  );
  const updated = await two.call("popup.current");
  equal(
    updated.popup.title,
    "Updated",
    "a user who has not dismissed sees the edit",
  );

  const status = await owner.call("admin.popup.get");
  equal(status.dismissed, 1, "the admin sees how many dismissed it");

  const fresh = await owner.call("admin.popup.save", {
    title: "New one",
    body: "Again.",
    newPopup: true,
  });
  assert(fresh.popup.id !== made.popup.id, "a new popup gets a new id");
  const afterNew = await one.call("popup.current");
  equal(
    afterNew.popup.title,
    "New one",
    "even a previous dismisser sees a new popup",
  );

  await owner.call("admin.popup.delete");
  equal(
    (await one.call("popup.current")).popup,
    null,
    "deleting stops it for everyone",
  );
  equal(
    (await two.call("popup.current")).popup,
    null,
    "including people who never dismissed it",
  );

  const anonymous = await world.caller().call("popup.current");
  equal(anonymous.error.code, 401, "popups need a signed-in user");
  const refused = await one.call("admin.popup.get");
  equal(refused.error.code, 403, "only admins can edit popups");
});

Deno.test("an image data URL is sized by its decoded bytes, not its envelope", async () => {
  const world = await makeWorld();
  const person = await newUser(world, "ansel");
  /* 8 MB of bytes becomes a data URL over 10 MB. The old check counted the
     base64 text and refused an image that is inside the 15 MB file limit. */
  const bytes = new Uint8Array(8 * 1024 * 1024);
  bytes.fill(65);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  const content = "data:image/png;base64," + btoa(binary);
  const made = await person.call("files.put", {
    files: [{ name: "large.png", parentId: "", app: "", mime: "image/png", content }],
  });
  const file = made.files[0];
  assert(!file.error, "the image was written: " + JSON.stringify(file));
  const listed = await person.call("files.list");
  const row = listed.files.find((item: any) => item.id === file.id);
  equal(row.size, bytes.length, "the row records the decoded image size");
});

Deno.test("files over the threshold go to Drive and come back through the API", async () => {
  const remote = new Map<string, { name: string; mime: string; base64: string }>();
  let deletes = 0;
  const server = Deno.serve({ port: 0 }, async (req) => {
    const body = await req.json();
    if (body.action === "drive.put") {
      const id = "d_" + (remote.size + 1);
      remote.set(id, { name: body.name, mime: body.mime, base64: body.base64 });
      return Response.json({ ok: true, file: { id, name: body.name, mime: body.mime, size: 0 } });
    }
    if (body.action === "drive.get") {
      const file = remote.get(body.id);
      if (!file) return Response.json({ error: { message: "gone" } });
      return Response.json({ ok: true, file: { id: body.id, ...file, size: 0 } });
    }
    if (body.action === "drive.delete") {
      deletes += 1;
      remote.delete(body.id);
      return Response.json({ ok: true });
    }
    return Response.json({ error: { message: "unknown" } });
  });
  const port = (server.addr as Deno.NetAddr).port;
  try {
    const world = await makeWorld({ driveUrl: `http://localhost:${port}/`, driveKey: "drive-test" });
    const person = await newUser(world, "dorothea");
    const text = "d".repeat(4 * 1024 * 1024);
    const made = await person.call("files.put", {
      files: [{ name: "large.txt", parentId: "", content: text, mime: "text/plain" }],
    });
    const file = made.files[0];
    assert(!file.error, "the file was written: " + JSON.stringify(file));
    equal(file.storage, "drive", "a file over 3 MB is indexed as a Drive file");
    equal(remote.size, 1, "the bytes went to the Drive tier");

    const listed = await person.call("files.list", { content: true });
    const row = listed.files.find((item: any) => item.id === file.id);
    equal(row.content, undefined, "a Drive file is not inlined in the list");
    equal(row.storage, "drive", "the index says where the file lives");

    const got = await person.call("files.get", { ids: [file.id] });
    equal(got.files[0].content, text, "the API proxies the Drive bytes back");

    await person.call("files.delete", { ids: [file.id] });
    equal(deletes, 1, "deleting the index also trashes the Drive file");

    const second = await person.call("files.put", {
      files: [{ name: "second.txt", parentId: "", content: text, mime: "text/plain" }],
    });
    assert(!second.files[0].error, "the second file was written");
    equal(second.files[0].storage, "drive", "the second file also uses Drive");
    await person.call("account.delete", { password: "testing1234" });
    equal(deletes, 2, "deleting the account trashes its Drive files");
    equal(remote.size, 0, "no Drive files are left behind");
  } finally {
    await server.shutdown();
  }
});

Deno.test("a picture is fetched by link, once, and not inlined in the tree", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "piclinks");
  const bytes = new TextEncoder().encode("RIFFxxxxWEBP");
  const content = "data:image/webp;base64," + bytesToBase64(bytes);

  const put = await alice.call("files.put", { files: [{ name: "shot.webp", content }] });
  const image = put.files[0];
  assert(!image.error, "the picture was stored: " + JSON.stringify(image));

  /* The tree carries text, not base64: a picture is left for the link. */
  const tree = await alice.call("files.list", { content: true });
  const listed = tree.files.find((file: any) => String(file.id) === String(image.id));
  assert(listed, "the picture is in the tree");
  equal(listed.content, undefined, "the picture does not ride along with the tree");

  const links = await alice.call("files.links", { ids: [image.id] });
  equal(links.files.length, 1, "a link came back");
  const link = links.files[0];
  equal(link.mime, "image/webp", "the link says what the bytes are");
  assert(link.path.includes("action=files.raw"), "the link points at the raw route");

  /* The raw route reads the signature, not a session: an <img> sends none. */
  const params = new URLSearchParams(link.path);
  const raw = await world.caller("").call("files.raw", {
    id: params.get("id"), exp: params.get("exp"), sig: params.get("sig"),
  });
  assert(raw instanceof RawReply, "the reply is bytes");
  equal(raw.mime, "image/webp", "the reply keeps the picture's type");
  equal(raw.etag, "r" + String(image.rev || 1), "the reply carries the revision");
  equal(raw.bytes.length, bytes.length, "the bytes are the file, not base64");
  equal(new TextDecoder().decode(raw.bytes), "RIFFxxxxWEBP", "the bytes decode to the file");

  /* A stranger's guess at the id is worth nothing without the signature. */
  const forged = await world.caller("").call("files.raw", {
    id: params.get("id"), exp: params.get("exp"), sig: "0".repeat(64),
  });
  equal(forged.error.code, 403, "a wrong signature is refused");

  const expired = await world.caller("").call("files.raw", {
    id: params.get("id"), exp: String(Math.floor(Date.now() / 1000) - 10), sig: params.get("sig"),
  });
  equal(expired.error.code, 403, "an expired link is refused");

  /* Text is not a picture: it travels in the reply, as it always did. */
  const text = await alice.call("files.put", { files: [{ name: "note.txt", content: "hello" }] });
  const textLinks = await alice.call("files.links", { ids: [text.files[0].id] });
  equal(textLinks.files.length, 0, "a text file needs no link");
  const treeAgain = await alice.call("files.list", { content: true });
  const note = treeAgain.files.find((file: any) => String(file.id) === String(text.files[0].id));
  equal(note.content, "hello", "text still rides along");
});

Deno.test("a chat image is readable by members and removed with its file", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "irene");
  const bob = await newUser(world, "james");
  const chat = await makeChat(alice, "Pictures", "g_pictures");
  await alice.call("shares.create", {
    fileId: chat.id,
    targetUserId: bob.user.id,
    mode: "edit",
  });

  const content = "data:image/webp;base64," + btoa("RIFFxxxxWEBP");
  const uploaded = await alice.call("files.put", {
    files: [{ name: "photo.webp", parentId: "", content, mime: "image/webp" }],
  });
  const image = uploaded.files[0];
  assert(!image.error, "image uploaded: " + JSON.stringify(image));

  const sent = await alice.call("chats.send", {
    fileId: chat.id,
    kind: "image",
    clientId: "img1",
    file: { name: "photo.webp", fileId: image.id, path: image.path, mime: "image/webp", size: 12, image: true },
  });
  assert(!sent.error, "image message: " + JSON.stringify(sent));
  equal(sent.message.kind, "image", "the message keeps its image kind");
  const stored = await world.pg.query<{ kind: string }>(
    "select jsonb_typeof(file) as kind from chat_messages where id = $1",
    [sent.message.id],
  );
  equal(stored.rows[0].kind, "object", "the image attachment is a JSON object");

  const got = await bob.call("files.get", { ids: [image.id] });
  equal(got.files[0].content, content, "a chat member can fetch the image");

  const removed = await bob.call("chats.messages", {
    fileId: chat.id,
    after: 0,
    knownIds: [sent.message.id],
  });
  equal(removed.removed.length, 0, "the message is still there before deletion");

  await alice.call("files.delete", { ids: [image.id] });
  const after = await bob.call("chats.messages", {
    fileId: chat.id,
    after: 0,
    knownIds: [sent.message.id],
  });
  equal(after.removed[0], sent.message.id, "deleting the image removes its message");
});

Deno.test("legacy string image attachments are migrated and removed", async () => {
  const world = await makeWorld();
  const alice = await newUser(world, "legacy");
  const chat = await makeChat(alice, "Legacy pictures", "g_legacy");
  const content = "data:image/png;base64," + btoa("PNGDATA");
  const uploaded = await alice.call("files.put", {
    files: [{ name: "old.png", parentId: "", content, mime: "image/png" }],
  });
  const image = uploaded.files[0];
  const sent = await alice.call("chats.send", {
    fileId: chat.id,
    kind: "image",
    file: { name: "old.png", fileId: image.id, path: image.path, mime: "image/png", size: 7, image: true },
  });
  assert(!sent.error, "legacy image message: " + JSON.stringify(sent));

  await world.pg.query(
    "update chat_messages set file = to_jsonb(file::text) where id = $1",
    [sent.message.id],
  );
  await world.pg.exec(await Deno.readTextFile(
    new URL("../../migrations/20261209000000_chat_file_json.sql", import.meta.url),
  ));
  const stored = await world.pg.query<{ kind: string }>(
    "select jsonb_typeof(file) as kind from chat_messages where id = $1",
    [sent.message.id],
  );
  equal(stored.rows[0].kind, "object", "the old string attachment is migrated");

  await alice.call("files.delete", { ids: [image.id] });
  const after = await alice.call("chats.messages", {
    fileId: chat.id,
    after: 0,
    knownIds: [sent.message.id],
  });
  equal(after.removed[0], sent.message.id, "the migrated image message is removed");
});
