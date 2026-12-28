import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'www');
const PORT = 8766;
const URL = `http://127.0.0.1:${PORT}/index.html`;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    const rel = urlPath === '/' ? '/index.html' : urlPath;
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
});

function assert(condition, message) {
    if (!condition) throw new Error('ASSERT FAILED: ' + message);
}

function eq(actual, expected, message) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`ASSERT FAILED: ${message}\n  actual:   ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`);
    }
}

const browser = await chromium.launch({ headless: true });
const problems = [];

async function openPage(contextOptions = {}, initScript = null) {
    const context = await browser.newContext({
        viewport: { width: 412, height: 915 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        locale: 'zh-CN',
        ...contextOptions
    });
    if (initScript) await context.addInitScript(initScript);
    const page = await context.newPage();
    page.on('pageerror', err => { problems.push('pageerror: ' + err.message); console.log('[pageerror]', err.message); });
    page.on('console', msg => {
        if (msg.type() === 'error') { problems.push('console.error: ' + msg.text()); console.log('[console.error]', msg.text()); }
    });
    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForSelector('.note-card');
    await page.waitForTimeout(400);
    return { context, page };
}

async function selectText(page, text) {
    const ok = await page.evaluate((needle) => {
        const root = document.getElementById('editorContent');
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const idx = node.nodeValue.indexOf(needle);
            if (idx >= 0) {
                const r = document.createRange();
                r.setStart(node, idx);
                r.setEnd(node, idx + needle.length);
                const s = getSelection();
                s.removeAllRanges();
                s.addRange(r);
                return true;
            }
        }
        return false;
    }, text);
    await page.waitForTimeout(100);
    return ok;
}

async function storedState(page) {
    return await page.evaluate(() => JSON.parse(localStorage.getItem('shijian.notes.v1')));
}

async function waitSheetClosed(page) {
    await page.waitForFunction(() => document.getElementById('sheetOverlay').hidden === true);
}

async function waitEditorClosed(page) {
    await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
    await page.waitForTimeout(120);
}

