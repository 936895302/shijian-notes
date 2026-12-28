import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'www');
const PORT = 8791;
const URL = `http://127.0.0.1:${PORT}/index.html`;
const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sample.png');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8' };
const server = http.createServer((req, res) => {
    const f = path.join(ROOT, req.url === '/' ? '/index.html' : req.url.split('?')[0]);
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
});
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`ASSERT FAILED: ${m}\n  actual:   ${JSON.stringify(a)}\n  expected: ${JSON.stringify(b)}`); }
const browser = await chromium.launch({ headless: true });
const problems = [];

const initScript = () => {
    const persisted = sessionStorage.getItem('__v3_mock_data') || '';
    let snapshots = [];
    try { snapshots = JSON.parse(sessionStorage.getItem('__v3_mock_snaps') || '[]'); } catch (e) { snapshots = []; }
    window.__mock = {
        data: persisted,
        themeCalls: [],
        screenCalls: [],
        exports: [],
        textExports: [],
        importRaw: '',
        pendingImport: '',
        imageUrl: '',
        pendingImage: '',
        bioStatus: 'available',
        bioCalls: 0
    };
    window.__saveSnaps = function () {
        try { sessionStorage.setItem('__v3_mock_snaps', JSON.stringify(snapshots)); } catch (e) { /* ignore */ }
    };
    window.NotesNative = {
        loadData() { return window.__mock.data || ''; },
        saveData(json) {
            window.__mock.data = json;
            try { sessionStorage.setItem('__v3_mock_data', json); } catch (e) { /* ignore */ }
            return true;
        },
        shareText() {},
        copyText() { return true; },
        setSystemBarStyle(dark) { window.__mock.themeCalls.push(!!dark); },
        setScreenSecurity(on) { window.__mock.screenCalls.push(!!on); },
        createSnapshot(json, kind) {
            const now = Date.now();
            const k = kind === 'preimport' ? 'preimport' : (kind === 'manual' ? 'manual' : 'auto');
            snapshots.unshift({ name: k + '-' + now + '-' + snapshots.length, kind: k, createdAt: now, data: json });
            const limit = k === 'preimport' ? 5 : 7;
            const count = { auto: 0, preimport: 0, manual: 0 };
            snapshots = snapshots.filter(s => {
                if (!count[s.kind]) count[s.kind] = 0;
                count[s.kind]++;
                return count[s.kind] <= (s.kind === 'preimport' ? 5 : 7);
            });
            window.__saveSnaps();
            return true;
        },
        listSnapshots() {
            return JSON.stringify(snapshots.map(s => ({ name: s.name, kind: s.kind, createdAt: s.createdAt, size: (s.data || '').length })));
        },
        readSnapshot(name) {
            const found = snapshots.find(s => s.name === name);
            return found ? found.data : '';
        },
        exportBackup(json, name, imageNames) {
            window.__mock.exports.push({ json, name, imageNames });
            return true;
        },
        exportTextFile(text, name, mime) {
            window.__mock.textExports.push({ text, name, mime });
            return true;
        },
        importBackup() {
            const raw = window.__mock.importRaw;
            setTimeout(() => {
                if (raw) window.__mock.pendingImport = raw;
                if (window.__onImportReady) window.__onImportReady(!!raw, raw ? '' : '读取备份文件失败');
            }, 70);
            return true;
        },
        consumeImport() {
            const raw = window.__mock.pendingImport || '';
            window.__mock.pendingImport = '';
            return raw;
        },
        pickImage() {
            const url = window.__mock.imageUrl;
            setTimeout(() => {
                if (url) window.__mock.pendingImage = url;
                if (window.__onImagePicked) window.__onImagePicked(!!url, url ? '' : '无法读取图片');
            }, 70);
            return true;
        },
        consumePickedImage() {
            const url = window.__mock.pendingImage || '';
            window.__mock.pendingImage = '';
            return url;
        },
        getBiometricStatus() { return window.__mock.bioStatus; },
        authenticateBiometric() {
            window.__mock.bioCalls++;
            setTimeout(() => {
                if (window.__onBiometricResult) window.__onBiometricResult(true, '', false);
            }, 250);
            return true;
        }
    };
};

