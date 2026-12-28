import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'www');
const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sample.png');
const PORT = 8790;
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

async function openPage() {
    const context = await browser.newContext({
        viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
        locale: 'zh-CN', acceptDownloads: true
    });
    const page = await context.newPage();
    page.on('pageerror', err => { problems.push('pageerror: ' + err.message); console.log('[pageerror]', err.message); });
    page.on('console', msg => { if (msg.type() === 'error') { problems.push('console.error: ' + msg.text()); console.log('[console.error]', msg.text()); } });
    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForSelector('.note-card');
    await page.waitForTimeout(450);
    return { context, page };
}
async function state(page) { return await page.evaluate(() => JSON.parse(localStorage.getItem('shijian.notes.v1'))); }
async function titles(page) { return await page.locator('.note-title').allInnerTexts(); }
async function closeSheet(page) {
    await page.locator('#sheetCloseBtn').click();
    await page.waitForFunction(() => document.getElementById('sheetOverlay').hidden === true);
    await page.waitForTimeout(100);
}
async function openSettings(page) {
    if (!(await page.locator('#sheetOverlay.open').count())) {
        await page.locator('#settingsBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
    }
    await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '设置');
    await page.waitForTimeout(120);
}
async function selectText(page, needle) {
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
    }, needle);
    await page.waitForTimeout(100);
    return ok;
}
async function reload(page) {
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.note-card');
    await page.waitForTimeout(500);
}

// =========================================================
// A. 标签 / 排序 / 筛选 / 标签搜索
// =========================================================
async function testTagsAndOptions() {
    console.log('\n=== A. 标签 / 排序 / 筛选 ===');
    const { context, page } = await openPage();
    try {
        assert(await page.locator('.note-tag').count() >= 4, '示例便签显示标签');
        const welcomeCard = page.locator('.note-card', { hasText: '欢迎来到拾笺' });
        assert((await welcomeCard.locator('.note-tag').innerText()).includes('#使用指南'), '卡片显示标签 #使用指南');

        // 排序与筛选面板
        await page.locator('#listOptionsBtn').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '排序与筛选');
        await page.waitForTimeout(200);
        await page.locator('[data-sort-choice="title"]').click();
        await page.waitForTimeout(160);
        let s = await state(page);
        eq(s.settings.sortBy, 'title', '按标题排序已保存');
        await page.locator('[data-filter-choice="pinned"]').click();
        await page.waitForTimeout(160);
        s = await state(page);
        eq(s.settings.filterMode, 'pinned', '仅置顶筛选已保存');
        await closeSheet(page);
        eq(await page.locator('.note-card').count(), 1, '仅置顶显示 1 条');
        assert((await page.locator('#listOptionsBtn').innerText()).includes('仅置顶'), '按筛选模式显示按钮文字');
        assert(await page.locator('#listOptionsBtn').evaluate(n => n.classList.contains('has-filter')), '筛选按钮高亮');

        // 筛选为空的状态
        await page.locator('#listOptionsBtn').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '排序与筛选');
        await page.waitForTimeout(160);
        await page.locator('[data-filter-choice="images"]').click();
        await page.waitForTimeout(160);
        await closeSheet(page);
        eq(await page.locator('.note-card').count(), 0, '含图片筛选无结果');
        assert((await page.locator('#emptyState').innerText()).includes('没有符合筛选条件的便签'), '筛选空状态');
        await page.locator('#emptyState [data-empty-action="clear-filter"]').click();
        await page.waitForTimeout(180);
        eq((await state(page)).settings.filterMode, 'all', '清除筛选');
        eq(await page.locator('.note-card').count(), 4, '清除筛选恢复 4 条');

        // 恢复最近更新排序
        await page.locator('#listOptionsBtn').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '排序与筛选');
        await page.waitForTimeout(160);
        await page.locator('[data-sort-choice="updated"]').click();
        await page.waitForTimeout(160);
        await closeSheet(page);
        eq(await titles(page), ['欢迎来到拾笺', '本周工作清单', '周末的小计划', '关于写作的两个念头'], '恢复最近更新排序');

        // 标签编辑
        await welcomeCard.click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(350);
        assert((await page.locator('#editorTags').innerText()).includes('#使用指南'), '编辑页显示标签');
        await page.locator('#editorAddTagBtn').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '编辑标签');
        await page.waitForTimeout(300);
        await page.locator('#tagAddInput').fill('#新标签');
        await page.locator('#tagAddForm button[type="submit"]').click();
        await page.waitForTimeout(120);
        assert((await page.locator('#tagEditorList').innerText()).includes('#新标签'), '标签已添加并去掉 # 存储');
        await page.locator('#tagAddInput').fill('新标签');
        await page.locator('#tagAddForm button[type="submit"]').click();
        assert((await page.locator('#tagEditorError').innerText()).includes('已经有这个标签'), '重复标签校验');
        await page.locator('[data-tag-remove="使用指南"]').click();
        await page.waitForTimeout(120);
        assert(!(await page.locator('#tagEditorList').innerText()).includes('#使用指南'), '标签已移除');
        await page.locator('[data-action="tag-editor-done"]').click();
        await page.waitForFunction(() => document.getElementById('sheetOverlay').hidden === true);
        await page.waitForTimeout(200);
        await page.locator('#editorBackBtn').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(200);
        s = await state(page);
        const welcome = s.notes.find(n => n.id === 'n_welcome');
        eq(welcome.tags, ['新标签'], '标签变更保存到数据');

        // 标签搜索
        await page.locator('#searchInput').fill('新标签');
        await page.waitForTimeout(180);
        eq(await titles(page), ['欢迎来到拾笺'], '按标签搜索命中');
        assert((await page.locator('.note-title mark').count()) + (await page.locator('.note-tag mark').count()) >= 1, '标签搜索高亮');
        await page.locator('#clearSearchBtn').click();
        await page.waitForTimeout(120);
        console.log('A 通过');
    } finally { await context.close(); }
}