async function runTestA() {
    console.log('\n=== A. 首页 / 搜索 / 分组筛选 / 新建便签 ===');
    const { context, page } = await openPage();
    try {
        eq(await page.locator('.note-card').count(), 4, '初始 4 条便签');
        eq(await page.locator('.note-title').allInnerTexts(), ['欢迎来到拾笺', '本周工作清单', '周末的小计划', '关于写作的两个念头'], '初始排序（置顶优先 + 最近更新）');
        eq((await page.locator('.chip').allInnerTexts()).map(s => s.replace(/\s+/g, ' ').trim()), ['全部 4', '随手记 1', '工作 1', '生活 1', '灵感 1', '新建分组'], '分组标签与计数');

        // 搜索正文
        await page.locator('#searchInput').fill('向日葵');
        await page.waitForTimeout(100);
        eq(await page.locator('.note-card').count(), 1, '正文搜索命中 1 条');
        eq(await page.locator('.note-title').innerText(), '周末的小计划', '正文搜索命中正确便签');
        eq(await page.locator('.note-preview mark').first().innerText(), '向日葵', '搜索关键词高亮');
        eq(await page.locator('#listTitle').innerText(), '搜索结果', '搜索标题');
        eq(await page.locator('#listMeta').innerText(), '找到 1 条', '搜索计数');
        assert((await page.locator('.chip.is-active').innerText()).startsWith('全部'), '输入搜索词自动切回全部分组');

        // 清空搜索
        await page.locator('#clearSearchBtn').click();
        await page.waitForTimeout(80);
        eq(await page.locator('.note-card').count(), 4, '清空搜索恢复 4 条');
        eq(await page.locator('#searchInput').inputValue(), '', '清空搜索词');

        // 多关键词
        await page.locator('#searchInput').fill('工作 分享会');
        await page.waitForTimeout(100);
        eq(await page.locator('.note-title').allInnerTexts(), ['本周工作清单'], '多关键词 AND 搜索');
        await page.locator('#searchInput').fill('工作 向日葵');
        await page.waitForTimeout(100);
        eq(await page.locator('.note-card').count(), 0, '无结果');
        assert(await page.locator('#emptyState').isVisible(), '空状态可见');
        assert((await page.locator('#emptyState').innerText()).includes('没有找到相关便签'), '搜索空状态标题');
        const queryEcho = await page.locator('#emptyState').innerText();
        assert(queryEcho.includes('工作 向日葵'), '空状态回显关键词');
        await page.locator('#emptyState [data-empty-action="clear-search"]').click();
        await page.waitForTimeout(100);
        eq(await page.locator('.note-card').count(), 4, '空状态清空搜索');

        // 搜索分组名
        await page.locator('#searchInput').fill('灵感');
        await page.waitForTimeout(100);
        eq(await page.locator('.note-title').allInnerTexts(), ['关于写作的两个念头'], '按分组名搜索');
        await page.locator('#searchInput').fill('');
        await page.waitForTimeout(80);

        // 分组筛选
        await page.locator('.chip[data-folder-id="f_work"]').click();
        await page.waitForTimeout(100);
        eq(await page.locator('.note-card').count(), 1, '工作分组 1 条');
        eq((await page.locator('#listTitle').innerText()).trim(), '工作', '分组标题');
        eq(await page.locator('#listMeta').innerText(), '1 条便签', '分组计数');
        assert((await page.locator('.chip.is-active').innerText()).includes('工作'), '工作分组激活');
        await page.locator('.chip[data-folder-id="all"]').click();
        await page.waitForTimeout(80);
        eq(await page.locator('.note-card').count(), 4, '回到全部');

        // 在分组内搜索：自动切全部；点击分组会清空搜索
        await page.locator('.chip[data-folder-id="f_life"]').click();
        await page.waitForTimeout(80);
        await page.locator('#searchInput').fill('写作');
        await page.waitForTimeout(100);
        assert((await page.locator('.chip.is-active').innerText()).startsWith('全部'), '搜索时自动选择全部');
        eq(await page.locator('.note-title').allInnerTexts(), ['关于写作的两个念头'], '跨分组搜索');
        await page.locator('.chip[data-folder-id="f_work"]').click();
        await page.waitForTimeout(100);
        eq(await page.locator('#searchInput').inputValue(), '', '点击分组清空搜索词');
        eq(await page.locator('.note-title').allInnerTexts(), ['本周工作清单'], '切到工作分组');

        // 新建分组（从标签）
        await page.locator('.chip.chip-new').click();
        await page.waitForSelector('#folderForm');
        eq(await page.locator('#sheetTitle').innerText(), '新建分组', '新建分组面板标题');
        await page.waitForTimeout(280);
        await page.locator('#folderForm [data-action="cancel-folder-form"]').click();
        await page.waitForFunction(() => document.getElementById('sheetOverlay').hidden);
        eq(await page.locator('.chip').count(), 6, '取消后分组数量不变');

        await page.locator('.chip.chip-new').click();
        await page.waitForSelector('#folderForm');
        await page.waitForTimeout(280);
        await page.locator('#folderForm button[type="submit"]').click();
        eq(await page.locator('#folderNameError').innerText(), '给分组起个名字吧', '空名称校验');
        await page.locator('#folderNameInput').fill('旅行');
        await page.locator('[data-color-choice="plum"]').click();
        await page.locator('#folderForm button[type="submit"]').click();
        await waitSheetClosed(page);
        await page.waitForTimeout(120);
        eq(await page.locator('.chip.is-active').innerText().then(s => s.replace(/\s+/g, ' ').trim()), '旅行 0', '新分组成为当前分组');
        eq((await page.locator('#listTitle').innerText()).trim(), '旅行', '新分组标题');
        assert((await page.locator('#emptyState').innerText()).includes('「旅行」还是空的'), '新分组空状态');
        let state = await storedState(page);
        const travelFolder = state.folders.find(f => f.name === '旅行');
        assert(travelFolder && travelFolder.color === 'plum', '新分组已保存且颜色正确');

        // 从空分组新建便签
        await page.locator('#emptyState [data-empty-action="new-note"]').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(180);
        eq(await page.locator('#editorFolderName').innerText(), '旅行', '新便签继承当前分组');
        eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'editorTitle', '新建便签自动聚焦标题');
        await page.keyboard.type('去海边');
        await page.locator('#editorContent').click();
        await page.keyboard.type('带上相机和防晒霜。');
        await page.waitForTimeout(450);
        eq(await page.locator('#saveStatusText').innerText(), '已保存', '自动保存完成');
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);
        eq(await page.locator('.chip.is-active').innerText().then(s => s.replace(/\s+/g, ' ').trim()), '旅行 1', '返回后停留在新便签分组');
        eq(await page.locator('.note-title').allInnerTexts(), ['去海边'], '新便签出现在列表');
        state = await storedState(page);
        const created = state.notes.find(n => n.title === '去海边');
        assert(created && created.folderId === travelFolder.id && created.plain === '带上相机和防晒霜。', '新便签数据落盘');
        console.log('A 通过');
    } finally {
        await context.close();
    }
}