try {
    await new Promise(r => server.listen(PORT, '127.0.0.1', r));
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
    await context.addInitScript(initScript);
    const page = await context.newPage();
    await page.route('https://shijian.local/images/**', route => {
        route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(SAMPLE) });
    });
    page.on('pageerror', err => { problems.push(err.message); console.log('[pageerror]', err.message); });
    page.on('console', msg => { if (msg.type() === 'error') { problems.push(msg.text()); console.log('[console.error]', msg.text()); } });
    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForSelector('.note-card');
    await page.waitForTimeout(500);

    console.log('\n=== 原生桥接 v3：防截屏 / 图片 URL / ZIP 导出 / 文本导出 / 快照 / 指纹 ===');
    let mock = await page.evaluate(() => ({ themeCalls: window.__mock.themeCalls, screenCalls: window.__mock.screenCalls }));
    assert(mock.themeCalls.includes(false), '初始化调用 setSystemBarStyle');
    assert(mock.screenCalls.includes(true), '初始化调用 setScreenSecurity(true)');

    // 关闭防截屏
    await page.locator('#settingsBtn').click();
    await page.waitForSelector('#sheetOverlay.open');
    await page.waitForTimeout(200);
    await page.locator('.setting-row', { hasText: '防截屏与最近任务隐藏' }).locator('[data-toggle="screen-security"]').click();
    await page.waitForTimeout(200);
    mock = await page.evaluate(() => window.__mock.screenCalls);
    assert(mock.includes(false), '切换防截屏调用原生 setScreenSecurity(false)');
    await page.locator('.setting-row', { hasText: '防截屏与最近任务隐藏' }).locator('[data-toggle="screen-security"]').click();
    await page.waitForTimeout(200);
    await page.locator('#sheetCloseBtn').click();
    await page.waitForTimeout(260);

    // 原生图片回调返回私有图片 URL
    await page.locator('#fabBtn').click();
    await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(200);
    await page.keyboard.type('原生图片测试');
    await page.locator('#editorContent').click();
    await page.evaluate(() => { window.__mock.imageUrl = 'https://shijian.local/images/img_native_abc.webp'; });
    await page.locator('.tool-btn[data-action="image"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.locator('.tool-btn[data-action="image"]').click();
    await page.waitForSelector('#editorContent img');
    await page.waitForTimeout(450);
    const imgSrc = await page.locator('#editorContent img').getAttribute('src');
    eq(imgSrc, 'https://shijian.local/images/img_native_abc.webp', '图片使用私有文件 URL 而非 Base64');
    assert((await page.locator('#editorContent img').evaluate(n => n.naturalWidth)) > 0, '私有图片 URL 可被 WebView 拦截加载');
    let saved = await page.evaluate(() => JSON.parse(window.__mock.data));
    let note = saved.notes.find(n => n.title === '原生图片测试');
    assert(note && note.html.includes('https://shijian.local/images/img_native_abc.webp') && !note.html.includes('data:image/'), '便签 HTML 只保存图片 URL');

    // Markdown 导出调用原生文本导出
    await page.locator('#editorMoreBtn').click();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-export-md"]').click();
    await page.waitForTimeout(200);
    mock = await page.evaluate(() => window.__mock.textExports);
    eq(mock.length, 1, '调用原生 exportTextFile');
    eq(mock[0].mime, 'text/markdown', 'Markdown MIME');
    assert(/^shijian-原生图片测试\.md$/.test(mock[0].name), 'Markdown 文件名: ' + mock[0].name);
    assert(mock[0].text.includes('# 原生图片测试') && mock[0].text.includes('![图片](img_native_abc.webp)'), 'Markdown 内容包含图片引用');
    await page.waitForTimeout(200);
    await page.locator('#editorBackBtn').click();
    await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(200);

    // ZIP 导出：传入图片文件名列表
    await page.locator('#settingsBtn').click();
    await page.waitForSelector('#sheetOverlay.open');
    await page.waitForTimeout(200);
    await page.locator('[data-action="export-backup"]').click();
    await page.waitForTimeout(200);
    mock = await page.evaluate(() => window.__mock.exports);
    eq(mock.length, 1, '调用原生 exportBackup');
    assert(/^shijian-backup-\d{8}-\d{4}\.zip$/.test(mock[0].name), '备份文件名为 .zip: ' + mock[0].name);
    const imageNames = JSON.parse(mock[0].imageNames);
    assert(imageNames.includes('img_native_abc.webp'), '备份导出传入引用图片列表: ' + mock[0].imageNames);
    const backupRaw = mock[0].json;
    assert(JSON.parse(backupRaw).data.notes.some(n => n.title === '原生图片测试'), 'ZIP 内 backup.json 包含便签');
    assert((await page.locator('#toast').innerText()).includes('正在打包备份'), '导出提示已更新为打包 ZIP');

    // 删除该便签后，通过原生导入恢复（覆盖）
    await page.locator('#sheetCloseBtn').click();
    await page.waitForTimeout(260);
    await page.locator('.note-card', { hasText: '原生图片测试' }).click();
    await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(280);
    await page.locator('#editorMoreBtn').click();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-delete"]').click();
    await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(280);
    await page.locator('#settingsBtn').click();
    await page.waitForSelector('#sheetOverlay.open');
    await page.waitForTimeout(200);
    await page.evaluate((raw) => { window.__mock.importRaw = raw; }, backupRaw);
    await page.locator('[data-action="import-backup"]').click();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '导入备份', null, { timeout: 4000 });
    await page.waitForTimeout(200);
    await page.locator('[data-action="import-overwrite"]').click();
    await page.waitForSelector('#confirmOverlay.open');
    await page.waitForTimeout(220);
    await page.locator('#confirmOkBtn').click();
    await page.waitForTimeout(450);
    saved = await page.evaluate(() => JSON.parse(window.__mock.data));
    assert(saved.notes.some(n => n.title === '原生图片测试'), '原生导入恢复图片便签');
    let snaps = await page.evaluate(() => JSON.parse(window.NotesNative.listSnapshots()));
    assert(snaps.some(s => s.kind === 'preimport'), '覆盖导入前创建了导入前快照');

    // 从快照列表恢复快照（原生 listSnapshots / readSnapshot）
    await page.locator('#settingsBtn').click();
    await page.waitForSelector('#sheetOverlay.open');
    await page.waitForTimeout(200);
    await page.locator('[data-action="open-snapshots"]').click();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '恢复快照');
    await page.waitForTimeout(220);
    assert((await page.locator('.snapshot-item').count()) >= 1, '快照列表来自原生 listSnapshots');
    assert((await page.locator('.snapshot-item').first().innerText()).includes('导入前自动'), '显示导入前自动快照');
    const beforeSnapCount = await page.locator('.snapshot-item').count();
    await page.locator('.snapshot-item').first().locator('[data-action="snapshot-restore"]').click();
    await page.waitForSelector('#confirmOverlay.open');
    await page.waitForTimeout(220);
    await page.locator('#confirmOkBtn').click();
    await page.waitForTimeout(450);
    snaps = await page.evaluate(() => JSON.parse(window.NotesNative.listSnapshots()));
    assert(snaps.filter(s => s.kind === 'preimport').length >= beforeSnapCount, '恢复快照前再次创建导入前快照');

    // 应用锁 + 指纹（与 v2 相同，验证新锁逻辑没破坏原生指纹）
    await page.locator('#settingsBtn').click();
    await page.waitForSelector('#sheetOverlay.open');
    await page.waitForTimeout(200);
    await page.locator('[data-toggle="lock"]').click();
    await page.waitForSelector('#pinForm');
    await page.waitForTimeout(300);
    await page.locator('#pinNew').fill('2468');
    await page.locator('#pinConfirm').fill('2468');
    await page.locator('#pinForm button[type="submit"]').click();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '设置');
    await page.waitForTimeout(220);
    await page.locator('[data-toggle="biometric"]').click();
    await page.waitForTimeout(200);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.note-card');
    await page.waitForTimeout(350);
    assert(await page.locator('#lockScreen').isVisible(), '重载后显示 PIN 锁屏');
    await page.waitForFunction(() => document.getElementById('lockScreen').hidden === true, null, { timeout: 5000 });
    const calls = await page.evaluate(() => window.__mock.bioCalls);
    assert(calls >= 1, '指纹自动验证并解锁');
    // 后台返回重新锁定
    await page.evaluate(() => { window.__onAppHidden(); window.__onAppShown(); });
    await page.waitForTimeout(120);
    assert(await page.locator('#lockScreen').isVisible(), '后台返回重新锁定');
    await page.waitForFunction(() => document.getElementById('lockScreen').hidden === true, null, { timeout: 5000 });

    console.log('\n✅ 原生桥接 v3 模拟测试全部通过');
    await context.close();
    if (problems.length) { problems.forEach(p => console.log(' - ' + p)); process.exitCode = 1; }
} catch (err) {
    console.error('\n❌ 测试失败：', err.stack || err.message);
    if (problems.length) problems.forEach(p => console.error(' - ' + p));
    process.exitCode = 1;
} finally {
    await browser.close();
    server.close();
}