// =========================================================
// B. 局部字号 / H3 / 对齐 / 查找替换 / 删除撤销 / 图片宽度
// =========================================================
async function testEditing() {
    console.log('\n=== B. 局部字号 / 查找替换 / 撤销删除 / 图片宽度 ===');
    const { context, page } = await openPage();
    let s;
    try {
        // 局部字号：选中标题中的几个字
        await page.locator('.note-card', { hasText: '欢迎来到拾笺' }).click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(350);
        assert(await selectText(page, '把每一个'), '选中行内文字');
        await page.waitForTimeout(120);
        await page.locator('.tool-btn[data-action="fontSize"]').scrollIntoViewIfNeeded();
        await page.waitForTimeout(100);
        await page.locator('.tool-btn[data-action="fontSize"]').click();
        await page.waitForSelector('#fontSizeBar:not([hidden])');
        eq(await page.locator('#fontSizeBarTitle').innerText(), '所选字号', '有行内选区时显示“所选字号”');
        const beforeGlobal = await page.locator('#editorContent').evaluate(n => getComputedStyle(n).fontSize);
        eq(beforeGlobal, '17px', '整条便签字号仍为标准');
        await page.locator('#fontSizeBar [data-fontsize-choice="xlarge"]').click();
        await page.waitForTimeout(220);
        const localInfo = await page.evaluate(() => {
            const root = document.getElementById('editorContent');
            const span = root.querySelector('.note-fs-xlarge');
            return { exists: !!span, text: span ? span.textContent : '', size: span ? parseFloat(getComputedStyle(span).fontSize) : 0, global: parseFloat(getComputedStyle(root).fontSize) };
        });
        console.log('局部字号:', localInfo);
        assert(localInfo.exists && localInfo.text === '把每一个', '仅选中文字被包进局部字号样式');
        assert(Math.abs(localInfo.size - 17 * 1.34) < 0.05, '局部字号为全局字号的 1.34 倍: ' + localInfo.size);
        assert(Math.abs(localInfo.global - 17) < 0.05, '整条便签字号未被改变');
        eq((await state(page)).settings.fontSize, 'medium', '局部字号不会改动全局设置');
        await page.locator('#fontSizeBar [data-fontsize-choice="small"]').click();
        await page.waitForTimeout(160);
        let spanSize = await page.locator('#editorContent .note-fs-small').evaluate(n => parseFloat(getComputedStyle(n).fontSize));
        assert(Math.abs(spanSize - 17 * 0.86) < 0.05, '可切换局部小号: ' + spanSize);
        await page.locator('#fontSizeBar [data-fontsize-choice="medium"]').click();
        await page.waitForTimeout(160);
        spanSize = await page.locator('#editorContent .note-fs-medium').evaluate(n => parseFloat(getComputedStyle(n).fontSize));
        assert(Math.abs(spanSize - 17) < 0.05, '局部“标准”恢复全局字号: ' + spanSize);
        await page.locator('#fontSizeBar [data-fontsize-close]').click();
        await page.waitForTimeout(160);

        // 无选区（折叠光标）时调整整条便签字号
        await page.evaluate(() => {
            const root = document.getElementById('editorContent');
            const r = document.createRange();
            r.selectNodeContents(root);
            r.collapse(false);
            const s = getSelection();
            s.removeAllRanges();
            s.addRange(r);
        });
        await page.waitForTimeout(120);
        await page.locator('.tool-btn[data-action="fontSize"]').click();
        await page.waitForSelector('#fontSizeBar:not([hidden])');
        eq(await page.locator('#fontSizeBarTitle').innerText(), '字号', '无选区时显示“字号”');
        await page.locator('#fontSizeBar [data-fontsize-choice="large"]').click();
        await page.waitForTimeout(180);
        eq(await page.locator('#editorContent').evaluate(n => getComputedStyle(n).fontSize), '19.5px', '无选区时切换整条便签字号');
        eq((await state(page)).settings.fontSize, 'large', '全局字号已保存');
        await page.locator('#fontSizeBar [data-fontsize-choice="medium"]').click();
        await page.waitForTimeout(180);
        await page.locator('#fontSizeBar [data-fontsize-close]').click();
        await page.waitForTimeout(150);

        // H3 与对齐
        const selectHeading = async () => {
            await page.evaluate(() => {
                const heading = document.querySelector('#editorContent h2, #editorContent h3');
                const range = document.createRange();
                range.selectNodeContents(heading);
                const sel = getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            });
            await page.waitForTimeout(120);
        };
        await selectHeading();
        await page.locator('.tool-btn[data-action="style"]').scrollIntoViewIfNeeded();
        await page.waitForTimeout(120);
        await page.locator('.tool-btn[data-action="style"]').click();
        await page.waitForSelector('#formatPopover:not([hidden])');
        assert((await page.locator('#formatPopover [data-style="h3"]').count()) === 1, '样式浮层含 H3');
        assert((await page.locator('#formatPopover [data-align="justifyCenter"]').count()) === 1, '样式浮层含对齐按钮');
        await page.locator('#formatPopover [data-style="h3"]').click();
        await page.waitForTimeout(180);
        assert((await page.locator('#editorContent h3').count()) === 1, '应用 H3 样式');
        await selectHeading();
        await page.locator('.tool-btn[data-action="style"]').click();
        await page.waitForSelector('#formatPopover:not([hidden])');
        await page.locator('#formatPopover [data-align="justifyCenter"]').click();
        await page.waitForTimeout(450);
        s = await state(page);
        let welcome = s.notes.find(n => n.id === 'n_welcome');
        assert(/text-align:\s*center/.test(welcome.html), '居中对齐写入 HTML: ' + welcome.html.slice(0, 160));
        assert(/<h3[^>]*>/.test(welcome.html), 'H3 写入 HTML');
        await page.locator('#editorBackBtn').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(200);

        // 查找替换 + 删除撤销（新建便签）
        await page.locator('#fabBtn').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(180);
        await page.keyboard.type('查找替换测试');
        await page.locator('#editorContent').click();
        await page.keyboard.type('苹果 香蕉 苹果 苹果');
        await page.waitForTimeout(120);
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('#sheetBody [data-action="menu-find"]').click();
        await page.waitForSelector('#findBar:not([hidden])');
        await page.waitForTimeout(150);
        // 查找条打开时不应遮挡正文，而是压缩编辑区域
        const findLayout = await page.evaluate(() => {
            const bar = document.getElementById('findBar').getBoundingClientRect();
            const scroll = document.getElementById('editorScroll').getBoundingClientRect();
            return { barBottom: bar.bottom, scrollTop: scroll.top };
        });
        assert(findLayout.barBottom <= findLayout.scrollTop + 1, '查找条位于正文区域上方，不覆盖正文');
        await page.locator('#findInput').fill('苹果');
        await page.waitForTimeout(150);
        eq(await page.locator('#findCount').innerText(), '1/3', '查找匹配计数 1/3');
        assert((await page.evaluate(() => getSelection().toString())) === '苹果', '当前匹配被选中');
        await page.locator('#findNextBtn').click();
        await page.waitForTimeout(100);
        eq(await page.locator('#findCount').innerText(), '2/3', '下一个匹配 2/3');
        // 单次替换：把当前“苹果”替换为“梨”
        await page.locator('#replaceInput').fill('梨');
        await page.locator('#replaceOneBtn').click();
        await page.waitForTimeout(200);
        eq(await page.locator('#editorContent').innerText(), '苹果 香蕉 梨 苹果', '替换当前匹配（第 2 个）');
        await page.waitForTimeout(450);
        // 全部替换
        await page.locator('#replaceAllBtn').click();
        await page.waitForTimeout(220);
        eq(await page.locator('#editorContent').innerText(), '梨 香蕉 梨 梨', '全部替换剩余匹配');
        eq(await page.locator('#findCount').innerText(), '0/0', '全部替换后无剩余匹配');
        await page.locator('#findCloseBtn').click();
        await page.waitForTimeout(160);
        assert(await page.locator('#findBar').isHidden(), '关闭查找条');
        await page.waitForTimeout(350);

        // 删除后直接撤销
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('#sheetBody [data-action="menu-delete"]').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(320);
        s = await state(page);
        eq(s.trash.length, 1, '删除后进入回收站');
        assert(await page.locator('#confirmOverlay').isHidden(), '删除不再弹出确认框');
        eq(await page.locator('#toast .toast-text').innerText(), '已移到回收站', '撤销提示文字');
        eq(await page.locator('#toast .toast-action').innerText(), '撤销', '出现撤销按钮');
        await page.locator('#toast .toast-action').click();
        await page.waitForTimeout(320);
        s = await state(page);
        eq(s.trash.length, 0, '撤销后回收站清空');
        assert(s.notes.some(n => n.title === '查找替换测试'), '撤销后便签恢复');
        eq(await page.locator('#toast').innerText(), '便签已恢复', '恢复提示');
        assert((await page.locator('.note-card', { hasText: '查找替换测试' }).count()) === 1, '首页恢复显示该便签');

        // 图片宽度
        await page.locator('.note-card', { hasText: '查找替换测试' }).click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(300);
        await page.locator('#editorContent').click();
        await page.locator('.tool-btn[data-action="image"]').scrollIntoViewIfNeeded();
        await page.waitForTimeout(150);
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.tool-btn[data-action="image"]').click()]);
        await chooser.setFiles(SAMPLE);
        await page.waitForSelector('#editorContent img');
        await page.waitForTimeout(450);
        await page.locator('#editorContent img').click();
        await page.waitForSelector('#formatPopover:not([hidden])');
        await page.locator('#formatPopover [data-image-width="s"]').click();
        await page.waitForTimeout(200);
        assert(await page.locator('#editorContent img').evaluate(n => n.classList.contains('img-w-s')), '图片宽度切为小图');
        await page.locator('#formatPopover [data-image-width="m"]').click();
        await page.waitForTimeout(200);
        assert(await page.locator('#editorContent img').evaluate(n => n.classList.contains('img-w-m')), '图片宽度切为中图');
        await page.locator('#formatPopover [data-image-width="l"]').click();
        await page.waitForTimeout(200);
        assert(await page.locator('#editorContent img').evaluate(n => n.classList.contains('img-w-l')), '图片宽度切为通栏');
        await page.waitForTimeout(400);
        s = await state(page);
        assert(s.notes.find(n => n.title === '查找替换测试').html.includes('img-w-l'), '图片宽度保存到数据');
        console.log('B 通过');
    } finally { await context.close(); }
}