async function runTestB() {
    console.log('\n=== B. 富文本编辑 / 自动保存 / 重载恢复 / 空便签 / 粘贴纯文本 ===');
    const { context, page } = await openPage();
    try {
        await page.locator('#fabBtn').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(160);
        eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'editorTitle', '新建聚焦标题');
        await page.keyboard.type('富文本测试');

        await page.locator('#editorContent').click();
        await page.keyboard.type('第一行文字');
        await page.keyboard.press('Enter');
        await page.keyboard.type('第二行文字');
        await page.keyboard.press('Enter');
        await page.keyboard.type('第三行文字');
        await page.waitForTimeout(150);

        // 加粗
        assert(await selectText(page, '第一行文字'), '选中第一行');
        await page.locator('.tool-btn[data-action="bold"]').click();
        await page.waitForTimeout(150);
        assert((await page.locator('.tool-btn[data-action="bold"]').getAttribute('aria-pressed')) === 'true', '加粗按钮激活');
        let html = await page.locator('#editorContent').innerHTML();
        assert(/font-weight:\s*bold|<b>|<strong>/.test(html), '加粗写入 HTML: ' + html);

        // 标题样式
        await selectText(page, '第二行文字');
        await page.locator('.tool-btn[data-action="style"]').click();
        await page.waitForSelector('#formatPopover:not([hidden])');
        assert((await page.locator('#formatPopover').innerText()).includes('段落样式'), '样式浮层打开');
        await page.locator('#formatPopover [data-style="h2"]').click();
        await page.waitForTimeout(180);
        assert(((await page.locator('#editorContent').innerHTML())).includes('<h2>'), 'H2 样式已应用');
        assert((await page.locator('.tool-btn[data-action="style"]').getAttribute('aria-pressed')) === 'true', '样式按钮显示激活');

        // 文字颜色 + 高亮
        await selectText(page, '第二行文字');
        await page.locator('.tool-btn[data-action="color"]').click();
        await page.waitForSelector('#formatPopover [data-value="#C85C36"]');
        await page.locator('#formatPopover [data-value="#C85C36"]').click();
        await page.waitForTimeout(150);
        await selectText(page, '第二行文字');
        await page.locator('.tool-btn[data-action="highlight"]').click();
        await page.waitForSelector('#formatPopover [data-value="#FBE08B"]');
        await page.locator('#formatPopover [data-value="#FBE08B"]').click();
        await page.waitForTimeout(180);
        html = await page.locator('#editorContent').innerHTML();
        assert(/color:\s*rgb\(200,\s*92,\s*54\)/.test(html), '文字颜色写入: ' + html);
        assert(/background-color:\s*rgb\(251,\s*224,\s*139\)/.test(html), '高亮写入: ' + html);

        // 待办清单
        await selectText(page, '第三行文字');
        await page.locator('.tool-btn[data-action="checklist"]').click();
        await page.waitForTimeout(200);
        assert(await page.locator('#editorContent ul.checklist').count() === 1, '生成待办清单');
        assert((await page.locator('#editorContent ul.checklist').innerText()).includes('第三行文字'), '清单保留文字');

        // 段落样式浮层关闭
        await page.locator('#editorContent').click({ position: { x: 20, y: 320 } }).catch(() => {});
        await page.waitForTimeout(120);

        await page.waitForFunction(() => document.getElementById('saveStatusText').textContent === '已保存', null, { timeout: 2500 });
        let state = await storedState(page);
        let note = state.notes.find(n => n.title === '富文本测试');
        assert(!!note, '便签已写入 localStorage');
        assert(note.plain.includes('☐ 第三行文字') && note.plain.startsWith('第一行文字'), '纯文本含待办标记: ' + note.plain);
        assert(!/<p>\s*<ul/i.test(note.html), '存储的 HTML 不应出现 p>ul 嵌套: ' + note.html);
        const validNesting = await page.evaluate((h) => {
            const d = document.createElement('div'); d.innerHTML = h;
            return d.querySelectorAll('p ul, p ol, p blockquote, p hr, p div').length;
        }, note.html);
        eq(validNesting, 0, '存储 HTML 无非法块嵌套');

        // 点击待办方框切换完成
        const li = page.locator('#editorContent ul.checklist li').first();
        const box = await li.boundingBox();
        await page.mouse.click(box.x + 13, box.y + box.height / 2);
        await page.waitForTimeout(450);
        assert(await li.evaluate(n => n.classList.contains('done')), '点击方框后待办完成');
        state = await storedState(page);
        note = state.notes.find(n => n.title === '富文本测试');
        assert(note.plain.includes('☑ 第三行文字'), '纯文本更新为已完成: ' + note.plain);

        // 先退出，再重载恢复
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);
        eq(await page.locator('.note-card').count(), 5, '返回首页 5 条便签');
        await page.reload({ waitUntil: 'load' });
        await page.waitForSelector('.note-card');
        await page.waitForTimeout(500);
        eq(await page.locator('.note-card').count(), 5, '重载后仍为 5 条');
        await page.locator('.note-card', { hasText: '富文本测试' }).click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(320);
        eq(await page.locator('#editorTitle').inputValue(), '富文本测试', '重载后标题正确');
        assert(await page.locator('#editorContent h2').count() === 1, '重载后 H2 保留');
        assert(await page.locator('#editorContent ul.checklist li.done').count() === 1, '重载后待办完成状态保留');
        const reopenedHtml = await page.locator('#editorContent').innerHTML();
        assert(/color:\s*rgb\(200,\s*92,\s*54\)/.test(reopenedHtml), '重载后文字颜色保留');
        assert(/background-color:\s*rgb\(251,\s*224,\s*139\)/.test(reopenedHtml), '重载后高亮保留');
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);

        // 空白便签自动丢弃
        await page.locator('#fabBtn').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(180);
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);
        eq(await page.locator('#toast').innerText(), '空白便签未保存', '空白便签提示');
        eq(await page.locator('.note-card').count(), 5, '空白便签不留在列表');
        eq((await storedState(page)).notes.length, 5, '空白便签不落盘');

        // 空正文时插入待办清单：占位文字可被直接覆盖
        await page.locator('#fabBtn').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(160);
        await page.keyboard.type('购物清单');
        await page.locator('#editorContent').click();
        await page.locator('.tool-btn[data-action="checklist"]').click();
        await page.waitForTimeout(180);
        assert((await page.locator('#editorContent ul.checklist li').innerText()).includes('待办事项'), '空行清单插入占位文字');
        await page.keyboard.type('买牛奶');
        await page.waitForTimeout(450);
        eq(await page.locator('#editorContent ul.checklist li').innerText(), '买牛奶', '输入替换占位文字');
        state = await storedState(page);
        note = state.notes.find(n => n.title === '购物清单');
        assert(note && note.plain === '☐ 买牛奶', '空行清单纯文本正确: ' + (note && note.plain));
        const invalid = await page.evaluate((h) => {
            const d = document.createElement('div'); d.innerHTML = h;
            return d.querySelectorAll('p ul, p ol, p blockquote, p hr').length;
        }, note.html);
        eq(invalid, 0, '空行插入清单后 HTML 合法: ' + note.html);
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);
        eq(await page.locator('.note-card').count(), 6, '新增购物清单便签');

        // 标题按回车跳到正文
        await page.locator('#fabBtn').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(160);
        await page.keyboard.type('回车测试');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(100);
        eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'editorContent', '标题回车跳转正文');
        await page.keyboard.type('正文从回车开始');
        await page.waitForTimeout(350);

        // 粘贴只保留纯文本
        await page.evaluate(() => {
            const dt = new DataTransfer();
            dt.setData('text/plain', '粘贴第一行\n第二行 <b>不是标签</b>');
            const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
            document.getElementById('editorContent').dispatchEvent(ev);
        });
        await page.waitForTimeout(450);
        const pasteHtml = await page.locator('#editorContent').innerHTML();
        assert(pasteHtml.includes('&lt;b&gt;不是标签&lt;/b&gt;'), '粘贴内容被转义为纯文本: ' + pasteHtml);
        assert(!/<b>不是标签<\/b>/.test(pasteHtml), '粘贴不会注入 HTML');
        state = await storedState(page);
        note = state.notes.find(n => n.title === '回车测试');
        assert(note && note.plain.includes('粘贴第一行') && note.plain.includes('第二行 <b>不是标签</b>'), '粘贴全文进入纯文本: ' + (note && note.plain));
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);
        eq(await page.locator('.note-card').count(), 7, '回车测试便签已保存');
        console.log('B 通过');
    } finally {
        await context.close();
    }
}

