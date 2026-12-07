import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, open, readFile, readdir, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { importComposerSelection, referenceComposerFiles } from "../electron/main/composer-file-references.ts";
import { consumeComposerPickerSelection, rememberComposerPickerSelection } from "../electron/main/composer-picker.ts";
import { preparePromptAttachments, appendPromptFallbackPaths } from "../electron/main/prompt-attachments.ts";
import { composerByteTransferIssue } from "../src/lib/composer-drop.ts";

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "vlog-picker-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  const data = join(root, "data"), project = join(root, "project");
  await Promise.all([data, project].map(path => mkdir(path)));
  const video = join(root, "trip 中文.MOV"), audio = join(root, "music.mp3");
  for (const path of [video, audio]) {
    const file = await open(path, "wx");
    await file.truncate(2 * 1024 * 1024 * 1024 + 1);
    await file.close();
  }
  return { root, data, project, video, audio };
}

function handler(data, sessions) {
  const source = readFileSync(new URL("../electron/main/ipc/workspace-ipc.ts", import.meta.url), "utf8");
  const tree = ts.createSourceFile("workspace.ts", source, ts.ScriptTarget.Latest, true);
  let callback;
  function visit(node) {
    if (ts.isCallExpression(node) && node.arguments[0]?.getText(tree) === "IPC.invoke.composerImportFiles") callback = node.arguments[1];
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(callback);
  const code = ts.transpileModule(`(${callback.getText(tree)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const host = { call: async (method, input) => {
    assert.equal(method, "session.get"); assert.equal(input.messageLimit, 1);
    return { session: sessions[input.id] };
  } };
  return vm.runInNewContext(code, {
    host, dataDir: data, importComposerSelection, referenceComposerFiles, consumeComposerPickerSelection,
    assertMainWindowSender: event => assert.equal(event.sender.id, 7, "main window required"),
    ErrorCodes: { NOT_FOUND: "NOT_FOUND", INVALID_ARGUMENT: "INVALID_ARGUMENT" },
  });
}

const sender = { sender: { id: 7 } };
test("native media picker -> sender/session admission -> metadata -> @path prompt, without media copies", async t => {
  const { data, project, video, audio } = await fixture(t);
  const admit = handler(data, { source: { projectPath: project } });
  const input = { sessionId: "source", token: rememberComposerPickerSelection([video, audio], 7) };
  const { files } = await admit(sender, input);
  assert.deepEqual(files.map(file => file.path), [video, audio]);
  assert.deepEqual(files.map(file => file.mimeType), ["video/quicktime", "audio/mpeg"]);
  assert.ok(files.every(file => file.localReference && file.size === 2147483649));
  assert.deepEqual(await readdir(data), ["composer-file-references"]);
  for (const file of files) {
    const record = JSON.parse(await readFile(join(data, "composer-file-references", file.localReference + ".json"), "utf8"));
    assert.equal(record.sessionId, "source"); assert.equal(record.projectPath, project);
  }
  const prepared = await preparePromptAttachments(data, "source", project, files, true, "Make a Vlog");
  assert.ok(prepared.every(item => item.message.kind === "file" && !item.inlineData));
  const prompt = appendPromptFallbackPaths("Make a Vlog", prepared);
  for (const path of [video, audio]) assert.ok(prompt.includes(path));
  assert.ok(prompt.includes("2147483649 bytes"));
  await assert.rejects(admit(sender, input), /selection is unavailable/);
  await assert.rejects(preparePromptAttachments(data, "source", project, files.map(file => ({ ...file, localReference: undefined })), true, "Inspect"), /outside the session roots/);
  await assert.rejects(preparePromptAttachments(data, "source", project, [{ ...files[0], path: audio }], false, "Inspect"), /does not belong/);
  await rename(video, video + ".moved");
  await symlink(video + ".moved", video);
  await assert.rejects(preparePromptAttachments(data, "source", project, files, false, "Inspect"), /Referenced file is unavailable/);
});

test("picker caps metadata at 50, retains the 20-file clipboard cap and refuses invalid/remote sources", async t => {
  const { root, data, project, video } = await fixture(t);
  const admit = handler(data, { source: { projectPath: project }, remote: { projectPath: project, remoteWorkspace: {} }, unbound: {} });
  await assert.rejects(admit(sender, { sessionId: "source", token: "forged", paths: [video] }), /token is invalid/);
  const wrongSender = rememberComposerPickerSelection([video], 8);
  await assert.rejects(admit(sender, { sessionId: "source", token: wrongSender }), /selection is unavailable/);
  await assert.rejects(admit(sender, { sessionId: "remote", token: rememberComposerPickerSelection([video], 7) }), /require a local session/);
  await assert.rejects(admit(sender, { sessionId: "deleted", token: rememberComposerPickerSelection([video], 7) }), /session not found/);
  await assert.rejects(importComposerSelection(data, "source", project, [root]), /not a regular file/);
  await assert.rejects(importComposerSelection(data, "source", project, ["relative.mp4"]), /must be absolute/);
  await assert.rejects(importComposerSelection(data, "source", video, [video]), /local project directory/);
  await assert.rejects(importComposerSelection(data, "source", project, Array(51).fill(video)), /maximum 50/);
  await assert.rejects(referenceComposerFiles(data, "source", project, Array(21).fill(video)), /maximum 20/);
  const files = await importComposerSelection(data, "source", project, Array(50).fill(video));
  assert.equal(files.length, 50);
  assert.equal(new Set(files.map(file => file.localReference)).size, 50);
});

test("mixed picker preserves order, legacy images/text copy and ordinary .ts is not a media reference", async t => {
  const { root, data, project, video, audio } = await fixture(t);
  const text = join(root, "notes.txt"), image = join(root, "still.png"), code = join(root, "source.ts");
  await writeFile(text, "shot notes"); await writeFile(image, Buffer.from([137, 80, 78, 71])); await writeFile(code, "export {};");
  const paths = [video, text, image, audio, code];
  const files = await importComposerSelection(data, "source", project, paths);
  assert.deepEqual(files.map(file => file.kind), ["file", "file", "image", "file", "file"]);
  assert.ok(files[0].localReference); assert.ok(files[3].localReference);
  for (const index of [1, 2, 4]) {
    assert.equal(files[index].localReference, undefined);
    assert.notEqual(files[index].path, paths[index]);
    assert.deepEqual(await readFile(files[index].path), await readFile(paths[index]));
  }
  const oversized = join(root, "large.txt");
  const file = await open(oversized, "w"); await file.truncate(64 * 1024 * 1024 + 1); await file.close();
  await assert.rejects(importComposerSelection(data, "source", project, [oversized]), /too large/);
});

test("drop and byte paste admission runs before buffers and explains picker alternative", () => {
  assert.equal(composerByteTransferIssue([{ size: 64 * 1024 * 1024 }, { size: 64 * 1024 * 1024 }]), null);
  assert.equal(composerByteTransferIssue([{ size: 64 * 1024 * 1024 + 1 }]), "file");
  assert.equal(composerByteTransferIssue(Array(3).fill({ size: 64 * 1024 * 1024 })), "total");
  assert.equal(composerByteTransferIssue(Array(21).fill({ size: 1 })), "count");
  const source = readFileSync(new URL("../src/features/chat/composer/hooks/useComposerAttachments.ts", import.meta.url), "utf8");
  const drop = source.split("const attachDroppedItems =")[1];
  assert.ok(drop.indexOf("composerByteTransferIssue") < drop.indexOf("arrayBuffer()"));
  const paste = source.split("const payload = native")[0];
  assert.match(paste, /if \(!native && composerByteTransferIssue\(files\)\)/);
});


test("native dialog completion retains its source draft owner and never adopts a changed home project", async () => {
  const source = readFileSync(new URL("../src/features/chat/composer/hooks/useComposerAttachments.ts", import.meta.url), "utf8");
  const tree = ts.createSourceFile("hook.ts", source, ts.ScriptTarget.Latest, true);
  let callback;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "pickAndAttach") callback = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(tree); assert.ok(callback);
  const code = ts.transpileModule(`(${callback.getText(tree)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const activeSessionId of ["source", null]) {
    const gate = Promise.withResolvers();
    const current = { activeSessionId, workspace: { path: "/original" } };
    const calls = [], writes = [], applied = [];
    const select = vm.runInNewContext(code, {
      pickerInFlight: { current: false }, isInputBlocked: false, setPasting() {},
      activeSessionId, draftKey: activeSessionId ?? "home", snapshotReferences: () => [],
      draft: { ref: { current: null }, valueRef: { current: "Vlog " }, applyEditorDraft: (...args) => applied.push(args) },
      useAppStore: { getState: () => current },
      api: { pickFiles: () => gate.promise, importFiles: async (sessionId, token) => {
        calls.push({ sessionId, token });
        return { files: [{ path: "/native/scene.mp4", name: "scene.mp4", kind: "file", size: 2147483649, localReference: "native-id" }] };
      } },
      materializeDraftSession: () => assert.fail("changed home project must not acquire a new session"),
      nextChipToken: () => "X", createFileReference: (path, name, sessionId, metadata) => ({ path, name, sessionId, ...metadata }),
      writeComposerDraft: (sessionId, snapshot) => writes.push({ sessionId, snapshot }), draftFileReference: file => file,
      HOME_DRAFT_KEY: "home", deleteComposerDraft() {}, showToast() {}, t: key => key,
      showErrorToast: error => assert.fail(error.message),
    });
    const pending = select();
    current.activeSessionId = "destination"; current.workspace.path = "/destination";
    gate.resolve({ canceled: false, token: "native-token" });
    await pending;
    assert.equal(applied.length, 0);
    if (activeSessionId) {
      assert.equal(calls[0].sessionId, "source"); assert.equal(writes[0].sessionId, "source");
      assert.equal(writes[0].snapshot.fileReferences[0].localReference, "native-id");
      assert.equal(writes[0].snapshot.fileReferences[0].size, 2147483649);
    } else { assert.equal(calls.length, 0); assert.equal(writes.length, 0); }
  }
});


test("home media picker binds large references to its own projectless session through prompt dispatch", async t => {
  const { data, video, audio, project } = await fixture(t);
  const admit = handler(data, { home: {}, other: {}, remote: { remoteWorkspace: {} } });
  const { files } = await admit(sender, { sessionId: "home", token: rememberComposerPickerSelection([video, audio], 7) });
  assert.equal(files.length, 2);
  assert.ok(files.every(file => file.localReference && file.size === 2147483649));
  assert.deepEqual(await readdir(data), ["composer-file-references"]);
  const [prepared] = await preparePromptAttachments(data, "home", undefined, [files[0]], false, "Edit this");
  assert.equal(prepared.inlineData, undefined);
  assert.equal(prepared.message.size, 2147483649);
  assert.ok(appendPromptFallbackPaths("Edit this", [prepared]).includes(video));
  await assert.rejects(preparePromptAttachments(data, "other", undefined, files, false, "Inspect"), /does not belong/);
  await assert.rejects(preparePromptAttachments(data, "home", project, files, false, "Inspect"), /does not belong/);
  await assert.rejects(preparePromptAttachments(data, "home", undefined, files, false, "Inspect", true), /remote/);
  await assert.rejects(admit(sender, { sessionId: "remote", token: rememberComposerPickerSelection([video], 7) }), /local/);
});

test("home mixed media import retains order, bounded images/text and session-owned live references", async t => {
  const { root, data, video, audio } = await fixture(t);
  const text = join(root, "notes.txt"), image = join(root, "still.png");
  await writeFile(text, "notes"); await writeFile(image, Buffer.from([137, 80, 78, 71]));
  const files = await importComposerSelection(data, "home", undefined, [video, text, image, audio]);
  assert.deepEqual(files.map(file => file.kind), ["file", "file", "image", "file"]);
  assert.ok(files[0].localReference && files[3].localReference);
  assert.equal(files[1].localReference, undefined); assert.equal(files[2].localReference, undefined);
  assert.notEqual(files[1].path, text); assert.notEqual(files[2].path, image);
  for (const file of [files[0], files[3]]) {
    const record = JSON.parse(await readFile(join(data, "composer-file-references", file.localReference + ".json"), "utf8"));
    assert.equal(record.version, 2); assert.equal(record.scope, "session"); assert.equal(record.sessionId, "home");
    assert.equal(record.projectPath, undefined);
  }
  await writeFile(audio, "changed");
  const [prepared] = await preparePromptAttachments(data, "home", undefined, [files[3]], true, "Inspect");
  assert.equal(prepared.message.size, 7);
  await rename(video, video + ".moved"); await symlink(video + ".moved", video);
  await assert.rejects(preparePromptAttachments(data, "home", undefined, [files[0]], false, "Inspect"), /Referenced file is unavailable/);
});


test("a remote context cannot dispatch an otherwise valid local-project reference", async t => {
  const { data, project, video } = await fixture(t);
  const files = await importComposerSelection(data, "source", project, [video]);
  await assert.rejects(preparePromptAttachments(data, "source", project, files, false, "Inspect", true), /remote/);
  const source = readFileSync(new URL("../electron/main/ipc/agent-ipc.ts", import.meta.url), "utf8");
  const tree = ts.createSourceFile("agent.ts", source, ts.ScriptTarget.Latest, true);
  const remoteArguments = [];
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === "preparePromptAttachments") {
      remoteArguments.push(node.arguments[6]?.getText(tree));
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.deepEqual(remoteArguments, ["Boolean(context.remoteWorkspace)", "Boolean(session.remoteWorkspace)"]);
});

test("canceling or double-clicking the home picker never creates a session or imports files", async () => {
  const source = readFileSync(new URL("../src/features/chat/composer/hooks/useComposerAttachments.ts", import.meta.url), "utf8");
  const tree = ts.createSourceFile("hook.ts", source, ts.ScriptTarget.Latest, true);
  let callback;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "pickAndAttach") callback = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(tree);
  const code = ts.transpileModule(`(${callback.getText(tree)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const gate = Promise.withResolvers(); let picks = 0;
  const inFlight = { current: false };
  const select = vm.runInNewContext(code, {
    pickerInFlight: inFlight, isInputBlocked: false, setPasting() {}, activeSessionId: undefined,
    draftKey: "home", snapshotReferences: () => [],
    draft: { ref: { current: null }, valueRef: { current: "Edit " } },
    useAppStore: { getState: () => ({ workspace: null }) },
    api: { pickFiles: () => { picks++; return gate.promise; }, importFiles: () => assert.fail("canceled picker imported") },
    materializeDraftSession: () => assert.fail("canceled picker created a session"),
    showErrorToast: error => assert.fail(error.message),
  });
  const first = select(); await select(); assert.equal(picks, 1);
  gate.resolve({ canceled: true }); await first; assert.equal(inFlight.current, false);
});
