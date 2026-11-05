// Run against an isolated Chrome profile on port 9224 and the local dev servers.
// Only creates/removes this run's own QA documents; retains its QA account and pet.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const origin = process.env.LEARNMATE_TEST_ORIGIN ?? 'http://localhost:5173';
const email = `qa-quiz-ui-${Date.now()}@example.test`;
const password = 'Qa' + crypto.randomBytes(18).toString('hex') + '9';
const tabs = await (await fetch('http://127.0.0.1:9224/json')).json();
const ws = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map(); const exceptions = [];
ws.onmessage = event => { const message = JSON.parse(event.data); if (message.id) { const handler = pending.get(message.id); pending.delete(message.id); message.error ? handler.reject(message.error) : handler.resolve(message.result); } if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((resolve, reject) => { const key = ++id; pending.set(key, { resolve, reject }); ws.send(JSON.stringify({ id: key, method, params })); });
const evaluate = async expression => { const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
const wait = async expression => { for (let i = 0; i < 220; i++) { if (await evaluate(expression)) return; await new Promise(resolve => setTimeout(resolve, 100)); } throw Error('Timed out: ' + expression); };
const assert = (value, message) => { if (!value) throw Error(message); console.log('PASS ' + message); };
const navigate = async route => { await send('Page.navigate', { url: origin + route }); await wait('document.readyState==="complete"'); };
const request = (route, method = 'GET', body) => evaluate(`(async()=>{const {request}=await import('/src/services/api.ts');return request(${JSON.stringify(route)},{method:${JSON.stringify(method)}${body === undefined ? '' : ',body:' + JSON.stringify(JSON.stringify(body))}});})()`);
const input = (selector, value) => evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
const click = text => evaluate(`[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===${JSON.stringify(text)}).click()`);
const upload = async filename => { const { root } = await send('DOM.getDocument'); const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#quiz-document-upload' }); await send('DOM.setFileInputFiles', { nodeId, files: [filename] }); };
const fixtureDir = path.resolve('.tools/quiz-ui-fixtures'); fs.mkdirSync(fixtureDir, { recursive: true });
const txt = path.join(fixtureDir, 'Biology lesson.txt');
const spoof = path.join(fixtureDir, 'Spoofed lesson.pdf');
const unsupported = path.join(fixtureDir, 'Unsupported.docx');
fs.writeFileSync(txt, 'Private quiz source marker: café. Photosynthesis converts light into chemical energy.');
fs.writeFileSync(spoof, 'Plain text pretending to be a PDF.'); fs.writeFileSync(unsupported, 'Not supported.');
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.clearBrowserCookies');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
  await navigate('/quizzes'); await wait('location.pathname==="/login"'); assert(true, 'Quiz route still requires authentication');
  await evaluate('(async()=>{const {initializeCsrf}=await import("/src/services/api.ts");await initializeCsrf()})()');
  await request('/register', 'POST', { name: 'Quiz UI QA', email, password, password_confirmation: password });
  await request('/api/pet', 'POST', { species: 'fox', name: 'Maple' });
  await navigate('/materials'); await wait('location.pathname==="/quizzes" && !!document.querySelector(".quiz-documents-empty")');
  assert(await evaluate('![...document.querySelectorAll(".sidebar nav a,.bottom-nav a")].some(el=>el.textContent.trim()==="Study") && [...document.querySelectorAll(".bottom-nav a")].some(el=>el.textContent.trim()==="Quizzes")'), 'Study navigation is replaced by Quizzes and the old URL redirects');
  assert(await evaluate('document.querySelectorAll("input[name=quiz-format]").length===3 && [...document.querySelectorAll("input[name=quiz-format]")].every(el=>el.matches(":disabled"))'), 'Three quiz types require a real selected document');
  await upload(unsupported); await wait('document.querySelector(".form-error")?.textContent.includes("PDF or TXT")');
  assert((await request('/api/study-materials')).meta.total === 0, 'Unsupported files are rejected before saving');
  await upload(txt); await wait('document.querySelector(".quiz-selected-source strong")?.textContent==="Biology lesson" && !document.querySelector(".quiz-upload-button").disabled');
  assert((await request('/api/study-materials')).meta.total === 1, 'Uploading a document persists it and opens quiz-type selection');
  const materialId = (await request('/api/study-materials')).data[0].id;
  for (const [format, label] of [['enumeration', 'Enumeration'], ['true_false', 'True or False'], ['identification', 'Identification']]) {
    await evaluate(`document.querySelector('input[value=${format}]').closest('label').click()`);
    await wait(`document.querySelector('input[value=${format}]').checked`);
    assert(await evaluate(`document.querySelector('.quiz-summary dl > div:last-child dd').textContent===${JSON.stringify(label)}`), `${label} updates the setup summary`);
  }
  const draft = await evaluate(`JSON.parse(sessionStorage.getItem(${JSON.stringify('learnmate-quiz-setup:' + email)}))`);
  assert(draft.materialId === materialId && draft.format === 'identification' && Object.keys(draft).length === 2, 'Only source ID and quiz type are remembered');
  assert(await evaluate('!JSON.stringify({...localStorage,...sessionStorage}).includes("Private quiz source marker")'), 'Document text is never saved to browser storage');
  await navigate('/quizzes'); await wait('document.querySelector(".quiz-selected-source strong")?.textContent==="Biology lesson"');
  assert(await evaluate('document.querySelector("input[value=identification]").checked'), 'Source and format survive refresh');
  assert(await evaluate('document.querySelector(".quiz-generate-button").disabled && document.querySelector("#quiz-availability").textContent.includes("not connected")'), 'Unavailable quiz generation is clearly labeled without fake results');
  await evaluate('document.querySelector("input[value=enumeration]").focus()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await wait('document.querySelector("input[value=true_false]").checked'); assert(true, 'Quiz-type cards support keyboard radio navigation');
  await upload(spoof); await wait('document.querySelector(".form-error")?.textContent.includes("contents must match")');
  assert((await request('/api/study-materials')).meta.total === 1, 'Actual server MIME validation rejects a spoofed PDF');
  await evaluate('document.querySelector(".quiz-selected-source .icon-button").click()');
  assert((await request('/api/study-materials')).meta.total === 1, 'Clearing the selection preserves uploaded files');
  await evaluate('document.querySelector(".quiz-document-select").click()'); await wait('!!document.querySelector(".quiz-selected-source")');
  assert(true, 'Saved documents can be reused as quiz sources');
  await input('input[aria-label="Search saved documents"]', 'nothing matches'); await wait('document.querySelector(".quiz-documents-empty h3")?.textContent==="No matching documents"');
  await input('input[aria-label="Search saved documents"]', ''); await wait('!!document.querySelector(".quiz-document-select")');
  assert(true, 'Saved-document search handles results and empty states');
  await evaluate('document.querySelector(".quiz-document-details").click()'); await wait('!!document.querySelector("dialog .note-content")');
  assert(await evaluate('!document.querySelector("dialog").textContent.includes("Mark as reviewed") && document.querySelector("dialog").textContent.includes("Use for quiz")'), 'Document details offer quiz selection instead of the removed study action');
  await click('Use for quiz'); await wait('!document.querySelector("dialog")');
  await click('Try a sample'); await wait('!!document.querySelector(".pet-preview")');
  await click('Answering a question before checking your notes'); await wait('document.querySelector(".pet-preview [role=status]")?.textContent.includes("Correct!")');
  assert(true, 'The existing sample quiz and pet reaction still work');
  await evaluate('document.querySelector("dialog .icon-button").click()');
  for (const width of [320, 390, 768, 1280]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 768 });
    assert(await evaluate('document.documentElement.scrollWidth<=innerWidth'), `Quiz workspace fits ${width}px without horizontal scrolling`);
  }
  for (const [width, label] of [[1280, 'desktop'], [390, 'mobile']]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 768 });
    await evaluate('window.scrollTo(0,0)');
    const height = await evaluate('document.documentElement.scrollHeight');
    const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } });
    fs.writeFileSync(path.resolve(`.tools/quiz-setup-${label}.png`), Buffer.from(screenshot.data, 'base64'));
  }
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert(await evaluate('getComputedStyle(document.querySelector(".quiz-format-card")).transitionDuration==="0s"'), 'Quiz cards respect reduced motion');
  await send('Network.setBlockedURLs', { urls: [origin + '/backend/api/study-materials*'] });
  await input('input[aria-label="Search saved documents"]', 'retry'); await wait('document.querySelector("#documents [role=alert]")?.textContent.includes("Could not reach")');
  await send('Network.setBlockedURLs', { urls: [] }); await click('Retry'); await wait('!!document.querySelector(".quiz-documents-empty")');
  assert(true, 'Document network errors are recoverable');
  await navigate('/dashboard'); await wait('!!document.querySelector(".lesson-list a")');
  assert(await evaluate('![...document.querySelectorAll(".quick-grid a")].some(el=>el.textContent==="Study") && document.querySelector(".pet-card-copy h2").textContent==="Maple"'), 'Dashboard links use the new flow and preserve the pet');
  await evaluate('document.querySelector(".lesson-list a").click()'); await wait('!!document.querySelector(".quiz-selected-source")');
  assert(true, 'Dashboard documents open the matching quiz source');
  await navigate('/progress'); await wait('document.querySelectorAll(".daily-task-list li").length===4');
  assert(await evaluate('!document.querySelector("[data-task=review-material]")'), 'Removed study task is absent and daily task counts stay accurate');
  assert(exceptions.length === 0, 'No browser runtime exceptions');
  console.log('Quiz setup browser checks complete. QA account retained: ' + email);
} catch (error) {
  console.error('BROWSER CHECK FAILED: ' + error.message);
  console.error(await evaluate('JSON.stringify({path:location.pathname,alerts:[...document.querySelectorAll("[role=alert]")].map(el=>el.textContent)})').catch(() => ''));
  process.exitCode = 1;
} finally {
  try {
    const user = await request('/api/user');
    if (user.email === email) { const items = (await request('/api/study-materials?per_page=100')).data; for (const item of items) await request('/api/study-materials/' + item.id, 'DELETE'); console.log('Removed only this run’s QA documents.'); }
  } catch { /* Leave any inaccessible QA records intact; never bypass authorization. */ }
  for (const file of [txt, spoof, unsupported]) fs.rmSync(file, { force: true });
  ws.close();
}