async function runTestC() {
    console.log('\n=== C. 分组管理 / 置顶 / 移动 / 删除 / 返回键 ===');
    const { context, page } = await openPage();
    try {
        // 分组管理：新建、校验、重命名、取消返回
        await page.locator('#manageFoldersBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        eq(await page.locator('#sheetTitle').innerText(), '分组管理', '分组管理打开');
        eq(await page.locator('.manage-row').count(), 4, '初始 4 个分组');
        eq(await page.locator('.manage-row [data-action="delete-folder"]:disabled').count(), 1, '默认分组不可删除');

        await page.locator('#sheetBody [data-action="new-folder"]').click();
        await page.waitForSelector('#folderForm');
        eq(await page.locator('#sheetTitle').innerText(), '新建分组', '进入新建表单');
        await page.waitForTimeout(280);
        await page.locator('#folderNameInput').fill('读书');
        await page.locator('[data-color-choice="teal"]').click();
        await page.locator('#folderForm button[type="submit"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分组管理');
        eq(await page.locator('.manage-row').count(), 5, '新建后 5 个分组');
        assert((await page.locator('.manage-row', { hasText: '读书' }).innerText()).includes('0 条便签'), '新分组 0 条便签');
        assert(await page.locator('.manage-row', { hasText: '读书' }).locator('.folder-dot').evaluate(n => n.style.getPropertyValue('--dot-color')) === '#2F7D7A', '新分组颜色为青碧');

        // 重命名
        await page.locator('.manage-row', { hasText: '读书' }).locator('[data-action="edit-folder"]').click();
        await page.waitForSelector('#folderForm');
        eq(await page.locator('#sheetTitle').innerText(), '编辑分组', '进入编辑表单');
        eq(await page.locator('#folderNameInput').inputValue(), '读书', '编辑表单回填名称');
        await page.waitForTimeout(280);
        await page.locator('#folderNameInput').fill('阅读');
        await page.locator('#folderForm button[type="submit"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分组管理');
        assert((await page.locator('.sheet-body').innerText()).includes('阅读'), '重命名生效');

        // 重名校验 + 取消回管理
        await page.locator('.manage-row', { hasText: '阅读' }).locator('[data-action="edit-folder"]').click();
        await page.waitForSelector('#folderForm');
        await page.waitForTimeout(280);
        await page.locator('#folderNameInput').fill('工作');
        await page.locator('#folderForm button[type="submit"]').click();
        assert((await page.locator('#folderNameError').innerText()).includes('已经有同名分组'), '重名校验');
        await page.locator('#folderForm [data-action="cancel-folder-form"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分组管理');
        eq(await page.locator('.manage-row').count(), 5, '取消编辑后仍为 5 个分组');

        // 删除空分组（先取消再确认）
        await page.locator('.manage-row', { hasText: '阅读' }).locator('[data-action="delete-folder"]').click();
        await page.waitForSelector('#confirmOverlay.open');
        eq(await page.locator('#confirmTitle').innerText(), '删除这个分组？', '删除分组确认标题');
        assert((await page.locator('#confirmMessage').innerText()).includes('0 条便签'), '确认文案包含数量');
        await page.locator('#confirmCancelBtn').click();
        await page.waitForFunction(() => document.getElementById('confirmOverlay').hidden === true);
        assert(await page.locator('#sheetOverlay.open').count() === 1, '取消确认后管理面板仍在');
        eq(await page.locator('.manage-row').count(), 5, '取消后分组仍在');
        await page.locator('.manage-row', { hasText: '阅读' }).locator('[data-action="delete-folder"]').click();
        await page.waitForSelector('#confirmOverlay.open');
        await page.locator('#confirmOkBtn').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分组管理');
        await page.waitForTimeout(250);
        eq(await page.locator('.manage-row').count(), 4, '删除后回到 4 个分组');

        // 删除有便签的分组：便签移入默认分组
        await page.locator('.manage-row', { hasText: '灵感' }).locator('[data-action="delete-folder"]').click();
        await page.waitForSelector('#confirmOverlay.open');
        assert((await page.locator('#confirmMessage').innerText()).includes('1 条便签'), '提示灵感分组有 1 条便签');
        await page.locator('#confirmOkBtn').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分组管理');
        await page.waitForTimeout(260);
        eq(await page.locator('.manage-row').count(), 3, '删除灵感后 3 个分组');
        await page.locator('#sheetCloseBtn').click();
        await waitSheetClosed(page);
        let state = await storedState(page);
        assert(!state.folders.some(f => f.name === '灵感'), '灵感分组已移除');
        eq(state.notes.find(n => n.title === '关于写作的两个念头').folderId, 'inbox', '灵感下便签移入默认分组');
        const movedCard = page.locator('.note-card', { hasText: '关于写作的两个念头' });
        assert((await movedCard.locator('.folder-badge').innerText()).includes('随手记'), '卡片分组标识更新');
        eq(await page.locator('.chip[data-folder-id="inbox"]').innerText().then(s => s.replace(/\s+/g, ' ').trim()), '随手记 2', '默认分组计数更新');

        // 置顶
        await page.locator('.note-card', { hasText: '周末的小计划' }).click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(300);
        await page.locator('#editorPinBtn').click();
        await page.waitForTimeout(360);
        eq(await page.locator('#editorPinBtn').getAttribute('aria-pressed'), 'true', '置顶按钮状态');
        eq(await page.locator('#saveStatusText').innerText(), '已保存', '置顶立即保存');
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);
        eq(await page.locator('.note-title').first().innerText(), '周末的小计划', '置顶后排第一');
        eq(await page.locator('.note-card .pin-mark').count(), 2, '两条置顶便签');

        // 从编辑页移动分组
        await page.locator('.note-card').first().click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(300);
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        eq(await page.locator('#sheetTitle').innerText(), '便签操作', '更多操作菜单');
        await page.locator('#sheetBody [data-action="menu-move"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '移动到分组');
        await page.waitForTimeout(120);
        await page.locator('#sheetBody [data-action="pick-folder"][data-id="f_work"]').click();
        await waitSheetClosed(page);
        eq(await page.locator('#editorFolderName').innerText(), '工作', '分组胶囊更新');
        eq(await page.locator('#toast').innerText(), '已移至「工作」', '移动分组提示');
        state = await storedState(page);
        assert(state.notes.find(n => n.title === '周末的小计划').folderId === 'f_work', '移动分组落盘');
        await page.locator('#editorBackBtn').click();
        await waitEditorClosed(page);
        assert((await page.locator('.note-card').first().locator('.folder-badge').innerText()).includes('工作'), '首页卡片分组已更新');
        assert((await page.locator('.chip[data-folder-id="f_work"]').innerText()).replace(/\s+/g, ' ').includes('工作 2'), '工作分组计数变为 2');

        // Android 返回键：sheet -> editor -> false
        await page.locator('.note-card').first().click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(300);
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        eq(await page.evaluate(() => window.__androidBack()), true, '返回键关闭面板');
        await page.waitForFunction(() => document.getElementById('sheetOverlay').hidden === true);
        assert(await page.locator('#editorView').evaluate(n => n.classList.contains('open')), '关闭面板后仍在编辑页');
        eq(await page.evaluate(() => window.__androidBack()), true, '返回键关闭编辑页');
        await waitEditorClosed(page);
        eq(await page.evaluate(() => window.__androidBack()), false, '首页返回键交由原生退出');

        // 删除便签：直接进入回收站并出现撤销按钮
        await page.locator('.note-card').first().click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(300);
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('#sheetBody [data-action="menu-delete"]').click();
        await waitEditorClosed(page);
        await page.waitForTimeout(320);
        assert(await page.locator('#confirmOverlay').isHidden(), '删除不再弹出确认框');
        eq(await page.locator('.note-card').count(), 3, '删除后列表剩 3 条');
        eq(await page.locator('#toast .toast-text').innerText(), '已移到回收站', '删除提示');
        eq(await page.locator('#toast .toast-action').innerText(), '撤销', '撤销按钮');
        state = await storedState(page);
        assert(!state.notes.some(n => n.title === '周末的小计划'), '删除已落盘');
        assert(state.trash.some(n => n.title === '周末的小计划'), '删除进入回收站');

        // 确认弹窗的 Android 返回键
        await page.locator('#manageFoldersBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('.manage-row', { hasText: '工作' }).locator('[data-action="delete-folder"]').click();
        await page.waitForSelector('#confirmOverlay.open');
        eq(await page.evaluate(() => window.__androidBack()), true, '返回键关闭确认框');
        await page.waitForFunction(() => document.getElementById('confirmOverlay').hidden === true);
        assert(await page.locator('#sheetOverlay.open').count() === 1, '关闭确认框后管理面板仍在');
        eq(await page.evaluate(() => window.__androidBack()), true, '返回键关闭管理面板');
        await waitSheetClosed(page);
        assert(await page.locator('#homeView').evaluate(n => !n.hasAttribute('inert')), '关闭面板后首页可交互');
        console.log('C 通过');
    } finally {
        await context.close();
    }
}

async function runTestD() {
    console.log('\n=== D. 原生桥接（保存 / 失败提示 / 复制 / 分享 / 重载） ===');
    const initScript = () => {
        window.__mock = {
            data: window.sessionStorage.getItem('__mock_notes') || '',
            fail: false,
            saves: 0,
            shares: [],
            copies: []
        };
        window.NotesNative = {
            loadData: function () { return window.__mock.data || ''; },
            saveData: function (json) {
                window.__mock.saves++;
                if (window.__mock.fail) return false;
                window.__mock.data = json;
                window.sessionStorage.setItem('__mock_notes', json);
                return true;
            },
            shareText: function (title, text) {
                window.__mock.shares.push({ title: title, text: text });
            },
            copyText: function (text) {
                window.__mock.copies.push(text);
                return true;
            }
        };
    };
    const { context, page } = await openPage({}, initScript);
    try {
        let mock = await page.evaluate(() => ({ saves: window.__mock.saves, data: window.__mock.data }));
        assert(mock.saves >= 1, '首次启动写入原生存储');
        eq(JSON.parse(mock.data).notes.length, 4, '首次启动保存 4 条示例便签');
        eq(await page.evaluate(() => localStorage.getItem('shijian.notes.v1')), null, '原生存储可用时不写 localStorage');

        await page.locator('#fabBtn').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(160);
        await page.keyboard.type('原生保存测试');
        await page.locator('#editorContent').click();
        await page.keyboard.type('正文内容');
        await page.waitForTimeout(450);
        mock = await page.evaluate(() => JSON.parse(window.__mock.data));
        let note = mock.notes.find(n => n.title === '原生保存测试');
        assert(note && note.plain === '正文内容', '原生存储包含新便签');

        // 模拟原生保存失败
        await page.evaluate(() => { window.__mock.fail = true; });
        await page.keyboard.type('更多');
        await page.waitForTimeout(460);
        eq(await page.locator('#saveStatusText').innerText(), '保存失败', '原生失败时显示保存失败');
        eq(await page.locator('#saveStatus').getAttribute('data-state'), 'error', '保存状态为 error');
        const fallback = await page.evaluate(() => JSON.parse(localStorage.getItem('shijian.notes.v1')));
        assert(fallback.notes.find(n => n.title === '原生保存测试').plain === '正文内容更多', '失败时写入备用存储');

        // 恢复后继续保存
        await page.evaluate(() => { window.__mock.fail = false; });
        await page.keyboard.type('！');
        await page.waitForTimeout(460);
        eq(await page.locator('#saveStatusText').innerText(), '已保存', '恢复后显示已保存');
        mock = await page.evaluate(() => JSON.parse(window.__mock.data));
        note = mock.notes.find(n => n.title === '原生保存测试');
        assert(note.plain === '正文内容更多！', '恢复后继续写入原生存储: ' + note.plain);

        // 重载页面：从原生存储恢复
        await page.reload({ waitUntil: 'load' });
        await page.waitForSelector('.note-card');
        await page.waitForTimeout(500);
        eq(await page.locator('.note-card').count(), 5, '重载后从原生数据恢复 5 条');
        await page.locator('.note-card', { hasText: '原生保存测试' }).click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(320);
        eq(await page.locator('#editorTitle').inputValue(), '原生保存测试', '原生数据标题保留');

        // 复制 & 分享
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('#sheetBody [data-action="menu-copy"]').click();
        await waitSheetClosed(page);
        eq(await page.locator('#toast').innerText(), '正文已复制', '复制提示');
        let calls = await page.evaluate(() => ({ copies: window.__mock.copies, shares: window.__mock.shares }));
        eq(calls.copies, ['正文内容更多！'], '原生复制收到正文');
        await page.waitForTimeout(120);
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('#sheetBody [data-action="menu-share"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '分享便签');
        await page.waitForTimeout(220);
        await page.locator('[data-action="share-system"]').click();
        await waitSheetClosed(page);
        await page.waitForTimeout(150);
        calls = await page.evaluate(() => ({ copies: window.__mock.copies, shares: window.__mock.shares }));
        eq(calls.shares.length, 1, '原生分享被调用');
        eq(calls.shares[0].title, '原生保存测试', '分享标题');
        assert(calls.shares[0].text.startsWith('原生保存测试\n\n正文内容更多！'), '分享正文格式');

        // 删除便签写入原生存储
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('#sheetBody [data-action="menu-delete"]').click();
        await waitEditorClosed(page);
        await page.waitForTimeout(320);
        mock = await page.evaluate(() => JSON.parse(window.__mock.data));
        eq(mock.notes.length, 4, '删除后原生存储剩 4 条');
        assert(!mock.notes.some(n => n.title === '原生保存测试'), '原生存储已删除该便签');
        console.log('D 通过');
    } finally {
        await context.close();
    }
}

try {
    await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
    await runTestA();
    await runTestB();
    await runTestC();
    await runTestD();
    if (problems.length) {
        console.log('\n⚠️ 页面错误：');
        problems.forEach(p => console.log(' - ' + p));
        process.exitCode = 1;
    } else {
        console.log('\n✅ 全部端到端测试通过，无页面错误');
    }
} catch (err) {
    console.error('\n❌ 测试失败：', err.stack || err.message);
    if (problems.length) problems.forEach(p => console.error(' - ' + p));
    process.exitCode = 1;
} finally {
    await browser.close();
    server.close();
}