// =========================================================
// C. 快照 / 回收站自动清理 / 合并与覆盖导入
// =========================================================
async function testSnapshotsAndImport() {
    console.log('\n=== C. 快照 / 回收站清理 / 合并与覆盖导入 ===');
    const { context, page } = await openPage();
    try {
        // 初始已有每日自动快照
        await openSettings(page);
        await page.locator('[data-action="open-snapshots"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '恢复快照');
        await page.waitForTimeout(220);
        assert(await page.locator('.snapshot-item').count() >= 1, '首次启动生成每日自动快照');
        assert((await page.locator('.snapshot-item').first().innerText()).includes('每日自动'), '快照类型为每日自动');
        await page.locator('#sheetCloseBtn').click();
        await page.waitForTimeout(280);

        // 新建一条便签并导出备份
        await page.locator('#fabBtn').click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(180);
        await page.keyboard.type('仅备份里有');
        await page.locator('#editorContent').click();
        await page.keyboard.type('这条便签用于测试合并导入。');
        await page.waitForTimeout(400);
        await page.locator('#editorBackBtn').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(200);

        await openSettings(page);
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.locator('[data-action="export-backup"]').click()
        ]);
        const exportPath = path.join(os.tmpdir(), 'shijian-v3-backup.json');
        await download.saveAs(exportPath);
        const backup = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
        eq(backup.data.notes.length, 5, '导出的备份包含 5 条便签');
        assert(backup.data.notes.find(n => n.title === '仅备份里有').tags.length === 0, '备份包含标签字段');
        await closeSheet(page);

        // 删除并彻底移除“仅备份里有”，让当前比备份少一条
        await page.locator('.note-card', { hasText: '仅备份里有' }).click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(280);
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        await page.locator('#sheetBody [data-action="menu-delete"]').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(280);
        await openSettings(page);
        await page.locator('[data-action="open-trash"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '回收站');
        await page.waitForTimeout(200);
        await page.locator('[data-action="trash-delete"]').click();
        await page.waitForSelector('#confirmOverlay.open');
        await page.waitForTimeout(220);
        await page.locator('#confirmOkBtn').click();
        await page.waitForTimeout(260);
        await page.locator('#sheetCloseBtn').click();
        await page.waitForTimeout(280);
        let s = await state(page);
        eq(s.notes.length, 4, '当前剩 4 条便签');
        eq(s.trash.length, 0, '回收站为空');

        // 合并导入
        await openSettings(page);
        const [chooser] = await Promise.all([
            page.waitForEvent('filechooser'),
            page.locator('[data-action="import-backup"]').click()
        ]);
        await chooser.setFiles(exportPath);
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '导入备份');
        await page.waitForTimeout(220);
        assert((await page.locator('.import-summary').innerText()).includes('5'), '导入面板显示备份条数');
        assert((await page.locator('[data-action="import-merge"]').count()) === 1, '提供合并导入');
        assert((await page.locator('[data-action="import-overwrite"]').count()) === 1, '提供覆盖导入');
        await page.locator('[data-action="import-merge"]').click();
        await page.waitForFunction(() => document.getElementById('sheetOverlay').hidden === true);
        await page.waitForTimeout(280);
        s = await state(page);
        eq(s.notes.length, 5, '合并后新增 1 条');
        assert(s.notes.some(n => n.title === '仅备份里有'), '合并恢复备份中缺少的便签');
        assert((await page.locator('#toast').innerText()).includes('新增 1 条便签'), '合并提示新增数量');
        assert((await page.locator('#toast').innerText()).includes('跳过 4 条重复'), '合并提示跳过重复数量');

        // 导入前快照存在，可恢复到合并前
        await openSettings(page);
        await page.locator('[data-action="open-snapshots"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '恢复快照');
        await page.waitForTimeout(220);
        assert((await page.locator('.snapshot-list').innerText()).includes('导入前自动'), '存在导入前自动快照');
        await page.locator('.snapshot-item', { hasText: '导入前自动' }).first().locator('[data-action="snapshot-restore"]').click();
        await page.waitForSelector('#confirmOverlay.open');
        await page.waitForTimeout(240);
        assert((await page.locator('#confirmTitle').innerText()).includes('恢复这个快照'), '恢复快照确认');
        await page.locator('#confirmOkBtn').click();
        await page.waitForTimeout(450);
        s = await state(page);
        eq(s.notes.length, 4, '恢复合并前快照后回到 4 条');
        assert(!s.notes.some(n => n.title === '仅备份里有'), '快照恢复移除合并新增便签');

        // 覆盖导入
        await openSettings(page);
        const [chooser2] = await Promise.all([
            page.waitForEvent('filechooser'),
            page.locator('[data-action="import-backup"]').click()
        ]);
        await chooser2.setFiles(exportPath);
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '导入备份');
        await page.waitForTimeout(220);
        await page.locator('[data-action="import-overwrite"]').click();
        await page.waitForSelector('#confirmOverlay.open');
        await page.waitForTimeout(240);
        eq(await page.locator('#confirmTitle').innerText(), '覆盖当前全部数据？', '覆盖导入需要二次确认');
        await page.locator('#confirmOkBtn').click();
        await page.waitForTimeout(480);
        s = await state(page);
        eq(s.notes.length, 5, '覆盖导入恢复 5 条便签');
        assert(s.notes.some(n => n.title === '仅备份里有'), '覆盖导入恢复备份便签');

        // 取消导入返回设置面板
        await openSettings(page);
        const [chooser3] = await Promise.all([
            page.waitForEvent('filechooser'),
            page.locator('[data-action="import-backup"]').click()
        ]);
        await chooser3.setFiles(exportPath);
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '导入备份');
        await page.waitForTimeout(200);
        await page.locator('[data-action="import-cancel"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '设置');
        await page.waitForTimeout(200);
        await closeSheet(page);

        // 回收站清理设置 + 超过保留天数的自动清理
        await openSettings(page);
        await page.locator('[data-trash-retention="7"]').click();
        await page.waitForTimeout(180);
        s = await state(page);
        eq(s.settings.trashRetentionDays, 7, '回收站保留天数改为 7 天');
        await closeSheet(page);

        // 注入一条 40 天前的回收站记录和一条 1 天前的记录
        s = await state(page);
        const base = s.notes[0];
        s.trash = [
            Object.assign({}, base, { id: 'old_trash', title: '过期回收站便签', deletedAt: Date.now() - 40 * 86400000 }),
            Object.assign({}, base, { id: 'fresh_trash', title: '未过期回收站便签', deletedAt: Date.now() - 1 * 86400000 })
        ];
        await page.evaluate((data) => localStorage.setItem('shijian.notes.v1', JSON.stringify(data)), s);
        await reload(page);
        s = await state(page);
        eq(s.trash.length, 1, '启动时自动清理超过 7 天的回收站便签');
        eq(s.trash[0].id, 'fresh_trash', '未过期的回收站便签保留');
        await openSettings(page);
        await page.locator('[data-trash-retention="0"]').click();
        await page.waitForTimeout(180);
        s = await state(page);
        eq(s.settings.trashRetentionDays, 0, '可关闭自动清理');
        console.log('C 通过');
    } finally { await context.close(); }
}

