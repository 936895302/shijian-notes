import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'www');
const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sample.png');
const PORT = 8794;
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
const context = await browser.newContext({
    viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: 'zh-CN', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write']
});
const page = await context.newPage();
await page.route('https://shijian.local/images/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(SAMPLE) }));
page.on('pageerror', err => { problems.push(err.message); console.log('[pageerror]', err.message); });
page.on('console', msg => { if (msg.type() === 'error') { problems.push(msg.text()); console.log('[console.error]', msg.text()); } });
async function state() { return await page.evaluate(() => JSON.parse(localStorage.getItem('shijian.notes.v1'))); }
async function closeSheet() {
    await page.locator('#sheetCloseBtn').tap();
    await page.waitForFunction(() => document.getElementById('sheetOverlay').hidden === true);
    await page.waitForTimeout(120);
}
try {
    await new Promise(r => server.listen(PORT, '127.0.0.1', r));
    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForSelector('.note-card');
    await page.waitForTimeout(500);

    console.log('\n=== 分享面板浏览器测试 ===');
    // 首页卡片分享按钮
    const welcomeCard = page.locator('.note-card', { hasText: '欢迎来到拾笺' });
    assert(await welcomeCard.locator('.card-share-btn').isVisible(), '首页卡片显示分享按钮');
    await welcomeCard.locator('.card-share-btn').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(250);
    assert(!(await page.locator('#editorView').evaluate(n => n.classList.contains('open'))), '卡片分享不打开编辑页');
    const previewText = await page.locator('.share-preview').innerText();
    assert(previewText.includes('欢迎来到拾笺') && previewText.includes('拾笺是一个安静'), '分享预览显示标题和正文');
    eq(await page.locator('[data-share-format]').count(), 6, '提供六种分享格式');
    assert((await page.locator('[data-share-format="plain"]').getAttribute('aria-checked')) === 'true', '默认选择纯文本');
    assert((await page.locator('[data-share-toggle="title"]').getAttribute('aria-checked')) === 'true', '默认包含标题');
    assert((await page.locator('[data-share-toggle="tags"]').getAttribute('aria-checked')) === 'false', '默认不含标签');
    eq(await page.locator('[data-action="share-copy"]').innerText(), '复制纯文本', '纯文本复制按钮文字');
    await page.screenshot({ path: '/tmp/ui-test/shots-v3/share-sheet.png' });

    // 格式切换与选项
    await page.locator('[data-share-format="markdown"]').tap();
    await page.waitForTimeout(180);
    assert((await page.locator('.share-hint').innerText()).includes('.md'), 'Markdown 格式显示文件名提示');
    eq(await page.locator('[data-action="share-copy"]').innerText(), '复制 Markdown', 'Markdown 复制按钮文字');
    await page.locator('[data-share-toggle="tags"]').tap();
    await page.waitForTimeout(150);
    assert((await page.locator('[data-share-toggle="tags"]').getAttribute('aria-checked')) === 'true', '包含标签开关打开');
    // 下载 Markdown（浏览器回退）
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-action="share-system"]').tap()
    ]);
    const mdPath = path.join(os.tmpdir(), 'shijian-share-test.md');
    await download.saveAs(mdPath);
    const md = fs.readFileSync(mdPath, 'utf8');
    assert(md.startsWith('# 欢迎来到拾笺'), 'Markdown 文件含标题');
    assert(md.includes('## 把每一个念头，轻轻收好'), 'Markdown 文件含 H2');
    assert(md.includes('- [x] 点右下角「新建」'), 'Markdown 文件含待办状态');
    assert(md.includes('标签：#使用指南'), 'Markdown 文件按选项含标签');
    await page.waitForTimeout(250);

    // HTML / PDF / 长图格式提示与复制按钮隐藏
    await welcomeCard.locator('.card-share-btn').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(220);
    await page.locator('[data-share-format="pdf"]').tap();
    await page.waitForTimeout(160);
    assert((await page.locator('.share-hint').allInnerTexts()).some(h => h.includes('.pdf')), 'PDF 格式显示文件名提示');
    eq(await page.locator('[data-action="share-copy"]').count(), 0, 'PDF 格式不显示复制按钮');
    await page.locator('[data-share-format="image"]').tap();
    await page.waitForTimeout(160);
    assert((await page.locator('.share-hint').allInnerTexts()).some(h => h.includes('长图')), '长图格式显示说明');
    eq(await page.locator('[data-action="share-copy"]').count(), 0, '长图格式不显示复制按钮');
    await page.locator('[data-share-format="html"]').tap();
    await page.waitForTimeout(160);
    assert((await page.locator('.share-hint').allInnerTexts()).some(h => h.includes('.html')), 'HTML 格式显示文件名提示');
    eq(await page.locator('[data-action="share-copy"]').count(), 0, 'HTML 文件格式不显示复制按钮');
    const [htmlDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-action="share-system"]').tap()
    ]);
    const htmlPath = path.join(os.tmpdir(), 'shijian-share-test.html');
    await htmlDownload.saveAs(htmlPath);
    const htmlDoc = fs.readFileSync(htmlPath, 'utf8');
    assert(htmlDoc.startsWith('<!DOCTYPE html>'), 'HTML 文件以 DOCTYPE 开头');
    assert(htmlDoc.includes('<title>欢迎来到拾笺</title>'), 'HTML 文件含标题标签');
    assert(htmlDoc.includes('<article>') && htmlDoc.includes('把每一个念头，轻轻收好'), 'HTML 文件含文章样式与内容');
    assert(htmlDoc.includes('border-left:4px solid #C85C36'), 'HTML 文件样式表包含引用样式');
    await page.waitForTimeout(220);

    // 富文本 HTML 预览与复制
    await welcomeCard.locator('.card-share-btn').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(220);
    await page.locator('[data-share-format="rich"]').tap();
    await page.waitForTimeout(180);
    const hints = await page.locator('.share-hint').allInnerTexts();
    assert(hints.some(h => h.includes('接收方是否显示格式')), '富文本显示兼容性提示');
    await page.locator('[data-share-toggle="title"]').tap(); // 关闭标题
    await page.waitForTimeout(150);
    await page.locator('[data-share-toggle="title"]').tap(); // 再打开
    await page.waitForTimeout(150);
    await page.locator('[data-action="share-copy"]').tap();
    await page.waitForTimeout(350);
    eq(await page.locator('#toast').innerText(), '已复制富文本', '复制富文本提示');
    const clip = await page.evaluate(async () => {
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                if (item.types.includes('text/html')) {
                    return { html: await (await item.getType('text/html')).text(), types: item.types };
                }
            }
        } catch (e) {
            return { error: String(e) };
        }
        return null;
    });
    assert(clip && clip.html, '剪贴板包含 HTML: ' + JSON.stringify(clip));
    assert(clip.html.includes('<h1>欢迎来到拾笺</h1>') || clip.html.includes('欢迎来到拾笺'), '富文本 HTML 含标题');
    assert(clip.html.includes('<b>加粗</b>') || clip.html.includes('font-weight'), '富文本 HTML 保留粗体标记');
    assert(clip.html.includes('☑') && clip.html.includes('☐'), '富文本 HTML 将待办转为勾选符号');
    assert(clip.html.includes('border-left'), '富文本 HTML 为引用添加内联样式');
    assert(!clip.html.includes('<img'), '富文本 HTML 不包含私密内部图片 URL');

    // 编辑页菜单进入分享 & 纯文本复制
    await welcomeCard.tap();
    await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(320);
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
    await page.waitForTimeout(220);
    await page.locator('[data-share-format="plain"]').tap();
    await page.waitForTimeout(150);
    await page.locator('[data-action="share-copy"]').tap();
    await page.waitForTimeout(300);
    eq(await page.locator('#toast').innerText(), '已复制纯文本', '复制纯文本提示');
    const plainClip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    assert(plainClip.includes('欢迎来到拾笺'), '纯文本剪贴板包含标题: ' + plainClip.slice(0, 40));
    await page.waitForTimeout(200);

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
    await page.waitForTimeout(200);
    assert((await page.locator('#sheetBody [data-action="menu-share-selection"]').count()) === 1, '菜单出现“分享所选文字”');
    assert((await page.locator('#sheetBody [data-action="menu-share-selection"]').innerText()).includes('字'), '菜单显示选中字数');
    await page.locator('#sheetBody [data-action="menu-share-selection"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享所选文字');
    await page.waitForTimeout(220);
    const selPreview = await page.locator('.share-preview').innerText();
    assert(selPreview.includes('拾笺是一个安静') && !selPreview.includes('所有记录只保存在这台设备上'), '节选预览只包含所选文字');
    eq(await page.locator('.share-options').count(), 0, '节选分享隐藏标题/标签选项');
    await page.locator('[data-action="share-copy"]').tap();
    await page.waitForTimeout(300);
    const selClip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    eq(selClip.trim(), '拾笺是一个安静', '复制节选纯文本只包含所选文字');
    await page.waitForTimeout(220);
    // 节选 Markdown 下载
    await page.locator('#editorMoreBtn').tap();
    await page.waitForSelector('#sheetOverlay.open');
    await page.locator('#sheetBody [data-action="menu-share-selection"]').tap();
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享所选文字');
    await page.waitForTimeout(200);
    await page.locator('[data-share-format="markdown"]').tap();
    await page.waitForTimeout(150);
    const [selDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-action="share-system"]').tap()
    ]);
    const selMdPath = path.join(os.tmpdir(), 'shijian-share-selection.md');
    await selDownload.saveAs(selMdPath);
    const selMd = fs.readFileSync(selMdPath, 'utf8');
    eq(selMd.trim(), '拾笺是一个安静', '节选 Markdown 文件只包含所选文字');
    await page.waitForTimeout(220);

    // 分享进来的图片
    await page.evaluate(() => window.__receiveSharedImages([
        'https://shijian.local/images/img_share_1.webp',
        'https://shijian.local/images/img_share_2.webp'
    ]));
    await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(450);
    eq(await page.locator('#editorContent img').count(), 2, '分享进来的两张图片写入新便签');
    assert((await page.locator('#editorContent img').first().evaluate(n => n.naturalWidth)) > 0, '分享图片可通过私有 URL 加载');
    assert((await page.locator('#toast').innerText()).includes('已导入 2 张分享图片'), '分享图片提示');
    const s = await state();
    const sharedNote = s.notes.find(n => (n.html || '').includes('img_share_1.webp'));
    assert(sharedNote && sharedNote.html.includes('img_share_2.webp'), '分享图片便签已保存');
    // 非法图片 URL 被过滤
    await page.evaluate(() => window.__receiveSharedImages(['javascript:alert(1)']));
    await page.waitForTimeout(150);
    assert((await page.locator('#toast').innerText()).includes('无法读取分享的图片'), '非法图片 URL 被拒绝');

    if (problems.length) {
        console.log('⚠️ 页面错误：', problems);
        process.exitCode = 1;
    } else {
        console.log('✅ 分享面板浏览器测试全部通过');
    }
} catch (err) {
    console.error('\n❌ 测试失败：', err.stack || err.message);
    if (problems.length) console.error(problems);
    process.exitCode = 1;
} finally {
    await browser.close();
    server.close();
}
