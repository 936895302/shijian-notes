import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'www');
const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sample.png');
const PORT = 8795;
const URL = `http://127.0.0.1:${PORT}/index.html`;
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
    window.__mock = {
        data: sessionStorage.getItem('__share_mock_data') || '',
        textShares: [], richShares: [], fileShares: [], htmlShares: [], pdfShares: [], imageShares: [], copies: [], richCopies: []
    };
    window.NotesNative = {
        loadData() { return window.__mock.data || ''; },
        saveData(json) { window.__mock.data = json; try { sessionStorage.setItem('__share_mock_data', json); } catch (e) {} return true; },
        shareText(title, text) { window.__mock.textShares.push({ title, text }); },
        shareRichText(title, plain, html) { window.__mock.richShares.push({ title, plain, html }); },
        shareTextFile(text, name, mime, title) { window.__mock.fileShares.push({ text, name, mime, title }); },
        copyText(text) { window.__mock.copies.push(text); return true; },
        copyRichText(plain, html) { window.__mock.richCopies.push({ plain, html }); return true; },
        shareHtmlFile(html, name, title) { window.__mock.htmlShares.push({ html, name, title }); return true; },
        shareNotePdf(html, title, name) { window.__mock.pdfShares.push({ html, title, name }); return true; },
        shareNoteImage(html, title) { window.__mock.imageShares.push({ html, title }); return true; },
        setSystemBarStyle() {},
        setScreenSecurity() {},
        shareTextLegacy: null
    };
};
try {
    await new Promise(r => server.listen(PORT, '127.0.0.1', r));
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
    await context.addInitScript(initScript);
    const page = await context.newPage();
    await page.route('https://shijian.local/images/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(SAMPLE) }));
    page.on('pageerror', err => { problems.push(err.message); console.log('[pageerror]', err.message); });
    page.on('console', msg => { if (msg.type() === 'error') { problems.push(msg.text()); console.log('[console.error]', msg.text()); } });
    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForSelector('.note-card');
    await page.waitForTimeout(500);

    console.log('\n=== 原生分享桥接测试 ===');
    const welcomeCard = page.locator('.note-card', { hasText: '欢迎来到拾笺' });
    // 纯文本系统分享
    await welcomeCard.locator('.card-share-btn').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(220);
    await page.locator('[data-action="share-system"]').tap();
    await page.waitForTimeout(220);
    let mock = await page.evaluate(() => window.__mock);
    eq(mock.textShares.length, 1, '调用原生 shareText');
    eq(mock.textShares[0].title, '欢迎来到拾笺', '纯文本分享标题');
    assert(mock.textShares[0].text.startsWith('欢迎来到拾笺\n\n'), '纯文本分享以标题开头');
    assert(mock.textShares[0].text.includes('把每一个念头，轻轻收好') && mock.textShares[0].text.includes('拾笺是一个安静'), '纯文本分享包含正文内容');
    assert(!mock.textShares[0].text.includes('标签：'), '默认不包含标签文字');
    assert(await page.locator('#sheetOverlay').isHidden(), '点击系统分享后关闭分享面板');

    // 编辑页进入：富文本复制
    await welcomeCard.tap();
    await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(300);
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(220);
    await page.locator('[data-share-toggle="tags"]').tap();
    await page.waitForTimeout(140);
    await page.locator('[data-share-format="rich"]').tap();
    await page.waitForTimeout(160);
    await page.locator('[data-action="share-copy"]').tap();
    await page.waitForTimeout(220);
    mock = await page.evaluate(() => window.__mock);
    eq(mock.richCopies.length, 1, '调用原生 copyRichText');
    assert(mock.richCopies[0].plain.includes('欢迎来到拾笺') && mock.richCopies[0].plain.includes('#使用指南'), '富文本剪贴板纯文本含标题与标签');
    assert(mock.richCopies[0].html.includes('<h1>欢迎来到拾笺</h1>'), '富文本 HTML 包含标题');
    assert(mock.richCopies[0].html.includes('<b>加粗</b>'), '富文本 HTML 保留粗体');
    assert(mock.richCopies[0].html.includes('☑') && mock.richCopies[0].html.includes('☐'), '富文本 HTML 包含待办勾选符号');
    assert(mock.richCopies[0].html.includes('border-left:3px solid #C85C36'), '富文本引用内联样式');
    eq(await page.locator('#toast').innerText(), '已复制富文本', '富文本复制提示');

    // 富文本系统分享
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(200);
    await page.locator('[data-share-format="rich"]').tap();
    await page.waitForTimeout(140);
    await page.locator('[data-action="share-system"]').tap();
    await page.waitForTimeout(220);
    mock = await page.evaluate(() => window.__mock);
    eq(mock.richShares.length, 1, '调用原生 shareRichText');
    eq(mock.richShares[0].title, '欢迎来到拾笺', '富文本分享标题');
    assert(mock.richShares[0].plain.includes('#使用指南'), '富文本分享的纯文本后备包含标签（沿用上次选项）');
    assert(mock.richShares[0].html.includes('<h2') || mock.richShares[0].html.includes('把每一个念头'), '富文本分享 HTML 包含正文');

    // Markdown 文件分享
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(200);
    await page.locator('[data-share-format="markdown"]').tap();
    await page.waitForTimeout(160);
    await page.locator('[data-action="share-system"]').tap();
    await page.waitForTimeout(220);
    mock = await page.evaluate(() => window.__mock);
    eq(mock.fileShares.length, 1, '调用原生 shareTextFile');
    eq(mock.fileShares[0].name, 'shijian-欢迎来到拾笺.md', 'Markdown 分享文件名');
    eq(mock.fileShares[0].mime, 'text/plain', 'Markdown 分享使用兼容的 text/plain MIME');
    assert(mock.fileShares[0].text.startsWith('# 欢迎来到拾笺'), 'Markdown 文件含标题');
    assert(mock.fileShares[0].text.includes('## 把每一个念头，轻轻收好'), 'Markdown 文件含 H2');
    assert(mock.fileShares[0].text.includes('- [x] 点右下角「新建」'), 'Markdown 文件含待办');
    assert(mock.fileShares[0].text.includes('标签：#使用指南'), 'Markdown 文件沿用包含标签选项');

    // HTML 文件分享
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(200);
    await page.locator('[data-share-format="html"]').tap();
    await page.waitForTimeout(160);
    eq(await page.locator('[data-action="share-copy"]').count(), 0, 'HTML 文件格式隐藏复制按钮');
    await page.locator('[data-action="share-system"]').tap();
    await page.waitForTimeout(220);
    mock = await page.evaluate(() => window.__mock);
    eq(mock.htmlShares.length, 1, '调用原生 shareHtmlFile');
    eq(mock.htmlShares[0].name, 'shijian-欢迎来到拾笺.html', 'HTML 文件名');
    assert(mock.htmlShares[0].html.startsWith('<!DOCTYPE html>'), 'HTML 文件含 DOCTYPE');
    assert(mock.htmlShares[0].html.includes('<title>欢迎来到拾笺</title>'), 'HTML 文件含 title');
    assert(mock.htmlShares[0].html.includes('<article>') && mock.htmlShares[0].html.includes('☑'), 'HTML 文件含文章结构与待办符号');

    // PDF 文件分享
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(200);
    await page.locator('[data-share-format="pdf"]').tap();
    await page.waitForTimeout(160);
    eq(await page.locator('[data-action="share-copy"]').count(), 0, 'PDF 格式隐藏复制按钮');
    await page.locator('[data-action="share-system"]').tap();
    await page.waitForTimeout(220);
    mock = await page.evaluate(() => window.__mock);
    eq(mock.pdfShares.length, 1, '调用原生 shareNotePdf');
    eq(mock.pdfShares[0].name, 'shijian-欢迎来到拾笺.pdf', 'PDF 文件名');
    eq(mock.pdfShares[0].title, '欢迎来到拾笺', 'PDF 分享标题');
    assert(mock.pdfShares[0].html.includes('<!DOCTYPE html>'), 'PDF 导出为完整 HTML 文档');
    assert(mock.pdfShares[0].html.includes('rel="stylesheet" href="styles.css"'), 'PDF 导出复用 App 样式表');
    assert(mock.pdfShares[0].html.includes('data-theme="light"') && mock.pdfShares[0].html.includes('--note-font-size:17px'), 'PDF 导出带当前主题与字号变量');
    assert(mock.pdfShares[0].html.includes('class="editor-content"') && mock.pdfShares[0].html.includes('id="exportContent"'), 'PDF 导出复用编辑页 DOM 结构');
    assert(mock.pdfShares[0].html.includes('class="editor-title export-title">欢迎来到拾笺'), 'PDF HTML 含标题');
    assert(mock.pdfShares[0].html.includes('class="checklist"') && mock.pdfShares[0].html.includes('<blockquote>小提示'), 'PDF HTML 保留真实待办与引用 HTML');
    assert(!mock.pdfShares[0].html.includes('folder-pill') && !mock.pdfShares[0].html.includes('随手记'), 'PDF HTML 不包含分组信息');
    assert(mock.pdfShares[0].html.includes('#使用指南'), 'PDF HTML 仍按选项包含标签');
    assert(mock.pdfShares[0].html.includes('name="shijian-export-width"'), 'PDF HTML 包含导出宽度元信息');
    assert((await page.locator('#toast').innerText()).includes('正在生成 PDF'), 'PDF 生成提示');

    // 长图分享
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(200);
    await page.locator('[data-share-format="image"]').tap();
    await page.waitForTimeout(160);
    eq(await page.locator('[data-action="share-copy"]').count(), 0, '长图格式隐藏复制按钮');
    await page.locator('[data-action="share-system"]').tap();
    await page.waitForTimeout(220);
    mock = await page.evaluate(() => window.__mock);
    eq(mock.imageShares.length, 1, '调用原生 shareNoteImage');
    assert(mock.imageShares[0].html.includes('rel="stylesheet" href="styles.css"') && mock.imageShares[0].html.includes('class="editor-content"'), '长图复用 App 样式与编辑页 DOM');
    assert(mock.imageShares[0].html.includes('欢迎来到拾笺') && mock.imageShares[0].html.includes('class="checklist"'), '长图 HTML 保留标题与真实待办结构');
    assert(!mock.imageShares[0].html.includes('folder-pill') && !mock.imageShares[0].html.includes('随手记'), '长图 HTML 不包含分组信息');
    assert((await page.locator('#toast').innerText()).includes('正在生成长图'), '长图生成提示');

    // 仅分享选中文字
    const selectedOk = await page.evaluate(() => {
        const root = document.getElementById('editorContent');
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const idx = node.nodeValue.indexOf('拾笺是一个安静');
            if (idx >= 0) {
                const range = document.createRange();
                range.setStart(node, idx);
                range.setEnd(node, idx + '拾笺是一个安静'.length);
                const sel = getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
                return true;
            }
        }
        return false;
    });
    assert(selectedOk, '选中一段文字');
    await page.waitForTimeout(120);
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.waitForTimeout(180);
    assert((await page.locator('#sheetBody [data-action="menu-share-selection"]').count()) === 1, '菜单显示分享所选文字');
    await page.locator('#sheetBody [data-action="menu-share-selection"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享所选文字');
    await page.waitForTimeout(200);
    eq(await page.locator('.share-options').count(), 0, '节选分享隐藏标题标签选项');
    await page.locator('[data-share-format="rich"]').tap();
    await page.waitForTimeout(160);
    await page.locator('[data-action="share-system"]').tap();
    await page.waitForTimeout(220);
    mock = await page.evaluate(() => window.__mock);
    const lastRich = mock.richShares[mock.richShares.length - 1];
    assert(lastRich.plain.trim() === '拾笺是一个安静', '节选富文本纯文本只含所选文字: ' + lastRich.plain);
    assert(lastRich.html.includes('拾笺是一个安静') && !lastRich.html.includes('所有记录只保存在这台设备上'), '节选富文本 HTML 只含所选片段');
    assert(!lastRich.html.includes('<h1>欢迎来到拾笺</h1>'), '节选富文本不包含整条便签标题');

    // 纯文本复制
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(200);
    await page.locator('[data-share-format="plain"]').tap();
    await page.waitForTimeout(140);
    await page.locator('[data-action="share-copy"]').tap();
    await page.waitForTimeout(200);
    mock = await page.evaluate(() => window.__mock);
    eq(mock.copies.length, 1, '调用原生 copyText');
    assert(mock.copies[0].includes('欢迎来到拾笺') && mock.copies[0].includes('#使用指南'), '纯文本复制内容正确');

    // 分享进来的图片（JS 侧创建便签）
    await page.evaluate(() => window.__receiveSharedImages(['https://shijian.local/images/img_share_native.webp']));
    await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(450);
    eq(await page.locator('#editorContent img').count(), 1, '分享图片插入新便签');
    assert((await page.locator('#editorContent img').evaluate(n => n.naturalWidth)) > 0, '分享图片可加载');

    if (problems.length) {
        console.log('⚠️ 页面错误：', problems);
        process.exitCode = 1;
    } else {
        console.log('✅ 原生分享桥接测试全部通过');
    }
    await context.close();
} catch (err) {
    console.error('\n❌ 测试失败：', err.stack || err.message);
    if (problems.length) console.error(problems);
    process.exitCode = 1;
} finally {
    await browser.close();
    server.close();
}