// =========================================================
// D. 复杂密码锁 / PIN / 冷却 / 防截屏 / 快捷入口 / 分享 / Markdown
// =========================================================
async function testLockAndSystem() {
    console.log('\n=== D. 复杂密码 / PIN 切换 / 冷却 / 分享与快捷入口 / Markdown ===');
    const { context, page } = await openPage();
    try {
        // 默认开启防截屏
        let s = await state(page);
        eq(s.settings.screenSecurity, true, '防截屏默认开启');
        await openSettings(page);
        const secRow = page.locator('.setting-row', { hasText: '防截屏与最近任务隐藏' });
        assert((await secRow.locator('[data-toggle="screen-security"]').getAttribute('aria-checked')) === 'true', '设置显示防截屏开启');
        await secRow.locator('[data-toggle="screen-security"]').click();
        await page.waitForTimeout(180);
        s = await state(page);
        eq(s.settings.screenSecurity, false, '防截屏开关可关闭');
        await page.locator('.setting-row', { hasText: '防截屏与最近任务隐藏' }).locator('[data-toggle="screen-security"]').click();
        await page.waitForTimeout(180);

        // 开启应用锁：选择复杂密码
        await page.locator('[data-toggle="lock"]').click();
        await page.waitForSelector('#pinForm');
        await page.waitForTimeout(300);
        assert((await page.locator('[data-locktype-choice="pin"]').getAttribute('aria-checked')) === 'true', '默认选择 4 位 PIN');
        await page.locator('[data-locktype-choice="password"]').click();
        await page.waitForTimeout(120);
        eq((await page.locator('#pinNewLabel').innerText()), '新密码', '切换复杂密码后标签变化');
        eq(await page.locator('#pinNew').getAttribute('inputmode'), 'text', '复杂密码使用文本输入');
        await page.locator('#pinNew').fill('abc');
        await page.locator('#pinConfirm').fill('abc');
        await page.locator('#pinForm button[type="submit"]').click();
        assert((await page.locator('#pinFormError').innerText()).includes('6-32 位'), '弱密码校验');
        await page.locator('#pinNew').fill('123456');
        await page.locator('#pinConfirm').fill('123456');
        await page.locator('#pinForm button[type="submit"]').click();
        assert((await page.locator('#pinFormError').innerText()).includes('字母和数字'), '纯数字复杂密码校验');
        await page.locator('#pinNew').fill('abc123');
        await page.locator('#pinConfirm').fill('abc124');
        await page.locator('#pinForm button[type="submit"]').click();
        assert((await page.locator('#pinFormError').innerText()).includes('不一致'), '两次密码不一致校验');
        await page.locator('#pinConfirm').fill('abc123');
        await page.locator('#pinForm button[type="submit"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '设置');
        await page.waitForTimeout(240);
        s = await state(page);
        eq(s.settings.lockEnabled, true, '应用锁开启');
        eq(s.settings.lockType, 'password', '锁类型为复杂密码');
        assert(/^[a-f0-9]{64}$/.test(s.settings.pinHash), '保存密码摘要');
        assert(!JSON.stringify(s).includes('abc123'), '不保存明文密码');
        assert((await page.locator('.setting-row', { hasText: '应用锁' }).first().innerText()).includes('复杂密码'), '设置显示复杂密码说明');
        await closeSheet(page);

        // 重载进入复杂密码锁屏
        await reload(page);
        assert(await page.locator('#lockScreen').isVisible(), '重载后显示锁屏');
        assert(await page.locator('#lockPasswordWrap').isVisible(), '显示密码输入区');
        assert(await page.locator('#pinDots').isHidden(), '密码模式隐藏 PIN 圆点');
        assert(await page.locator('#pinKeypad').isHidden(), '密码模式隐藏数字键盘');
        assert((await page.locator('#lockHint').innerText()).includes('输入密码'), '锁屏提示输入密码');

        // 连续 5 次输错进入冷却
        for (let i = 0; i < 5; i++) {
            await page.locator('#lockPasswordInput').fill('wrong' + i);
            await page.locator('#lockPasswordSubmit').click();
            await page.waitForTimeout(100);
        }
        await page.waitForTimeout(150);
        assert((await page.locator('#lockError').innerText()).includes('尝试次数过多'), '连续失败 5 次进入冷却: ' + (await page.locator('#lockError').innerText()));
        assert(await page.locator('#lockScreen').evaluate(n => n.classList.contains('is-cooling')), '锁屏处于冷却状态');
        assert(await page.locator('#lockPasswordInput').isDisabled(), '冷却期间输入框禁用');
        const guard = await page.evaluate(() => JSON.parse(localStorage.getItem('shijian.lock.guard') || '{}'));
        assert(guard.lockedUntil > Date.now(), '冷却截止时间已持久化');

        // 缩短冷却时间后重载，验证冷却结束恢复输入
        guard.lockedUntil = Date.now() + 700;
        await page.evaluate((g) => localStorage.setItem('shijian.lock.guard', JSON.stringify(g)), guard);
        await reload(page);
        await page.waitForTimeout(250);
        assert((await page.locator('#lockError').innerText()).includes('尝试次数过多'), '重载后冷却仍生效');
        await page.waitForTimeout(900);
        assert(!(await page.locator('#lockPasswordInput').isDisabled()), '冷却结束后输入框恢复');
        assert((await page.locator('#lockError').innerText()) === '', '冷却结束后错误提示清除');
        await page.locator('#lockPasswordInput').fill('abc123');
        await page.locator('#lockPasswordSubmit').click();
        await page.waitForFunction(() => document.getElementById('lockScreen').hidden === true);
        await page.waitForTimeout(220);
        eq(await page.locator('#lockScreen').isHidden(), true, '正确复杂密码解锁');

        // 修改为 4 位 PIN
        await openSettings(page);
        await page.locator('[data-action="change-pin"]').click();
        await page.waitForSelector('#pinForm');
        await page.waitForTimeout(300);
        eq(await page.locator('#pinCurrentLabel, label[for="pinCurrent"]').first().innerText(), '当前密码', '修改时当前字段按复杂密码显示');
        await page.locator('#pinCurrent').fill('abc123');
        await page.locator('[data-locktype-choice="pin"]').click();
        await page.waitForTimeout(120);
        eq(await page.locator('#pinNewLabel').innerText(), '新 PIN', '切换到 PIN 标签更新');
        await page.locator('#pinNew').fill('4321');
        await page.locator('#pinConfirm').fill('4321');
        await page.locator('#pinForm button[type="submit"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '设置');
        await page.waitForTimeout(240);
        s = await state(page);
        eq(s.settings.lockType, 'pin', '已切换为 PIN 锁');
        await closeSheet(page);
        await reload(page);
        assert(await page.locator('#pinKeypad').isVisible(), '重载后显示 PIN 键盘');
        assert(await page.locator('#lockPasswordWrap').isHidden(), 'PIN 模式隐藏密码输入');
        for (const ch of '4321') {
            await page.locator(`.pin-key[data-key="${ch}"]`).click();
            await page.waitForTimeout(50);
        }
        await page.waitForFunction(() => document.getElementById('lockScreen').hidden === true);
        await page.waitForTimeout(220);

        // 锁屏状态下接收分享文本：解锁后自动创建便签
        await openSettings(page);
        await page.locator('#sheetCloseBtn').click();
        await page.waitForTimeout(260);
        await page.evaluate(() => window.__onAppHidden());
        await page.evaluate(() => window.__onAppShown());
        await page.waitForTimeout(150);
        assert(await page.locator('#lockScreen').isVisible(), '从后台返回重新锁定');
        await page.evaluate(() => window.__receiveSharedText('锁屏时分享的标题\n第一段分享内容\n\n第二段分享内容'));
        await page.waitForTimeout(150);
        assert(await page.locator('#lockScreen').isVisible(), '锁定状态下分享内容先排队');
        for (const ch of '4321') {
            await page.locator(`.pin-key[data-key="${ch}"]`).click();
            await page.waitForTimeout(50);
        }
        await page.waitForFunction(() => document.getElementById('lockScreen').hidden === true);
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'), null, { timeout: 3000 });
        await page.waitForTimeout(300);
        eq(await page.locator('#editorTitle').inputValue(), '锁屏时分享的标题', '分享文本首行作为标题');
        assert((await page.locator('#editorContent').innerText()).includes('第一段分享内容'), '分享文本正文写入');
        assert((await page.locator('#editorContent').innerText()).includes('第二段分享内容'), '分享文本分段写入');
        await page.locator('#editorBackBtn').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(220);

        // 快捷入口新建便签
        await page.evaluate(() => window.__openNewNote());
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(200);
        await page.keyboard.type('快捷入口便签');
        await page.waitForTimeout(360);
        await page.locator('#editorBackBtn').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(200);
        assert((await page.locator('.note-card', { hasText: '快捷入口便签' }).count()) === 1, '快捷入口创建便签成功');

        // 导出单条便签为 Markdown
        await page.locator('.note-card', { hasText: '欢迎来到拾笺' }).click();
        await page.waitForFunction(() => document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(320);
        await page.locator('#editorMoreBtn').click();
        await page.waitForSelector('#sheetOverlay.open');
        const [mdDownload] = await Promise.all([
            page.waitForEvent('download'),
            page.locator('#sheetBody [data-action="menu-export-md"]').click()
        ]);
        const mdPath = path.join(os.tmpdir(), 'shijian-v3-note.md');
        await mdDownload.saveAs(mdPath);
        const md = fs.readFileSync(mdPath, 'utf8');
        assert(md.startsWith('# 欢迎来到拾笺'), 'Markdown 含一级标题');
        assert(md.includes('## 把每一个念头，轻轻收好'), 'Markdown 转换 H2');
        assert(md.includes('- [x] 点右下角「新建」，写下第一条便签'), 'Markdown 转换已办清单');
        assert(md.includes('- [ ] 用工具栏的 **加粗**、*斜体* 和 高亮 标记重点'), 'Markdown 转换未办清单与行内格式');
        assert(md.includes('标签：#使用指南'), 'Markdown 含标签');
        await page.waitForTimeout(250);

        // 关闭密码锁
        await page.locator('#editorBackBtn').click();
        await page.waitForFunction(() => !document.getElementById('editorView').classList.contains('open'));
        await page.waitForTimeout(200);
        await openSettings(page);
        await page.locator('[data-toggle="lock"]').click();
        await page.waitForSelector('#pinForm');
        await page.waitForTimeout(300);
        await page.locator('#pinCurrent').fill('4321');
        await page.locator('#pinForm button[type="submit"]').click();
        await page.waitForFunction(() => document.getElementById('sheetTitle').textContent === '设置');
        await page.waitForTimeout(220);
        await closeSheet(page);
        s = await state(page);
        eq(s.settings.lockEnabled, false, '应用锁已关闭');
        console.log('D 通过');
    } finally { await context.close(); }
}

try {
    await new Promise(r => server.listen(PORT, '127.0.0.1', r));
    await testTagsAndOptions();
    await testEditing();
    await testSnapshotsAndImport();
    await testLockAndSystem();
    if (problems.length) {
        console.log('\n⚠️ 页面错误：');
        problems.forEach(p => console.log(' - ' + p));
        process.exitCode = 1;
    } else {
        console.log('\n✅ v3 浏览器功能测试全部通过');
    }
} catch (err) {
    console.error('\n❌ 测试失败：', err.stack || err.message);
    if (problems.length) problems.forEach(p => console.error(' - ' + p));
    process.exitCode = 1;
} finally {
    await browser.close();
    server.close();
}
