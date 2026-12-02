import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
test("Work workspace user path: four steps, one local write, nonblocking question, dock, suggestions and retained legacy publication", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "work-workspace-ui-"));
  await mkdir(join(temp, "home"));
  const source = await readFile(join(root, "apps/desktop/test/work-stepper-workspace-fixture.tsx"), "utf8");
  await build({
    stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "work-stepper-workspace-fixture.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"), i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing desktop build styles are required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{height:100%;margin:0} .fixture-shell{height:100%;display:flex;flex-direction:column;min-height:0}.fixture-chrome{height:46px;flex:none;padding:12px 24px;font-size:12px;color:var(--ds-text-faint);box-sizing:border-box}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_details, cb) => cb({ cancel: true }));
  const errors = [];
  win.webContents.on("console-message", event => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    if (process.env.NEXCUT_TARGETED_ONLY === "1") {
      await win.loadFile(path.join(__dirname, "index.html"));
      if (process.env.NEXCUT_TOPIC_VISUAL === "1") {
        win.webContents.debugger.attach("1.3");const layouts=[];
        for(const width of [1280,390]){
          await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:width===390});
          const layout=await win.webContents.executeJavaScript('window.topicCandidatesScene("zh-CN")');
          if(layout.overflow||layout.candidates!==3||layout.headers||layout.prompts)throw Error(JSON.stringify(layout));layouts.push(layout);
          const shot=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(__dirname,'topic-candidates-'+width+'.png'),Buffer.from(shot.data,'base64'));
        }
        fs.writeFileSync(path.join(__dirname,'topic-candidates-layout.json'),JSON.stringify(layouts,null,2));
        if(errors.length)throw Error(JSON.stringify(errors));console.log("WORK_WORKSPACE_PROBE "+JSON.stringify({layouts,paidTaskSubmitted:false}));app.exit(0);return;
      }
      const result = await win.webContents.executeJavaScript("window.probe()");
      if (errors.length) throw Error(JSON.stringify(errors));
      console.log("WORK_WORKSPACE_PROBE " + JSON.stringify(result)); app.exit(0); return;
    }
    win.webContents.debugger.attach("1.3");
    const metrics = [];
    const measure = async (label, open) => {
      const m = await win.webContents.executeJavaScript(\`(() => {
        const rect = selector => { const r = document.querySelector(selector)?.getBoundingClientRect(); return r ? { top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height } : null; };
        const sheet = document.querySelector('.work-script-sheet'), body = document.querySelector('.work-script-body');
        const title = document.querySelector('.work-title'), titleRect = title.getBoundingClientRect();
        const titleVisible = title.contains(document.elementFromPoint(titleRect.x + titleRect.width/2, titleRect.y + titleRect.height/2));
        const done=document.querySelector('.work-stepper li[data-status="done"] .btn'),idle=document.querySelector('.work-stepper li[data-status="idle"]:not([data-active="true"]) .btn');
        return { completedHighlight:done&&idle?{done:getComputedStyle(done).backgroundColor,idle:getComputedStyle(idle).backgroundColor,weight:getComputedStyle(done.querySelector('.work-step-label')).fontWeight}:null, titleVisible, duplicateToggle:!!document.querySelector('.work-header [data-action="open-work-discussion"], .cf-project-agent.is-open [data-action="open-work-discussion"]'), collapsedRail:rect('.cf-project-agent.is-collapsed'), railButtons:document.querySelectorAll('.cf-project-agent.is-collapsed [data-action="open-work-discussion"]').length, deleteInContent:!!document.querySelector('.work-main > .work-header .danger'), viewport:{width:innerWidth,height:innerHeight}, rootWidth:document.documentElement.scrollWidth,
          chrome:rect('.main-titlebar'), discussion:rect('[data-work-discussion-toggle]'),
          header:rect('.work-header'), title:rect('.work-title'), back:rect('[data-action="project-back"]'),
          stage:rect('.work-stage-scroll'), footer:rect('.work-stage-footer'), main:rect('.work-main'),
          workspace:rect('.work-workspace'), stepper:rect('.work-stepper'), sheet:rect('.work-script-sheet'), body:rect('.work-script-body'),
          overflow:[...document.querySelectorAll('.work-header,.work-stepper,.work-stepper .btn,.work-stage-scroll,.work-stage-footer,.work-script,.work-writing-settings,.cf-project-agent-panel')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>({className:n.className,scrollWidth:n.scrollWidth,clientWidth:n.clientWidth})),
          actionsInForm:!!document.querySelector('.work-input-panel [data-stage-actions] [data-action="work-write-script"]'), actionsPosition:getComputedStyle(document.querySelector('.work-stage-footer')).position,
          input:rect('.work-input-panel'), output:rect('.work-output-panel'), formBackground:getComputedStyle(document.querySelector('.work-input-panel')).backgroundColor,
          disabled:document.querySelector('[data-action="project-quick-review"]').disabled,
          panel:rect('.cf-project-agent-panel'), pane:rect('.session-pane'), composer:rect('.composer-dock'),
          bodyBackground:getComputedStyle(body).backgroundColor, sheetBackground:getComputedStyle(sheet).backgroundColor };
      })()\`);
      const fail = message => { throw new Error(label + ': ' + message + ' ' + JSON.stringify(m)); };
      if (m.header.top < 0 || m.header.height > 47 || m.title.top < m.header.top || m.title.bottom > m.header.bottom + 1 || m.back.top < m.header.top) fail('Compact header/title clipped');
      if (m.completedHighlight && (m.completedHighlight.done === m.completedHighlight.idle || Number(m.completedHighlight.weight) < 600)) fail('Completed stage not distinguished');
      if (m.completedHighlight) { const channels=m.completedHighlight.done.match(/[0-9.]+/g).slice(0,3).map(Number); if (Math.max(...channels)-Math.min(...channels)>2) fail('Completed stage regained a colored background'); }
      if (!m.titleVisible || m.duplicateToggle || !m.deleteInContent) fail('Header visibility or ownership');
      if ((!open && (!m.collapsedRail || m.collapsedRail.width !== 44 || m.railButtons !== 1 || m.main.right > m.collapsedRail.left + 1)) || (open && m.railButtons)) fail('P2.13 collapsed rail ownership');
      if (m.title.width < 90 || m.rootWidth > m.viewport.width + 1) fail('Horizontal overflow or title squeezed');
      if (!m.actionsInForm || m.actionsPosition !== 'static' || m.footer.top < m.input.top || m.footer.bottom > m.input.bottom + 1) fail('Actions must be in normal form flow');
      if (m.input.right > m.viewport.width + 1 || m.output.right > m.viewport.width + 1 || m.formBackground === 'rgba(0, 0, 0, 0)') fail('Input/output plates missing');
      if (m.sheet.width > 841 || m.body.height > 361 || m.body.height < 259) fail('Editor is stretched or unreadably wide');
      if (m.bodyBackground !== 'rgba(0, 0, 0, 0)') fail('Editor regained gray form fill');
      if (!m.disabled) fail('Empty text actions should be disabled');
      if (m.overflow.length) fail('Child layout overflows');
      if (open) {
        if (!m.panel || !m.pane || !m.composer || m.panel.right > m.viewport.width + 1 || m.panel.left < -1 || m.pane.bottom > m.composer.top + 1 || m.composer.bottom > m.panel.bottom + 1) fail('Transcript/composer overlap');
        if (m.viewport.width > 760 && m.main.right > m.panel.left + 1) fail('Dock overlays editor');
        if (m.viewport.width <= 760 && m.main.bottom > m.panel.top + 1) fail('Mobile dock overlays main');
      }
      metrics.push({ label, ...m });
    };
    const capture = async name => fs.writeFileSync(path.join(__dirname, name + '.png'), (await win.webContents.capturePage()).toPNG());
    const scene = async (language, theme, width, open) => {
      await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {width,height:900,deviceScaleFactor:1,mobile:false});
      await win.webContents.executeJavaScript('document.documentElement.dataset.theme=' + JSON.stringify(theme));
      await win.webContents.executeJavaScript('window.scene(' + JSON.stringify(language) + ', true, ' + open + ')');
    };
    await win.loadFile(path.join(__dirname, "index.html"));
    await win.webContents.executeJavaScript('new Promise(resolve => setTimeout(resolve, 250))');
    // Inert empty Work, real ProjectPage and shell parent, all eight visual variants.
    for (const language of ['en', 'zh-CN']) for (const theme of ['light','dark']) for (const width of [1280,390]) {
      const label = 'empty-' + language + '-' + theme + '-' + width;
      await scene(language, theme, width, false);
      await measure(label, false); await capture(label);
    }
    for (const language of ['en', 'zh-CN']) for (const theme of ['light','dark']) for (const width of [1280,390]) {
      await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {width,height:900,deviceScaleFactor:1,mobile:false});
      await win.webContents.executeJavaScript('document.documentElement.dataset.theme=' + JSON.stringify(theme));
      const topic = await win.webContents.executeJavaScript('window.topicScene(' + JSON.stringify(language) + ')');
      metrics.push({label:'topic-' + language + '-' + theme + '-' + width, ...topic});
      await capture('topic-' + language + '-' + theme + '-' + width);
    }
    await scene('en','dark',1280,false);
    // Real CDP keyboard focus moves from the stage list into the form.
    await win.webContents.executeJavaScript(\`document.querySelector('[data-work-stage="edit"]').focus()\`);
    await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent', {type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent', {type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    const focus = await win.webContents.executeJavaScript(\`(() => {const n=document.activeElement;return {field:n.matches('[data-script-requirement]'),visible:n.matches(':focus-visible'),outline:getComputedStyle(n).outlineStyle}})()\`);
    if (!focus.field || !focus.visible) throw new Error('Keyboard form focus missing: ' + JSON.stringify(focus));
    await capture('keyboard-focus');
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const motion = await win.webContents.executeJavaScript(\`({reduced:matchMedia('(prefers-reduced-motion: reduce)').matches})\`);
    if (!motion.reduced) throw new Error('Reduced motion unavailable');
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {features:[]});
    await scene('en','dark',1280,false);
    await win.webContents.executeJavaScript(\`document.querySelector('.fixture-shell').style.width='1005px';document.querySelector('.fixture-shell').style.marginLeft='275px'\`);
    await measure('sidebar-width-en-dark-1280',false); await capture('sidebar-width-en-dark-1280');
    await win.webContents.executeJavaScript('window.scene("en",true,true)');
    await measure('sidebar-dock-en-dark-1280',true); await capture('sidebar-dock-en-dark-1280');
    await win.webContents.executeJavaScript('window.scene("en",true,false)');
    await win.webContents.executeJavaScript(\`document.querySelector('.fixture-shell').style.width='';document.querySelector('.fixture-shell').style.marginLeft=''\`);
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.probe()");
    for (const language of ['en','zh-CN']) for (const theme of ['light','dark']) for (const width of [1280,390]) {
      const label = 'dock-' + language + '-' + theme + '-' + width;
      await scene(language, theme, width, true);
      await measure(label,true); await capture(label);
      if (width === 390) {
        await win.webContents.executeJavaScript(\`document.querySelector('.cf-project-agent-panel').scrollIntoView({block:'end'})\`);
        await capture(label + '-composer');
      }
    }
    await scene('en','light',1280,false);
    await win.webContents.executeJavaScript('window.scene("en",false,false)');
    await capture('selected-script-en-light-1280');
    await scene('zh-CN','dark',390,false);
    await win.webContents.executeJavaScript('window.scene("zh-CN",false,false)');
    await capture('selected-script-zh-CN-dark-390');
    fs.writeFileSync(path.join(__dirname,'layout-metrics.json'), JSON.stringify({focus,motion,metrics},null,2));
    fs.writeFileSync(path.join(__dirname,'console.json'), JSON.stringify(errors,null,2));
    if (errors.length) throw new Error("Console errors: " + errors.join("\\n"));
    console.log("WORK_WORKSPACE_PROBE " + JSON.stringify({...result, variants:metrics.length, keyboardFocus:focus, reducedMotion:motion})); app.exit(0);
  } catch (error) { console.error(error?.stack ?? error); app.exit(1); }
});`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-8000));
  assert.match(output, /WORK_WORKSPACE_PROBE/);
  console.log("Work workspace UI evidence: " + temp);
});
