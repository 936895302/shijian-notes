/* =========================================================
   拾笺 · 应用逻辑
   纯前端、离线运行；在 APK 内通过 NotesNative 桥接保存数据
   ========================================================= */
(function () {
    'use strict';

    // ---------------------------------------------------------
    // 常量
    // ---------------------------------------------------------

    var APP_VERSION = '3.2.2';
    var DATA_VERSION = 3;
    var STORAGE_KEY = 'shijian.notes.v1';
    var SNAPSHOT_KEY = 'shijian.snapshots.v1';
    var AUTO_SNAPSHOT_KEEP = 7;
    var PREIMPORT_SNAPSHOT_KEEP = 5;
    var DEFAULT_FOLDER_ID = 'inbox';
    var SAVE_DELAY = 280;
    var MAX_IMAGE_DATA_URL = 650000;
    var PHOTO_MAX_SIDE = 1280;

    var COLOR_MAP = {
        coral: { value: '#C85C36', soft: '#F7E3D7', darkValue: '#F0946C', darkSoft: '#3B261D', name: '陶土红' },
        amber: { value: '#C58A24', soft: '#F8EBCF', darkValue: '#E3B155', darkSoft: '#3A2E18', name: '琥珀黄' },
        sage: { value: '#587866', soft: '#DDEBE1', darkValue: '#8DB39C', darkSoft: '#21332A', name: '鼠尾草绿' },
        teal: { value: '#2F7D7A', soft: '#D5ECE9', darkValue: '#6FBDB8', darkSoft: '#1B3533', name: '青碧' },
        blue: { value: '#4477A8', soft: '#DCE9F5', darkValue: '#82ACD6', darkSoft: '#1D2D3F', name: '雾蓝' },
        plum: { value: '#7A5796', soft: '#EADFF2', darkValue: '#B795D3', darkSoft: '#30243A', name: '梅紫' },
        rose: { value: '#B4526C', soft: '#F6DDE5', darkValue: '#E08AA0', darkSoft: '#3C232B', name: '玫瑰' }
    };
    var COLOR_KEYS = ['coral', 'amber', 'sage', 'teal', 'blue', 'plum', 'rose'];

    var STYLE_OPTIONS = [
        { key: 'p', sample: '正文', name: '默认', cls: 'p' },
        { key: 'h1', sample: '大标题', name: 'H1', cls: 'h1' },
        { key: 'h2', sample: '小标题', name: 'H2', cls: 'h2' },
        { key: 'h3', sample: '三级标题', name: 'H3', cls: 'h3' },
        { key: 'blockquote', sample: '「把想法写成句子」', name: '引用', cls: 'quote' }
    ];

    var FONT_COLORS = [
        { light: '#2B2722', dark: '#EFE7DA', label: '默认墨色' },
        { light: '#C85C36', dark: '#F0946C', label: '陶土红' },
        { light: '#B7791F', dark: '#E3B155', label: '琥珀黄' },
        { light: '#3F7D5B', dark: '#8DB39C', label: '松石绿' },
        { light: '#2F6F9E', dark: '#82ACD6', label: '雾蓝' },
        { light: '#6B4EA8', dark: '#B795D3', label: '梅紫' },
        { light: '#B9446B', dark: '#E08AA0', label: '玫瑰红' }
    ];

    var HIGHLIGHT_COLORS = [
        { value: 'transparent', label: '无高亮', none: true },
        { value: '#FBE08B', dark: '#5B4A16', label: '鹅黄' },
        { value: '#F8C9B6', dark: '#5A372B', label: '蜜桃' },
        { value: '#BFE3C8', dark: '#284636', label: '薄荷' },
        { value: '#BBDDF2', dark: '#263C52', label: '天青' },
        { value: '#E3D0F5', dark: '#3F3154', label: '丁香' },
        { value: '#F5C2D3', dark: '#54303E', label: '樱粉' }
    ];

    var THEME_OPTIONS = [
        { key: 'system', label: '跟随系统' },
        { key: 'light', label: '浅色' },
        { key: 'dark', label: '深色' }
    ];

    var FONT_SIZE_OPTIONS = [
        { key: 'small', label: '小', px: 15, name: '小号' },
        { key: 'medium', label: '标准', px: 17, name: '标准' },
        { key: 'large', label: '大', px: 19.5, name: '大号' },
        { key: 'xlarge', label: '特大', px: 22, name: '特大号' }
    ];

    var ICON = {
        pinSmall: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M9.2 3.8h5.6l-.7 5.1 3 2.9v1.5h-4.6v6.2l-.8.8-.8-.8v-6.2H6.3v-1.5l3-2.9Z"/></svg>',
        arrowRight: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
        plusSmall: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
        checkSmall: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"/></svg>',
        closeSmall: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
        edit: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17Z"/><path d="m14 7 3 3"/></svg>',
        trash: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6.5 7l.8 12.2h9.4L17.5 7M10 11v4.5M14 11v4.5"/></svg>',
        folder: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.2a2 2 0 0 1 2-2h4.1l2 2.2h6.9a2 2 0 0 1 2 2v8.1a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/></svg>',
        copy: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.4"/><path d="M15.5 8.5V6.9a2 2 0 0 0-2-2H6.9a2 2 0 0 0-2 2v6.6a2 2 0 0 0 2 2h1.6"/></svg>',
        share: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="m8.4 10.7 7.2-3.9M8.4 13.3l7.2 3.9"/></svg>',
        chevronRight: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
        moon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.4 8.4 0 1 0 20 14.2Z"/></svg>',
        font: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 18 5-12 5 12M5.8 14h6.4M17 7v10M14.8 9.2 17 7l2.2 2.2M14.8 14.8 17 17l2.2-2.2"/></svg>',
        lock: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.6"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7M12 14.5v2.2"/></svg>',
        fingerprint: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 11.2a2.2 2.2 0 0 1 2.2 2.2c0 2.2-.3 4.3-1.1 6.1"/><path d="M8.3 19.3c.6-1.3 1-2.8 1-4.4a2.2 2.2 0 0 1 .6-1.5"/><path d="M12 4.5c4.1 0 7.5 3.3 7.5 7.4 0 1.4-.1 2.8-.4 4.1"/><path d="M4.9 14.9c.1-1 .1-2 .1-3 0-3.8 3.1-6.9 7-6.9"/><path d="M6.1 7.8C4.8 9.2 4 11 4 13c0 1.5.2 3 .6 4.3"/><path d="M12 8.2c2 0 3.6 1.6 3.6 3.6 0 2.4-.5 4.7-1.4 6.6"/></svg>',
        download: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.5v10.5M7.8 11l4.2 4.2 4.2-4.2M5 19.5h14"/></svg>',
        upload: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.5V5M7.8 9.2 12 5l4.2 4.2M5 19.5h14"/></svg>',
        restore: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8.5V4.5M5 8.5h4M5.6 8.2A8 8 0 1 1 4 13"/></svg>',
        image: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.8"/><circle cx="8.4" cy="9.4" r="1.5"/><path d="m5 17 4.7-4.6 3.2 3.1 2.6-2.5 3.8 3.7"/></svg>'
    };

    // ---------------------------------------------------------
    // DOM 引用
    // ---------------------------------------------------------

    function $(id) {
        return document.getElementById(id);
    }

    var el = {
        homeView: $('homeView'),
        editorView: $('editorView'),
        searchInput: $('searchInput'),
        clearSearchBtn: $('clearSearchBtn'),
        manageFoldersBtn: $('manageFoldersBtn'),
        settingsBtn: $('settingsBtn'),
        folderStrip: $('folderStrip'),
        listTitle: $('listTitle'),
        listMeta: $('listMeta'),
        listOptionsBtn: $('listOptionsBtn'),
        listOptionsLabel: $('listOptionsLabel'),
        noteList: $('noteList'),
        emptyState: $('emptyState'),
        fabBtn: $('fabBtn'),

        editorBackBtn: $('editorBackBtn'),
        saveStatus: $('saveStatus'),
        saveStatusText: $('saveStatusText'),
        editorPinBtn: $('editorPinBtn'),
        editorMoreBtn: $('editorMoreBtn'),
        editorScroll: $('editorScroll'),
        editorFolderBtn: $('editorFolderBtn'),
        editorFolderName: $('editorFolderName'),
        editorTags: $('editorTags'),
        editorAddTagBtn: $('editorAddTagBtn'),
        editorTitle: $('editorTitle'),
        editorMeta: $('editorMeta'),
        editorContentWrap: $('editorContentWrap'),
        editorContent: $('editorContent'),
        formatPopover: $('formatPopover'),
        editorToolbar: $('editorToolbar'),
        toolbarScroll: $('toolbarScroll'),
        fontSizeBar: $('fontSizeBar'),
        fontSizeBarTitle: $('fontSizeBarTitle'),
        findBar: $('findBar'),
        findInput: $('findInput'),
        findCount: $('findCount'),
        findPrevBtn: $('findPrevBtn'),
        findNextBtn: $('findNextBtn'),
        findCloseBtn: $('findCloseBtn'),
        replaceInput: $('replaceInput'),
        replaceOneBtn: $('replaceOneBtn'),
        replaceAllBtn: $('replaceAllBtn'),

        sheetOverlay: $('sheetOverlay'),
        sheetTitle: $('sheetTitle'),
        sheetCloseBtn: $('sheetCloseBtn'),
        sheetBody: $('sheetBody'),

        confirmOverlay: $('confirmOverlay'),
        confirmTitle: $('confirmTitle'),
        confirmMessage: $('confirmMessage'),
        confirmCancelBtn: $('confirmCancelBtn'),
        confirmOkBtn: $('confirmOkBtn'),

        lockScreen: $('lockScreen'),
        lockHint: $('lockHint'),
        pinDots: $('pinDots'),
        pinKeypad: $('pinKeypad'),
        lockBiometricBtn: $('lockBiometricBtn'),
        lockPasswordWrap: $('lockPasswordWrap'),
        lockPasswordInput: $('lockPasswordInput'),
        lockPasswordToggle: $('lockPasswordToggle'),
        lockPasswordSubmit: $('lockPasswordSubmit'),
        lockBiometricAlt: $('lockBiometricAlt'),
        lockError: $('lockError'),

        importFileInput: $('importFileInput'),
        imageFileInput: $('imageFileInput'),
        themeColorMeta: $('themeColorMeta'),

        toast: $('toast')
    };

    var nativeBridge = (typeof window.NotesNative !== 'undefined' && window.NotesNative) ? window.NotesNative : null;

    // ---------------------------------------------------------
    // 运行时状态
    // ---------------------------------------------------------

    var state = { version: DATA_VERSION, folders: [], notes: [], trash: [], settings: defaultSettings() };
    var ui = {
        view: 'home',           // home | editor
        activeFolder: 'all',    // all | folder id
        query: '',
        editingId: null,
        newNoteId: null,
        popover: null,          // style | color | highlight | image | null
        sheet: null,            // { kind }
        form: null,             // 表单临时状态（分组 / 密码）
        confirm: null,          // { onConfirm }
        fontSizeBarOpen: false,
        toolbarScrollLeft: 0,
        findOpen: false,
        shareNoteId: null,
        locked: false
    };

    var resolvedTheme = 'light';
    var saveTimer = null;
    var savePending = false;
    var saveFailed = false;
    var toastTimer = null;
    var toastAction = null;
    var sheetHideTimer = null;
    var confirmHideTimer = null;
    var savedRange = null;
    var lockState = { pin: '', failures: 0, busy: false };
    var findState = { matches: [], index: -1, query: '' };
    var shareState = { format: 'plain', includeTitle: true, includeTags: false };
    var selectedImage = null;
    var pendingImportText = null;
    var pendingImportParsed = null;
    var relockPending = false;
    var settingsScrollTop = 0;
    var systemDarkQuery = null;

    // ---------------------------------------------------------
    // 基础工具
    // ---------------------------------------------------------

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function uid(prefix) {
        return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    function escapeRegExp(text) {
        return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function pad2(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function startOfDay(date) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    }

    function formatClock(ts) {
        var d = new Date(ts);
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function formatListDate(ts) {
        var now = new Date();
        var d = new Date(ts);
        var diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
        if (diffDays === 0) return '今天 ' + formatClock(ts);
        if (diffDays === 1) return '昨天 ' + formatClock(ts);
        if (diffDays > 1 && diffDays < 7) {
            var week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
            return week + ' ' + formatClock(ts);
        }
        if (d.getFullYear() === now.getFullYear()) {
            return (d.getMonth() + 1) + '月' + d.getDate() + '日';
        }
        return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
    }

    function formatEditorTime(ts) {
        var now = new Date();
        var d = new Date(ts);
        var diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
        if (diffDays === 0) return '今天 ' + formatClock(ts);
        if (diffDays === 1) return '昨天 ' + formatClock(ts);
        if (d.getFullYear() === now.getFullYear()) {
            return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + formatClock(ts);
        }
        return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
    }

    function formatDateTime(ts) {
        var d = new Date(ts);
        var now = new Date();
        var datePart = (d.getFullYear() === now.getFullYear())
            ? ((d.getMonth() + 1) + '月' + d.getDate() + '日')
            : (d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日');
        return datePart + ' ' + formatClock(ts);
    }

    function charCount(text) {
        var compact = String(text || '').replace(/\s+/g, '');
        return Array.from(compact).length;
    }

    function normalizeQuery(value) {
        return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
    }

    function getSearchTerms() {
        var q = normalizeQuery(ui.query);
        if (!q) return [];
        return q.split(' ').filter(Boolean).slice(0, 8);
    }

    function findFolder(id) {
        for (var i = 0; i < state.folders.length; i++) {
            if (state.folders[i].id === id) return state.folders[i];
        }
        return null;
    }

    function defaultFolder() {
        return findFolder(DEFAULT_FOLDER_ID) || state.folders[0] || {
            id: DEFAULT_FOLDER_ID, name: '随手记', color: 'coral', createdAt: Date.now()
        };
    }

    function folderOf(note) {
        return findFolder(note && note.folderId) || defaultFolder();
    }

    function defaultSettings() {
        return {
            theme: 'system',
            fontSize: 'medium',
            lockEnabled: false,
            lockType: 'pin',
            pinHash: '',
            pinSalt: '',
            biometricEnabled: false,
            screenSecurity: true,
            trashRetentionDays: 30,
            sortBy: 'updated',
            filterMode: 'all'
        };
    }

    function normalizeTags(tags) {
        var result = [];
        if (!Array.isArray(tags)) return result;
        for (var i = 0; i < tags.length && result.length < 8; i++) {
            if (typeof tags[i] !== 'string') continue;
            var tag = tags[i].trim().replace(/^#+/, '').replace(/\s+/g, ' ').slice(0, 16);
            if (!tag) continue;
            var duplicate = false;
            for (var j = 0; j < result.length; j++) {
                if (result[j].toLowerCase() === tag.toLowerCase()) { duplicate = true; break; }
            }
            if (!duplicate) result.push(tag);
        }
        return result;
    }

    function isValidTheme(value) {
        return value === 'system' || value === 'light' || value === 'dark';
    }

    function isValidFontSize(value) {
        return value === 'small' || value === 'medium' || value === 'large' || value === 'xlarge';
    }

    function visualOf(folder) {
        var entry = COLOR_MAP[folder && folder.color] || COLOR_MAP.coral;
        if (resolvedTheme === 'dark') {
            return { value: entry.darkValue, soft: entry.darkSoft, name: entry.name };
        }
        return { value: entry.value, soft: entry.soft, name: entry.name };
    }

    function hasMediaContent(html) {
        return /<(img|hr)\b/i.test(String(html || ''));
    }

    function isNoteBlank(note) {
        if (!note) return true;
        return !String(note.title || '').trim() && !String(note.plain || '').trim() && !hasMediaContent(note.html);
    }

    function countNotesInFolder(folderId) {
        var count = 0;
        for (var i = 0; i < state.notes.length; i++) {
            if (state.notes[i].folderId === folderId) count++;
        }
        return count;
    }

    function currentNote() {
        if (!ui.editingId) return null;
        for (var i = 0; i < state.notes.length; i++) {
            if (state.notes[i].id === ui.editingId) return state.notes[i];
        }
        return null;
    }

    function nextUnusedColor() {
        for (var i = 0; i < COLOR_KEYS.length; i++) {
            var key = COLOR_KEYS[i];
            var used = false;
            for (var j = 0; j < state.folders.length; j++) {
                if (state.folders[j].color === key) {
                    used = true;
                    break;
                }
            }
            if (!used) return key;
        }
        return COLOR_KEYS[state.folders.length % COLOR_KEYS.length];
    }

    function setInert(node, value) {
        if (!node) return;
        if (value) {
            node.setAttribute('inert', '');
            if ('inert' in node) node.inert = true;
        } else {
            node.removeAttribute('inert');
            if ('inert' in node) node.inert = false;
        }
    }

    // ---------------------------------------------------------
    // 富文本 <-> 纯文本
    // ---------------------------------------------------------

    var BLOCK_TAGS = {
        P: 1, DIV: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
        LI: 1, BLOCKQUOTE: 1, UL: 1, OL: 1, PRE: 1, HR: 1, SECTION: 1
    };

    /** 从编辑器 HTML 提取用于预览和搜索的纯文本（不依赖布局）。 */
    function derivePlain(html) {
        if (!html) return '';
        var root = document.createElement('div');
        root.innerHTML = html;
        var out = '';

        function appendNewline() {
            if (out && out.charAt(out.length - 1) !== '\n') out += '\n';
        }

        (function walk(node) {
            if (node.nodeType === 3) {
                out += String(node.nodeValue || '').replace(/\u00a0/g, ' ');
                return;
            }
            if (node.nodeType !== 1) return;
            var tag = node.tagName;

            if (tag === 'BR') {
                out += '\n';
                return;
            }
            if (tag === 'HR') {
                appendNewline();
                out += '———\n';
                return;
            }

            var isBlock = !!BLOCK_TAGS[tag];
            if (isBlock) appendNewline();

            if (tag === 'LI') {
                var list = node.parentElement;
                if (list && list.tagName === 'UL') {
                    if (list.classList.contains('checklist')) {
                        out += node.classList.contains('done') ? '☑ ' : '☐ ';
                    } else {
                        out += '• ';
                    }
                } else if (list && list.tagName === 'OL') {
                    var index = Array.prototype.indexOf.call(list.children, node) + 1;
                    out += index + '. ';
                }
            }

            for (var i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);

            if (isBlock) appendNewline();
        })(root);

        return out
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n[ \t]+/g, '\n')
            .replace(/[ \t]{2,}/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    }

    /**
     * 清理编辑器输出的 HTML：
     * - 浏览器会把块级元素错误嵌进 <p>，存盘前经 HTML 解析器修正；
     * - 去掉零高度的空段落，以及首尾多余的空行。
     */
    var ALLOWED_INLINE_STYLES = {
        'color': true,
        'background-color': true,
        'font-weight': true,
        'font-style': true,
        'text-decoration': true,
        'text-decoration-line': true,
        'text-align': true
    };

    var TOP_LEVEL_BLOCKS = {
        P: 1, DIV: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
        UL: 1, OL: 1, BLOCKQUOTE: 1, HR: 1, PRE: 1, TABLE: 1, SECTION: 1, FIGURE: 1
    };

    function cleanEditorHtml(html) {
        if (!html) return '';
        var box = document.createElement('div');
        box.innerHTML = html;

        // 标题内不允许嵌套列表 / 引用 / 段落，把块级子元素提升到标题外面。
        var headingBlockSelector = 'ul,ol,blockquote,hr,div,p,h1,h2,h3,h4,h5,h6,pre,table,section';
        var headings = box.querySelectorAll('h1,h2,h3,h4,h5,h6');
        for (var hi = headings.length - 1; hi >= 0; hi--) {
            var heading = headings[hi];
            var headingChildren = Array.prototype.slice.call(heading.childNodes);
            var hasNestedBlock = headingChildren.some(function (child) {
                return child.nodeType === 1 && child.matches && child.matches(headingBlockSelector);
            });
            if (!hasNestedBlock || !heading.parentNode) continue;

            var headingParent = heading.parentNode;
            var headingFragment = document.createDocumentFragment();
            var headingBuffer = [];
            var flushHeadingBuffer = function () {
                if (!headingBuffer.length) return;
                var meaningful = headingBuffer.some(function (child) {
                    return child.nodeType === 1 || child.nodeType === 8
                        || (child.nodeType === 3 && child.nodeValue.trim());
                });
                if (meaningful) {
                    var clone = document.createElement(heading.tagName.toLowerCase());
                    headingBuffer.forEach(function (child) { clone.appendChild(child); });
                    headingFragment.appendChild(clone);
                }
                headingBuffer = [];
            };
            headingChildren.forEach(function (child) {
                if (child.nodeType === 1 && child.matches && child.matches(headingBlockSelector)) {
                    flushHeadingBuffer();
                    headingFragment.appendChild(child);
                } else {
                    headingBuffer.push(child);
                }
            });
            flushHeadingBuffer();
            headingParent.replaceChild(headingFragment, heading);
        }

        // 去掉零高度的空段落（保留含 <br> 的段落，它可能是用户有意留的空行）。
        var blocks = box.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6');
        for (var i = blocks.length - 1; i >= 0; i--) {
            var node = blocks[i];
            if (node.children.length > 0) continue;
            var onlyText = true;
            for (var c = 0; c < node.childNodes.length; c++) {
                var kind = node.childNodes[c].nodeType;
                if (kind === 1 || kind === 8) { // 元素或注释
                    onlyText = false;
                    break;
                }
            }
            if (onlyText && !String(node.textContent || '').replace(/\u00a0|\u200b/g, '').trim()) {
                if (node.parentNode) node.parentNode.removeChild(node);
            }
        }

        // 编辑区顶层只保留块级元素；散落的文字、<span>、<br> 等归入段落。
        var fragment = document.createDocumentFragment();
        var inlineBuffer = [];
        function flushInlineBuffer() {
            if (!inlineBuffer.length) return;
            var meaningful = inlineBuffer.some(function (item) {
                return !(item.nodeType === 3 && !item.nodeValue.trim());
            });
            if (meaningful) {
                var paragraph = document.createElement('p');
                inlineBuffer.forEach(function (item) { paragraph.appendChild(item); });
                fragment.appendChild(paragraph);
            }
            inlineBuffer = [];
        }
        Array.prototype.slice.call(box.childNodes).forEach(function (child) {
            if (child.nodeType === 1 && TOP_LEVEL_BLOCKS[child.tagName]) {
                flushInlineBuffer();
                fragment.appendChild(child);
            } else {
                inlineBuffer.push(child);
            }
        });
        flushInlineBuffer();
        box.innerHTML = '';
        box.appendChild(fragment);

        // 清理浏览器在切换格式时顺手带入的多余行内样式，只保留编辑器支持的几项。
        var styled = box.querySelectorAll('[style]');
        for (var s = 0; s < styled.length; s++) {
            var element = styled[s];
            var style = element.style;
            var kept = [];
            for (var p = 0; p < style.length; p++) {
                var prop = style.item(p);
                var value = style.getPropertyValue(prop).trim();
                if (!ALLOWED_INLINE_STYLES[prop]) continue;
                if (!value || value.indexOf('var(') !== -1) continue;
                if (prop === 'background-color' && /^(transparent|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\))$/i.test(value)) continue;
                kept.push(prop + ': ' + value + ';');
            }
            if (kept.length) {
                element.setAttribute('style', kept.join(' '));
            } else {
                element.removeAttribute('style');
            }
        }

        // 去掉块末尾多余的占位 <br>（块内已有实际内容时）
        var blockTags = ['p', 'div', 'h1', 'h2', 'h3', 'li', 'blockquote'];
        blockTags.forEach(function (tag) {
            var list = box.querySelectorAll(tag);
            for (var b = 0; b < list.length; b++) {
                var blockEl = list[b];
                var lastChild = blockEl.lastChild;
                if (!lastChild || lastChild.nodeType !== 1 || lastChild.tagName !== 'BR') continue;
                var hasOther = false;
                for (var bc = 0; bc < blockEl.childNodes.length - 1; bc++) {
                    var contentNode = blockEl.childNodes[bc];
                    if (contentNode.nodeType === 1) { hasOther = true; break; }
                    if (contentNode.nodeType === 3 && contentNode.nodeValue.trim()) { hasOther = true; break; }
                }
                if (hasOther) blockEl.removeChild(lastChild);
            }
        });

        // 去掉无用空属性与空 span
        var empties = box.querySelectorAll('[class=""]');
        for (var e = 0; e < empties.length; e++) empties[e].removeAttribute('class');

        var spans = box.querySelectorAll('span');
        for (var sp = spans.length - 1; sp >= 0; sp--) {
            var span = spans[sp];
            if (span.attributes.length) continue;
            if (!span.textContent && !span.children.length) {
                if (span.parentNode) span.parentNode.removeChild(span);
                continue;
            }
            // 没有样式或属性的 span 没有意义，展开为纯内容。
            var spanParent = span.parentNode;
            if (!spanParent) continue;
            while (span.firstChild) spanParent.insertBefore(span.firstChild, span);
            spanParent.removeChild(span);
        }

        function isBlankEdgeBlock(n) {
            if (!n || n.nodeType !== 1) return false;
            if (!/^(P|DIV|H1|H2|H3|H4|H5|H6)$/.test(n.tagName)) return false;
            if (String(n.textContent || '').replace(/\u00a0|\u200b/g, '').trim()) return false;
            for (var cc = 0; cc < n.childNodes.length; cc++) {
                var child = n.childNodes[cc];
                if (child.nodeType === 8) return false; // 选区标记注释
                if (child.nodeType === 1 && child.tagName !== 'BR') return false;
            }
            return true;
        }

        while (box.firstChild) {
            var first = box.firstChild;
            if (first.nodeType === 3 && !first.nodeValue.trim()) {
                box.removeChild(first);
                continue;
            }
            if (isBlankEdgeBlock(first)) {
                box.removeChild(first);
                continue;
            }
            break;
        }
        while (box.lastChild) {
            var last = box.lastChild;
            if (last.nodeType === 3 && !last.nodeValue.trim()) {
                box.removeChild(last);
                continue;
            }
            if (isBlankEdgeBlock(last)) {
                box.removeChild(last);
                continue;
            }
            break;
        }
        return box.innerHTML;
    }

    function editorNeedsNormalization() {
        var root = el.editorContent;
        if (root.querySelector('p ul, p ol, p blockquote, p hr, p div, p h1, p h2, p h3, p pre, h1 ul, h1 ol, h2 ul, h2 ol, h3 ul, h3 ol, h1 blockquote, h2 blockquote, h3 blockquote')) {
            return true;
        }

        // 根节点下散落的行内节点
        for (var n = root.firstChild; n; n = n.nextSibling) {
            if (n.nodeType === 3 && n.nodeValue.trim()) return true;
            if (n.nodeType === 1 && !TOP_LEVEL_BLOCKS[n.tagName]) return true;
        }

        // 零高度空段落
        var blocks = root.querySelectorAll('p, div');
        for (var b = 0; b < blocks.length; b++) {
            var block = blocks[b];
            if (block.children.length > 0) continue;
            var onlyText = true;
            for (var c = 0; c < block.childNodes.length; c++) {
                var kind = block.childNodes[c].nodeType;
                if (kind === 1 || kind === 8) { onlyText = false; break; }
            }
            if (onlyText && !String(block.textContent || '').replace(/\u00a0|\u200b/g, '').trim()) return true;
        }

        // 浏览器带入的多余行内样式
        var styled = root.querySelectorAll('[style]');
        for (var s = 0; s < styled.length; s++) {
            var style = styled[s].style;
            for (var p = 0; p < style.length; p++) {
                var prop = style.item(p);
                var value = style.getPropertyValue(prop).trim();
                if (!ALLOWED_INLINE_STYLES[prop] || value.indexOf('var(') !== -1) return true;
                if (prop === 'background-color' && /^(transparent|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\))$/i.test(value)) return true;
            }
        }
        return false;
    }

    function maybeNormalizeEditorDom() {
        if (editorNeedsNormalization()) normalizeEditorDom();
    }

    /**
     * 结构类命令（列表、待办、分割线等）执行后，把实时编辑区修复为合法嵌套，
     * 同时借助临时注释节点找回原选区，避免光标跳动。
     */
    function normalizeEditorDom() {
        if (ui.view !== 'editor') return;
        var sel = window.getSelection();
        var canMark = false;
        var range = null;
        if (sel && sel.rangeCount > 0) {
            range = sel.getRangeAt(0);
            canMark = isNodeInEditor(range.startContainer) && isNodeInEditor(range.endContainer);
        }
        if (!canMark) {
            el.editorContent.innerHTML = cleanEditorHtml(el.editorContent.innerHTML);
            return;
        }

        var token = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        var startText = 'sjs-' + token;
        var endText = 'sje-' + token;
        var startComment = document.createComment(startText);
        var endComment = document.createComment(endText);

        try {
            var endRange = range.cloneRange();
            endRange.insertNode(endComment);
            range.insertNode(startComment);
        } catch (e) {
            el.editorContent.innerHTML = cleanEditorHtml(el.editorContent.innerHTML);
            placeCaretAtEnd(el.editorContent);
            return;
        }

        el.editorContent.innerHTML = cleanEditorHtml(el.editorContent.innerHTML);

        var walker = document.createTreeWalker(el.editorContent, NodeFilter.SHOW_COMMENT, null, false);
        var current;
        var startNode = null;
        var endNode = null;
        while ((current = walker.nextNode())) {
            if (current.nodeValue === startText) startNode = current;
            else if (current.nodeValue === endText) endNode = current;
        }

        if (startNode && endNode && startNode.parentNode && endNode.parentNode) {
            var restored = document.createRange();
            try {
                var startFollowsEnd = !!(startNode.compareDocumentPosition(endNode) & Node.DOCUMENT_POSITION_FOLLOWING);
                if (startFollowsEnd) {
                    restored.setStartAfter(startNode);
                    restored.setEndBefore(endNode);
                } else {
                    restored.setStartAfter(endNode);
                    restored.setEndBefore(startNode);
                }
                sel.removeAllRanges();
                sel.addRange(restored);
                savedRange = restored.cloneRange();
            } catch (e2) {
                placeCaretAtEnd(el.editorContent);
            }
            if (startNode.parentNode) startNode.parentNode.removeChild(startNode);
            if (endNode.parentNode) endNode.parentNode.removeChild(endNode);
        } else {
            placeCaretAtEnd(el.editorContent);
        }
    }

    function shorten(text, maxChars) {
        var chars = Array.from(String(text || ''));
        if (chars.length <= maxChars) return chars.join('');
        return chars.slice(0, maxChars).join('') + '…';
    }

    function compactPreview(plain) {
        return shorten(String(plain || '').replace(/\s+/g, ' ').trim(), 170);
    }

    function highlightText(text, terms) {
        var value = String(text == null ? '' : text);
        if (!terms || !terms.length) return esc(value);
        var pattern = terms
            .filter(Boolean)
            .map(escapeRegExp)
            .sort(function (a, b) { return b.length - a.length; })
            .join('|');
        if (!pattern) return esc(value);
        var re;
        try {
            re = new RegExp('(' + pattern + ')', 'gi');
        } catch (e) {
            return esc(value);
        }
        return value.split(re).map(function (part, index) {
            return (index % 2 === 1) ? '<mark>' + esc(part) + '</mark>' : esc(part);
        }).join('');
    }

    // ---------------------------------------------------------
    // 初始示例数据
    // ---------------------------------------------------------

    function seedState() {
        var now = Date.now();
        var minute = 60 * 1000;
        var hour = 60 * minute;
        var day = 24 * hour;

        var folders = [
            { id: DEFAULT_FOLDER_ID, name: '随手记', color: 'coral', createdAt: now - 5 * day },
            { id: 'f_work', name: '工作', color: 'blue', createdAt: now - 4 * day },
            { id: 'f_life', name: '生活', color: 'sage', createdAt: now - 3 * day },
            { id: 'f_ideas', name: '灵感', color: 'amber', createdAt: now - 2 * day }
        ];

        var rawNotes = [
            {
                id: 'n_welcome',
                title: '欢迎来到拾笺',
                html: '<h2>把每一个念头，轻轻收好</h2>'
                    + '<p>拾笺是一个安静、简单的本地便签。所有记录只保存在这台设备上，不需要联网。</p>'
                    + '<ul class="checklist">'
                    + '<li class="done">点右下角「新建」，写下第一条便签</li>'
                    + '<li>用工具栏的 <b>加粗</b>、<i>斜体</i> 和 <mark>高亮</mark> 标记重点</li>'
                    + '<li>给便签选一个分组，再在顶部按分组查看</li>'
                    + '<li>在搜索框输入关键词，标题、正文和分组都能找到</li>'
                    + '</ul>'
                    + '<blockquote>小提示：轻点待办前的方框，就能把这件事划掉。</blockquote>',
                folderId: DEFAULT_FOLDER_ID,
                pinned: true,
                tags: ['使用指南'],
                createdAt: now - 2 * day,
                updatedAt: now - 3 * minute
            },
            {
                id: 'n_work',
                title: '本周工作清单',
                html: '<h2>本周重点</h2>'
                    + '<ul class="checklist">'
                    + '<li class="done">整理项目周报</li>'
                    + '<li>和设计团队确认首页方案</li>'
                    + '<li>准备周五的分享会</li>'
                    + '</ul>'
                    + '<p><b>分享会主题：</b>把复杂的事情讲简单。</p>',
                folderId: 'f_work',
                pinned: false,
                tags: ['工作', '待办'],
                createdAt: now - 5 * day,
                updatedAt: now - 58 * minute
            },
            {
                id: 'n_life',
                title: '周末的小计划',
                html: '<p>想去河边走走，顺便买一束 <mark>向日葵</mark>。</p>'
                    + '<ul>'
                    + '<li>周六上午 · 菜市场</li>'
                    + '<li>周六下午 · 旧书店</li>'
                    + '<li>周日 · 在家煮一锅汤</li>'
                    + '</ul>',
                folderId: 'f_life',
                pinned: false,
                tags: ['生活', '周末'],
                createdAt: now - 6 * day,
                updatedAt: now - 4 * hour
            },
            {
                id: 'n_ideas',
                title: '关于写作的两个念头',
                html: '<h2>慢一点，也没关系</h2>'
                    + '<p>好故事不是赶出来的。先写下第一句，再慢慢找到它的方向。</p>'
                    + '<blockquote>「先完成，再完美。」</blockquote>'
                    + '<p>可以写写：<span style="color: #C85C36">那些被忽略的小事</span>，还有路上遇见的陌生人。</p>',
                folderId: 'f_ideas',
                pinned: false,
                tags: ['写作', '灵感'],
                createdAt: now - 8 * day,
                updatedAt: now - 26 * hour
            }
        ];

        var notes = rawNotes.map(function (item) {
            item.plain = derivePlain(item.html);
            return item;
        });

        return { version: DATA_VERSION, folders: folders, notes: notes, trash: [], settings: defaultSettings() };
    }

    // ---------------------------------------------------------
    // 数据校验、读取与保存
    // ---------------------------------------------------------

    function normalizeSettings(input) {
        var s = defaultSettings();
        if (!input || typeof input !== 'object') return s;
        if (isValidTheme(input.theme)) s.theme = input.theme;
        if (isValidFontSize(input.fontSize)) s.fontSize = input.fontSize;

        s.lockEnabled = !!input.lockEnabled;
        s.lockType = input.lockType === 'password' ? 'password' : 'pin';
        s.pinHash = (typeof input.pinHash === 'string' && /^[a-f0-9]{64}$/i.test(input.pinHash)) ? input.pinHash.toLowerCase() : '';
        s.pinSalt = (typeof input.pinSalt === 'string' && input.pinSalt.length >= 8 && input.pinSalt.length <= 64) ? input.pinSalt : '';
        s.biometricEnabled = !!input.biometricEnabled;
        if (!s.lockEnabled || !s.pinHash || !s.pinSalt) {
            s.lockEnabled = false;
            s.biometricEnabled = false;
        }

        if (typeof input.screenSecurity === 'boolean') s.screenSecurity = input.screenSecurity;
        if (input.trashRetentionDays === 0 || input.trashRetentionDays === 7
            || input.trashRetentionDays === 30 || input.trashRetentionDays === 90) {
            s.trashRetentionDays = input.trashRetentionDays;
        }
        if (input.sortBy === 'updated' || input.sortBy === 'created' || input.sortBy === 'title') {
            s.sortBy = input.sortBy;
        }
        if (input.filterMode === 'all' || input.filterMode === 'pinned'
            || input.filterMode === 'images' || input.filterMode === 'todo') {
            s.filterMode = input.filterMode;
        }
        return s;
    }

    function normalizeNoteRecord(n, folderIds, now) {
        if (!n || typeof n !== 'object') return null;
        var nid = typeof n.id === 'string' ? n.id.trim() : '';
        if (!nid) return null;

        var html = typeof n.html === 'string' ? n.html : '';
        var plain = typeof n.plain === 'string' ? n.plain : derivePlain(html);
        if (!html && plain) {
            html = esc(plain).replace(/\r?\n/g, '<br>');
        }
        var created = (typeof n.createdAt === 'number' && isFinite(n.createdAt)) ? n.createdAt : now;
        var updated = (typeof n.updatedAt === 'number' && isFinite(n.updatedAt)) ? n.updatedAt : created;

        return {
            id: nid,
            title: typeof n.title === 'string' ? n.title.slice(0, 80) : '',
            html: html,
            plain: plain,
            folderId: folderIds[n.folderId] ? n.folderId : DEFAULT_FOLDER_ID,
            pinned: !!n.pinned,
            tags: normalizeTags(n.tags),
            createdAt: created,
            updatedAt: updated
        };
    }

    function normalizeState(input) {
        if (!input || typeof input !== 'object') return null;
        if (!Array.isArray(input.folders) && !Array.isArray(input.notes)) return null;

        var folders = [];
        var folderIds = {};
        var now = Date.now();
        var inputFolders = Array.isArray(input.folders) ? input.folders : [];

        for (var i = 0; i < inputFolders.length; i++) {
            var f = inputFolders[i];
            if (!f || typeof f !== 'object') continue;
            var fid = typeof f.id === 'string' ? f.id.trim() : '';
            var fname = typeof f.name === 'string' ? f.name.trim() : '';
            if (!fid || !fname || folderIds[fid]) continue;
            folderIds[fid] = true;
            folders.push({
                id: fid,
                name: fname.slice(0, 24),
                color: COLOR_MAP[f.color] ? f.color : 'coral',
                createdAt: (typeof f.createdAt === 'number' && isFinite(f.createdAt)) ? f.createdAt : now
            });
        }

        if (!folderIds[DEFAULT_FOLDER_ID]) {
            folders.unshift({ id: DEFAULT_FOLDER_ID, name: '随手记', color: 'coral', createdAt: now });
            folderIds[DEFAULT_FOLDER_ID] = true;
        }

        var inboxIndex = -1;
        for (var k = 0; k < folders.length; k++) {
            if (folders[k].id === DEFAULT_FOLDER_ID) {
                inboxIndex = k;
                break;
            }
        }
        if (inboxIndex > 0) {
            var inbox = folders.splice(inboxIndex, 1)[0];
            folders.unshift(inbox);
        }

        var notes = [];
        var usedIds = {};
        var inputNotes = Array.isArray(input.notes) ? input.notes : [];
        for (var j = 0; j < inputNotes.length; j++) {
            var record = normalizeNoteRecord(inputNotes[j], folderIds, now);
            if (!record || usedIds[record.id]) continue;
            usedIds[record.id] = true;
            notes.push(record);
        }

        var trash = [];
        var inputTrash = Array.isArray(input.trash) ? input.trash : [];
        for (var t = 0; t < inputTrash.length; t++) {
            var trashed = normalizeNoteRecord(inputTrash[t], folderIds, now);
            if (!trashed || usedIds[trashed.id]) continue;
            usedIds[trashed.id] = true;
            trashed.deletedAt = (typeof inputTrash[t].deletedAt === 'number' && isFinite(inputTrash[t].deletedAt))
                ? inputTrash[t].deletedAt : now;
            trash.push(trashed);
        }

        return {
            version: DATA_VERSION,
            folders: folders,
            notes: notes,
            trash: trash,
            settings: normalizeSettings(input.settings)
        };
    }

    function loadState() {
        var rawNative = '';
        var rawLocal = '';
        if (nativeBridge && typeof nativeBridge.loadData === 'function') {
            try {
                rawNative = nativeBridge.loadData() || '';
            } catch (e) {
                console.warn('读取本地数据失败', e);
                rawNative = '';
            }
        }
        try {
            rawLocal = window.localStorage.getItem(STORAGE_KEY) || '';
        } catch (e2) {
            rawLocal = '';
        }

        function readCandidate(raw) {
            if (!raw) return null;
            try {
                var parsed = JSON.parse(raw);
                var normalized = normalizeState(parsed);
                if (!normalized) return null;
                return {
                    value: normalized,
                    savedAt: (typeof parsed.savedAt === 'number' && isFinite(parsed.savedAt)) ? parsed.savedAt : 0
                };
            } catch (e3) {
                return null;
            }
        }

        var best = readCandidate(rawNative);
        var local = readCandidate(rawLocal);
        // 正常情况下原生存储优先；如果上次原生写入失败而备用存储更新，则采用更新的备用数据。
        if (local && (!best || local.savedAt > best.savedAt)) {
            best = local;
        }
        return best ? best.value : null;
    }

    function persistNow() {
        state.savedAt = Date.now();
        var json = JSON.stringify(state);
        if (nativeBridge && typeof nativeBridge.saveData === 'function') {
            try {
                if (nativeBridge.saveData(json)) {
                    saveFailed = false;
                    return true;
                }
            } catch (e) {
                console.warn('原生保存失败', e);
            }
            try {
                window.localStorage.setItem(STORAGE_KEY, json);
            } catch (e2) {
                // 备用存储也不可用时，仅保留内存状态。
            }
            saveFailed = true;
            return false;
        }
        try {
            window.localStorage.setItem(STORAGE_KEY, json);
            saveFailed = false;
            return true;
        } catch (e3) {
            console.warn('保存失败', e3);
            saveFailed = true;
            return false;
        }
    }

    function setSaveStatus(status) {
        el.saveStatus.dataset.state = status;
        el.saveStatusText.textContent = status === 'saving' ? '保存中…' : (status === 'error' ? '保存失败' : '已保存');
    }

    function cancelScheduledSave() {
        if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }
        savePending = false;
    }

    function scheduleSave() {
        savePending = true;
        saveFailed = false;
        clearTimeout(saveTimer);
        setSaveStatus('saving');
        saveTimer = setTimeout(function () {
            saveTimer = null;
            if (!savePending) return;
            savePending = false;
            var ok = persistNow();
            setSaveStatus(ok ? 'saved' : 'error');
        }, SAVE_DELAY);
    }

    function flushSave() {
        if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }
        if (!savePending) {
            if (ui.view === 'editor') setSaveStatus(saveFailed ? 'error' : 'saved');
            return !saveFailed;
        }
        savePending = false;
        var ok = persistNow();
        setSaveStatus(ok ? 'saved' : 'error');
        return ok;
    }

    function commitNow() {
        if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }
        savePending = false;
        var ok = persistNow();
        setSaveStatus(ok ? 'saved' : 'error');
        return ok;
    }

    // 让 Android 返回键和系统生命周期可以调用
    window.__flushSave = function () {
        flushSave();
        return 'ok';
    };

    // ---------------------------------------------------------
    // 本地快照与回收站自动清理
    // ---------------------------------------------------------

    function readLocalSnapshots() {
        try {
            var list = JSON.parse(window.localStorage.getItem(SNAPSHOT_KEY) || '[]');
            return Array.isArray(list) ? list : [];
        } catch (e) {
            return [];
        }
    }

    function writeLocalSnapshots(list) {
        try {
            window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(list));
            return true;
        } catch (e) {
            return false;
        }
    }

    /** 创建快照：原生写入应用私有 snapshots 目录；浏览器退回 localStorage。 */
    function snapshotCreate(kind) {
        kind = kind === 'preimport' ? 'preimport' : 'auto';
        var json = JSON.stringify(state);
        if (nativeBridge && typeof nativeBridge.createSnapshot === 'function') {
            try {
                return !!nativeBridge.createSnapshot(json, kind);
            } catch (e) {
                return false;
            }
        }

        var list = readLocalSnapshots();
        var now = Date.now();
        list.unshift({ name: kind + '-' + now, kind: kind, createdAt: now, data: json });
        var keep = kind === 'preimport' ? PREIMPORT_SNAPSHOT_KEEP : AUTO_SNAPSHOT_KEEP;
        var counts = { auto: 0, preimport: 0 };
        var pruned = [];
        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var itemKind = item.kind === 'preimport' ? 'preimport' : 'auto';
            var limit = itemKind === 'preimport' ? PREIMPORT_SNAPSHOT_KEEP : AUTO_SNAPSHOT_KEEP;
            if (counts[itemKind] < limit) {
                counts[itemKind]++;
                pruned.push(item);
            }
        }
        return writeLocalSnapshots(pruned);
    }

    function snapshotList() {
        if (nativeBridge && typeof nativeBridge.listSnapshots === 'function') {
            try {
                var raw = nativeBridge.listSnapshots();
                var parsed = JSON.parse(raw || '[]');
                if (Array.isArray(parsed)) return parsed;
            } catch (e) {
                return [];
            }
            return [];
        }
        var list = readLocalSnapshots();
        return list.map(function (item) {
            return {
                name: item.name,
                kind: item.kind,
                createdAt: item.createdAt,
                size: (item.data || '').length
            };
        }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    }

    function snapshotRead(name) {
        if (!name) return '';
        if (nativeBridge && typeof nativeBridge.readSnapshot === 'function') {
            try {
                return nativeBridge.readSnapshot(String(name)) || '';
            } catch (e) {
                return '';
            }
        }
        var list = readLocalSnapshots();
        for (var i = 0; i < list.length; i++) {
            if (list[i].name === name) return list[i].data || '';
        }
        return '';
    }

    function ensureLocalDailySnapshot() {
        if (nativeBridge) return; // Android 原生会在 loadData 时维护每日快照
        if (!state.notes || !state.notes.length) return;
        var list = snapshotList();
        var now = new Date();
        var dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        var hasToday = false;
        for (var i = 0; i < list.length; i++) {
            if (list[i].kind === 'auto' && (list[i].createdAt || 0) >= dayStart) {
                hasToday = true;
                break;
            }
        }
        if (!hasToday) snapshotCreate('auto');
    }

    function purgeExpiredTrash() {
        var days = Number(state.settings.trashRetentionDays);
        if (!(days > 0) || !Array.isArray(state.trash) || !state.trash.length) return 0;
        var cutoff = Date.now() - days * 86400000;
        var before = state.trash.length;
        state.trash = state.trash.filter(function (note) {
            var deletedAt = note.deletedAt || note.updatedAt || 0;
            return deletedAt >= cutoff;
        });
        var removed = before - state.trash.length;
        if (removed > 0) {
            persistNow();
            renderHome();
            if (ui.sheet && ui.sheet.kind === 'trash') openTrashSheet();
        }
        return removed;
    }

    function trashRetentionLabel() {
        var days = Number(state.settings.trashRetentionDays);
        if (!(days > 0)) return '不会自动清理';
        return '超过 ' + days + ' 天的便签会自动清理';
    }

    // ---------------------------------------------------------
    // 主题与便签字号
    // ---------------------------------------------------------

    function systemPrefersDark() {
        return !!(systemDarkQuery && systemDarkQuery.matches);
    }

    function getResolvedTheme() {
        var pref = state.settings && state.settings.theme;
        if (pref === 'dark') return 'dark';
        if (pref === 'light') return 'light';
        return systemPrefersDark() ? 'dark' : 'light';
    }

    function applyTheme() {
        resolvedTheme = getResolvedTheme();
        var root = document.documentElement;
        if (resolvedTheme === 'dark') root.setAttribute('data-theme', 'dark');
        else root.setAttribute('data-theme', 'light');
        root.style.colorScheme = resolvedTheme;

        try {
            window.localStorage.setItem('shijian.theme', resolvedTheme);
        } catch (e) {
            // 忽略存储不可用
        }

        if (el.themeColorMeta) {
            el.themeColorMeta.setAttribute('content', resolvedTheme === 'dark' ? '#15130F' : '#F5EFE4');
        }

        if (nativeBridge && typeof nativeBridge.setSystemBarStyle === 'function') {
            try {
                nativeBridge.setSystemBarStyle(resolvedTheme === 'dark');
            } catch (e2) {
                // 忽略
            }
        }

        if (ui.view === 'editor') {
            var note = currentNote();
            if (note) updateEditorFolderPill(note);
        }

        if (ui.popover === 'image') {
            closePopover();
        } else if (ui.popover) {
            var kind = ui.popover;
            ui.popover = null;
            openPopover(kind);
        }
    }

    function applyFontSize() {
        var key = state.settings && state.settings.fontSize;
        var opt = null;
        for (var i = 0; i < FONT_SIZE_OPTIONS.length; i++) {
            if (FONT_SIZE_OPTIONS[i].key === key) { opt = FONT_SIZE_OPTIONS[i]; break; }
        }
        if (!opt) opt = FONT_SIZE_OPTIONS[1];
        document.documentElement.style.setProperty('--note-font-size', opt.px + 'px');
    }

    function persistSettingChange() {
        if (ui.view === 'editor') {
            commitNow();
        } else {
            persistNow();
        }
    }

    function setThemePreference(theme) {
        if (!isValidTheme(theme)) return;
        state.settings.theme = theme;
        applyTheme();
        renderHome();
        persistSettingChange();
        if (ui.sheet && ui.sheet.kind === 'settings') refreshSettingsSheet();
    }

    function setFontSizePreference(size) {
        if (!isValidFontSize(size)) return;
        state.settings.fontSize = size;
        applyFontSize();
        updateFontSizeBarState();
        persistSettingChange();
        if (ui.fontSizeBarOpen) {
            window.requestAnimationFrame(scrollSelectionIntoView);
        }
        if (ui.sheet && ui.sheet.kind === 'settings') refreshSettingsSheet();
    }

    function onSystemThemeChanged() {
        if (state.settings.theme !== 'system') return;
        applyTheme();
        renderHome();
        if (ui.sheet && ui.sheet.kind === 'settings') refreshSettingsSheet();
    }

    // ---------------------------------------------------------
    // 首页渲染
    // ---------------------------------------------------------

    function ensureActiveFolder() {
        if (ui.activeFolder !== 'all' && !findFolder(ui.activeFolder)) {
            ui.activeFolder = 'all';
        }
    }

    function updateSearchClear() {
        el.clearSearchBtn.hidden = !(el.searchInput.value && el.searchInput.value.length > 0);
    }

    function renderFolderStrip(options) {
        var opts = options || {};
        var keepScroll = (typeof opts.scrollLeft === 'number') ? opts.scrollLeft : el.folderStrip.scrollLeft;
        var total = state.notes.length;
        var html = '';

        html += '<button type="button" class="chip' + (ui.activeFolder === 'all' ? ' is-active' : '') + '"'
            + ' data-folder-id="all" aria-pressed="' + (ui.activeFolder === 'all' ? 'true' : 'false') + '">'
            + '<span>全部</span><span class="chip-count">' + total + '</span></button>';

        for (var i = 0; i < state.folders.length; i++) {
            var folder = state.folders[i];
            var visual = visualOf(folder);
            var active = ui.activeFolder === folder.id;
            html += '<button type="button" class="chip' + (active ? ' is-active' : '') + '"'
                + ' data-folder-id="' + esc(folder.id) + '"'
                + ' style="--dot-color:' + visual.value + '"'
                + ' aria-pressed="' + (active ? 'true' : 'false') + '">'
                + '<span class="chip-dot" aria-hidden="true"></span>'
                + '<span>' + esc(folder.name) + '</span>'
                + '<span class="chip-count">' + countNotesInFolder(folder.id) + '</span>'
                + '</button>';
        }

        html += '<button type="button" class="chip chip-new" data-action="new-folder" aria-label="新建分组">'
            + ICON.plusSmall + '<span>新建分组</span></button>';

        el.folderStrip.innerHTML = html;
        el.folderStrip.scrollLeft = keepScroll;
    }

    function scrollActiveChipIntoView() {
        var active = el.folderStrip.querySelector('.chip.is-active');
        if (!active) return;
        var target = Math.max(0, active.offsetLeft - 24);
        el.folderStrip.scrollLeft = target;
    }

    function getFilteredNotes(terms) {
        ensureActiveFolder();
        var filterMode = (state.settings && state.settings.filterMode) || 'all';
        var list = state.notes.filter(function (note) {
            if (ui.activeFolder !== 'all' && note.folderId !== ui.activeFolder) return false;
            if (filterMode === 'pinned' && !note.pinned) return false;
            if (filterMode === 'images' && !/<img\b/i.test(note.html || '')) return false;
            if (filterMode === 'todo' && !(/checklist/i.test(note.html || '') || /[☐☑]/.test(note.plain || ''))) return false;
            if (!terms.length) return true;
            var folder = folderOf(note);
            var tagText = (note.tags || []).map(function (tag) { return '#' + tag; }).join(' ');
            var haystack = (note.title + ' ' + note.plain + ' ' + folder.name + ' ' + tagText).toLowerCase();
            for (var i = 0; i < terms.length; i++) {
                if (haystack.indexOf(terms[i]) === -1) return false;
            }
            return true;
        });
        var sortBy = (state.settings && state.settings.sortBy) || 'updated';
        list.sort(function (a, b) {
            var pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
            if (pinDiff !== 0) return pinDiff;
            if (sortBy === 'created') return (b.createdAt || 0) - (a.createdAt || 0);
            if (sortBy === 'title') {
                var ta = (a.title.trim() || '无标题便签');
                var tb = (b.title.trim() || '无标题便签');
                try {
                    return ta.localeCompare(tb, 'zh-CN', { numeric: true });
                } catch (e) {
                    return ta.localeCompare(tb);
                }
            }
            return (b.updatedAt || 0) - (a.updatedAt || 0);
        });
        return list;
    }

    function emptyArt(kind) {
        var searchBadge = kind === 'search'
            ? '<g>'
                + '<circle cx="133" cy="103" r="18" fill="#F5EFE4" stroke="#C85C36" stroke-width="2.6"/>'
                + '<path d="m146 116 11 11" stroke="#C85C36" stroke-width="3" stroke-linecap="round"/>'
                + '<circle cx="133" cy="103" r="7" fill="none" stroke="#C85C36" stroke-width="2" opacity=".75"/>'
              + '</g>'
            : '';

        return '<div class="empty-art" aria-hidden="true">'
            + '<svg viewBox="0 0 180 145" fill="none">'
            + '<ellipse cx="90" cy="128" rx="56" ry="7" fill="#E4D5BF" opacity=".55"/>'
            + '<g transform="rotate(-7 70 70)">'
            + '<rect x="29" y="28" width="78" height="88" rx="12" fill="#EFE3D0" stroke="#DCCAB2" stroke-width="1.5"/>'
            + '<path d="M41 54h42M41 67h30" stroke="#CCB9A0" stroke-width="3.5" stroke-linecap="round"/>'
            + '</g>'
            + '<g>'
            + '<rect x="58" y="22" width="88" height="98" rx="14" fill="#FFFCF6" stroke="#D9C9B2" stroke-width="1.5"/>'
            + '<path d="M120 22h26v26Z" fill="#EBDCC6"/>'
            + '<rect x="74" y="47" width="36" height="7" rx="3.5" fill="#2F2A25" opacity=".82"/>'
            + '<circle cx="117" cy="50.5" r="4" fill="#C85C36"/>'
            + '<rect x="74" y="65" width="52" height="4.5" rx="2.25" fill="#CCB9A0"/>'
            + '<rect x="74" y="77" width="40" height="4.5" rx="2.25" fill="#DDCEB9"/>'
            + '<rect x="74" y="95" width="12" height="12" rx="4" fill="#587866"/>'
            + '<path d="m77.5 101 2.6 2.6 4-4.4" stroke="#FFFDF8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
            + '</g>'
            + '<circle cx="145" cy="30" r="8" fill="#E8B65A" opacity=".8"/>'
            + '<path d="M20 34c4-7 12-9 18-6-3 7-10 10-18 6Z" fill="#9CB6A2" opacity=".8"/>'
            + '<path d="M148 84h16M156 76v16" stroke="#C85C36" stroke-width="2.2" stroke-linecap="round" opacity=".5"/>'
            + searchBadge
            + '</svg>'
            + '</div>';
    }

    function renderEmptyState(terms) {
        var total = state.notes.length;
        var html = '';
        if (total === 0) {
            html = emptyArt('notes')
                + '<h3 class="empty-title">还没有便签</h3>'
                + '<p class="empty-text">点右下角的「新建」，写下第一条想法吧。它会被好好收在这里。</p>'
                + '<div class="empty-actions">'
                + '<button type="button" class="btn btn-primary" data-empty-action="new-note">' + ICON.plusSmall + ' 新建便签</button>'
                + '</div>';
        } else if (terms.length > 0) {
            var queryText = shorten(el.searchInput.value.trim(), 24);
            var filterActive = state.settings.filterMode && state.settings.filterMode !== 'all';
            html = emptyArt('search')
                + '<h3 class="empty-title">没有找到相关便签</h3>'
                + '<p class="empty-text">没有与「' + esc(queryText) + '」匹配的内容'
                + (filterActive ? '（当前还开启了筛选条件）' : '')
                + '。换个关键词，或检查一下有没有错别字。</p>'
                + '<div class="empty-actions">'
                + (filterActive ? '<button type="button" class="btn btn-primary" data-empty-action="clear-filter">清除筛选</button>' : '')
                + '<button type="button" class="btn btn-ghost" data-empty-action="clear-search">清空搜索</button>'
                + '</div>';
        } else if (state.settings.filterMode && state.settings.filterMode !== 'all') {
            html = emptyArt('notes')
                + '<h3 class="empty-title">没有符合筛选条件的便签</h3>'
                + '<p class="empty-text">当前开启「' + esc(filterModeLabel(state.settings.filterMode)) + '」筛选，可以换一个筛选条件或查看全部便签。</p>'
                + '<div class="empty-actions">'
                + '<button type="button" class="btn btn-primary" data-empty-action="clear-filter">清除筛选</button>'
                + '</div>';
        } else {
            var folder = findFolder(ui.activeFolder) || defaultFolder();
            html = emptyArt('notes')
                + '<h3 class="empty-title">「' + esc(folder.name) + '」还是空的</h3>'
                + '<p class="empty-text">新建一条便签，把想法放进这个分组里。</p>'
                + '<div class="empty-actions">'
                + '<button type="button" class="btn btn-primary" data-empty-action="new-note">' + ICON.plusSmall + ' 新建便签</button>'
                + '</div>';
        }
        el.emptyState.innerHTML = html;
        el.emptyState.hidden = false;
    }

    function filterModeLabel(mode) {
        if (mode === 'pinned') return '仅置顶';
        if (mode === 'images') return '含图片';
        if (mode === 'todo') return '含待办';
        return '全部便签';
    }

    function sortModeLabel(mode) {
        if (mode === 'created') return '最近创建';
        if (mode === 'title') return '按标题';
        return '最近更新';
    }

    function openListOptionsSheet() {
        var sortBy = state.settings.sortBy || 'updated';
        var filterMode = state.settings.filterMode || 'all';
        var sortOptions = [
            { key: 'updated', label: '最近更新', desc: '最近编辑的排在前面' },
            { key: 'created', label: '最近创建', desc: '最新创建的排在前面' },
            { key: 'title', label: '按标题', desc: '按标题文字顺序排列' }
        ];
        var filterOptions = [
            { key: 'all', label: '全部便签', desc: '不启用额外筛选' },
            { key: 'pinned', label: '仅置顶', desc: '只显示已置顶的便签' },
            { key: 'images', label: '含图片', desc: '只显示正文中含图片的便签' },
            { key: 'todo', label: '含待办', desc: '只显示包含待办清单的便签' }
        ];

        function optionRow(option, active, attr) {
            return '<button type="button" class="list-option-row' + (active ? ' is-current' : '') + '" ' + attr + '="' + option.key + '"'
                + ' role="radio" aria-checked="' + (active ? 'true' : 'false') + '">'
                + '<span class="list-option-info"><span class="list-option-name">' + esc(option.label) + '</span>'
                + '<span class="list-option-desc">' + esc(option.desc) + '</span></span>'
                + '<span class="list-option-check' + (active ? '' : ' is-empty') + '" aria-hidden="true">' + (active ? ICON.checkSmall : '') + '</span>'
                + '</button>';
        }

        var html = '<div class="list-options-wrap">'
            + '<section class="list-options-section">'
            + '<h3 class="list-options-title">排序方式</h3>'
            + '<div class="list-option-card" role="radiogroup" aria-label="排序方式">'
            + sortOptions.map(function (option) { return optionRow(option, sortBy === option.key, 'data-sort-choice'); }).join('')
            + '</div></section>'
            + '<section class="list-options-section">'
            + '<h3 class="list-options-title">筛选</h3>'
            + '<div class="list-option-card" role="radiogroup" aria-label="筛选">'
            + filterOptions.map(function (option) { return optionRow(option, filterMode === option.key, 'data-filter-choice'); }).join('')
            + '</div></section>'
            + '<p class="sheet-hint">排序与筛选会应用到首页列表和搜索结果；置顶便签始终优先显示。</p>'
            + '</div>';
        openSheet('list-options', '排序与筛选', html);
    }

    function refreshListOptionsSheet() {
        if (!ui.sheet || ui.sheet.kind !== 'list-options') return;
        var top = el.sheetBody.scrollTop;
        openListOptionsSheet();
        el.sheetBody.scrollTop = top;
    }

    function renderList() {
        ensureActiveFolder();
        var terms = getSearchTerms();
        var hasQuery = terms.length > 0;
        var list = getFilteredNotes(terms);
        var folder = ui.activeFolder === 'all' ? null : findFolder(ui.activeFolder);
        var filterMode = state.settings.filterMode || 'all';
        if (el.listOptionsLabel) {
            el.listOptionsLabel.textContent = filterMode !== 'all' ? filterModeLabel(filterMode) : '排序';
        }
        if (el.listOptionsBtn) {
            el.listOptionsBtn.classList.toggle('has-filter', filterMode !== 'all');
            el.listOptionsBtn.setAttribute('aria-label', '排序与筛选，当前：' + sortModeLabel(state.settings.sortBy || 'updated') + '，' + filterModeLabel(filterMode));
        }

        if (hasQuery) {
            el.listTitle.textContent = '搜索结果';
            el.listMeta.textContent = '找到 ' + list.length + ' 条';
        } else if (folder) {
            var visual = visualOf(folder);
            el.listTitle.innerHTML = '<span class="title-dot" aria-hidden="true" style="--dot-color:' + visual.value + ';--dot-soft:' + visual.soft + '"></span>'
                + esc(folder.name);
            el.listMeta.textContent = list.length + ' 条便签';
        } else {
            el.listTitle.textContent = '全部便签';
            el.listMeta.textContent = list.length + ' 条';
        }

        if (list.length === 0) {
            el.noteList.innerHTML = '';
            renderEmptyState(terms);
            return;
        }

        el.emptyState.hidden = true;
        el.emptyState.innerHTML = '';

        el.noteList.innerHTML = list.map(function (note, index) {
            var noteFolder = folderOf(note);
            var noteVisual = visualOf(noteFolder);
            var title = note.title.trim() ? note.title.trim() : '无标题便签';
            var preview = compactPreview(note.plain);
            if (!preview && /<img\b/i.test(note.html || '')) preview = '［图片］';
            var delayIndex = Math.min(index, 8);
            var pinHtml = note.pinned
                ? '<span class="pin-mark" title="已置顶" aria-label="已置顶">' + ICON.pinSmall + '</span>'
                : '';
            var noteTags = note.tags || [];
            var tagsHtml = '';
            if (noteTags.length) {
                tagsHtml = '<span class="note-tags">'
                    + noteTags.slice(0, 2).map(function (tag) {
                        return '<span class="note-tag">#' + highlightText(tag, terms) + '</span>';
                    }).join('')
                    + (noteTags.length > 2 ? '<span class="note-tag note-tag-more">+' + (noteTags.length - 2) + '</span>' : '')
                    + '</span>';
            }

            return '<article class="note-card" role="button" tabindex="0"'
                + ' data-note-id="' + esc(note.id) + '"'
                + ' aria-label="打开便签：' + esc(title) + '"'
                + ' style="--folder-color:' + noteVisual.value + ';--folder-soft:' + noteVisual.soft + ';--i:' + delayIndex + '">'
                + '<div class="note-top">'
                + '<span class="folder-badge"><i aria-hidden="true"></i>' + esc(noteFolder.name) + '</span>'
                + tagsHtml
                + pinHtml
                + '</div>'
                + '<h3 class="note-title">' + highlightText(title, terms) + '</h3>'
                + '<p class="note-preview' + (preview ? '' : ' is-empty') + '">'
                + (preview ? highlightText(preview, terms) : '还没有正文…')
                + '</p>'
                + '<div class="note-foot">'
                + '<span class="note-date">' + esc(formatListDate(note.updatedAt)) + '</span>'
                + '<div class="note-foot-actions">'
                + '<button type="button" class="card-share-btn" data-share-note="' + esc(note.id) + '"'
                + ' aria-label="分享便签：' + esc(title) + '" title="分享">'
                + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="m8.4 10.7 7.2-3.9M8.4 13.3l7.2 3.9"/></svg>'
                + '</button>'
                + '<span class="note-open">打开 ' + ICON.arrowRight + '</span>'
                + '</div>'
                + '</div>'
                + '</article>';
        }).join('');
    }

    function renderHome() {
        renderFolderStrip();
        renderList();
    }

    // ---------------------------------------------------------
    // 保存状态 / 弹层辅助
    // ---------------------------------------------------------

    function updateBodyLock() {
        document.body.classList.toggle('editor-open', ui.view === 'editor');
        document.body.classList.toggle('modal-open', !!(ui.sheet || ui.confirm || ui.locked));
    }

    function syncInert() {
        var locked = !!ui.locked;
        var editorOpen = ui.view === 'editor';
        var modalOpen = !!(ui.sheet || ui.confirm);
        setInert(el.homeView, locked || editorOpen || modalOpen);
        setInert(el.editorView, locked || !editorOpen || modalOpen);
        setInert(el.sheetOverlay, locked || !ui.sheet || !!ui.confirm);
        setInert(el.confirmOverlay, locked || !ui.confirm);
        setInert(el.lockScreen, !locked);
        updateBodyLock();
    }

    function showOverlay(overlay) {
        if (overlay._hideTimer) {
            clearTimeout(overlay._hideTimer);
            overlay._hideTimer = null;
        }
        overlay.hidden = false;
        if (!overlay.classList.contains('open')) {
            window.requestAnimationFrame(function () {
                overlay.classList.add('open');
            });
        }
    }

    function hideOverlay(overlay) {
        overlay.classList.remove('open');
        if (overlay._hideTimer) clearTimeout(overlay._hideTimer);
        overlay._hideTimer = setTimeout(function () {
            overlay.hidden = true;
            overlay._hideTimer = null;
        }, 230);
    }

    function showToast(message, actionLabel, onAction) {
        clearTimeout(toastTimer);
        el.toast.innerHTML = '';
        if (actionLabel && typeof onAction === 'function') {
            toastAction = onAction;
            var textSpan = document.createElement('span');
            textSpan.className = 'toast-text';
            textSpan.textContent = message;
            var actionBtn = document.createElement('button');
            actionBtn.type = 'button';
            actionBtn.className = 'toast-action';
            actionBtn.textContent = actionLabel;
            el.toast.appendChild(textSpan);
            el.toast.appendChild(actionBtn);
            el.toast.classList.add('has-action');
        } else {
            toastAction = null;
            el.toast.textContent = message;
            el.toast.classList.remove('has-action');
        }
        el.toast.classList.add('show');
        toastTimer = setTimeout(function () {
            el.toast.classList.remove('show');
            toastAction = null;
        }, actionLabel ? 4200 : 2200);
    }

    // ---------------------------------------------------------
    // 编辑页：打开 / 关闭 / 基础输入
    // ---------------------------------------------------------

    function updatePinButton(note) {
        var pinned = !!(note && note.pinned);
        el.editorPinBtn.classList.toggle('is-active', pinned);
        el.editorPinBtn.setAttribute('aria-pressed', pinned ? 'true' : 'false');
        el.editorPinBtn.setAttribute('aria-label', pinned ? '取消置顶' : '置顶便签');
        el.editorPinBtn.title = pinned ? '取消置顶' : '置顶便签';
    }

    function updateEditorFolderPill(note) {
        var folder = folderOf(note);
        var visual = visualOf(folder);
        el.editorFolderName.textContent = folder.name;
        el.editorFolderBtn.style.setProperty('--folder-color', visual.value);
        el.editorFolderBtn.style.setProperty('--folder-soft', visual.soft);
        el.editorFolderBtn.setAttribute('aria-label', '更改便签分组，当前：' + folder.name);
    }

    function updateEditorTags(note) {
        if (!el.editorTags) return;
        var tags = (note && note.tags) || [];
        el.editorTags.innerHTML = tags.map(function (tag) {
            return '<span class="editor-tag">#' + esc(tag) + '</span>';
        }).join('');
    }

    function refreshTagEditorList(note) {
        var list = el.sheetBody.querySelector('#tagEditorList');
        if (!list) return;
        var tags = note.tags || [];
        if (!tags.length) {
            list.innerHTML = '<span class="tag-empty-hint">还没有标签，可以添加分类以外的关键词。</span>';
            return;
        }
        list.innerHTML = tags.map(function (tag) {
            return '<span class="tag-chip">#' + esc(tag)
                + '<button type="button" class="tag-remove" data-tag-remove="' + esc(tag) + '"'
                + ' aria-label="移除标签 ' + esc(tag) + '">×</button></span>';
        }).join('');
    }

    function openTagEditor() {
        var note = currentNote();
        if (!note) return;
        if (!Array.isArray(note.tags)) note.tags = [];
        var html = '<div class="tag-editor">'
            + '<div id="tagEditorList" class="tag-editor-list"></div>'
            + '<form id="tagAddForm" class="tag-add-form" novalidate>'
            + '<input id="tagAddInput" class="text-input" type="text" maxlength="16" placeholder="输入标签，例如：旅行" autocomplete="off" enterkeyhint="done">'
            + '<button type="submit" class="btn btn-primary tag-add-submit">添加</button>'
            + '</form>'
            + '<div id="tagEditorError" class="form-error" role="alert"></div>'
            + '<p class="sheet-hint">最多添加 8 个标签，每个标签不超过 16 个字。标签会显示在首页卡片上，也会被搜索命中。</p>'
            + '<button type="button" class="btn btn-primary btn-block" data-action="tag-editor-done">完成</button>'
            + '</div>';
        openSheet('tags', '编辑标签', html);
        refreshTagEditorList(note);
        setTimeout(function () {
            if (!ui.sheet || ui.sheet.kind !== 'tags') return;
            var input = el.sheetBody.querySelector('#tagAddInput');
            if (input) input.focus({ preventScroll: true });
        }, 260);
    }

    function addTagToCurrent(raw) {
        var note = currentNote();
        if (!note) return;
        if (!Array.isArray(note.tags)) note.tags = [];
        var error = el.sheetBody.querySelector('#tagEditorError');
        var tag = String(raw || '').trim().replace(/^#+/, '').replace(/\s+/g, ' ');
        if (!tag) {
            if (error) error.textContent = '请输入标签名称';
            return;
        }
        if (Array.from(tag).length > 16) {
            if (error) error.textContent = '标签最多 16 个字';
            return;
        }
        if (note.tags.length >= 8) {
            if (error) error.textContent = '最多添加 8 个标签，请先移除一个';
            return;
        }
        var duplicate = note.tags.some(function (existing) { return existing.toLowerCase() === tag.toLowerCase(); });
        if (duplicate) {
            if (error) error.textContent = '已经有这个标签了';
            return;
        }
        note.tags.push(tag);
        note.updatedAt = Date.now();
        if (error) error.textContent = '';
        var input = el.sheetBody.querySelector('#tagAddInput');
        if (input) input.value = '';
        updateEditorTags(note);
        updateEditorMeta(note);
        refreshTagEditorList(note);
        scheduleSave();
    }

    function removeTagFromCurrent(tag) {
        var note = currentNote();
        if (!note || !Array.isArray(note.tags)) return;
        note.tags = note.tags.filter(function (item) { return item !== tag; });
        note.updatedAt = Date.now();
        var error = el.sheetBody.querySelector('#tagEditorError');
        if (error) error.textContent = '';
        updateEditorTags(note);
        updateEditorMeta(note);
        refreshTagEditorList(note);
        scheduleSave();
    }

    function updateEditorMeta(note) {
        if (!note) {
            el.editorMeta.textContent = '';
            return;
        }
        var count = charCount(note.plain);
        var amount = (count === 0 && /<img\b/i.test(note.html || '')) ? '图片' : (count + ' 字');
        el.editorMeta.textContent = amount + ' · ' + formatEditorTime(note.updatedAt);
    }

    function updateContentPlaceholder(note) {
        var hasContent = !!(note && (note.plain.trim() || hasMediaContent(note.html)));
        el.editorContentWrap.classList.toggle('has-content', hasContent);
    }

    function openEditor(noteId, options) {
        var note = null;
        for (var i = 0; i < state.notes.length; i++) {
            if (state.notes[i].id === noteId) {
                note = state.notes[i];
                break;
            }
        }
        if (!note) return;

        closeFindBar(false);
        closeFontSizeBar();
        closePopover();
        ui.view = 'editor';
        ui.editingId = note.id;
        savedRange = null;

        el.editorTitle.value = note.title || '';
        el.editorContent.innerHTML = cleanEditorHtml(note.html || '');
        updateEditorFolderPill(note);
        updateEditorTags(note);
        updatePinButton(note);
        updateEditorMeta(note);
        updateContentPlaceholder(note);
        setSaveStatus(saveFailed ? 'error' : 'saved');

        el.editorView.classList.add('open');
        el.editorView.setAttribute('aria-hidden', 'false');
        el.homeView.setAttribute('aria-hidden', 'true');
        el.editorScroll.scrollTop = 0;
        syncInert();

        try {
            document.execCommand('styleWithCSS', false, true);
            document.execCommand('defaultParagraphSeparator', false, 'p');
        } catch (e) {
            // 某些旧版 WebView 不支持这些提示命令，忽略即可。
        }

        if (options && options.focusTitle) {
            setTimeout(function () {
                if (ui.view !== 'editor' || !currentNote()) return;
                el.editorTitle.focus({ preventScroll: true });
                var len = el.editorTitle.value.length;
                try {
                    el.editorTitle.setSelectionRange(len, len);
                } catch (e2) {
                    // 忽略
                }
            }, 90);
        }
    }

    function exitEditorView() {
        closeFindBar(false);
        closeFontSizeBar();
        closePopover();
        ui.view = 'home';
        ui.editingId = null;
        ui.newNoteId = null;
        savedRange = null;

        if (document.activeElement && el.editorView.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }

        el.editorView.classList.remove('open');
        el.editorView.setAttribute('aria-hidden', 'true');
        el.homeView.removeAttribute('aria-hidden');
        syncInert();
        renderHome();
    }

    function closeEditor() {
        if (ui.view !== 'editor') return;
        closePopover();

        var note = currentNote();
        var wasNew = !!(note && ui.newNoteId === note.id);

        if (note) {
            note.plain = derivePlain(note.html || '');

            if (isNoteBlank(note)) {
                note.html = '';
                cancelScheduledSave();
                state.notes = state.notes.filter(function (n) { return n.id !== note.id; });
                persistNow();
                showToast(wasNew ? '空白便签未保存' : '空白便签已移除');
            } else {
                flushSave();
            }
        } else {
            flushSave();
        }

        exitEditorView();
    }

    function createNote() {
        closeSheet();
        if (ui.query) {
            ui.query = '';
            el.searchInput.value = '';
            updateSearchClear();
        }
        var folderId = ui.activeFolder !== 'all' && findFolder(ui.activeFolder) ? ui.activeFolder : DEFAULT_FOLDER_ID;
        var now = Date.now();
        var note = {
            id: uid('n'),
            title: '',
            html: '',
            plain: '',
            folderId: folderId,
            pinned: false,
            tags: [],
            createdAt: now,
            updatedAt: now
        };
        state.notes.push(note);
        ui.newNoteId = note.id;
        openEditor(note.id, { focusTitle: true });
        commitNow();
    }

    function syncFromEditor() {
        var note = currentNote();
        if (!note) return;
        note.html = cleanEditorHtml(el.editorContent.innerHTML);
        note.plain = derivePlain(note.html);
        note.updatedAt = Date.now();
        updateEditorMeta(note);
        updateContentPlaceholder(note);
        scheduleSave();
    }

    function togglePin() {
        var note = currentNote();
        if (!note) return;
        note.pinned = !note.pinned;
        note.updatedAt = Date.now();
        updatePinButton(note);
        updateEditorMeta(note);
        commitNow();
        showToast(note.pinned ? '已置顶' : '已取消置顶');
    }

    // ---------------------------------------------------------
    // 编辑页：选区与富文本命令
    // ---------------------------------------------------------

    function isNodeInEditor(node) {
        return !!(node && (node === el.editorContent || el.editorContent.contains(node)));
    }

    function saveSelectionRange() {
        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        var range = sel.getRangeAt(0);
        if (isNodeInEditor(range.startContainer) && isNodeInEditor(range.endContainer)) {
            savedRange = range.cloneRange();
        }
    }

    function setSelection(range) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        savedRange = range.cloneRange();
    }

    function placeCaretAtStart(node) {
        node.focus({ preventScroll: true });
        var range = document.createRange();
        range.selectNodeContents(node);
        range.collapse(true);
        setSelection(range);
    }

    function placeCaretAtEnd(node) {
        node.focus({ preventScroll: true });
        var range = document.createRange();
        range.selectNodeContents(node);
        range.collapse(false);
        setSelection(range);
    }

    function restoreSelection() {
        if (document.activeElement !== el.editorContent) {
            el.editorContent.focus({ preventScroll: true });
        }
        var sel = window.getSelection();
        if (savedRange && isNodeInEditor(savedRange.startContainer) && isNodeInEditor(savedRange.endContainer)) {
            sel.removeAllRanges();
            sel.addRange(savedRange);
            return;
        }
        placeCaretAtEnd(el.editorContent);
    }

    function getSelectionElement() {
        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        var node = sel.anchorNode;
        if (!isNodeInEditor(node)) return null;
        if (node.nodeType === 1) return node;
        return node.parentElement;
    }

    function closestWithinEditor(node, selector) {
        var current = node;
        while (current && current !== el.editorContent) {
            if (current.nodeType === 1 && current.matches && current.matches(selector)) return current;
            current = current.parentElement;
        }
        return null;
    }

    function getCurrentBlockTag() {
        var node = getSelectionElement();
        if (!node) return 'p';
        var block = closestWithinEditor(node, 'h1,h2,h3,blockquote,p,div,li');
        if (!block) return 'p';
        var tag = block.tagName.toLowerCase();
        if (tag === 'li') {
            var outer = closestWithinEditor(block.parentElement, 'h1,h2,h3,blockquote');
            return outer ? outer.tagName.toLowerCase() : 'p';
        }
        if (tag === 'h1' || tag === 'h2' || tag === 'h3') return tag;
        if (tag === 'blockquote') return 'blockquote';
        return 'p';
    }

    function setToolActive(action, active) {
        var btn = el.editorToolbar.querySelector('[data-action="' + action + '"]');
        if (!btn) return;
        btn.classList.toggle('is-active', !!active);
        if (btn.hasAttribute('aria-pressed')) {
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
    }

    function updateToolbarState() {
        if (ui.view !== 'editor') return;
        var node = getSelectionElement();
        if (!node) {
            ['bold', 'italic', 'underline', 'strike', 'ul', 'ol', 'checklist', 'quote', 'style'].forEach(function (a) {
                setToolActive(a, false);
            });
            return;
        }

        function cmdState(command) {
            try {
                return document.queryCommandState(command);
            } catch (e) {
                return false;
            }
        }

        var inChecklist = !!closestWithinEditor(node, 'ul.checklist');
        var inUl = cmdState('insertUnorderedList');
        var inOl = cmdState('insertOrderedList');
        var blockTag = getCurrentBlockTag();

        setToolActive('bold', cmdState('bold'));
        setToolActive('italic', cmdState('italic'));
        setToolActive('underline', cmdState('underline'));
        setToolActive('strike', cmdState('strikeThrough'));
        setToolActive('ul', inUl && !inChecklist);
        setToolActive('ol', inOl);
        setToolActive('checklist', inChecklist);
        setToolActive('quote', blockTag === 'blockquote');
        setToolActive('style', blockTag !== 'p');
    }

    function applyBlockStyle(key) {
        restoreSelection();
        var current = getCurrentBlockTag();
        var target = key === 'p' ? 'P' : key.toUpperCase();
        if (current === key && key !== 'p') {
            target = 'P'; // 再次点击同一样式时还原为正文
        }
        try {
            document.execCommand('formatBlock', false, target);
        } catch (e) {
            // 忽略个别 WebView 的命令差异
        }
        maybeNormalizeEditorDom();
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
    }

    function applyPalette(kind, value) {
        restoreSelection();
        try {
            document.execCommand('styleWithCSS', false, true);
        } catch (e) {
            // 忽略
        }
        try {
            if (kind === 'color') {
                document.execCommand('foreColor', false, value);
            } else {
                var ok = document.execCommand('hiliteColor', false, value);
                if (!ok) document.execCommand('backColor', false, value);
            }
        } catch (e2) {
            // 忽略
        }
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
    }

    function toggleChecklist() {
        restoreSelection();
        var node = getSelectionElement();
        var list = closestWithinEditor(node, 'ul,ol');

        if (list) {
            if (list.tagName === 'UL' && list.classList.contains('checklist')) {
                list.classList.remove('checklist');
                if (!list.className) list.removeAttribute('class');
                Array.prototype.forEach.call(list.children, function (li) {
                    if (li.tagName === 'LI') li.classList.remove('done');
                });
            } else if (list.tagName === 'OL') {
                // 用原生命令原地把编号列表转成项目符号列表，选区不会丢失
                try {
                    document.execCommand('insertUnorderedList', false, null);
                } catch (e) {
                    // 忽略
                }
                var converted = closestWithinEditor(getSelectionElement(), 'ul');
                if (!converted) {
                    var uls = el.editorContent.querySelectorAll('ul');
                    converted = uls.length ? uls[uls.length - 1] : null;
                }
                if (converted) converted.classList.add('checklist');
            } else {
                list.classList.add('checklist');
            }
            maybeNormalizeEditorDom();
            syncFromEditor();
            saveSelectionRange();
            updateToolbarState();
            return;
        }

        // 不在列表中：借助原生列表命令把当前行 / 选中段落变成待办清单
        var sel = window.getSelection();
        var collapsed = !sel || sel.isCollapsed;
        try {
            document.execCommand('insertUnorderedList', false, null);
        } catch (e) {
            // 忽略
        }
        var afterNode = getSelectionElement();
        var newList = closestWithinEditor(afterNode, 'ul');
        if (!newList) {
            var allLists = el.editorContent.querySelectorAll('ul');
            newList = allLists.length ? allLists[allLists.length - 1] : null;
        }
        if (newList) {
            newList.classList.add('checklist');
            var newNode = getSelectionElement();
            var newLi = closestWithinEditor(newNode, 'li') || newList.querySelector('li');
            if (collapsed && newLi && !newLi.textContent.trim()) {
                var range = document.createRange();
                range.selectNodeContents(newLi);
                setSelection(range);
                try {
                    document.execCommand('insertText', false, '待办事项');
                } catch (e2) {
                    newLi.textContent = '待办事项';
                }
                var selectAll = document.createRange();
                selectAll.selectNodeContents(newLi);
                setSelection(selectAll);
            }
        }
        maybeNormalizeEditorDom();
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
    }

    function insertDivider() {
        restoreSelection();
        var token = 'shijian-hr-' + Date.now().toString(36);
        var inserted = false;
        try {
            inserted = document.execCommand('insertHTML', false, '<hr class="' + token + '"><p><br></p>');
        } catch (e) {
            inserted = false;
        }

        var hr = el.editorContent.querySelector('hr.' + token);
        if (inserted && hr) {
            hr.classList.remove(token);
            if (!hr.className) hr.removeAttribute('class');
            var next = hr.nextElementSibling;
            if (!next || next.tagName !== 'P') {
                var p = document.createElement('p');
                p.innerHTML = '<br>';
                hr.parentNode.insertBefore(p, hr.nextSibling);
                next = p;
            }
            var range = document.createRange();
            range.setStart(next, 0);
            range.collapse(true);
            setSelection(range);
        } else {
            if (hr) {
                hr.classList.remove(token);
                if (!hr.className) hr.removeAttribute('class');
            }
            try {
                document.execCommand('insertHorizontalRule', false, null);
            } catch (e2) {
                // 忽略
            }
        }
        maybeNormalizeEditorDom();
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
    }

    function clearFormatting() {
        restoreSelection();
        try {
            document.execCommand('removeFormat', false, null);
            document.execCommand('unlink', false, null);
        } catch (e) {
            // 忽略
        }
        clearLocalFontSizesAtSelection();

        var node = getSelectionElement();
        var checklist = closestWithinEditor(node, 'ul.checklist');
        if (checklist) {
            checklist.classList.remove('checklist');
            Array.prototype.forEach.call(checklist.children, function (li) {
                if (li.tagName === 'LI') li.classList.remove('done');
            });
        }

        function stateOf(command) {
            try { return document.queryCommandState(command); } catch (e2) { return false; }
        }

        try {
            if (stateOf('insertUnorderedList')) document.execCommand('insertUnorderedList', false, null);
            if (stateOf('insertOrderedList')) document.execCommand('insertOrderedList', false, null);
            document.execCommand('formatBlock', false, 'P');
            document.execCommand('justifyLeft', false, null);
        } catch (e3) {
            // 忽略
        }

        maybeNormalizeEditorDom();
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
    }

    function runSimpleCommand(command) {
        restoreSelection();
        try {
            document.execCommand(command, false, null);
        } catch (e) {
            // 忽略
        }
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
    }

    // ---------------------------------------------------------
    // 格式浮层（样式 / 文字颜色 / 高亮）
    // ---------------------------------------------------------

    // ---------------------------------------------------------
    // 字号模式：直接替换工具栏，不弹遮挡面板
    // ---------------------------------------------------------

    function getInlineSelectionContext() {
        if (ui.view !== 'editor') return null;
        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        var range = sel.getRangeAt(0);
        if (range.collapsed) return null;
        if (!isNodeInEditor(range.startContainer) || !isNodeInEditor(range.endContainer)) return null;
        var probe;
        try {
            probe = range.cloneContents();
        } catch (e) {
            return null;
        }
        // 只有段落内的行内选区才应用局部字号；跨段落 / 列表 / 图片时使用整条便签字号
        if (probe.querySelector('p,div,ul,ol,li,h1,h2,h3,h4,h5,h6,blockquote,hr,table,pre')) {
            return null;
        }
        var node = range.commonAncestorContainer;
        var elem = node.nodeType === 1 ? node : node.parentElement;
        var fs = elem && elem.closest ? elem.closest('.note-fs') : null;
        var local = null;
        if (fs && el.editorContent.contains(fs)) {
            ['small', 'medium', 'large', 'xlarge'].forEach(function (key) {
                if (fs.classList.contains('note-fs-' + key)) local = key;
            });
        }
        return { range: range, key: local || 'medium' };
    }

    function updateFontSizeBarState() {
        if (!el.fontSizeBar) return;
        var context = getInlineSelectionContext();
        var localMode = !!context;
        var key = localMode ? context.key : (state.settings.fontSize || 'medium');
        if (el.fontSizeBarTitle) el.fontSizeBarTitle.textContent = localMode ? '所选字号' : '字号';
        el.fontSizeBar.classList.toggle('is-local', localMode);
        var buttons = el.fontSizeBar.querySelectorAll('[data-fontsize-choice]');
        Array.prototype.forEach.call(buttons, function (button) {
            var active = button.getAttribute('data-fontsize-choice') === key;
            button.classList.toggle('is-current', active);
            button.setAttribute('aria-checked', active ? 'true' : 'false');
        });
    }

    function applyLocalFontSize(key) {
        var context = getInlineSelectionContext();
        if (!context) return false;
        var range = context.range;
        var sel = window.getSelection();
        var fragment;
        try {
            fragment = range.extractContents();
        } catch (e) {
            return false;
        }
        var nested = fragment.querySelectorAll('span');
        Array.prototype.forEach.call(nested, function (span) {
            span.classList.remove('note-fs', 'note-fs-small', 'note-fs-medium', 'note-fs-large', 'note-fs-xlarge');
            if (span.style) {
                span.style.removeProperty('font-size');
                if (!span.getAttribute('style')) span.removeAttribute('style');
            }
            if (!span.className) span.removeAttribute('class');
        });
        var wrapper = document.createElement('span');
        wrapper.className = 'note-fs note-fs-' + key;
        wrapper.appendChild(fragment);
        try {
            range.insertNode(wrapper);
        } catch (e2) {
            // 极端 DOM 选区下恢复原内容，避免丢失文字
            try {
                while (wrapper.firstChild) range.insertNode(wrapper.firstChild);
            } catch (e3) { /* ignore */ }
            return false;
        }
        var newRange = document.createRange();
        newRange.selectNodeContents(wrapper);
        sel.removeAllRanges();
        sel.addRange(newRange);
        savedRange = newRange.cloneRange();
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
        updateFontSizeBarState();
        return true;
    }

    function applyFontSizeChoice(key) {
        if (!isValidFontSize(key)) return;
        if (applyLocalFontSize(key)) return;
        setFontSizePreference(key);
    }

    function clearLocalFontSizesAtSelection() {
        if (ui.view !== 'editor') return;
        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        var range = sel.getRangeAt(0);
        if (!isNodeInEditor(range.startContainer)) return;
        var spans = el.editorContent.querySelectorAll('.note-fs');
        Array.prototype.forEach.call(spans, function (span) {
            var hit = false;
            try {
                hit = range.collapsed
                    ? (span.contains(range.startContainer) || span === range.startContainer)
                    : range.intersectsNode(span);
            } catch (e) {
                hit = false;
            }
            if (hit) {
                span.classList.remove('note-fs', 'note-fs-small', 'note-fs-medium', 'note-fs-large', 'note-fs-xlarge');
                if (!span.className) span.removeAttribute('class');
            }
        });
    }

    function openFontSizeBar() {
        if (!currentNote()) return;
        closePopover();
        if (ui.fontSizeBarOpen) {
            updateFontSizeBarState();
            return;
        }
        saveSelectionRange();
        ui.toolbarScrollLeft = el.toolbarScroll.scrollLeft;
        ui.fontSizeBarOpen = true;
        el.toolbarScroll.hidden = true;
        el.fontSizeBar.hidden = false;
        var fsBtn = el.editorToolbar.querySelector('.tool-btn[data-action="fontSize"]');
        if (fsBtn) fsBtn.setAttribute('aria-pressed', 'true');
        updateFontSizeBarState();
        window.requestAnimationFrame(scrollSelectionIntoView);
    }

    function closeFontSizeBar() {
        if (!ui.fontSizeBarOpen) return;
        ui.fontSizeBarOpen = false;
        el.fontSizeBar.hidden = true;
        el.toolbarScroll.hidden = false;
        el.toolbarScroll.scrollLeft = ui.toolbarScrollLeft || 0;
        var fsBtn = el.editorToolbar.querySelector('.tool-btn[data-action="fontSize"]');
        if (fsBtn) fsBtn.setAttribute('aria-pressed', 'false');
    }

    function toggleFontSizeBar() {
        if (ui.fontSizeBarOpen) closeFontSizeBar();
        else openFontSizeBar();
    }

    /** 字号变化或打开字号条时，把当前选区滚动到正文可视区域内。 */
    function scrollSelectionIntoView() {
        if (ui.view !== 'editor' || !el.editorScroll) return;
        var sel = window.getSelection();
        var range = null;
        if (sel && sel.rangeCount > 0 && isNodeInEditor(sel.getRangeAt(0).startContainer)) {
            range = sel.getRangeAt(0);
        } else if (savedRange && isNodeInEditor(savedRange.startContainer)) {
            range = savedRange;
        }
        if (!range) return;

        var rect = null;
        try {
            rect = range.getBoundingClientRect();
        } catch (e) {
            rect = null;
        }
        if ((!rect || (rect.width === 0 && rect.height === 0)) && range.startContainer) {
            var node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
            if (node && node.getBoundingClientRect) rect = node.getBoundingClientRect();
        }
        if (!rect || (rect.width === 0 && rect.height === 0)) return;

        var box = el.editorScroll.getBoundingClientRect();
        if (!box.height) return;
        var margin = 34;
        if (rect.top < box.top + margin || rect.bottom > box.bottom - margin) {
            var desiredTop = box.top + Math.max(64, box.height * 0.34);
            el.editorScroll.scrollTop += rect.top - desiredTop;
        }
    }

    // ---------------------------------------------------------
    // 段内查找与替换
    // ---------------------------------------------------------

    function openFindBar() {
        if (!currentNote()) return;
        closePopover();
        closeFontSizeBar();
        ui.findOpen = true;
        el.findBar.hidden = false;
        el.findInput.value = findState.query || '';
        el.replaceInput.value = '';
        findState.query = el.findInput.value;
        findState.matches = collectFindMatches(findState.query);
        findState.index = findState.matches.length ? 0 : -1;
        updateFindCount();
        if (findState.matches.length) selectFindMatch(0);
        setTimeout(function () {
            if (ui.findOpen) {
                el.findInput.focus({ preventScroll: true });
                try { el.findInput.select(); } catch (e) { /* ignore */ }
            }
        }, 70);
    }

    function closeFindBar(focusEditor) {
        if (!ui.findOpen) return;
        ui.findOpen = false;
        el.findBar.hidden = true;
        findState.matches = [];
        findState.index = -1;
        findState.query = '';
        el.findCount.textContent = '0/0';
        if (focusEditor !== false && ui.view === 'editor') {
            restoreSelection();
        }
    }

    function getFindTextNodes() {
        var nodes = [];
        var walker = document.createTreeWalker(el.editorContent, NodeFilter.SHOW_TEXT, null, false);
        var node;
        while ((node = walker.nextNode())) {
            if (node.nodeValue && node.nodeValue.length) nodes.push(node);
        }
        return nodes;
    }

    function collectFindMatches(query) {
        var q = String(query || '');
        var matches = [];
        if (!q) return matches;
        var needle = q.toLowerCase();
        var nodes = getFindTextNodes();
        for (var i = 0; i < nodes.length && matches.length < 500; i++) {
            var node = nodes[i];
            var hay = node.nodeValue.toLowerCase();
            var pos = 0;
            while (matches.length < 500) {
                var idx = hay.indexOf(needle, pos);
                if (idx === -1) break;
                matches.push({ node: node, start: idx, end: idx + q.length });
                pos = idx + needle.length;
            }
        }
        return matches;
    }

    function updateFindCount() {
        if (!findState.matches.length) {
            el.findCount.textContent = '0/0';
            return;
        }
        el.findCount.textContent = (findState.index + 1) + '/' + findState.matches.length;
    }

    function selectFindMatch(index) {
        if (!findState.matches.length) {
            updateFindCount();
            return;
        }
        var count = findState.matches.length;
        findState.index = ((index % count) + count) % count;
        var match = findState.matches[findState.index];
        if (!match || !match.node || !match.node.parentNode || !el.editorContent.contains(match.node)) {
            recomputeFindMatches(findState.index);
            return;
        }
        try {
            var range = document.createRange();
            range.setStart(match.node, match.start);
            range.setEnd(match.node, match.end);
            var sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            savedRange = range.cloneRange();
            var rect = range.getBoundingClientRect();
            var box = el.editorScroll.getBoundingClientRect();
            if (rect.top < box.top + 44 || rect.bottom > box.bottom - 44) {
                el.editorScroll.scrollTop += (rect.top - box.top) - box.height * 0.36;
            }
        } catch (e) {
            recomputeFindMatches(0);
            return;
        }
        updateFindCount();
    }

    function recomputeFindMatches(preferredIndex) {
        var queryChanged = findState.query !== el.findInput.value;
        findState.query = el.findInput.value;
        findState.matches = collectFindMatches(findState.query);
        if (!findState.matches.length) {
            findState.index = -1;
            updateFindCount();
            return;
        }
        var idx = typeof preferredIndex === 'number'
            ? preferredIndex : (queryChanged ? 0 : Math.max(0, findState.index));
        findState.index = ((idx % findState.matches.length) + findState.matches.length) % findState.matches.length;
        selectFindMatch(findState.index);
    }

    function onFindQueryInput() {
        findState.query = el.findInput.value;
        findState.matches = collectFindMatches(findState.query);
        findState.index = findState.matches.length ? 0 : -1;
        updateFindCount();
        if (findState.matches.length) selectFindMatch(0);
    }

    function findNext(direction) {
        if (!findState.matches.length) {
            recomputeFindMatches();
            if (!findState.matches.length) return;
        }
        selectFindMatch(findState.index + direction);
    }

    function replaceCurrentFindMatch() {
        if (!findState.matches.length) {
            recomputeFindMatches();
            if (!findState.matches.length) {
                showToast('没有找到可替换的内容');
                return;
            }
        }
        var match = findState.matches[findState.index];
        if (!match || !match.node || !match.node.parentNode) {
            recomputeFindMatches();
            return;
        }
        var replacement = el.replaceInput.value;
        var oldIndex = findState.index;
        var introduced = collectFindMatches(replacement).length;
        try {
            var range = document.createRange();
            range.setStart(match.node, match.start);
            range.setEnd(match.node, match.end);
            range.deleteContents();
            var textNode = document.createTextNode(replacement);
            range.insertNode(textNode);
            var after = document.createRange();
            after.setStartAfter(textNode);
            after.collapse(true);
            var sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(after);
            savedRange = after.cloneRange();
        } catch (e) {
            showToast('替换失败');
            return;
        }
        syncFromEditor();
        findState.query = el.findInput.value;
        findState.matches = collectFindMatches(findState.query);
        if (!findState.matches.length) {
            findState.index = -1;
            updateFindCount();
            showToast('已替换');
            return;
        }
        var nextIndex = oldIndex + (introduced > 0 ? introduced : 0);
        findState.index = ((nextIndex % findState.matches.length) + findState.matches.length) % findState.matches.length;
        selectFindMatch(findState.index);
        showToast('已替换');
    }

    function replaceAllFindMatches() {
        var query = el.findInput.value;
        if (!query) {
            showToast('请先输入要查找的内容');
            return;
        }
        var replacement = el.replaceInput.value;
        var regex;
        try {
            regex = new RegExp(escapeRegExp(query), 'gi');
        } catch (e) {
            return;
        }
        var nodes = getFindTextNodes();
        var total = 0;
        for (var i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            var original = node.nodeValue;
            var next = original.replace(regex, function () {
                total++;
                return replacement;
            });
            if (next !== original) node.nodeValue = next;
        }
        if (total > 0) {
            syncFromEditor();
            findState.query = el.findInput.value;
            findState.matches = collectFindMatches(findState.query);
            findState.index = findState.matches.length ? 0 : -1;
            updateFindCount();
            if (findState.matches.length) selectFindMatch(0);
            showToast('已替换 ' + total + ' 处');
        } else {
            showToast('没有找到可替换的内容');
        }
    }

    function popoverCloseIcon() {
        return '<button type="button" class="popover-close" data-popover-close aria-label="关闭">' + ICON.closeSmall + '</button>';
    }

    function buildPopoverHtml(kind) {
        var head = '';
        var body = '';

        if (kind === 'style') {
            var current = getCurrentBlockTag();
            head = '<div class="popover-head"><span class="popover-title">段落样式</span>' + popoverCloseIcon() + '</div>';
            body = '<div class="style-grid">' + STYLE_OPTIONS.map(function (option) {
                var selected = option.key === current
                    || (option.key === 'p' && current !== 'h1' && current !== 'h2' && current !== 'h3' && current !== 'blockquote');
                return '<button type="button" class="style-option' + (selected ? ' is-current' : '') + '"'
                    + ' data-style="' + option.key + '" aria-pressed="' + (selected ? 'true' : 'false') + '">'
                    + '<span class="style-sample ' + option.cls + '">' + esc(option.sample) + '</span>'
                    + '<span class="style-name">' + esc(option.name) + '</span>'
                    + '</button>';
            }).join('') + '</div>'
                + '<div class="style-align-row" role="group" aria-label="对齐方式">'
                + '<button type="button" class="style-align-btn" data-align="justifyLeft" aria-label="左对齐" title="左对齐"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 6h16M4 10h10M4 14h16M4 18h9"/></svg></button>'
                + '<button type="button" class="style-align-btn" data-align="justifyCenter" aria-label="居中对齐" title="居中对齐"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 6h16M7 10h10M4 14h16M7.5 18h9"/></svg></button>'
                + '<button type="button" class="style-align-btn" data-align="justifyRight" aria-label="右对齐" title="右对齐"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 6h16M10 10h10M4 14h16M11 18h9"/></svg></button>'
                + '<button type="button" class="style-align-btn" data-align="justifyFull" aria-label="两端对齐" title="两端对齐"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 6h16M4 10h16M4 14h16M4 18h16"/></svg></button>'
                + '</div>';
        } else if (kind === 'color') {
            head = '<div class="popover-head"><span class="popover-title">文字颜色</span>' + popoverCloseIcon() + '</div>';
            body = '<div class="swatch-grid">' + FONT_COLORS.map(function (color) {
                var value = resolvedTheme === 'dark' ? color.dark : color.light;
                return '<button type="button" class="swatch" style="background:' + value + '"'
                    + ' data-palette="color" data-value="' + value + '"'
                    + ' aria-label="' + esc(color.label) + '" title="' + esc(color.label) + '"></button>';
            }).join('') + '</div>';
        } else {
            head = '<div class="popover-head"><span class="popover-title">高亮颜色</span>' + popoverCloseIcon() + '</div>';
            body = '<div class="swatch-grid">' + HIGHLIGHT_COLORS.map(function (color) {
                if (color.none) {
                    return '<button type="button" class="swatch swatch-none is-light"'
                        + ' data-palette="highlight" data-value="transparent"'
                        + ' aria-label="' + esc(color.label) + '" title="' + esc(color.label) + '">×</button>';
                }
                var highlightValue = resolvedTheme === 'dark' ? color.dark : color.value;
                return '<button type="button" class="swatch" style="background:' + highlightValue + '"'
                    + ' data-palette="highlight" data-value="' + highlightValue + '"'
                    + ' aria-label="' + esc(color.label) + '" title="' + esc(color.label) + '"></button>';
            }).join('') + '</div>';
        }

        return head + body;
    }

    function updatePopoverTriggerState() {
        var buttons = el.editorToolbar.querySelectorAll('[data-popover-trigger]');
        Array.prototype.forEach.call(buttons, function (btn) {
            var open = !!ui.popover && btn.getAttribute('data-popover-trigger') === ui.popover;
            btn.classList.toggle('is-popover-open', open);
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    }

    function clearSelectedImage() {
        if (selectedImage) {
            if (selectedImage.classList) selectedImage.classList.remove('is-selected');
            selectedImage = null;
        }
    }

    function openImagePopover(img) {
        if (!img) return;
        clearSelectedImage();
        selectedImage = img;
        if (img.classList) img.classList.add('is-selected');
        var width = 'l';
        if (img.classList.contains('img-w-s')) width = 's';
        else if (img.classList.contains('img-w-m')) width = 'm';
        ui.popover = 'image';
        el.formatPopover.innerHTML = '<div class="popover-head"><span class="popover-title">图片</span>' + popoverCloseIcon() + '</div>'
            + '<div class="image-popover-body">'
            + '<div class="image-width-block">'
            + '<span class="image-width-label">显示宽度</span>'
            + '<div class="image-width-row" role="group" aria-label="图片显示宽度">'
            + '<button type="button" class="image-width-btn' + (width === 's' ? ' is-current' : '') + '" data-image-width="s">小图</button>'
            + '<button type="button" class="image-width-btn' + (width === 'm' ? ' is-current' : '') + '" data-image-width="m">中图</button>'
            + '<button type="button" class="image-width-btn' + (width === 'l' ? ' is-current' : '') + '" data-image-width="l">通栏</button>'
            + '</div>'
            + '</div>'
            + '<p class="image-popover-hint">轻点图片可以调整宽度或删除它；删除后无法恢复。</p>'
            + '<button type="button" class="btn btn-danger-soft btn-block" data-image-delete>' + ICON.trash + ' 删除这张图片</button>'
            + '</div>';
        el.formatPopover.hidden = false;
        updatePopoverTriggerState();
    }

    function setSelectedImageWidth(size) {
        if (!selectedImage || !selectedImage.parentNode) return;
        if (size !== 's' && size !== 'm' && size !== 'l') return;
        selectedImage.classList.remove('img-w-s', 'img-w-m', 'img-w-l');
        selectedImage.classList.add('img-w-' + size);
        syncFromEditor();
        updateToolbarState();
        openImagePopover(selectedImage);
    }

    function deleteSelectedImage() {
        var img = selectedImage;
        if (!img || !img.parentNode) {
            closePopover();
            return;
        }
        img.classList.remove('is-selected');
        img.parentNode.removeChild(img);
        selectedImage = null;
        ui.popover = null;
        el.formatPopover.hidden = true;
        el.formatPopover.innerHTML = '';
        updatePopoverTriggerState();
        maybeNormalizeEditorDom();
        placeCaretAtEnd(el.editorContent);
        syncFromEditor();
        updateToolbarState();
        showToast('图片已删除');
    }

    function openPopover(kind) {
        if (ui.fontSizeBarOpen) closeFontSizeBar();
        if (kind !== 'image') clearSelectedImage();
        ui.popover = kind;
        saveSelectionRange();
        el.formatPopover.innerHTML = buildPopoverHtml(kind);
        el.formatPopover.hidden = false;
        updatePopoverTriggerState();
    }

    function closePopover() {
        if (!ui.popover) {
            clearSelectedImage();
            return;
        }
        ui.popover = null;
        clearSelectedImage();
        el.formatPopover.hidden = true;
        el.formatPopover.innerHTML = '';
        updatePopoverTriggerState();
    }

    function handleToolbarAction(action) {
        if (action === 'fontSize') {
            toggleFontSizeBar();
            return;
        }

        if (ui.fontSizeBarOpen) closeFontSizeBar();

        if (action === 'style' || action === 'color' || action === 'highlight') {
            if (ui.popover === action) {
                closePopover();
            } else {
                openPopover(action);
            }
            return;
        }

        closePopover();

        switch (action) {
            case 'undo':
                runSimpleCommand('undo');
                break;
            case 'redo':
                runSimpleCommand('redo');
                break;
            case 'bold':
                runSimpleCommand('bold');
                break;
            case 'italic':
                runSimpleCommand('italic');
                break;
            case 'underline':
                runSimpleCommand('underline');
                break;
            case 'strike':
                runSimpleCommand('strikeThrough');
                break;
            case 'ul':
                restoreSelection();
                var currentList = closestWithinEditor(getSelectionElement(), 'ul');
                if (currentList && currentList.classList.contains('checklist')) {
                    // 从待办清单切回普通项目符号列表
                    currentList.classList.remove('checklist');
                    if (!currentList.className) currentList.removeAttribute('class');
                    Array.prototype.forEach.call(currentList.children, function (li) {
                        if (li.tagName === 'LI') li.classList.remove('done');
                    });
                } else {
                    try { document.execCommand('insertUnorderedList', false, null); } catch (e) { /* ignore */ }
                }
                maybeNormalizeEditorDom();
                syncFromEditor();
                saveSelectionRange();
                updateToolbarState();
                break;
            case 'ol':
                restoreSelection();
                try { document.execCommand('insertOrderedList', false, null); } catch (e2) { /* ignore */ }
                maybeNormalizeEditorDom();
                syncFromEditor();
                saveSelectionRange();
                updateToolbarState();
                break;
            case 'checklist':
                toggleChecklist();
                break;
            case 'quote':
                applyBlockStyle('blockquote');
                break;
            case 'divider':
                insertDivider();
                break;
            case 'image':
                insertImageFromPicker();
                break;
            case 'clear':
                clearFormatting();
                break;
            default:
                break;
        }
    }

    // ---------------------------------------------------------
    // 编辑页：粘贴、点击待办框、标题回车
    // ---------------------------------------------------------

    function insertPlainText(text) {
        var normalized = String(text || '').replace(/\r\n?/g, '\n');
        if (!normalized) return;
        restoreSelection();
        var html = normalized.split('\n').map(function (line) {
            return esc(line);
        }).join('<br>');
        var ok = false;
        try {
            ok = document.execCommand('insertHTML', false, html);
        } catch (e) {
            ok = false;
        }
        if (!ok) {
            try {
                document.execCommand('insertText', false, normalized);
            } catch (e2) {
                // 忽略
            }
        }
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
    }

    function onEditorClick(event) {
        var target = event.target;
        if (!target || target.nodeType !== 1) return;
        var li = target.closest('li');
        if (!li || !el.editorContent.contains(li)) return;
        var list = li.parentElement;
        if (!list || list.tagName !== 'UL' || !list.classList.contains('checklist')) return;

        var rect = li.getBoundingClientRect();
        if (event.clientX - rect.left <= 34) {
            event.preventDefault();
            li.classList.toggle('done');
            syncFromEditor();
            saveSelectionRange();
            updateToolbarState();
        }
    }

    // ---------------------------------------------------------
    // 编辑页：更多操作（复制 / 分享 / 删除）
    // ---------------------------------------------------------

    function fallbackCopy(text) {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(area);
        area.select();
        var ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (e) {
            ok = false;
        }
        document.body.removeChild(area);
        return ok;
    }

    function copyEditingNote() {
        var note = currentNote();
        if (!note) return;
        if (!note.plain.trim()) {
            showToast('还没有可复制的正文');
            return;
        }
        var ok = false;
        if (nativeBridge && typeof nativeBridge.copyText === 'function') {
            try {
                ok = !!nativeBridge.copyText(note.plain);
            } catch (e) {
                ok = false;
            }
        }
        if (!ok) ok = fallbackCopy(note.plain);
        showToast(ok ? '正文已复制' : '复制失败，请稍后再试');
    }

    function shareEditingNote() {
        var note = currentNote();
        if (!note) return;
        openShareSheet(note.id);
    }

    function htmlToMarkdown(html) {
        var root = document.createElement('div');
        root.innerHTML = html || '';

        function inline(node) {
            if (node.nodeType === 3) return String(node.nodeValue || '').replace(/\u00a0/g, ' ');
            if (node.nodeType !== 1) return '';
            var tag = node.tagName.toLowerCase();
            if (tag === 'br') return '  \n';
            if (tag === 'img') {
                var src = node.getAttribute('src') || '';
                var alt = node.getAttribute('alt') || '图片';
                if (src.indexOf('data:image/') === 0) return '> [图片：' + alt + '（内嵌图片，已省略数据）]';
                var match = src.match(/\/images\/([A-Za-z0-9._-]+)$/);
                return '![' + alt + '](' + (match ? match[1] : src) + ')';
            }
            var inner = '';
            for (var i = 0; i < node.childNodes.length; i++) inner += inline(node.childNodes[i]);
            if (!inner.trim()) return inner;
            if (tag === 'b' || tag === 'strong') return '**' + inner + '**';
            if (tag === 'i' || tag === 'em') return '*' + inner + '*';
            if (tag === 's' || tag === 'strike' || tag === 'del') return '~~' + inner + '~~';
            if (tag === 'u' || tag === 'mark' || tag === 'span' || tag === 'font') return inner;
            return inner;
        }

        function listInline(node) {
            var parts = [];
            for (var i = 0; i < node.childNodes.length; i++) parts.push(inline(node.childNodes[i]));
            return parts.join('').trim();
        }

        function blocks(container) {
            var out = [];
            for (var i = 0; i < container.childNodes.length; i++) {
                var child = container.childNodes[i];
                if (child.nodeType === 3) {
                    var text = child.nodeValue.trim();
                    if (text) out.push(text);
                    continue;
                }
                if (child.nodeType !== 1) continue;
                var tag = child.tagName.toLowerCase();
                if (tag === 'h1') out.push('# ' + listInline(child));
                else if (tag === 'h2') out.push('## ' + listInline(child));
                else if (tag === 'h3') out.push('### ' + listInline(child));
                else if (tag === 'blockquote') {
                    var quote = blocks(child);
                    if (quote) out.push(quote.split('\n').map(function (line) { return '> ' + line; }).join('\n'));
                } else if (tag === 'ul' && child.classList.contains('checklist')) {
                    var checkItems = [];
                    Array.prototype.forEach.call(child.children, function (li) {
                        if (li.tagName === 'LI') {
                            checkItems.push('- [' + (li.classList.contains('done') ? 'x' : ' ') + '] ' + listInline(li));
                        }
                    });
                    if (checkItems.length) out.push(checkItems.join('\n'));
                } else if (tag === 'ul' || tag === 'ol') {
                    var items = [];
                    var ordered = tag === 'ol';
                    Array.prototype.forEach.call(child.children, function (li, index) {
                        if (li.tagName === 'LI') {
                            items.push((ordered ? (index + 1) + '. ' : '- ') + listInline(li));
                        }
                    });
                    if (items.length) out.push(items.join('\n'));
                } else if (tag === 'hr') {
                    out.push('---');
                } else if (tag === 'img') {
                    var imageMd = inline(child).trim();
                    if (imageMd) out.push(imageMd);
                } else if (tag === 'p' || tag === 'div') {
                    var content = listInline(child);
                    if (content) out.push(content);
                } else {
                    var plain = listInline(child);
                    if (plain) out.push(plain);
                }
            }
            return out.join('\n\n');
        }

        return blocks(root);
    }

    function noteToMarkdown(note, options) {
        var opts = options || {};
        var includeTitle = opts.includeTitle !== false;
        var includeTags = opts.includeTags !== false;
        var title = (note.title || '').trim() || '无标题便签';
        var body = htmlToMarkdown(note.html || '');
        var parts = [];
        if (includeTitle) parts.push('# ' + title);
        if (body) parts.push(body);
        if (includeTags && (note.tags || []).length) {
            parts.push('标签：' + note.tags.map(function (tag) { return '#' + tag; }).join(' '));
        }
        if (!parts.length) parts.push('# ' + title);
        return parts.join('\n\n') + '\n';
    }

    function exportCurrentNoteMarkdown() {
        var note = currentNote();
        if (!note) return;
        var markdown = noteToMarkdown(note);
        var safeTitle = (note.title.trim() || '无标题便签').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
        var filename = 'shijian-' + safeTitle + '.md';

        if (nativeBridge && typeof nativeBridge.exportTextFile === 'function') {
            var started = false;
            try {
                started = !!nativeBridge.exportTextFile(markdown, filename, 'text/markdown');
            } catch (e) {
                started = false;
            }
            showToast(started ? '请选择 Markdown 保存位置' : '无法打开文件选择器');
            return;
        }

        try {
            var blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
            showToast('Markdown 文件已开始下载');
        } catch (e2) {
            showToast('导出 Markdown 失败');
        }
    }

    // ---------------------------------------------------------
    // 分享面板：纯文本 / 富文本 / Markdown 文件
    // ---------------------------------------------------------

    function findNoteById(noteId) {
        for (var i = 0; i < state.notes.length; i++) {
            if (state.notes[i].id === noteId) return state.notes[i];
        }
        return null;
    }

    function shareSafeTitle(note) {
        var title = (note.title || '').trim() || '无标题便签';
        return title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
    }

    function getSelectedShareContent() {
        if (ui.view !== 'editor') return null;
        var sel = window.getSelection();
        var range = null;
        if (sel && sel.rangeCount > 0) {
            var current = sel.getRangeAt(0);
            if (!current.collapsed && isNodeInEditor(current.startContainer) && isNodeInEditor(current.endContainer)) {
                range = current.cloneRange();
            }
        }
        if (!range) return null;
        var wrapper = document.createElement('div');
        wrapper.appendChild(range.cloneContents());
        var html = wrapper.innerHTML;
        var plain = derivePlain(html).trim();
        if (!plain) plain = range.toString().replace(/\u00a0/g, ' ').trim();
        if (!plain) return null;
        return { html: html, plain: plain, length: Array.from(plain).length };
    }

    function getShareSource(note) {
        if (ui.shareSelection) {
            return {
                id: note.id,
                title: '',
                html: ui.shareSelection.html,
                plain: ui.shareSelection.plain,
                tags: []
            };
        }
        return note;
    }

    function getShareOptions(note) {
        if (ui.shareSelection) {
            return {
                includeTitle: false,
                includeTags: false,
                filenameBase: shareSafeTitle(note) + '-节选',
                docTitle: (note.title || '').trim() || '拾笺便签'
            };
        }
        return {
            includeTitle: shareState.includeTitle !== false,
            includeTags: !!shareState.includeTags
        };
    }

    function buildSharePlainText(note, options) {
        var opts = options || {};
        var title = (note.title || '').trim();
        var body = (note.plain || '').trim();
        if (!body && /<img\b/i.test(note.html || '')) body = '［图片］';
        else if (!body && /<hr\b/i.test(note.html || '')) body = '——';
        var parts = [];
        if (opts.includeTitle !== false && title) parts.push(title);
        if (opts.includeTags && (note.tags || []).length) {
            parts.push(note.tags.map(function (tag) { return '#' + tag; }).join(' '));
        }
        if (body) parts.push(body);
        return parts.join('\n\n');
    }

    var shareDarkColorMap = null;

    function getShareDarkColorMap() {
        if (shareDarkColorMap) return shareDarkColorMap;
        var map = {};
        var probe = document.createElement('span');
        probe.style.display = 'none';
        document.body.appendChild(probe);
        FONT_COLORS.forEach(function (color) {
            probe.style.color = color.dark;
            var dark = getComputedStyle(probe).color;
            probe.style.color = color.light;
            var light = getComputedStyle(probe).color;
            if (dark && light && dark !== light) map[dark] = light;
        });
        HIGHLIGHT_COLORS.forEach(function (color) {
            if (!color.dark) return;
            probe.style.backgroundColor = color.dark;
            var dark = getComputedStyle(probe).backgroundColor;
            probe.style.backgroundColor = color.value;
            var light = getComputedStyle(probe).backgroundColor;
            if (dark && light && dark !== light) map[dark] = light;
        });
        probe.remove();
        shareDarkColorMap = map;
        return map;
    }

    function remapShareColorsForLight(root) {
        var map = getShareDarkColorMap();
        Array.prototype.forEach.call(root.querySelectorAll('[style]'), function (element) {
            var color = element.style.color;
            var background = element.style.backgroundColor;
            if (color && map[color]) element.style.color = map[color];
            if (background && map[background]) element.style.backgroundColor = map[background];
        });
    }

    /**
     * 将便签正文转换为可用于分享的 HTML。
     * imageMode: placeholder（富文本占位）/ render（PDF、长图）/ html（独立 HTML 文件）
     */
    function buildShareHtmlContent(note, options, imageMode) {
        var opts = options || {};
        var mode = imageMode || 'placeholder';
        var root = document.createElement('div');
        root.innerHTML = note.html || '';

        var baseOption = FONT_SIZE_OPTIONS[1];
        for (var i = 0; i < FONT_SIZE_OPTIONS.length; i++) {
            if (FONT_SIZE_OPTIONS[i].key === state.settings.fontSize) { baseOption = FONT_SIZE_OPTIONS[i]; break; }
        }
        Array.prototype.forEach.call(root.querySelectorAll('.note-fs'), function (span) {
            var cls = span.className;
            var mult = 1;
            if (cls.indexOf('note-fs-small') >= 0) mult = 0.86;
            else if (cls.indexOf('note-fs-large') >= 0) mult = 1.16;
            else if (cls.indexOf('note-fs-xlarge') >= 0) mult = 1.34;
            span.style.fontSize = (baseOption.px * mult) + 'px';
        });

        Array.prototype.forEach.call(root.querySelectorAll('ul.checklist'), function (list) {
            list.classList.remove('checklist');
            Array.prototype.forEach.call(list.children, function (li) {
                if (li.tagName !== 'LI') return;
                var done = li.classList.contains('done');
                li.classList.remove('done');
                var mark = document.createElement('font');
                mark.setAttribute('color', done
                    ? (resolvedTheme === 'dark' ? '#8DB39C' : '#587866')
                    : (resolvedTheme === 'dark' ? '#8F8375' : '#938779'));
                mark.textContent = done ? '☑ ' : '☐ ';
                li.insertBefore(mark, li.firstChild);
            });
        });

        var images = root.querySelectorAll('img');
        Array.prototype.forEach.call(images, function (img) {
            var src = img.getAttribute('src') || '';
            var fraction = 100;
            if (img.classList.contains('img-w-s')) fraction = 46;
            else if (img.classList.contains('img-w-m')) fraction = 72;
            if (mode === 'placeholder') {
                var placeholder = document.createElement('span');
                placeholder.textContent = '［图片］';
                if (img.parentNode) img.parentNode.replaceChild(placeholder, img);
                return;
            }
            if (mode === 'render') {
                if (src.indexOf('https://shijian.local/images/') === 0) {
                    var clean = src.split('?')[0];
                    img.setAttribute('src', clean + '?w=' + fraction);
                }
            } else {
                if (src.indexOf('https://shijian.local/images/') === 0) {
                    img.setAttribute('src', src.split('?')[0]);
                }
                img.style.maxWidth = fraction + '%';
                img.style.height = 'auto';
            }
        });

        if (mode === 'html' || (mode === 'render' && resolvedTheme !== 'dark')) {
            remapShareColorsForLight(root);
        }

        if (mode === 'render') {
            Array.prototype.forEach.call(root.querySelectorAll('h1,h2,h3'), function (heading) {
                var face = document.createElement('font');
                face.setAttribute('face', 'serif');
                if (heading.tagName === 'H1') {
                    var big = document.createElement('big');
                    while (heading.firstChild) big.appendChild(heading.firstChild);
                    face.appendChild(big);
                } else {
                    while (heading.firstChild) face.appendChild(heading.firstChild);
                }
                heading.appendChild(face);
            });
            var renderQuotes = Array.prototype.slice.call(root.querySelectorAll('blockquote'));
            renderQuotes.forEach(function (quote) {
                var paragraph = document.createElement('p');
                var bar = document.createElement('font');
                bar.setAttribute('color', resolvedTheme === 'dark' ? '#E07B53' : '#C85C36');
                bar.textContent = '▍ ';
                paragraph.appendChild(bar);
                var quoteText = document.createElement('font');
                quoteText.setAttribute('color', resolvedTheme === 'dark' ? '#BDB1A2' : '#5C5349');
                while (quote.firstChild) quoteText.appendChild(quote.firstChild);
                paragraph.appendChild(quoteText);
                if (quote.parentNode) quote.parentNode.replaceChild(paragraph, quote);
            });
        }

        Array.prototype.forEach.call(root.querySelectorAll('blockquote'), function (quote) {
            var existing = quote.getAttribute('style');
            quote.setAttribute('style', (existing ? existing + ';' : '') + 'border-left:3px solid #C85C36;margin:8px 0;padding:4px 0 4px 12px;color:#6B6055;');
        });
        Array.prototype.forEach.call(root.querySelectorAll('hr'), function (hr) {
            hr.setAttribute('style', 'border:0;border-top:1px solid #D8CCB9;margin:14px 0;');
        });
        Array.prototype.forEach.call(root.querySelectorAll('[class]'), function (element) {
            element.removeAttribute('class');
        });
        Array.prototype.forEach.call(root.querySelectorAll('[id],[contenteditable]'), function (element) {
            element.removeAttribute('id');
            element.removeAttribute('contenteditable');
        });

        var body = root.innerHTML.trim();
        var title = (note.title || '').trim();
        var parts = [];
        if (opts.includeTitle !== false && title) {
            if (mode === 'render') {
                parts.push('<h1><font face="serif"><big>' + esc(title) + '</big></font></h1>');
            } else {
                parts.push('<h1>' + esc(title) + '</h1>');
            }
        }
        if (opts.includeTags && (note.tags || []).length) {
            parts.push('<p>' + esc(note.tags.map(function (tag) { return '#' + tag; }).join(' ')) + '</p>');
        }
        if (body) parts.push(body);
        else if (mode === 'placeholder' && /<img\b/i.test(note.html || '')) parts.push('<p>［图片］</p>');
        else if (mode === 'placeholder' && /<hr\b/i.test(note.html || '')) parts.push('<p>——</p>');
        var inner = parts.join('');
        if (!inner) inner = '<p>（空便签）</p>';
        var baseColor = (mode === 'render' && resolvedTheme === 'dark') ? '#EFE7DA' : '#2B2722';
        return '<div style="font-family:sans-serif;line-height:1.7;color:' + baseColor + ';">' + inner + '</div>';
    }

    function buildShareHtmlDocument(note, options) {
        var opts = options || {};
        var content = buildShareHtmlContent(note, opts, 'html');
        var docTitle = opts.docTitle || (note.title || '').trim() || '拾笺便签';
        var css = ''
            + 'body{margin:0;padding:32px 18px;background:#F5EFE4;color:#2B2722;'
            + 'font-family:-apple-system,BlinkMacSystemFont,"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.8;}'
            + 'article{max-width:720px;margin:0 auto;background:#FFFCF6;border:1px solid rgba(74,55,36,.10);'
            + 'border-radius:20px;padding:34px 30px;box-shadow:0 18px 45px -28px rgba(82,54,26,.35);}'
            + 'h1{font-family:Georgia,"Noto Serif SC","Songti SC",serif;font-size:30px;line-height:1.4;margin:0 0 18px;}'
            + 'h2{font-family:Georgia,"Noto Serif SC","Songti SC",serif;font-size:24px;line-height:1.45;margin:22px 0 12px;}'
            + 'h3{font-size:20px;line-height:1.5;margin:18px 0 10px;}'
            + 'p{margin:0 0 14px;}ul,ol{padding-left:1.4em;margin:8px 0 16px;}li{margin:5px 0;}'
            + 'blockquote{margin:14px 0;padding:8px 16px;border-left:4px solid #C85C36;background:rgba(200,92,54,.07);'
            + 'border-radius:0 10px 10px 0;color:#5C5349;}'
            + 'img{max-width:100%;height:auto;display:block;border-radius:12px;margin:14px 0;}'
            + 'hr{border:0;border-top:1px dashed rgba(80,60,40,.25);margin:20px 0;}'
            + 'mark{background:#FBE08B;color:#2B2722;padding:0 2px;border-radius:3px;}'
            + '@media (max-width:560px){body{padding:16px 10px;}article{padding:22px 18px;border-radius:16px;}}';
        return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n'
            + '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            + '<title>' + esc(docTitle) + '</title>\n<style>' + css + '</style>\n</head>\n<body>\n<article>\n'
            + content + '\n</article>\n</body>\n</html>\n';
    }

    /**
     * 生成真正复用 App 当前主题与 styles.css 的导出页面，由原生 WebView 加载后
     * 通过系统打印适配器输出 PDF，确保 PDF / 长图与 App 内排版、背景一致。
     */
    function buildShareRenderHtml(note, options) {
        var opts = options || {};
        var selectionMode = !!ui.shareSelection;
        var baseNote = selectionMode ? findNoteById(ui.shareNoteId) : note;
        var baseOption = FONT_SIZE_OPTIONS[1];
        for (var i = 0; i < FONT_SIZE_OPTIONS.length; i++) {
            if (FONT_SIZE_OPTIONS[i].key === state.settings.fontSize) { baseOption = FONT_SIZE_OPTIONS[i]; break; }
        }
        var cssWidth = Math.max(280, Math.round(document.documentElement.clientWidth || window.innerWidth || 412));
        var title = (note.title || '').trim();
        var tags = note.tags || [];
        var header = '';
        if (selectionMode) {
            header = '<div class="editor-meta export-selection-meta">节选 · '
                + (ui.shareSelection ? ui.shareSelection.length : 0) + ' 字</div>'
                + '<div class="editor-divider"></div>';
        } else {
            // 分享内容不携带分组信息，只按选项显示标签
            if (opts.includeTags && tags.length) {
                header += '<div class="editor-meta-row export-tags-row"><div class="editor-tags">'
                    + tags.map(function (tag) {
                        return '<span class="editor-tag">#' + esc(tag) + '</span>';
                    }).join('')
                    + '</div></div>';
            }
            if (opts.includeTitle !== false && title) {
                header += '<div class="editor-title export-title">' + esc(title) + '</div>';
            }
            var updated = baseNote && baseNote.updatedAt ? baseNote.updatedAt : Date.now();
            header += '<div class="editor-meta">' + esc(charCount(note.plain || '') + ' 字 · ' + formatEditorTime(updated)) + '</div>';
            header += '<div class="editor-divider"></div>';
        }

        var bodyHtml = note.html || '';
        var css = '@page{margin:0;}'
            + 'html,body{margin:0;padding:0;width:100%;background:var(--paper-editor);'
            + '-webkit-print-color-adjust:exact;print-color-adjust:exact;}'
            + 'html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}'
            + 'body{font-family:var(--font-sans);color:var(--ink);}'
            + '.editor-view.export-view{position:static;inset:auto;z-index:auto;display:block;width:100%;'
            + 'min-height:0;visibility:visible;opacity:1;transform:none;transition:none;overflow:visible;}'
            + '.export-view .editor-scroll{padding:0;overflow:visible;min-height:0;}'
            + '.export-view .editor-sheet{padding:24px clamp(20px, 6vw, 42px) 48px;}'
            + '.export-view .editor-meta-row{margin-bottom:16px;}'
            + '.export-view .editor-content-wrap,.export-view .editor-content{min-height:0;}'
            + '.export-view .editor-content{padding-bottom:0;}'
            + '.export-view .export-title{white-space:pre-wrap;overflow-wrap:anywhere;}';

        return '<!DOCTYPE html><html lang="zh-CN" data-theme="' + resolvedTheme + '"'
            + ' style="color-scheme:' + resolvedTheme + ';--note-font-size:' + baseOption.px + 'px;"><head>'
            + '<meta charset="utf-8">'
            + '<meta name="viewport" content="width=' + cssWidth + ', initial-scale=1">'
            + '<meta name="shijian-export-width" content="' + cssWidth + '">'
            + '<link rel="stylesheet" href="styles.css">'
            + '<style>' + css + '</style>'
            + '</head><body>'
            + '<div class="editor-view export-view"><div class="editor-scroll"><div class="editor-sheet">'
            + header
            + '<div class="editor-content-wrap has-content"><div id="exportContent" class="editor-content">'
            + bodyHtml
            + '</div></div>'
            + '</div></div></div>'
            + '<script>(function(){function done(){window.__exportReady=true;}'
            + 'window.addEventListener("load",function(){'
            + 'var imgs=Array.prototype.slice.call(document.images);'
            + 'var tasks=imgs.map(function(img){return img.complete?Promise.resolve():new Promise(function(resolve){'
            + 'img.addEventListener("load",resolve,{once:true});img.addEventListener("error",resolve,{once:true});});});'
            + 'Promise.all(tasks).then(function(){'
            + 'if(document.fonts&&document.fonts.ready){document.fonts.ready.then(done,function(){done();});}else{done();}'
            + '},done);});setTimeout(done,4000);})();</script>'
            + '</body></html>';
    }

    function buildShareContent(note, format, options) {
        var opts = options || {};
        var baseName = opts.filenameBase || shareSafeTitle(note);
        var text = buildSharePlainText(note, opts);
        var html = buildShareHtmlContent(note, opts, 'placeholder');
        var htmlDoc = buildShareHtmlDocument(note, opts);
        var renderHtml = buildShareRenderHtml(note, opts);
        var markdown = noteToMarkdown(note, {
            includeTitle: opts.includeTitle !== false,
            includeTags: !!opts.includeTags
        });
        return {
            title: opts.docTitle || (note.title || '').trim() || '拾笺便签',
            text: text,
            html: html,
            htmlDoc: htmlDoc,
            renderHtml: renderHtml,
            pdfHtml: renderHtml,
            imageHtml: renderHtml,
            markdown: markdown,
            filename: 'shijian-' + baseName + '.md',
            htmlFilename: 'shijian-' + baseName + '.html',
            pdfFilename: 'shijian-' + baseName + '.pdf'
        };
    }

    function shareSheetHtml(note) {
        var selectionMode = !!ui.shareSelection;
        var source = getShareSource(note);
        var shareOpts = getShareOptions(note);
        var format = shareState.format || 'plain';
        var content = buildShareContent(source, format, shareOpts);
        var title = selectionMode ? '所选文字' : ((note.title || '').trim() || '无标题便签');
        var charTotal = selectionMode && ui.shareSelection
            ? ui.shareSelection.length : charCount(source.plain || '');
        var imageCount = (String(source.html || '').match(/<img\b/gi) || []).length;
        var previewText = (source.plain || '').trim();
        if (!previewText && imageCount > 0) previewText = '［图片便签，暂无文字内容］';
        if (!previewText) previewText = '（还没有正文内容）';
        var preview = previewText.length > 260 ? previewText.slice(0, 260) + '…' : previewText;
        var tags = source.tags || [];

        var formats = [
            { key: 'plain', name: '纯文本', desc: '兼容所有应用',
              icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 7h14M5 11h14M5 15h10M5 19h7"/></svg>' },
            { key: 'rich', name: '富文本', desc: '保留格式与样式',
              icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5.5h6.2a3.2 3.2 0 0 1 0 6.4H6ZM6 11.9h7a3.3 3.3 0 0 1 0 6.6H6ZM6 5.5v13"/></svg>' },
            { key: 'markdown', name: 'Markdown', desc: '生成 .md 文件',
              icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2.4"/><path d="M6.5 15V9l2.4 3L11.3 9v6M15.2 9v6M13.2 13l2 2 2-2"/></svg>' },
            { key: 'html', name: 'HTML 文件', desc: '内嵌图片的网页',
              icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 7 4 12l4.5 5M15.5 7 20 12l-4.5 5M13.5 5.5l-3 13"/></svg>' },
            { key: 'pdf', name: 'PDF 文件', desc: 'A4 分页文档',
              icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3.8h7l4 4V20a1.2 1.2 0 0 1-1.2 1.2H7A1.2 1.2 0 0 1 5.8 20V5A1.2 1.2 0 0 1 7 3.8Z"/><path d="M14 3.8V8h4M8.5 16.5h7M8.5 13h7M8.5 9.7h2.5"/></svg>' },
            { key: 'image', name: '长图', desc: '适合聊天转发',
              icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.8"/><circle cx="8.4" cy="9.4" r="1.5"/><path d="m5 17 4.7-4.6 3.2 3.1 2.6-2.5 3.8 3.7"/></svg>' }
        ];

        var formatButtons = formats.map(function (item) {
            var active = item.key === format;
            return '<button type="button" class="share-format-btn' + (active ? ' is-current' : '') + '" data-share-format="' + item.key + '"'
                + ' role="radio" aria-checked="' + (active ? 'true' : 'false') + '">'
                + '<span class="share-format-ico">' + item.icon + '</span>'
                + '<span class="share-format-info"><span class="share-format-name">' + item.name + '</span>'
                + '<span class="share-format-desc">' + item.desc + '</span></span>'
                + '<span class="list-option-check' + (active ? '' : ' is-empty') + '" aria-hidden="true">' + (active ? ICON.checkSmall : '') + '</span>'
                + '</button>';
        }).join('');

        var hints = [];
        var warn = false;
        if (format === 'markdown') {
            hints.push('将生成 ' + content.filename + ' 文件，通过系统分享面板发送；接收方需要支持 .md 文件。');
        } else if (format === 'html') {
            hints.push('将生成 ' + content.htmlFilename + ' 独立网页文件，样式与图片都会内嵌，可用浏览器直接打开。');
        } else if (format === 'pdf') {
            hints.push('将生成 ' + content.pdfFilename + ' A4 分页 PDF，包含文字、待办勾选与图片，生成可能需要一点时间。');
        } else if (format === 'image') {
            hints.push('将生成一张长图；内容特别长时会自动拆分为多张图片一起分享，适合聊天或朋友圈。');
        } else if (imageCount > 0) {
            hints.push('图片不会随' + (format === 'rich' ? '富文本' : '纯文本') + '一起发送，会以「［图片］」占位，共 ' + imageCount + ' 张；如需带图可改用 PDF、长图或 HTML 文件。');
        }
        if ((format === 'plain' || format === 'rich') && (source.plain || '').length > 6000) {
            warn = true;
            hints.push('正文较长（' + charCount(source.plain || '') + ' 字），部分聊天应用可能截断内容，推荐改用 Markdown / PDF / 长图分享。');
        }
        if (format === 'rich') {
            hints.push('接收方是否显示格式取决于其应用是否支持富文本，纯文本内容仍会保留。');
        }
        if (!selectionMode && !content.text && (format === 'plain' || format === 'rich')) {
            warn = true;
            hints.push('当前选项下没有可分享的文字内容，请勾选「包含标题」或补充正文。');
        }

        var copyLabel = format === 'rich' ? '复制富文本'
            : (format === 'markdown' ? '复制 Markdown'
                : (format === 'plain' ? '复制纯文本' : null));

        var optionsHtml = selectionMode ? '' : (
            '<div class="setting-card share-options">'
            + '<div class="setting-row">'
            + '<span class="setting-info"><span class="setting-name">包含标题</span><span class="setting-desc">把便签标题放在分享内容开头</span></span>'
            + '<button type="button" class="switch' + (shareState.includeTitle !== false ? ' is-on' : '') + '" data-share-toggle="title" role="switch" aria-checked="' + (shareState.includeTitle !== false ? 'true' : 'false') + '" aria-label="包含标题"></button>'
            + '</div>'
            + '<div class="setting-row">'
            + '<span class="setting-info"><span class="setting-name">包含标签</span><span class="setting-desc">在正文后附上 # 标签</span></span>'
            + '<button type="button" class="switch' + (shareState.includeTags ? ' is-on' : '') + '" data-share-toggle="tags" role="switch" aria-checked="' + (shareState.includeTags ? 'true' : 'false') + '" aria-label="包含标签"></button>'
            + '</div>'
            + '</div>'
        );

        var actionsHtml = copyLabel
            ? '<div class="share-actions">'
                + '<button type="button" class="btn btn-ghost share-action-copy" data-action="share-copy">' + copyLabel + '</button>'
                + '<button type="button" class="btn btn-primary share-action-send" data-action="share-system">' + ICON.share + ' 系统分享</button>'
                + '</div>'
            : '<div class="share-actions">'
                + '<button type="button" class="btn btn-primary share-action-send share-action-single" data-action="share-system">' + ICON.share + ' 生成并分享</button>'
                + '</div>';

        return '<div class="share-wrap">'
            + '<div class="share-preview">'
            + '<div class="share-preview-head"><span class="share-preview-label">内容预览</span>'
            + '<span class="share-preview-meta">' + charTotal + ' 字' + (imageCount > 0 ? ' · ' + imageCount + ' 张图片' : '') + (selectionMode ? ' · 节选' : '') + '</span></div>'
            + '<div class="share-preview-title' + (!selectionMode && shareState.includeTitle === false ? ' is-muted' : '') + '">' + esc(title) + '</div>'
            + (!selectionMode && tags.length && shareState.includeTags ? '<div class="share-preview-tags">' + tags.slice(0, 4).map(function (tag) { return '<span class="note-tag">#' + esc(tag) + '</span>'; }).join('') + '</div>' : '')
            + '<div class="share-preview-body-wrap"><div class="share-preview-body">' + esc(preview) + '</div></div>'
            + '</div>'
            + '<section class="share-section">'
            + '<h3 class="share-section-title">分享格式</h3>'
            + '<div class="share-format-list" role="radiogroup" aria-label="分享格式">' + formatButtons + '</div>'
            + '</section>'
            + optionsHtml
            + hints.map(function (hint) { return '<p class="share-hint' + (warn ? ' is-warn' : '') + '">' + esc(hint) + '</p>'; }).join('')
            + actionsHtml
            + '</div>';
    }

    function refreshShareSheet() {
        if (!ui.sheet || ui.sheet.kind !== 'share') return;
        var note = findNoteById(ui.shareNoteId);
        if (!note) {
            closeSheet();
            return;
        }
        var top = el.sheetBody.scrollTop;
        openSheet('share', ui.shareSelection ? '分享所选文字' : '分享便签', shareSheetHtml(note));
        el.sheetBody.scrollTop = top;
    }

    function openShareSheet(noteId, options) {
        var note = noteId ? findNoteById(noteId) : currentNote();
        if (!note) return;
        var opts = options || {};
        if (opts.selection) {
            var snapshot = opts.selection;
            if (!snapshot || (!snapshot.plain && !snapshot.html)) {
                showToast('没有选中的文字');
                return;
            }
            ui.shareNoteId = note.id;
            ui.shareSelection = snapshot;
            openSheet('share', '分享所选文字', shareSheetHtml(note));
            return;
        }
        if (isNoteBlank(note)) {
            showToast('便签还是空的，先写点内容吧');
            return;
        }
        ui.shareNoteId = note.id;
        ui.shareSelection = null;
        openSheet('share', '分享便签', shareSheetHtml(note));
    }

    function triggerTextDownload(text, filename, mime) {
        var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }

    function copyRichToClipboard(plainText, htmlText) {
        if (navigator.clipboard && window.ClipboardItem) {
            try {
                var item = new ClipboardItem({
                    'text/html': new Blob([htmlText], { type: 'text/html' }),
                    'text/plain': new Blob([plainText], { type: 'text/plain' })
                });
                navigator.clipboard.write([item]).then(function () {
                    showToast('已复制富文本');
                }, function () {
                    if (fallbackCopy(plainText)) showToast('已复制纯文本');
                    else showToast('复制失败');
                });
                return;
            } catch (e) {
                // 继续使用纯文本兜底
            }
        }
        if (fallbackCopy(plainText)) showToast('已复制纯文本');
        else showToast('复制失败');
    }

    function performShareNote(sourceNote, format, opts) {
        var content = buildShareContent(sourceNote, format, opts);
        var title = content.title;

        if (format === 'plain') {
            if (!content.text) {
                showToast('当前选择下没有可分享的内容');
                return false;
            }
            if (nativeBridge && typeof nativeBridge.shareText === 'function') {
                try {
                    nativeBridge.shareText(title, content.text);
                    return true;
                } catch (e) { /* fall through */ }
            }
            if (navigator.share) {
                navigator.share({ title: title, text: content.text }).catch(function () {});
                return true;
            }
            if (fallbackCopy(content.text)) {
                showToast('已复制便签内容');
                return true;
            }
            showToast('当前环境不支持分享');
            return false;
        }

        if (format === 'rich') {
            if (!content.text) {
                showToast('当前选择下没有可分享的内容');
                return false;
            }
            if (nativeBridge && typeof nativeBridge.shareRichText === 'function') {
                try {
                    nativeBridge.shareRichText(title, content.text, content.html);
                    return true;
                } catch (e2) { /* fall through */ }
            }
            if (navigator.share) {
                navigator.share({ title: title, text: content.text }).catch(function () {});
                return true;
            }
            copyRichToClipboard(content.text, content.html);
            return true;
        }

        if (format === 'markdown') {
            if (nativeBridge && typeof nativeBridge.shareTextFile === 'function') {
                try {
                    nativeBridge.shareTextFile(content.markdown, content.filename, 'text/plain', title);
                    return true;
                } catch (e3) { /* fall through */ }
            }
            if (navigator.canShare && typeof File !== 'undefined') {
                try {
                    var file = new File([content.markdown], content.filename, { type: 'text/markdown' });
                    if (navigator.canShare({ files: [file] })) {
                        navigator.share({ files: [file], title: title }).catch(function () {});
                        return true;
                    }
                } catch (e4) { /* fall through */ }
            }
            triggerTextDownload(content.markdown, content.filename, 'text/markdown');
            showToast('Markdown 文件已开始下载');
            return true;
        }

        if (format === 'html') {
            if (nativeBridge && typeof nativeBridge.shareHtmlFile === 'function') {
                try {
                    nativeBridge.shareHtmlFile(content.htmlDoc, content.htmlFilename, title);
                    return true;
                } catch (e5) { /* fall through */ }
            }
            triggerTextDownload(content.htmlDoc, content.htmlFilename, 'text/html');
            showToast('HTML 文件已开始下载');
            return true;
        }

        if (format === 'pdf') {
            if (nativeBridge && typeof nativeBridge.shareNotePdf === 'function') {
                try {
                    nativeBridge.shareNotePdf(content.pdfHtml, title, content.pdfFilename);
                    showToast('正在生成 PDF…');
                    return true;
                } catch (e6) { /* fall through */ }
            }
            showToast('当前环境不支持生成 PDF，请在 Android 应用中使用');
            return false;
        }

        if (format === 'image') {
            if (nativeBridge && typeof nativeBridge.shareNoteImage === 'function') {
                try {
                    nativeBridge.shareNoteImage(content.imageHtml, title);
                    showToast('正在生成长图…');
                    return true;
                } catch (e7) { /* fall through */ }
            }
            showToast('当前环境不支持生成长图，请在 Android 应用中使用');
            return false;
        }
        return false;
    }

    function copyShareContent(sourceNote, format, opts) {
        var content = buildShareContent(sourceNote, format, opts);
        if (format === 'plain') {
            if (!content.text) {
                showToast('当前选择下没有可复制的内容');
                return;
            }
            if (nativeBridge && typeof nativeBridge.copyText === 'function') {
                try { nativeBridge.copyText(content.text); } catch (e) { /* ignore */ }
            } else if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(content.text).catch(function () {});
            } else {
                fallbackCopy(content.text);
            }
            showToast('已复制纯文本');
            return;
        }
        if (format === 'rich') {
            if (!content.text) {
                showToast('当前选择下没有可复制的内容');
                return;
            }
            if (nativeBridge && typeof nativeBridge.copyRichText === 'function') {
                try {
                    nativeBridge.copyRichText(content.text, content.html);
                    showToast('已复制富文本');
                    return;
                } catch (e2) { /* fall through */ }
            }
            copyRichToClipboard(content.text, content.html);
            return;
        }
        if (format === 'markdown') {
            if (nativeBridge && typeof nativeBridge.copyText === 'function') {
                try { nativeBridge.copyText(content.markdown); } catch (e3) { /* ignore */ }
            } else if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(content.markdown).catch(function () {});
            } else {
                fallbackCopy(content.markdown);
            }
            showToast('已复制 Markdown');
        }
    }

    function openSharedImagesNote(urls) {
        var valid = [];
        if (Array.isArray(urls)) {
            for (var i = 0; i < urls.length && valid.length < 10; i++) {
                if (isValidImageSource(urls[i]) && urls[i].indexOf('https://shijian.local/images/') === 0) {
                    valid.push(urls[i]);
                }
            }
        }
        if (!valid.length) {
            showToast('无法读取分享的图片');
            return;
        }
        if (ui.view === 'editor') closeEditor();
        closeSheet();
        closeConfirm(false);
        var html = valid.map(function (src) {
            return '<p><img src="' + src + '" alt="图片"></p>';
        }).join('');
        var now = Date.now();
        var note = {
            id: uid('n'),
            title: '',
            html: html,
            plain: derivePlain(html),
            folderId: DEFAULT_FOLDER_ID,
            pinned: false,
            tags: [],
            createdAt: now,
            updatedAt: now
        };
        state.notes.push(note);
        ui.activeFolder = 'all';
        ui.query = '';
        el.searchInput.value = '';
        updateSearchClear();
        openEditor(note.id);
        commitNow();
        showToast(valid.length > 1 ? ('已导入 ' + valid.length + ' 张分享图片') : '已导入分享图片');
    }

    window.__receiveSharedImages = function (urls) {
        if (!Array.isArray(urls) || !urls.length) return false;
        if (ui.locked) {
            pendingActions.push({ type: 'share-images', urls: urls });
            return true;
        }
        openSharedImagesNote(urls);
        return true;
    };

    function paragraphsFromPlain(text) {
        var normalized = String(text || '').replace(/\r\n?/g, '\n').trim();
        if (!normalized) return '';
        return normalized.split(/\n{2,}/).map(function (paragraph) {
            return '<p>' + paragraph.split('\n').map(esc).join('<br>') + '</p>';
        }).join('');
    }

    function openSharedTextNote(text) {
        if (ui.view === 'editor') closeEditor();
        closeSheet();
        closeConfirm(false);
        var normalized = String(text || '').replace(/\r\n?/g, '\n').trim();
        if (!normalized) return;

        var lines = normalized.split('\n');
        var title = '';
        var bodyText = normalized;
        if (lines.length > 1) {
            var firstLine = lines[0].trim();
            var firstLen = Array.from(firstLine).length;
            if (firstLen > 0 && firstLen <= 40) {
                title = firstLine.slice(0, 80);
                bodyText = lines.slice(1).join('\n').trim();
            }
        }
        var html = paragraphsFromPlain(bodyText);
        if (!html) html = paragraphsFromPlain(normalized);

        var now = Date.now();
        var note = {
            id: uid('n'),
            title: title,
            html: html,
            plain: derivePlain(html),
            folderId: DEFAULT_FOLDER_ID,
            pinned: false,
            tags: [],
            createdAt: now,
            updatedAt: now
        };
        state.notes.push(note);
        ui.activeFolder = 'all';
        ui.query = '';
        el.searchInput.value = '';
        updateSearchClear();
        openEditor(note.id);
        commitNow();
        showToast('已从分享内容创建便签');
    }

    function requestDeleteEditingNote() {
        var note = currentNote();
        if (!note) return;
        var id = ui.editingId;
        var target = null;
        for (var i = 0; i < state.notes.length; i++) {
            if (state.notes[i].id === id) { target = state.notes[i]; break; }
        }
        cancelScheduledSave();
        state.notes = state.notes.filter(function (n) { return n.id !== id; });
        if (target) {
            target.deletedAt = Date.now();
            state.trash.unshift(target);
        }
        var ok = persistNow();
        exitEditorView();
        if (!ok) {
            showToast('已移到回收站，但保存失败');
            return;
        }
        showToast('已移到回收站', '撤销', function () {
            var restored = restoreTrashNote(id);
            if (restored) showToast('便签已恢复');
            else showToast('无法恢复这条便签');
        });
    }

    // ---------------------------------------------------------
    // 回收站
    // ---------------------------------------------------------

    function trashPreviewText(note) {
        var preview = compactPreview(note.plain || '');
        if (!preview && /<img\b/i.test(note.html || '')) preview = '［图片］';
        return preview || '还没有正文…';
    }

    function openTrashSheet() {
        var items = Array.isArray(state.trash) ? state.trash : [];
        var html = '';

        if (!items.length) {
            html = '<div class="trash-empty">'
                + '<div class="trash-empty-art" aria-hidden="true">' + ICON.trash + '</div>'
                + '<h3 class="empty-title">回收站是空的</h3>'
                + '<p class="empty-text">删除的便签会先放在这里，你可以随时恢复。</p>'
                + '</div>';
        } else {
            html = '<div class="trash-list">' + items.map(function (note) {
                var folder = folderOf(note);
                var visual = visualOf(folder);
                var title = note.title.trim() || '无标题便签';
                var deletedAt = note.deletedAt || note.updatedAt || Date.now();
                return '<article class="trash-item" data-trash-id="' + esc(note.id) + '">'
                    + '<div class="trash-item-top">'
                    + '<span class="folder-badge" style="--folder-color:' + visual.value + ';--folder-soft:' + visual.soft + '"><i aria-hidden="true"></i>' + esc(folder.name) + '</span>'
                    + '<span class="trash-date">' + esc(formatDateTime(deletedAt)) + ' 删除</span>'
                    + '</div>'
                    + '<h3 class="trash-title">' + esc(shorten(title, 42)) + '</h3>'
                    + '<p class="trash-preview">' + esc(trashPreviewText(note)) + '</p>'
                    + '<div class="trash-actions">'
                    + '<button type="button" class="btn btn-ghost btn-small" data-action="trash-restore" data-id="' + esc(note.id) + '">' + ICON.restore + '恢复</button>'
                    + '<button type="button" class="btn btn-danger-soft btn-small" data-action="trash-delete" data-id="' + esc(note.id) + '">' + ICON.trash + '彻底删除</button>'
                    + '</div>'
                    + '</article>';
            }).join('')
                + '</div>'
                + '<button type="button" class="btn btn-outline-danger btn-block trash-empty-btn" data-action="trash-empty">清空回收站</button>'
                + '<p class="sheet-hint">' + esc(trashRetentionLabel()) + '。回收站里的便签不会出现在搜索和首页中，只有恢复后才会重新出现。</p>';
        }

        openSheet('trash', '回收站', html);
    }

    function restoreTrashNote(id) {
        var index = -1;
        for (var i = 0; i < state.trash.length; i++) {
            if (state.trash[i].id === id) { index = i; break; }
        }
        if (index < 0) return null;

        var note = state.trash.splice(index, 1)[0];
        if (!findFolder(note.folderId)) note.folderId = DEFAULT_FOLDER_ID;
        var collision = state.notes.some(function (n) { return n.id === note.id; });
        if (collision) note.id = uid('n');
        delete note.deletedAt;
        note.updatedAt = Date.now();
        state.notes.push(note);
        persistNow();
        renderHome();
        return note;
    }

    function permanentlyDeleteTrashNote(id) {
        state.trash = state.trash.filter(function (note) { return note.id !== id; });
        persistNow();
    }

    function emptyTrash() {
        state.trash = [];
        persistNow();
    }

    // ---------------------------------------------------------
    // 备份导出 / 导入
    // ---------------------------------------------------------

    function buildBackupJson() {
        var payload = {
            app: 'shijian-notes',
            backupVersion: 1,
            exportedAt: Date.now(),
            data: {
                folders: state.folders,
                notes: state.notes,
                trash: state.trash || [],
                settings: {
                    theme: state.settings.theme,
                    fontSize: state.settings.fontSize
                }
            }
        };
        return JSON.stringify(payload);
    }

    function backupFileName(ext) {
        var d = new Date();
        return 'shijian-backup-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate())
            + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + '.' + (ext || 'json');
    }

    function collectReferencedImages() {
        var found = {};
        var out = [];
        var re = /https:\/\/shijian\.local\/images\/([A-Za-z0-9._-]+)/g;
        var sources = [];
        state.notes.forEach(function (note) { sources.push(note.html || ''); });
        (state.trash || []).forEach(function (note) { sources.push(note.html || ''); });
        sources.forEach(function (html) {
            var match;
            re.lastIndex = 0;
            while ((match = re.exec(html))) {
                if (!found[match[1]]) {
                    found[match[1]] = true;
                    out.push(match[1]);
                }
            }
        });
        return out;
    }

    function exportBackupFile() {
        var json = buildBackupJson();

        if (nativeBridge && typeof nativeBridge.exportBackup === 'function') {
            var started = false;
            var imageNames = collectReferencedImages();
            var filename = backupFileName('zip');
            try {
                started = !!nativeBridge.exportBackup(json, filename, JSON.stringify(imageNames));
            } catch (e) {
                started = false;
            }
            showToast(started ? '正在打包备份，请选择保存位置' : '无法打开文件选择器');
            return;
        }

        var browserFilename = backupFileName('json');
        try {
            var blob = new Blob([json], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var link = document.createElement('a');
            link.href = url;
            link.download = browserFilename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
            showToast('备份文件已开始下载');
        } catch (e2) {
            showToast('导出备份失败');
        }
    }

    function importBackupFile() {
        ui.importReturnScroll = el.sheetBody.scrollTop;
        if (nativeBridge && typeof nativeBridge.importBackup === 'function') {
            var started = false;
            try {
                started = !!nativeBridge.importBackup();
            } catch (e) {
                started = false;
            }
            showToast(started ? '请选择备份文件' : '无法打开备份文件');
            return;
        }
        try {
            el.importFileInput.value = '';
            el.importFileInput.click();
        } catch (e2) {
            showToast('无法选择备份文件');
        }
    }

    // 供 Android 原生文件选择完成后回调
    window.__onImportReady = function (success, message) {
        if (!success) {
            pendingImportText = null;
            if (message) showToast(message);
            return;
        }
        var raw = '';
        if (nativeBridge && typeof nativeBridge.consumeImport === 'function') {
            try {
                raw = nativeBridge.consumeImport() || '';
            } catch (e) {
                raw = '';
            }
        }
        pendingImportText = null;
        handleImportRaw(raw);
    };

    function parseImportedBackup(raw) {
        if (!raw || typeof raw !== 'string') return null;
        var parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (e) {
            return null;
        }

        var data = null;
        if (parsed && parsed.app === 'shijian-notes' && parsed.data && typeof parsed.data === 'object') {
            data = parsed.data;
        } else if (parsed && Array.isArray(parsed.notes) && Array.isArray(parsed.folders)) {
            // 也允许直接导入应用数据文件
            data = parsed;
        }
        if (!data) return null;

        return normalizeState({
            folders: data.folders,
            notes: data.notes,
            trash: data.trash,
            settings: {
                theme: data.settings ? data.settings.theme : 'system',
                fontSize: data.settings ? data.settings.fontSize : 'medium',
                lockEnabled: false
            }
        });
    }

    function importModeSheetHtml(imported) {
        return '<div class="import-summary">'
            + '<div class="import-summary-title">备份内容</div>'
            + '<div class="import-summary-grid">'
            + '<span><b>' + imported.folders.length + '</b> 个分组</span>'
            + '<span><b>' + imported.notes.length + '</b> 条便签</span>'
            + '<span><b>' + imported.trash.length + '</b> 条回收站</span>'
            + '</div>'
            + '</div>'
            + '<div class="import-mode-list">'
            + '<button type="button" class="import-mode-btn" data-action="import-merge">'
            + '<span class="import-mode-ico">' + ICON.plusSmall + '</span>'
            + '<span class="import-mode-info"><span class="import-mode-name">合并导入 <span class="tag-recommended">推荐</span></span>'
            + '<span class="import-mode-desc">保留当前所有便签，只新增备份里没有的便签与分组；重复便签会跳过。</span></span>'
            + '</button>'
            + '<button type="button" class="import-mode-btn" data-action="import-overwrite">'
            + '<span class="import-mode-ico">' + ICON.restore + '</span>'
            + '<span class="import-mode-info"><span class="import-mode-name">覆盖导入</span>'
            + '<span class="import-mode-desc">用备份完全替换当前的便签、分组和回收站。</span></span>'
            + '</button>'
            + '</div>'
            + '<p class="sheet-hint">两种方式都会在导入前自动保存一份“导入前快照”，可在「设置 → 恢复快照」中找回。应用锁设置不会被修改。</p>'
            + '<button type="button" class="btn btn-ghost btn-block import-cancel-btn" data-action="import-cancel">取消</button>';
    }

    function openImportModeSheet(imported) {
        pendingImportParsed = imported;
        openSheet('import-mode', '导入备份', importModeSheetHtml(imported));
    }

    function handleImportRaw(raw) {
        pendingImportText = null;
        var imported = parseImportedBackup(raw);
        if (!imported) {
            showToast('备份文件格式不正确或已损坏');
            return;
        }
        openImportModeSheet(imported);
    }

    function mergeImportedState(imported) {
        snapshotCreate('preimport');

        var folderMap = {};
        var existingByName = {};
        state.folders.forEach(function (folder) {
            folderMap[folder.id] = folder.id;
            existingByName[folder.name.toLowerCase()] = folder.id;
        });

        var addedFolders = 0;
        imported.folders.forEach(function (folder) {
            if (folderMap[folder.id]) return;
            var sameName = existingByName[folder.name.toLowerCase()];
            if (sameName) {
                folderMap[folder.id] = sameName;
                return;
            }
            var newId = folder.id;
            if (findFolder(newId)) newId = uid('f');
            var copy = Object.assign({}, folder, { id: newId });
            state.folders.push(copy);
            folderMap[folder.id] = newId;
            existingByName[folder.name.toLowerCase()] = newId;
            addedFolders++;
        });

        var usedIds = {};
        state.notes.forEach(function (note) { usedIds[note.id] = true; });
        state.trash.forEach(function (note) { usedIds[note.id] = true; });

        var addedNotes = 0;
        var skipped = 0;
        var addedTrash = 0;

        imported.notes.forEach(function (note) {
            if (usedIds[note.id]) {
                skipped++;
                return;
            }
            var copy = Object.assign({}, note, {
                folderId: folderMap[note.folderId] || DEFAULT_FOLDER_ID,
                tags: normalizeTags(note.tags),
                pinned: !!note.pinned
            });
            usedIds[note.id] = true;
            state.notes.push(copy);
            addedNotes++;
        });

        (imported.trash || []).forEach(function (note) {
            if (usedIds[note.id]) {
                skipped++;
                return;
            }
            var copy = Object.assign({}, note, {
                folderId: folderMap[note.folderId] || DEFAULT_FOLDER_ID,
                tags: normalizeTags(note.tags),
                deletedAt: note.deletedAt || Date.now()
            });
            usedIds[note.id] = true;
            state.trash.push(copy);
            addedTrash++;
        });

        pendingImportParsed = null;
        renderHome();
        var ok = persistNow();
        closeSheet();
        if (!ok) {
            showToast('已合并，但保存失败');
            return;
        }
        var summary = '已合并：新增 ' + addedNotes + ' 条便签';
        if (addedFolders > 0) summary += '、' + addedFolders + ' 个分组';
        if (addedTrash > 0) summary += '、' + addedTrash + ' 条回收站';
        if (skipped > 0) summary += '，跳过 ' + skipped + ' 条重复';
        showToast(summary);
    }

    function applyImportedState(imported, options) {
        var opts = options || {};
        var old = state.settings;
        var preserved = {
            lockEnabled: old.lockEnabled,
            lockType: old.lockType,
            pinHash: old.pinHash,
            pinSalt: old.pinSalt,
            biometricEnabled: old.biometricEnabled,
            screenSecurity: old.screenSecurity,
            trashRetentionDays: old.trashRetentionDays,
            sortBy: old.sortBy,
            filterMode: old.filterMode
        };

        state = {
            version: DATA_VERSION,
            folders: imported.folders,
            notes: imported.notes,
            trash: imported.trash || [],
            settings: Object.assign({}, defaultSettings(), {
                theme: imported.settings.theme,
                fontSize: imported.settings.fontSize
            }, preserved)
        };

        ui.activeFolder = 'all';
        ui.query = '';
        ui.editingId = null;
        ui.newNoteId = null;
        el.searchInput.value = '';
        updateSearchClear();

        applyTheme();
        applyFontSize();
        renderHome();
        var ok = persistNow();
        closeSheet();
        var message = opts.toast || '备份已导入';
        showToast(ok ? message : '操作完成，但保存失败');
    }

    function snapshotKindLabel(kind) {
        if (kind === 'preimport') return '导入前自动';
        if (kind === 'manual') return '手动';
        return '每日自动';
    }

    function openSnapshotsSheet() {
        var list = snapshotList();
        var html = '<p class="sheet-hint snapshot-hint">每天首次打开时会自动保留一份快照（最近 7 份），导入或恢复前也会自动保存。恢复快照前会先为当前数据再留一份“导入前”快照。</p>';
        if (!list.length) {
            html += '<div class="trash-empty">'
                + '<div class="trash-empty-art" aria-hidden="true">' + ICON.restore + '</div>'
                + '<h3 class="empty-title">还没有快照</h3>'
                + '<p class="empty-text">继续使用拾笺，下一次打开时会自动生成每日快照。</p>'
                + '</div>';
        } else {
            html += '<div class="snapshot-list">' + list.map(function (item) {
                var created = item.createdAt || 0;
                var sizeKb = Math.max(1, Math.round((item.size || 0) / 1024));
                return '<article class="snapshot-item">'
                    + '<div class="snapshot-info">'
                    + '<div class="snapshot-top"><span class="snapshot-kind">' + esc(snapshotKindLabel(item.kind)) + '</span>'
                    + '<span class="snapshot-date">' + esc(formatDateTime(created)) + '</span></div>'
                    + '<div class="snapshot-meta">' + sizeKb + ' KB</div>'
                    + '</div>'
                    + '<button type="button" class="btn btn-ghost btn-small snapshot-restore-btn" data-action="snapshot-restore" data-name="' + esc(item.name) + '">' + ICON.restore + '恢复</button>'
                    + '</article>';
            }).join('') + '</div>';
        }
        openSheet('snapshots', '恢复快照', html);
    }

    function restoreSnapshotByName(name) {
        var list = snapshotList();
        var meta = null;
        for (var i = 0; i < list.length; i++) {
            if (list[i].name === name) { meta = list[i]; break; }
        }
        var raw = snapshotRead(name);
        if (!raw) {
            showToast('快照读取失败');
            return;
        }
        var parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (e) {
            showToast('快照内容已损坏');
            return;
        }
        var normalized = normalizeState(parsed);
        if (!normalized) {
            showToast('快照内容无法恢复');
            return;
        }

        snapshotCreate('preimport');
        var imported = normalizeState({
            folders: normalized.folders,
            notes: normalized.notes,
            trash: normalized.trash,
            settings: {
                theme: normalized.settings.theme,
                fontSize: normalized.settings.fontSize,
                lockEnabled: false
            }
        });
        if (!imported) {
            showToast('快照内容无法恢复');
            return;
        }
        applyImportedState(imported, {
            toast: '已恢复到 ' + (meta ? formatDateTime(meta.createdAt || 0) : '所选快照')
        });
    }

    // ---------------------------------------------------------
    // 插入图片
    // ---------------------------------------------------------

    function insertImageFromPicker() {
        if (!currentNote()) return;
        saveSelectionRange();

        if (nativeBridge && typeof nativeBridge.pickImage === 'function') {
            var started = false;
            try {
                started = !!nativeBridge.pickImage();
            } catch (e) {
                started = false;
            }
            showToast(started ? '请选择一张图片' : '无法打开图片选择器');
            return;
        }

        try {
            el.imageFileInput.value = '';
            el.imageFileInput.click();
        } catch (e2) {
            showToast('无法打开图片选择器');
        }
    }

    // 供 Android 原生图片选择 / 压缩完成后回调
    window.__onImagePicked = function (success, message) {
        if (!success) {
            if (message) showToast(message);
            return;
        }
        var dataUrl = '';
        if (nativeBridge && typeof nativeBridge.consumePickedImage === 'function') {
            try {
                dataUrl = nativeBridge.consumePickedImage() || '';
            } catch (e) {
                dataUrl = '';
            }
        }
        if (!isValidImageSource(dataUrl)) {
            showToast('读取图片失败');
            return;
        }
        insertImageDataUrl(dataUrl);
    };

    function isValidImageSource(src) {
        if (!src || typeof src !== 'string') return false;
        if (src.indexOf('data:image/') === 0) return src.length <= 2000000;
        return /^https:\/\/shijian\.local\/images\/[A-Za-z0-9._-]+$/.test(src);
    }

    function insertImageDataUrl(dataUrl) {
        var note = currentNote();
        if (!note) {
            showToast('请先打开一条便签');
            return;
        }
        if (!isValidImageSource(dataUrl)) {
            showToast('图片太大或格式不受支持');
            return;
        }

        restoreSelection();
        var token = 'shijian-img-' + Date.now().toString(36);
        var html = '<img class="' + token + '" src="' + dataUrl + '" alt="图片">';
        var inserted = false;
        try {
            inserted = document.execCommand('insertHTML', false, html);
        } catch (e) {
            inserted = false;
        }

        var img = el.editorContent.querySelector('img.' + token);
        if (!img) {
            // 兜底：直接追加到正文末尾
            img = document.createElement('img');
            img.src = dataUrl;
            img.alt = '图片';
            el.editorContent.appendChild(img);
        }
        if (img.classList) {
            img.classList.remove(token);
            if (!img.className) img.removeAttribute('class');
        }

        var range = document.createRange();
        range.setStartAfter(img);
        range.collapse(true);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        savedRange = range.cloneRange();

        maybeNormalizeEditorDom();
        syncFromEditor();
        saveSelectionRange();
        updateToolbarState();
        showToast('图片已插入');
    }

    function compressImageFile(file, callback) {
        if (!file) {
            callback(null, '没有选择图片');
            return;
        }
        var reader = new FileReader();
        reader.onerror = function () { callback(null, '读取图片失败'); };
        reader.onload = function () {
            var image = new Image();
            image.onerror = function () { callback(null, '无法解析这张图片'); };
            image.onload = function () {
                var origW = image.naturalWidth || image.width;
                var origH = image.naturalHeight || image.height;
                if (!origW || !origH) {
                    callback(null, '无法解析这张图片');
                    return;
                }

                var steps = [
                    { side: PHOTO_MAX_SIDE, quality: 0.82 },
                    { side: 1080, quality: 0.74 },
                    { side: 900, quality: 0.66 },
                    { side: 720, quality: 0.58 }
                ];
                var canvas = document.createElement('canvas');
                var ctx = canvas.getContext('2d');
                var fallbackUrl = '';

                for (var i = 0; i < steps.length; i++) {
                    var scale = Math.min(1, steps[i].side / Math.max(origW, origH));
                    var w = Math.max(1, Math.round(origW * scale));
                    var h = Math.max(1, Math.round(origH * scale));
                    canvas.width = w;
                    canvas.height = h;
                    ctx.clearRect(0, 0, w, h);
                    ctx.drawImage(image, 0, 0, w, h);

                    var url = '';
                    try {
                        url = canvas.toDataURL('image/webp', steps[i].quality);
                    } catch (e) {
                        url = '';
                    }
                    if (url.indexOf('data:image/webp') !== 0) {
                        try {
                            url = canvas.toDataURL('image/jpeg', steps[i].quality);
                        } catch (e2) {
                            url = '';
                        }
                    }
                    if (!url || url.indexOf('data:image/') !== 0) continue;
                    fallbackUrl = url;
                    if (url.length <= MAX_IMAGE_DATA_URL) {
                        callback(url, '');
                        return;
                    }
                }

                if (fallbackUrl) callback(fallbackUrl, '');
                else callback(null, '无法处理这张图片');
            };
            image.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    }

    function onImageFileSelected(event) {
        var file = event.target && event.target.files && event.target.files[0];
        if (!file) return;
        showToast('正在处理图片…');
        compressImageFile(file, function (dataUrl, error) {
            el.imageFileInput.value = '';
            if (!dataUrl || error) {
                showToast(error || '无法处理这张图片');
                return;
            }
            insertImageDataUrl(dataUrl);
        });
    }

    // ---------------------------------------------------------
    // 底部面板
    // ---------------------------------------------------------

    function openSheet(kind, title, bodyHtml) {
        ui.sheet = { kind: kind };
        el.sheetTitle.textContent = title;
        el.sheetBody.innerHTML = bodyHtml;
        el.sheetBody.scrollTop = 0;
        showOverlay(el.sheetOverlay);
        syncInert();
    }

    function closeSheet() {
        if (!ui.sheet && el.sheetOverlay.hidden) return;
        ui.sheet = null;
        ui.form = null;
        hideOverlay(el.sheetOverlay);
        syncInert();
    }

    function openFolderManager() {
        var rows = state.folders.map(function (folder) {
            var visual = visualOf(folder);
            var count = countNotesInFolder(folder.id);
            var isDefault = folder.id === DEFAULT_FOLDER_ID;
            return '<div class="manage-row">'
                + '<span class="folder-dot" aria-hidden="true" style="--dot-color:' + visual.value + ';--dot-soft:' + visual.soft + '"></span>'
                + '<div class="manage-info">'
                + '<div class="manage-name"><span class="manage-name-text">' + esc(folder.name) + '</span>'
                + (isDefault ? '<span class="tag-default">默认</span>' : '') + '</div>'
                + '<div class="manage-count">' + count + ' 条便签</div>'
                + '</div>'
                + '<button type="button" class="row-icon-btn" data-action="edit-folder" data-id="' + esc(folder.id) + '"'
                + ' aria-label="编辑分组 ' + esc(folder.name) + '" title="编辑分组">' + ICON.edit + '</button>'
                + '<button type="button" class="row-icon-btn danger" data-action="delete-folder" data-id="' + esc(folder.id) + '"'
                + ' aria-label="删除分组 ' + esc(folder.name) + '" title="' + (isDefault ? '默认分组不可删除' : '删除分组') + '"'
                + (isDefault ? ' disabled' : '') + '>' + ICON.trash + '</button>'
                + '</div>';
        }).join('');

        var html = '<div class="manage-list">' + rows + '</div>'
            + '<button type="button" class="btn btn-primary btn-block" data-action="new-folder">' + ICON.plusSmall + ' 新建分组</button>'
            + '<p class="sheet-hint">删除分组不会删除里面的便签，它们会被移到默认分组。默认分组可以改名和换色，但不能删除。</p>';

        openSheet('manager', '分组管理', html);
    }

    function openFolderForm(folder, onSaved) {
        var editing = !!folder;
        var fromManager = !!(ui.sheet && ui.sheet.kind === 'manager');
        var selectedColor = editing && COLOR_MAP[folder.color] ? folder.color : nextUnusedColor();
        ui.form = {
            kind: 'folder',
            folderId: editing ? folder.id : null,
            selectedColor: selectedColor,
            fromManager: fromManager,
            onSaved: typeof onSaved === 'function' ? onSaved : null
        };

        var colorChoices = COLOR_KEYS.map(function (key) {
            var visual = COLOR_MAP[key];
            var selected = key === selectedColor;
            return '<button type="button" class="color-choice' + (selected ? ' is-selected' : '') + '"'
                + ' style="--choice-color:' + visual.value + '" data-color-choice="' + key + '"'
                + ' role="radio" aria-checked="' + (selected ? 'true' : 'false') + '"'
                + ' aria-label="' + visual.name + '" title="' + visual.name + '">'
                + '<svg class="choice-check" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                + '<path d="m5 12.5 4.2 4.2L19 7"/></svg>'
                + '</button>';
        }).join('');

        var html = '<form id="folderForm" class="folder-form" novalidate>'
            + '<label class="form-label" for="folderNameInput">分组名称</label>'
            + '<input id="folderNameInput" class="text-input" type="text" maxlength="12" placeholder="例如：工作、旅行、读书…" autocomplete="off" enterkeyhint="done" value="' + esc(editing ? folder.name : '') + '">'
            + '<div id="folderNameError" class="form-error" role="alert" aria-live="polite"></div>'
            + '<span class="form-label form-label-spaced" id="folderColorLabel">标记颜色</span>'
            + '<div class="color-picker" role="radiogroup" aria-labelledby="folderColorLabel">' + colorChoices + '</div>'
            + '<div class="form-actions">'
            + '<button type="button" class="btn btn-ghost" data-action="cancel-folder-form">取消</button>'
            + '<button type="submit" class="btn btn-primary">' + (editing ? '保存修改' : '创建分组') + '</button>'
            + '</div>'
            + '</form>';

        openSheet('folder-form', editing ? '编辑分组' : '新建分组', html);

        setTimeout(function () {
            if (!ui.form || ui.sheet && ui.sheet.kind !== 'folder-form') return;
            var input = el.sheetBody.querySelector('#folderNameInput');
            if (!input) return;
            input.focus({ preventScroll: true });
            if (input.value) {
                var len = input.value.length;
                try { input.setSelectionRange(len, len); } catch (e) { /* ignore */ }
            }
        }, 240);
    }

    function handleFolderFormSubmit() {
        if (!ui.form) return;
        var form = el.sheetBody.querySelector('#folderForm');
        if (!form) return;
        var input = form.querySelector('#folderNameInput');
        var error = form.querySelector('#folderNameError');
        if (!input || !error) return;

        var name = input.value.trim().replace(/\s+/g, ' ');
        var length = Array.from(name).length;

        function fail(message) {
            error.textContent = message;
            input.classList.add('has-error');
            input.focus({ preventScroll: true });
        }

        if (!name) {
            fail('给分组起个名字吧');
            return;
        }
        if (length > 12) {
            fail('分组名称最多 12 个字');
            return;
        }
        var folderId = ui.form.folderId;
        var duplicate = state.folders.some(function (folder) {
            return folder.id !== folderId && folder.name.toLowerCase() === name.toLowerCase();
        });
        if (duplicate) {
            fail('已经有同名分组了，换一个名字试试');
            return;
        }

        var color = COLOR_MAP[ui.form.selectedColor] ? ui.form.selectedColor : 'coral';
        var folder;
        if (folderId) {
            folder = findFolder(folderId);
            if (!folder) {
                closeSheet();
                return;
            }
            folder.name = name;
            folder.color = color;
        } else {
            folder = { id: uid('f'), name: name, color: color, createdAt: Date.now() };
            state.folders.push(folder);
        }

        var callback = ui.form.onSaved;
        ui.form = null;

        renderHome();
        var ok = persistNow();
        if (ui.view === 'editor') setSaveStatus(ok ? 'saved' : 'error');

        if (typeof callback === 'function') {
            callback(folder);
        } else {
            closeSheet();
        }
    }

    function selectFormColor(colorKey) {
        if (!ui.form || !COLOR_MAP[colorKey]) return;
        ui.form.selectedColor = colorKey;
        var buttons = el.sheetBody.querySelectorAll('[data-color-choice]');
        Array.prototype.forEach.call(buttons, function (btn) {
            var selected = btn.getAttribute('data-color-choice') === colorKey;
            btn.classList.toggle('is-selected', selected);
            btn.setAttribute('aria-checked', selected ? 'true' : 'false');
        });
    }

    function openFolderPicker() {
        var note = currentNote();
        if (!note) return;

        var rows = state.folders.map(function (folder) {
            var visual = visualOf(folder);
            var current = folder.id === note.folderId;
            return '<button type="button" class="pick-row' + (current ? ' is-current' : '') + '"'
                + ' data-action="pick-folder" data-id="' + esc(folder.id) + '"'
                + ' aria-label="移动到分组 ' + esc(folder.name) + '">'
                + '<span class="folder-dot" aria-hidden="true" style="--dot-color:' + visual.value + ';--dot-soft:' + visual.soft + '"></span>'
                + '<span class="pick-name">' + esc(folder.name) + '</span>'
                + '<span class="pick-count">' + countNotesInFolder(folder.id) + ' 条</span>'
                + '<span class="pick-check' + (current ? '' : ' is-empty') + '" aria-hidden="true">' + (current ? ICON.checkSmall : '') + '</span>'
                + '</button>';
        }).join('');

        var html = '<div class="pick-list">' + rows + '</div>'
            + '<button type="button" class="btn btn-outline btn-block" data-action="new-folder">' + ICON.plusSmall + ' 新建分组</button>';

        openSheet('picker', '移动到分组', html);
    }

    function assignFolderToEditing(folderId) {
        var note = currentNote();
        var folder = findFolder(folderId);
        if (!note || !folder) return false;
        if (note.folderId === folderId) return false;

        note.folderId = folderId;
        note.updatedAt = Date.now();
        updateEditorFolderPill(note);
        updateEditorMeta(note);
        renderHome();
        commitNow();
        return true;
    }

    function openNoteMenu() {
        var note = currentNote();
        if (!note) return;
        var folder = folderOf(note);
        var title = note.title.trim() || '无标题便签';
        var selectedShare = ui.pendingSelectionCapture;
        ui.pendingSelectionCapture = null;
        if (!selectedShare) selectedShare = getSelectedShareContent();
        ui.pendingShareSelection = selectedShare;

        var html = '<div class="menu-note-head">'
            + '<p class="menu-note-title">' + esc(title) + '</p>'
            + '<p class="menu-note-sub">' + esc(folder.name) + ' · ' + charCount(note.plain) + ' 字 · ' + esc(formatDateTime(note.updatedAt)) + '</p>'
            + '</div>'
            + '<div class="menu-list">'
            + '<button type="button" class="menu-row" data-action="menu-move">'
            + '<span class="menu-ico">' + ICON.folder + '</span><span class="menu-text">移动到分组</span>' + ICON.chevronRight + '</button>'
            + '<button type="button" class="menu-row" data-action="menu-find">'
            + '<span class="menu-ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.6"/><path d="m20 20-3.5-3.5"/></svg></span><span class="menu-text">查找与替换</span></button>'
            + '<button type="button" class="menu-row" data-action="menu-copy">'
            + '<span class="menu-ico">' + ICON.copy + '</span><span class="menu-text">复制正文</span></button>'
            + '<button type="button" class="menu-row" data-action="menu-export-md">'
            + '<span class="menu-ico">' + ICON.download + '</span><span class="menu-text">导出为 Markdown</span></button>'
            + '<button type="button" class="menu-row" data-action="menu-share">'
            + '<span class="menu-ico">' + ICON.share + '</span><span class="menu-text">分享便签</span></button>'
            + (selectedShare
                ? '<button type="button" class="menu-row" data-action="menu-share-selection">'
                    + '<span class="menu-ico">' + ICON.share + '</span><span class="menu-text">分享所选文字</span>'
                    + '<span class="menu-hint">' + selectedShare.length + ' 字</span></button>'
                : '')
            + '</div>'
            + '<hr class="menu-sep">'
            + '<button type="button" class="menu-row danger" data-action="menu-delete">'
            + '<span class="menu-ico">' + ICON.trash + '</span><span class="menu-text">删除便签</span></button>';

        openSheet('menu', '便签操作', html);
    }

    function deleteFolder(folderId) {
        if (folderId === DEFAULT_FOLDER_ID) return;
        if (!findFolder(folderId)) return;

        cancelScheduledSave();
        state.notes.forEach(function (note) {
            if (note.folderId === folderId) {
                note.folderId = DEFAULT_FOLDER_ID;
                note.updatedAt = Date.now();
            }
        });
        (state.trash || []).forEach(function (note) {
            if (note.folderId === folderId) note.folderId = DEFAULT_FOLDER_ID;
        });
        state.folders = state.folders.filter(function (folder) { return folder.id !== folderId; });
        if (ui.activeFolder === folderId) ui.activeFolder = 'all';
        persistNow();
        renderHome();
    }

    // ---------------------------------------------------------
    // 设置面板
    // ---------------------------------------------------------

    function getBiometricStatus() {
        if (!nativeBridge || typeof nativeBridge.getBiometricStatus !== 'function') return 'unsupported';
        try {
            var status = nativeBridge.getBiometricStatus();
            return status || 'unsupported';
        } catch (e) {
            return 'unsupported';
        }
    }

    function biometricStatusText(status) {
        if (status === 'available') return '可用';
        if (status === 'not_enrolled') return '请先在系统设置中录入指纹或面容';
        if (status === 'no_hardware') return '此设备没有指纹或面容识别硬件';
        if (status === 'unsupported') return '当前系统版本不支持（需要 Android 9 及以上）';
        return '指纹或面容识别暂不可用';
    }

    function settingsSheetHtml() {
        var s = state.settings;
        var themeLabel = '跟随系统';
        for (var ti = 0; ti < THEME_OPTIONS.length; ti++) {
            if (THEME_OPTIONS[ti].key === s.theme) { themeLabel = THEME_OPTIONS[ti].label; break; }
        }
        var fontLabel = '标准';
        for (var fi = 0; fi < FONT_SIZE_OPTIONS.length; fi++) {
            if (FONT_SIZE_OPTIONS[fi].key === s.fontSize) { fontLabel = FONT_SIZE_OPTIONS[fi].label; break; }
        }

        var themeButtons = THEME_OPTIONS.map(function (option) {
            var active = s.theme === option.key;
            return '<button type="button" class="seg-btn' + (active ? ' is-active' : '') + '"'
                + ' data-theme-choice="' + option.key + '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '">'
                + option.label + '</button>';
        }).join('');

        var fontButtons = FONT_SIZE_OPTIONS.map(function (option) {
            var active = s.fontSize === option.key;
            return '<button type="button" class="seg-btn' + (active ? ' is-active' : '') + '"'
                + ' data-font-choice="' + option.key + '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '">'
                + option.label + '</button>';
        }).join('');

        var lockDesc = s.lockType === 'password'
            ? '启动时输入复杂密码解锁'
            : '启动时输入 4 位 PIN 解锁';

        var securityExtra = '<div class="setting-row">'
            + '<span class="setting-ico">' + ICON.lock + '</span>'
            + '<span class="setting-info"><span class="setting-name">防截屏与最近任务隐藏</span><span class="setting-desc">开启后禁止截屏，最近任务中不显示便签画面</span></span>'
            + '<button type="button" class="switch' + (s.screenSecurity ? ' is-on' : '') + '" data-toggle="screen-security"'
            + ' role="switch" aria-checked="' + (s.screenSecurity ? 'true' : 'false') + '" aria-label="防截屏与最近任务隐藏"></button>'
            + '</div>';

        if (s.lockEnabled) {
            var bioStatus = getBiometricStatus();
            var bioAvailable = bioStatus === 'available';
            var bioOn = !!s.biometricEnabled;
            var bioDesc = bioAvailable
                ? '解锁时可用指纹或面容快速进入'
                : (bioOn ? '当前不可用：' + biometricStatusText(bioStatus) : biometricStatusText(bioStatus));
            var bioDisabled = (!bioAvailable && !bioOn);

            securityExtra += '<div class="setting-row">'
                + '<span class="setting-ico">' + ICON.fingerprint + '</span>'
                + '<span class="setting-info"><span class="setting-name">指纹 / 面容解锁</span><span class="setting-desc">' + esc(bioDesc) + '</span></span>'
                + '<button type="button" class="switch' + (bioOn ? ' is-on' : '') + '" data-toggle="biometric"'
                + ' role="switch" aria-checked="' + (bioOn ? 'true' : 'false') + '" aria-label="指纹或面容解锁"'
                + (bioDisabled ? ' disabled' : '') + '></button>'
                + '</div>'
                + '<button type="button" class="setting-row setting-row-button" data-action="change-pin">'
                + '<span class="setting-ico">' + ICON.lock + '</span>'
                + '<span class="setting-info"><span class="setting-name">修改应用锁密码</span><span class="setting-desc">可更换密码类型（PIN / 复杂密码）或修改内容</span></span>'
                + ICON.chevronRight + '</button>';
        }

        var trashCount = (state.trash || []).length;
        var retentionValue = Number(s.trashRetentionDays);
        if (!(retentionValue === 0 || retentionValue === 7 || retentionValue === 30 || retentionValue === 90)) {
            retentionValue = 30;
        }
        var retentionOptions = [
            { value: 7, label: '7 天' },
            { value: 30, label: '30 天' },
            { value: 90, label: '90 天' },
            { value: 0, label: '永不' }
        ];
        var retentionButtons = retentionOptions.map(function (option) {
            var active = retentionValue === option.value;
            return '<button type="button" class="seg-btn' + (active ? ' is-active' : '') + '"'
                + ' data-trash-retention="' + option.value + '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '">'
                + option.label + '</button>';
        }).join('');

        return '<div class="settings-wrap">'
            + '<section class="settings-group">'
            + '<h3 class="settings-group-title">外观</h3>'
            + '<div class="setting-card">'
            + '<div class="setting-block">'
            + '<div class="setting-head"><span class="setting-name">主题</span><span class="setting-value">' + esc(themeLabel) + '</span></div>'
            + '<div class="segmented segmented-theme" role="radiogroup" aria-label="主题">' + themeButtons + '</div>'
            + '</div>'
            + '<div class="setting-divider"></div>'
            + '<div class="setting-block">'
            + '<div class="setting-head"><span class="setting-name">便签字号</span><span class="setting-value">' + esc(fontLabel) + '</span></div>'
            + '<div class="segmented segmented-four" role="radiogroup" aria-label="便签字号">' + fontButtons + '</div>'
            + '<div class="font-size-preview">把灵感轻轻收好</div>'
            + '</div>'
            + '</div>'
            + '</section>'

            + '<section class="settings-group">'
            + '<h3 class="settings-group-title">安全</h3>'
            + '<div class="setting-card">'
            + '<div class="setting-row">'
            + '<span class="setting-ico">' + ICON.lock + '</span>'
            + '<span class="setting-info"><span class="setting-name">应用锁</span><span class="setting-desc">' + esc(lockDesc) + '</span></span>'
            + '<button type="button" class="switch' + (s.lockEnabled ? ' is-on' : '') + '" data-toggle="lock"'
            + ' role="switch" aria-checked="' + (s.lockEnabled ? 'true' : 'false') + '" aria-label="应用锁"></button>'
            + '</div>'
            + securityExtra
            + '</div>'
            + '</section>'

            + '<section class="settings-group">'
            + '<h3 class="settings-group-title">数据</h3>'
            + '<div class="setting-card" style="margin-bottom: 10px">'
            + '<div class="setting-block">'
            + '<div class="setting-head"><span class="setting-name">回收站自动清理</span><span class="setting-value">' + (retentionValue === 0 ? '不自动清理' : '保留 ' + retentionValue + ' 天') + '</span></div>'
            + '<div class="segmented segmented-four" role="radiogroup" aria-label="回收站自动清理">' + retentionButtons + '</div>'
            + '</div>'
            + '</div>'
            + '<div class="setting-card">'
            + '<button type="button" class="setting-row setting-row-button" data-action="open-trash">'
            + '<span class="setting-ico">' + ICON.trash + '</span>'
            + '<span class="setting-info"><span class="setting-name">回收站</span><span class="setting-desc">恢复或彻底删除已删除的便签</span></span>'
            + (trashCount > 0 ? '<span class="settings-badge">' + trashCount + '</span>' : '')
            + ICON.chevronRight + '</button>'
            + '<button type="button" class="setting-row setting-row-button" data-action="open-snapshots">'
            + '<span class="setting-ico">' + ICON.restore + '</span>'
            + '<span class="setting-info"><span class="setting-name">恢复快照</span><span class="setting-desc">每日自动保留最近 7 份，导入前也会自动保存</span></span>'
            + ICON.chevronRight + '</button>'
            + '<button type="button" class="setting-row setting-row-button" data-action="export-backup">'
            + '<span class="setting-ico">' + ICON.download + '</span>'
            + '<span class="setting-info"><span class="setting-name">导出备份</span><span class="setting-desc">打包便签、数据和图片为一个 ZIP 文件</span></span>'
            + ICON.chevronRight + '</button>'
            + '<button type="button" class="setting-row setting-row-button" data-action="import-backup">'
            + '<span class="setting-ico">' + ICON.upload + '</span>'
            + '<span class="setting-info"><span class="setting-name">导入备份</span><span class="setting-desc">支持合并导入或覆盖导入 ZIP / JSON 备份</span></span>'
            + ICON.chevronRight + '</button>'
            + '</div>'
            + '</section>'

            + '<p class="sheet-hint settings-hint">备份 ZIP 包含便签、图片、分组、回收站和外观设置，但不包含应用锁密码；导入备份不会修改当前应用锁。每日快照保存在应用私有目录中。</p>'
            + '<div class="settings-about"><span class="settings-about-name">拾笺</span><span class="settings-about-meta">v' + esc(APP_VERSION) + ' · 本地离线</span></div>'
            + '</div>';
    }

    function openSettingsSheet(options) {
        var opts = options || {};
        var top = 0;
        if (typeof opts.scrollTop === 'number') top = opts.scrollTop;
        else if (opts.preserveScroll) top = el.sheetBody.scrollTop;
        openSheet('settings', '设置', settingsSheetHtml());
        if (top > 0) el.sheetBody.scrollTop = top;
    }

    function refreshSettingsSheet() {
        if (!ui.sheet || ui.sheet.kind !== 'settings') return;
        var top = el.sheetBody.scrollTop;
        openSheet('settings', '设置', settingsSheetHtml());
        el.sheetBody.scrollTop = top;
    }

    function setSwitchState(button, on) {
        button.classList.toggle('is-on', !!on);
        button.setAttribute('aria-checked', on ? 'true' : 'false');
    }

    function handleSettingsToggle(kind, button) {
        var s = state.settings;
        if (kind === 'lock') {
            var scrollTop = el.sheetBody.scrollTop;
            if (s.lockEnabled) openPinForm('disable', scrollTop);
            else openPinForm('enable', scrollTop);
            return;
        }
        if (kind === 'biometric') {
            if (s.biometricEnabled) {
                s.biometricEnabled = false;
                persistNow();
                refreshSettingsSheet();
                showToast('已关闭指纹 / 面容解锁');
                return;
            }
            var status = getBiometricStatus();
            if (status === 'available') {
                s.biometricEnabled = true;
                persistNow();
                refreshSettingsSheet();
                showToast('已开启指纹 / 面容解锁');
            } else {
                showToast(biometricStatusText(status));
            }
            return;
        }
        if (kind === 'screen-security') {
            s.screenSecurity = !s.screenSecurity;
            if (nativeBridge && typeof nativeBridge.setScreenSecurity === 'function') {
                try { nativeBridge.setScreenSecurity(s.screenSecurity); } catch (e) { /* ignore */ }
            }
            persistNow();
            refreshSettingsSheet();
            showToast(s.screenSecurity ? '已开启防截屏保护' : '已关闭防截屏保护');
        }
    }

    // ---------------------------------------------------------
    // 应用锁：PIN 表单与锁屏
    // ---------------------------------------------------------

    function validateLockSecret(type, value) {
        if (type === 'password') {
            if (!/^(?=.*[A-Za-z])(?=.*\d)[\x21-\x7E]{6,32}$/.test(String(value || ''))) {
                return '密码需为 6-32 位，同时包含字母和数字（可含符号，不能有空格）';
            }
        } else if (!/^\d{4}$/.test(String(value || ''))) {
            return '请输入 4 位数字 PIN';
        }
        return '';
    }

    function lockInputAttrs(type) {
        if (type === 'password') {
            return 'class="text-input" type="password" inputmode="text" maxlength="32" autocomplete="new-password" spellcheck="false" autocapitalize="off" placeholder="6-32 位，含字母和数字"';
        }
        return 'class="text-input pin-input" data-pin-input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="new-password" placeholder="4 位数字"';
    }

    function updatePinFormFields() {
        if (!ui.form || ui.form.kind !== 'pin') return;
        var form = el.sheetBody.querySelector('#pinForm');
        if (!form) return;
        var mode = ui.form.mode;
        if (mode !== 'enable' && mode !== 'change') return;
        var type = ui.form.newType === 'password' ? 'password' : 'pin';
        var newInput = form.querySelector('#pinNew');
        var confirmInput = form.querySelector('#pinConfirm');
        var newLabel = form.querySelector('#pinNewLabel');
        var confirmLabel = form.querySelector('#pinConfirmLabel');
        if (newLabel) newLabel.textContent = type === 'password' ? '新密码' : '新 PIN';
        if (confirmLabel) confirmLabel.textContent = type === 'password' ? '确认新密码' : '确认新 PIN';
        [newInput, confirmInput].forEach(function (input, index) {
            if (!input) return;
            if (type === 'password') {
                input.className = 'text-input';
                input.removeAttribute('data-pin-input');
                input.setAttribute('inputmode', 'text');
                input.removeAttribute('pattern');
                input.setAttribute('maxlength', '32');
                input.setAttribute('placeholder', index === 0 ? '6-32 位，含字母和数字' : '再输入一次');
            } else {
                input.className = 'text-input pin-input';
                input.setAttribute('data-pin-input', '');
                input.setAttribute('inputmode', 'numeric');
                input.setAttribute('pattern', '[0-9]*');
                input.setAttribute('maxlength', '4');
                input.setAttribute('placeholder', index === 0 ? '4 位数字' : '再输入一次');
            }
        });
        var buttons = form.querySelectorAll('[data-locktype-choice]');
        Array.prototype.forEach.call(buttons, function (button) {
            var active = button.getAttribute('data-locktype-choice') === type;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-checked', active ? 'true' : 'false');
        });
    }

    function openPinForm(mode, returnScroll) {
        var returnTop = typeof returnScroll === 'number' ? returnScroll : el.sheetBody.scrollTop;
        var currentType = state.settings.lockType === 'password' ? 'password' : 'pin';
        var newType = mode === 'change' ? currentType : 'pin';
        ui.form = {
            kind: 'pin',
            mode: mode,
            returnType: currentType,
            newType: newType,
            returnTo: 'settings',
            returnScroll: returnTop
        };

        var title = '开启应用锁';
        var desc = '设置应用锁，可选择 4 位 PIN 或更安全的复杂密码。启动拾笺或从后台返回时需要解锁。';
        var submitText = '开启应用锁';
        if (mode === 'disable') {
            title = '关闭应用锁';
            desc = '请输入当前密码，验证通过后将关闭应用锁并清除已保存的密码与指纹开关。';
            submitText = '关闭应用锁';
        } else if (mode === 'change') {
            title = '修改应用锁密码';
            desc = '先验证当前密码，再选择新的密码类型并设置新密码。';
            submitText = '保存新密码';
        }

        var html = '<form id="pinForm" class="folder-form pin-form" novalidate>'
            + '<div class="pin-form-intro">'
            + '<div class="pin-form-icon" aria-hidden="true">' + ICON.lock + '</div>'
            + '<p class="pin-form-desc">' + esc(desc) + '</p>'
            + '</div>';

        if (mode === 'disable' || mode === 'change') {
            var currentLabel = currentType === 'password' ? '当前密码' : '当前 PIN';
            var currentAttrs = currentType === 'password'
                ? 'class="text-input" type="password" maxlength="32" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="输入当前密码"'
                : 'class="text-input pin-input" data-pin-input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="4 位数字"';
            html += '<label class="form-label" for="pinCurrent">' + currentLabel + '</label>'
                + '<input id="pinCurrent" ' + currentAttrs + '>';
        }
        if (mode === 'enable' || mode === 'change') {
            if (mode === 'change') html += '<div class="setting-divider pin-form-divider"></div>';
            html += '<span class="form-label' + (mode === 'change' ? '' : ' form-label-spaced') + '">新密码类型</span>'
                + '<div class="segmented segmented-theme locktype-segmented" role="radiogroup" aria-label="新密码类型">'
                + '<button type="button" class="seg-btn' + (newType === 'pin' ? ' is-active' : '') + '" data-locktype-choice="pin" role="radio" aria-checked="' + (newType === 'pin' ? 'true' : 'false') + '">4 位 PIN</button>'
                + '<button type="button" class="seg-btn' + (newType === 'password' ? ' is-active' : '') + '" data-locktype-choice="password" role="radio" aria-checked="' + (newType === 'password' ? 'true' : 'false') + '">复杂密码</button>'
                + '</div>'
                + '<label class="form-label form-label-spaced" id="pinNewLabel" for="pinNew">' + (newType === 'password' ? '新密码' : '新 PIN') + '</label>'
                + '<input id="pinNew" ' + lockInputAttrs(newType) + '>'
                + '<label class="form-label form-label-spaced" id="pinConfirmLabel" for="pinConfirm">' + (newType === 'password' ? '确认新密码' : '确认新 PIN') + '</label>'
                + '<input id="pinConfirm" ' + lockInputAttrs(newType) + '>';
        }

        html += '<div id="pinFormError" class="form-error" role="alert" aria-live="polite"></div>'
            + '<div class="form-actions">'
            + '<button type="button" class="btn btn-ghost" data-action="pin-form-cancel">取消</button>'
            + '<button type="submit" class="btn btn-primary">' + submitText + '</button>'
            + '</div>'
            + '</form>';

        openSheet('pin-form', title, html);

        setTimeout(function () {
            if (!ui.form || ui.form.kind !== 'pin' || !ui.sheet || ui.sheet.kind !== 'pin-form') return;
            var input = el.sheetBody.querySelector('[data-pin-input], #pinNew, #pinCurrent');
            if (input) input.focus({ preventScroll: true });
        }, 240);
    }

    function handleLockTypeChoice(type) {
        if (!ui.form || ui.form.kind !== 'pin') return;
        if (ui.form.mode !== 'enable' && ui.form.mode !== 'change') return;
        if (type !== 'pin' && type !== 'password') return;
        ui.form.newType = type;
        var form = el.sheetBody.querySelector('#pinForm');
        if (!form) return;
        updatePinFormFields();
        var newInput = form.querySelector('#pinNew');
        var confirmInput = form.querySelector('#pinConfirm');
        if (newInput) { newInput.value = ''; newInput.classList.remove('has-error'); }
        if (confirmInput) { confirmInput.value = ''; confirmInput.classList.remove('has-error'); }
        var error = form.querySelector('#pinFormError');
        if (error) error.textContent = '';
        if (newInput) newInput.focus({ preventScroll: true });
    }

    function handlePinFormSubmit() {
        if (!ui.form || ui.form.kind !== 'pin') return;
        var form = el.sheetBody.querySelector('#pinForm');
        if (!form) return;
        var error = form.querySelector('#pinFormError');
        var mode = ui.form.mode;
        var s = state.settings;

        function fail(message, input) {
            if (error) error.textContent = message;
            if (input) {
                input.classList.add('has-error');
                input.focus({ preventScroll: true });
            }
        }

        var currentInput = form.querySelector('#pinCurrent');
        var newInput = form.querySelector('#pinNew');
        var confirmInput = form.querySelector('#pinConfirm');

        if (mode === 'disable' || mode === 'change') {
            var currentType = ui.form.returnType === 'password' ? 'password' : 'pin';
            var currentPin = currentInput ? currentInput.value : '';
            var currentError = validateLockSecret(currentType, currentPin);
            if (currentError) {
                fail(currentType === 'pin' ? '请输入 4 位数字的当前 PIN' : '请输入当前密码', currentInput);
                return;
            }
            if (hashPin(currentPin, s.pinSalt) !== s.pinHash) {
                fail('当前密码不正确', currentInput);
                return;
            }
        }

        var newType = ui.form.newType === 'password' ? 'password' : 'pin';
        var newHash = '';
        var newSalt = '';
        if (mode === 'enable' || mode === 'change') {
            var pin1 = newInput ? newInput.value : '';
            var pin2 = confirmInput ? confirmInput.value : '';
            var secretError = validateLockSecret(newType, pin1);
            if (secretError) {
                fail(secretError, newInput);
                return;
            }
            if (pin1 !== pin2) {
                fail('两次输入的密码不一致', confirmInput);
                return;
            }
            newSalt = randomSalt();
            newHash = hashPin(pin1, newSalt);
        }

        var returnScroll = ui.form.returnScroll || 0;

        if (mode === 'enable') {
            s.lockEnabled = true;
            s.lockType = newType;
            s.pinHash = newHash;
            s.pinSalt = newSalt;
            s.biometricEnabled = false;
            resetLockGuard();
            persistNow();
            openSettingsSheet({ scrollTop: returnScroll });
            showToast(newType === 'password' ? '应用锁已开启（复杂密码）' : '应用锁已开启（4 位 PIN）');
        } else if (mode === 'change') {
            s.lockType = newType;
            s.pinHash = newHash;
            s.pinSalt = newSalt;
            resetLockGuard();
            persistNow();
            openSettingsSheet({ scrollTop: returnScroll });
            showToast('应用锁密码已修改');
        } else if (mode === 'disable') {
            s.lockEnabled = false;
            s.lockType = 'pin';
            s.pinHash = '';
            s.pinSalt = '';
            s.biometricEnabled = false;
            resetLockGuard();
            persistNow();
            openSettingsSheet({ scrollTop: returnScroll });
            showToast('应用锁已关闭');
        }
    }

    function randomSalt() {
        var bytes = new Uint8Array(16);
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
            window.crypto.getRandomValues(bytes);
        } else {
            for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        }
        var out = '';
        for (var j = 0; j < bytes.length; j++) out += ('0' + bytes[j].toString(16)).slice(-2);
        return out;
    }

    function hashPin(pin, salt) {
        return sha256Hex(String(salt || '') + ':' + String(pin || ''));
    }

    // 同步 SHA-256（输入均为 ASCII，返回 64 位小写十六进制）
    function sha256Hex(input) {
        function rr(value, amount) { return (value >>> amount) | (value << (32 - amount)); }
        var K = [
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
            0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
            0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
            0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
            0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
            0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
            0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
            0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
        ];
        var H = [
            0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
            0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
        ];

        var bytes = [];
        for (var i = 0; i < input.length; i++) {
            var code = input.charCodeAt(i);
            if (code < 0x80) {
                bytes.push(code);
            } else if (code < 0x800) {
                bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
            } else {
                bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
            }
        }

        var bitLen = bytes.length * 8;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        var high = Math.floor(bitLen / 0x100000000);
        var low = bitLen >>> 0;
        bytes.push((high >>> 24) & 0xff, (high >>> 16) & 0xff, (high >>> 8) & 0xff, high & 0xff);
        bytes.push((low >>> 24) & 0xff, (low >>> 16) & 0xff, (low >>> 8) & 0xff, low & 0xff);

        var w = new Array(64);
        for (var offset = 0; offset < bytes.length; offset += 64) {
            for (var t = 0; t < 16; t++) {
                var idx = offset + t * 4;
                w[t] = ((bytes[idx] << 24) | (bytes[idx + 1] << 16) | (bytes[idx + 2] << 8) | bytes[idx + 3]) >>> 0;
            }
            for (var t2 = 16; t2 < 64; t2++) {
                var s0 = rr(w[t2 - 15], 7) ^ rr(w[t2 - 15], 18) ^ (w[t2 - 15] >>> 3);
                var s1 = rr(w[t2 - 2], 17) ^ rr(w[t2 - 2], 19) ^ (w[t2 - 2] >>> 10);
                w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) >>> 0;
            }

            var a = H[0], b = H[1], c = H[2], d = H[3];
            var e = H[4], f = H[5], g = H[6], h = H[7];

            for (var r = 0; r < 64; r++) {
                var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
                var ch = (e & f) ^ (~e & g);
                var temp1 = (h + S1 + ch + K[r] + w[r]) >>> 0;
                var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
                var maj = (a & b) ^ (a & c) ^ (b & c);
                var temp2 = (S0 + maj) >>> 0;
                h = g; g = f; f = e;
                e = (d + temp1) >>> 0;
                d = c; c = b; b = a;
                a = (temp1 + temp2) >>> 0;
            }

            H[0] = (H[0] + a) >>> 0;
            H[1] = (H[1] + b) >>> 0;
            H[2] = (H[2] + c) >>> 0;
            H[3] = (H[3] + d) >>> 0;
            H[4] = (H[4] + e) >>> 0;
            H[5] = (H[5] + f) >>> 0;
            H[6] = (H[6] + g) >>> 0;
            H[7] = (H[7] + h) >>> 0;
        }

        var hex = '';
        for (var hi = 0; hi < H.length; hi++) {
            hex += ('00000000' + (H[hi] >>> 0).toString(16)).slice(-8);
        }
        return hex;
    }

    var LOCK_GUARD_KEY = 'shijian.lock.guard';
    var pendingActions = [];

    function readLockGuard() {
        lockState.lockedUntil = 0;
        lockState.failures = 0;
        try {
            var guard = JSON.parse(window.localStorage.getItem(LOCK_GUARD_KEY) || '{}');
            lockState.failures = Number(guard.failures) || 0;
            lockState.lockedUntil = Number(guard.lockedUntil) || 0;
            if (lockState.lockedUntil > 0 && lockState.lockedUntil <= Date.now()) {
                lockState.failures = 0;
                lockState.lockedUntil = 0;
                window.localStorage.removeItem(LOCK_GUARD_KEY);
            }
        } catch (e) {
            lockState.failures = 0;
            lockState.lockedUntil = 0;
        }
    }

    function writeLockGuard() {
        try {
            window.localStorage.setItem(LOCK_GUARD_KEY, JSON.stringify({
                failures: lockState.failures,
                lockedUntil: lockState.lockedUntil
            }));
        } catch (e) {
            // 忽略本地存储不可用
        }
    }

    function stopCooldownWatch() {
        if (lockState.cooldownTimer) {
            clearInterval(lockState.cooldownTimer);
            lockState.cooldownTimer = null;
        }
    }

    function resetLockGuard() {
        lockState.failures = 0;
        lockState.lockedUntil = 0;
        stopCooldownWatch();
        try {
            window.localStorage.removeItem(LOCK_GUARD_KEY);
        } catch (e) {
            // 忽略
        }
    }

    function cooldownRemaining() {
        return Math.max(0, Math.ceil((lockState.lockedUntil - Date.now()) / 1000));
    }

    function refreshCooldownUI() {
        if (!ui.locked) return;
        var remain = cooldownRemaining();
        if (remain > 0) {
            el.lockError.textContent = '尝试次数过多，请 ' + remain + ' 秒后再试';
            el.lockScreen.classList.add('is-cooling');
            el.lockPasswordInput.disabled = true;
            el.lockPasswordSubmit.disabled = true;
        } else if (el.lockScreen.classList.contains('is-cooling')) {
            el.lockScreen.classList.remove('is-cooling');
            el.lockPasswordInput.disabled = false;
            el.lockPasswordSubmit.disabled = false;
            if (/尝试次数过多/.test(el.lockError.textContent)) el.lockError.textContent = '';
            if (lockState.failures >= 5) {
                lockState.failures = 0;
                writeLockGuard();
            }
        }
    }

    function startCooldownWatch() {
        if (!ui.locked) return;
        if (cooldownRemaining() > 0 && !lockState.cooldownTimer) {
            lockState.cooldownTimer = setInterval(function () {
                if (!ui.locked) {
                    stopCooldownWatch();
                    return;
                }
                refreshCooldownUI();
                if (cooldownRemaining() <= 0) stopCooldownWatch();
            }, 500);
        }
        refreshCooldownUI();
    }

    function registerLockFailure() {
        lockState.failures++;
        if (lockState.failures >= 5) {
            lockState.failures = 5;
            lockState.lockedUntil = Date.now() + 30000;
        }
        writeLockGuard();
        if (cooldownRemaining() > 0) {
            startCooldownWatch();
        }
    }

    function updatePinDots() {
        var dots = el.pinDots.children;
        for (var i = 0; i < dots.length; i++) {
            dots[i].classList.toggle('is-filled', i < lockState.pin.length);
        }
        el.pinDots.setAttribute('aria-label', '已输入 ' + lockState.pin.length + ' 位密码');
    }

    function showLockScreen(autoBiometric) {
        if (!state.settings.lockEnabled) return;
        ui.locked = true;
        lockState.pin = '';
        lockState.busy = false;
        readLockGuard();

        var isPassword = state.settings.lockType === 'password';
        var bioOn = !!state.settings.biometricEnabled && getBiometricStatus() === 'available';

        el.pinDots.hidden = isPassword;
        el.pinKeypad.hidden = isPassword;
        el.lockPasswordWrap.hidden = !isPassword;
        el.lockBiometricBtn.hidden = !bioOn;
        el.lockBiometricAlt.hidden = !(isPassword && bioOn);
        el.lockScreen.classList.remove('is-cooling');
        el.lockError.textContent = '';

        if (isPassword) {
            el.lockPasswordInput.value = '';
            el.lockPasswordInput.type = 'password';
            el.lockPasswordInput.disabled = false;
            el.lockPasswordSubmit.disabled = false;
            el.lockHint.textContent = bioOn ? '输入密码，或使用指纹 / 面容解锁' : '输入密码解锁';
        } else {
            el.lockHint.textContent = bioOn ? '输入 4 位 PIN，或使用指纹 / 面容解锁' : '输入 4 位 PIN 解锁';
        }

        el.lockScreen.hidden = false;
        updatePinDots();
        syncInert();

        if (cooldownRemaining() > 0) {
            startCooldownWatch();
        } else {
            stopCooldownWatch();
        }

        if (isPassword && !(autoBiometric && bioOn) && !(cooldownRemaining() > 0)) {
            setTimeout(function () {
                if (ui.locked && !lockState.busy && !el.lockPasswordInput.disabled) {
                    el.lockPasswordInput.focus({ preventScroll: true });
                }
            }, 160);
        }

        if (autoBiometric && bioOn) {
            setTimeout(function () {
                if (ui.locked && !lockState.busy) requestBiometricUnlock();
            }, 450);
        }
    }

    function hideLockScreen() {
        ui.locked = false;
        lockState.pin = '';
        lockState.busy = false;
        stopCooldownWatch();
        resetLockGuard();
        el.lockScreen.hidden = true;
        el.lockError.textContent = '';
        el.lockPasswordInput.value = '';
        updatePinDots();
        syncInert();
        setTimeout(runPendingActions, 60);
    }

    function verifyLockPin() {
        if (!ui.locked || cooldownRemaining() > 0) {
            refreshCooldownUI();
            return;
        }
        var s = state.settings;
        if (!s.pinHash || !s.pinSalt) {
            hideLockScreen();
            return;
        }
        if (hashPin(lockState.pin, s.pinSalt) === s.pinHash) {
            lockState.busy = false;
            hideLockScreen();
            return;
        }

        registerLockFailure();
        if (cooldownRemaining() <= 0) {
            el.lockError.textContent = lockState.failures >= 3
                ? '密码不正确。忘记密码需要清除应用数据。'
                : '密码不正确，请重试';
        }
        lockState.busy = true;
        el.pinDots.classList.remove('shake');
        void el.pinDots.offsetWidth;
        el.pinDots.classList.add('shake');

        setTimeout(function () {
            lockState.pin = '';
            lockState.busy = false;
            updatePinDots();
        }, 320);
    }

    function handlePinKey(key) {
        if (!ui.locked || lockState.busy) return;
        if (cooldownRemaining() > 0) {
            refreshCooldownUI();
            return;
        }
        if (key === 'biometric') {
            requestBiometricUnlock();
            return;
        }
        if (key === 'backspace') {
            if (lockState.pin) {
                lockState.pin = lockState.pin.slice(0, -1);
                updatePinDots();
                el.lockError.textContent = '';
            }
            return;
        }
        if (!/^\d$/.test(key)) return;
        if (lockState.pin.length >= 4) return;
        lockState.pin += key;
        updatePinDots();
        el.lockError.textContent = '';
        if (lockState.pin.length === 4) verifyLockPin();
    }

    function submitPasswordUnlock() {
        if (!ui.locked) return;
        if (cooldownRemaining() > 0) {
            refreshCooldownUI();
            return;
        }
        var value = el.lockPasswordInput.value;
        if (!value) {
            el.lockError.textContent = '请输入密码';
            el.lockPasswordInput.focus({ preventScroll: true });
            return;
        }
        var s = state.settings;
        if (hashPin(value, s.pinSalt) === s.pinHash) {
            hideLockScreen();
            return;
        }
        registerLockFailure();
        if (cooldownRemaining() <= 0) {
            el.lockError.textContent = '密码不正确，请重试';
            try {
                el.lockPasswordInput.select();
            } catch (e) {
                // 忽略
            }
        } else {
            el.lockPasswordInput.blur();
        }
        el.lockPasswordInput.classList.remove('shake');
        void el.lockPasswordInput.offsetWidth;
        el.lockPasswordInput.classList.add('shake');
    }

    function requestBiometricUnlock() {
        if (!ui.locked) return;
        var status = getBiometricStatus();
        if (status !== 'available') {
            showToast(biometricStatusText(status));
            return;
        }
        if (nativeBridge && typeof nativeBridge.authenticateBiometric === 'function') {
            lockState.busy = true;
            var started = false;
            try {
                started = !!nativeBridge.authenticateBiometric();
            } catch (e) {
                started = false;
            }
            if (!started) {
                lockState.busy = false;
                el.lockError.textContent = '无法启动指纹验证，请使用密码解锁';
            }
        } else {
            showToast('当前环境不支持指纹解锁');
        }
    }

    // 供 Android BiometricPrompt 回调
    window.__onBiometricResult = function (success, message, canceled) {
        lockState.busy = false;
        if (!ui.locked) return;
        if (success) {
            hideLockScreen();
            return;
        }
        if (!canceled && message) {
            el.lockError.textContent = String(message);
        }
        if (state.settings.lockType === 'password' && (canceled || !message) && !el.lockPasswordInput.disabled) {
            setTimeout(function () {
                if (ui.locked && !lockState.busy) el.lockPasswordInput.focus({ preventScroll: true });
            }, 80);
        }
    };

    // ---------------------------------------------------------
    // 解锁后执行排队动作（快捷方式新建 / 分享文本进入）
    // ---------------------------------------------------------

    function runPendingActions() {
        if (ui.locked || !pendingActions.length) return;
        var actions = pendingActions.slice();
        pendingActions = [];
        for (var i = 0; i < actions.length; i++) {
            if (actions[i].type === 'new') {
                if (ui.view === 'editor') closeEditor();
                createNote();
            } else if (actions[i].type === 'share-text') {
                openSharedTextNote(actions[i].text);
            } else if (actions[i].type === 'share-images') {
                openSharedImagesNote(actions[i].urls);
            }
        }
    }

    window.__openNewNote = function () {
        if (ui.locked) {
            pendingActions.push({ type: 'new' });
            return true;
        }
        if (ui.view === 'editor') closeEditor();
        createNote();
        return true;
    };

    window.__receiveSharedText = function (text) {
        if (!text) return false;
        if (ui.locked) {
            pendingActions.push({ type: 'share-text', text: String(text) });
            return true;
        }
        openSharedTextNote(String(text));
        return true;
    };

    // 供 Android 生命周期回调：进入后台后标记，回到前台时重新锁定
    window.__onAppHidden = function () {
        relockPending = !!(state.settings.lockEnabled && !ui.locked);
        return true;
    };

    window.__onAppShown = function () {
        if (relockPending) {
            relockPending = false;
            if (state.settings.lockEnabled && !ui.locked) {
                showLockScreen(true);
            }
        }
        return true;
    };

    // ---------------------------------------------------------
    // 确认弹窗
    // ---------------------------------------------------------

    function openConfirm(options) {
        var opts = options || {};
        ui.confirm = {
            onConfirm: typeof opts.onConfirm === 'function' ? opts.onConfirm : null
        };
        el.confirmTitle.textContent = opts.title || '请确认';
        el.confirmMessage.textContent = opts.message || '';
        el.confirmOkBtn.textContent = opts.confirmText || '删除';
        el.confirmCancelBtn.textContent = opts.cancelText || '取消';

        showOverlay(el.confirmOverlay);
        syncInert();

        setTimeout(function () {
            if (ui.confirm) el.confirmCancelBtn.focus({ preventScroll: true });
        }, 260);
    }

    function closeConfirm(runAction) {
        if (!ui.confirm) return;
        var action = ui.confirm.onConfirm;
        ui.confirm = null;
        hideOverlay(el.confirmOverlay);
        syncInert();
        if (runAction && typeof action === 'function') action();
    }

    // ---------------------------------------------------------
    // 底部面板事件
    // ---------------------------------------------------------

    function onSheetClick(event) {
        var actionEl = event.target.closest('[data-action]');
        if (actionEl) {
            var action = actionEl.getAttribute('data-action');
            var folderId = actionEl.getAttribute('data-id');
            var kind = ui.sheet ? ui.sheet.kind : null;

            if (action === 'new-folder') {
                if (kind === 'manager') {
                    openFolderForm(null, function () { openFolderManager(); });
                } else if (kind === 'picker') {
                    openFolderForm(null, function (folder) {
                        var changed = assignFolderToEditing(folder.id);
                        closeSheet();
                        showToast(changed ? '已移至「' + folder.name + '」' : '已在「' + folder.name + '」');
                    });
                }
                return;
            }
            if (action === 'edit-folder') {
                var folder = findFolder(folderId);
                if (folder) openFolderForm(folder, function () { openFolderManager(); });
                return;
            }
            if (action === 'delete-folder') {
                var targetFolder = findFolder(folderId);
                if (!targetFolder || targetFolder.id === DEFAULT_FOLDER_ID) return;
                var count = countNotesInFolder(targetFolder.id);
                openConfirm({
                    title: '删除这个分组？',
                    message: '「' + shorten(targetFolder.name, 16) + '」中有 ' + count + ' 条便签，删除后它们会被移到默认分组。',
                    confirmText: '删除分组',
                    cancelText: '取消',
                    onConfirm: function () {
                        deleteFolder(targetFolder.id);
                        openFolderManager();
                    }
                });
                return;
            }
            if (action === 'cancel-folder-form') {
                if (kind === 'folder-form' && ui.form && ui.form.fromManager) {
                    openFolderManager();
                } else {
                    closeSheet();
                }
                return;
            }
            if (action === 'pick-folder') {
                var picked = findFolder(folderId);
                if (!picked) return;
                var moved = assignFolderToEditing(picked.id);
                closeSheet();
                if (moved) showToast('已移至「' + picked.name + '」');
                return;
            }
            if (action === 'menu-move') {
                openFolderPicker();
                return;
            }
            if (action === 'menu-find') {
                closeSheet();
                window.setTimeout(openFindBar, 60);
                return;
            }
            if (action === 'menu-copy') {
                closeSheet();
                copyEditingNote();
                return;
            }
            if (action === 'menu-export-md') {
                closeSheet();
                exportCurrentNoteMarkdown();
                return;
            }
            if (action === 'menu-share') {
                closeSheet();
                shareEditingNote();
                return;
            }
            if (action === 'share-system' || action === 'share-copy') {
                var shareNote = findNoteById(ui.shareNoteId);
                if (!shareNote) return;
                var shareSource = getShareSource(shareNote);
                var shareOpts = getShareOptions(shareNote);
                var shareFormat = shareState.format || 'plain';
                closeSheet();
                if (action === 'share-copy') {
                    copyShareContent(shareSource, shareFormat, shareOpts);
                } else {
                    performShareNote(shareSource, shareFormat, shareOpts);
                }
                return;
            }
            if (action === 'menu-share-selection') {
                var selectedShare = ui.pendingShareSelection;
                if (!selectedShare) {
                    showToast('请先选中要分享的文字');
                    return;
                }
                closeSheet();
                openShareSheet(ui.editingId, { selection: selectedShare });
                return;
            }
            if (action === 'menu-delete') {
                closeSheet();
                requestDeleteEditingNote();
                return;
            }
            if (action === 'open-trash') {
                openTrashSheet();
                return;
            }
            if (action === 'tag-editor-done') {
                closeSheet();
                return;
            }
            if (action === 'export-backup') {
                exportBackupFile();
                return;
            }
            if (action === 'import-backup') {
                importBackupFile();
                return;
            }
            if (action === 'open-snapshots') {
                openSnapshotsSheet();
                return;
            }
            if (action === 'snapshot-restore') {
                var snapName = actionEl.getAttribute('data-name');
                var snapMeta = null;
                var snapList = snapshotList();
                for (var si = 0; si < snapList.length; si++) {
                    if (snapList[si].name === snapName) { snapMeta = snapList[si]; break; }
                }
                openConfirm({
                    title: '恢复这个快照？',
                    message: '将恢复到 ' + (snapMeta ? formatDateTime(snapMeta.createdAt || 0) : '所选时间') + ' 的数据。当前数据会先自动保存为一份“导入前”快照。',
                    confirmText: '恢复快照',
                    cancelText: '取消',
                    onConfirm: function () { restoreSnapshotByName(snapName); }
                });
                return;
            }
            if (action === 'import-merge') {
                if (pendingImportParsed) mergeImportedState(pendingImportParsed);
                return;
            }
            if (action === 'import-overwrite') {
                var overwriteTarget = pendingImportParsed;
                if (!overwriteTarget) return;
                openConfirm({
                    title: '覆盖当前全部数据？',
                    message: '当前全部便签、分组和回收站会先自动保存为一份“导入前快照”，然后被备份数据替换。应用锁设置保持不变。',
                    confirmText: '覆盖导入',
                    cancelText: '取消',
                    onConfirm: function () {
                        pendingImportParsed = null;
                        snapshotCreate('preimport');
                        applyImportedState(overwriteTarget, { toast: '备份已导入（覆盖）' });
                    }
                });
                return;
            }
            if (action === 'import-cancel') {
                pendingImportParsed = null;
                openSettingsSheet({ scrollTop: ui.importReturnScroll || 0 });
                return;
            }
            if (action === 'change-pin') {
                openPinForm('change', el.sheetBody.scrollTop);
                return;
            }
            if (action === 'pin-form-cancel') {
                if (ui.form && ui.form.kind === 'pin') {
                    var returnTop = ui.form.returnScroll || 0;
                    ui.form = null;
                    openSettingsSheet({ scrollTop: returnTop });
                } else {
                    closeSheet();
                }
                return;
            }
            if (action === 'trash-restore') {
                var restored = restoreTrashNote(folderId);
                if (ui.sheet && ui.sheet.kind === 'trash') openTrashSheet();
                if (restored) showToast('便签已恢复');
                return;
            }
            if (action === 'trash-delete') {
                var trashTarget = null;
                for (var tt = 0; tt < state.trash.length; tt++) {
                    if (state.trash[tt].id === folderId) { trashTarget = state.trash[tt]; break; }
                }
                if (!trashTarget) return;
                var trashTitle = trashTarget.title.trim() || '无标题便签';
                var trashId = trashTarget.id;
                openConfirm({
                    title: '彻底删除这条便签？',
                    message: '「' + shorten(trashTitle, 20) + '」将从回收站中永久删除，此操作无法撤销。',
                    confirmText: '彻底删除',
                    cancelText: '取消',
                    onConfirm: function () {
                        permanentlyDeleteTrashNote(trashId);
                        if (ui.sheet && ui.sheet.kind === 'trash') openTrashSheet();
                        showToast('已彻底删除');
                    }
                });
                return;
            }
            if (action === 'trash-empty') {
                var emptyCount = (state.trash || []).length;
                if (!emptyCount) return;
                openConfirm({
                    title: '清空回收站？',
                    message: '回收站中的 ' + emptyCount + ' 条便签将被永久删除，此操作无法撤销。',
                    confirmText: '清空回收站',
                    cancelText: '取消',
                    onConfirm: function () {
                        emptyTrash();
                        if (ui.sheet && ui.sheet.kind === 'trash') openTrashSheet();
                        showToast('回收站已清空');
                    }
                });
                return;
            }
        }

        var tagRemoveBtn = event.target.closest('[data-tag-remove]');
        if (tagRemoveBtn) {
            removeTagFromCurrent(tagRemoveBtn.getAttribute('data-tag-remove'));
            return;
        }

        var shareFormatBtn = event.target.closest('[data-share-format]');
        if (shareFormatBtn) {
            var shareFormatValue = shareFormatBtn.getAttribute('data-share-format');
            if (shareFormatValue === 'plain' || shareFormatValue === 'rich' || shareFormatValue === 'markdown'
                || shareFormatValue === 'html' || shareFormatValue === 'pdf' || shareFormatValue === 'image') {
                shareState.format = shareFormatValue;
                refreshShareSheet();
            }
            return;
        }

        var shareToggleBtn = event.target.closest('[data-share-toggle]');
        if (shareToggleBtn) {
            if (shareToggleBtn.getAttribute('data-share-toggle') === 'title') {
                shareState.includeTitle = shareState.includeTitle === false;
            } else {
                shareState.includeTags = !shareState.includeTags;
            }
            refreshShareSheet();
            return;
        }

        var lockTypeBtn = event.target.closest('[data-locktype-choice]');
        if (lockTypeBtn) {
            handleLockTypeChoice(lockTypeBtn.getAttribute('data-locktype-choice'));
            return;
        }

        var toggleBtn = event.target.closest('[data-toggle]');
        if (toggleBtn) {
            if (toggleBtn.disabled) return;
            handleSettingsToggle(toggleBtn.getAttribute('data-toggle'), toggleBtn);
            return;
        }

        var themeBtn = event.target.closest('[data-theme-choice]');
        if (themeBtn) {
            setThemePreference(themeBtn.getAttribute('data-theme-choice'));
            return;
        }

        var fontBtn = event.target.closest('[data-font-choice]');
        if (fontBtn) {
            setFontSizePreference(fontBtn.getAttribute('data-font-choice'));
            return;
        }

        var retentionBtn = event.target.closest('[data-trash-retention]');
        if (retentionBtn) {
            var days = Number(retentionBtn.getAttribute('data-trash-retention'));
            if (days === 0 || days === 7 || days === 30 || days === 90) {
                state.settings.trashRetentionDays = days;
                purgeExpiredTrash();
                persistNow();
                refreshSettingsSheet();
                showToast(days === 0 ? '回收站不会自动清理' : '回收站将保留 ' + days + ' 天');
            }
            return;
        }

        var sortChoice = event.target.closest('[data-sort-choice]');
        if (sortChoice) {
            var sortKey = sortChoice.getAttribute('data-sort-choice');
            if (sortKey === 'updated' || sortKey === 'created' || sortKey === 'title') {
                state.settings.sortBy = sortKey;
                persistNow();
                renderHome();
                refreshListOptionsSheet();
            }
            return;
        }

        var filterChoice = event.target.closest('[data-filter-choice]');
        if (filterChoice) {
            var filterKey = filterChoice.getAttribute('data-filter-choice');
            if (filterKey === 'all' || filterKey === 'pinned' || filterKey === 'images' || filterKey === 'todo') {
                state.settings.filterMode = filterKey;
                persistNow();
                renderHome();
                refreshListOptionsSheet();
            }
            return;
        }

        var colorBtn = event.target.closest('[data-color-choice]');
        if (colorBtn) {
            selectFormColor(colorBtn.getAttribute('data-color-choice'));
        }
    }

    function onSheetSubmit(event) {
        if (event.target && event.target.id === 'folderForm') {
            event.preventDefault();
            handleFolderFormSubmit();
        } else if (event.target && event.target.id === 'pinForm') {
            event.preventDefault();
            handlePinFormSubmit();
        } else if (event.target && event.target.id === 'tagAddForm') {
            event.preventDefault();
            var input = el.sheetBody.querySelector('#tagAddInput');
            addTagToCurrent(input ? input.value : '');
        }
    }

    function onSheetInput(event) {
        var target = event.target;
        if (!target) return;
        if (target.id === 'folderNameInput') {
            target.classList.remove('has-error');
            var error = el.sheetBody.querySelector('#folderNameError');
            if (error) error.textContent = '';
            return;
        }
        if (target.closest && target.closest('#pinForm')) {
            if (target.hasAttribute('data-pin-input')) {
                var digits = String(target.value || '').replace(/\D/g, '').slice(0, 4);
                if (target.value !== digits) target.value = digits;
            }
            target.classList.remove('has-error');
            var pinError = el.sheetBody.querySelector('#pinFormError');
            if (pinError) pinError.textContent = '';
        }
    }

    // ---------------------------------------------------------
    // 事件绑定
    // ---------------------------------------------------------

    function bindEvents() {
        // 搜索
        el.searchInput.addEventListener('input', function () {
            var value = el.searchInput.value;
            var hadQuery = normalizeQuery(ui.query).length > 0;
            var hasQuery = normalizeQuery(value).length > 0;
            ui.query = value;
            if (hasQuery && !hadQuery) {
                ui.activeFolder = 'all';
                el.folderStrip.scrollLeft = 0;
            }
            updateSearchClear();
            renderFolderStrip();
            if (hasQuery && !hadQuery) el.folderStrip.scrollLeft = 0;
            renderList();
        });

        el.clearSearchBtn.addEventListener('click', function () {
            ui.query = '';
            el.searchInput.value = '';
            updateSearchClear();
            renderFolderStrip();
            renderList();
            el.searchInput.focus();
        });

        // 分组标签
        el.folderStrip.addEventListener('click', function (event) {
            var btn = event.target.closest('button');
            if (!btn) return;

            if (btn.getAttribute('data-action') === 'new-folder') {
                openFolderForm(null, function (folder) {
                    ui.activeFolder = folder.id;
                    if (ui.query) {
                        ui.query = '';
                        el.searchInput.value = '';
                        updateSearchClear();
                    }
                    renderHome();
                    closeSheet();
                    scrollActiveChipIntoView();
                });
                return;
            }

            var folderId = btn.getAttribute('data-folder-id');
            if (!folderId) return;

            if (ui.query) {
                ui.query = '';
                el.searchInput.value = '';
                updateSearchClear();
            }
            ui.activeFolder = folderId;
            var keep = el.folderStrip.scrollLeft;
            renderFolderStrip({ scrollLeft: keep });
            renderList();
        });

        el.manageFoldersBtn.addEventListener('click', function () {
            openFolderManager();
        });

        el.settingsBtn.addEventListener('click', function () {
            openSettingsSheet();
        });

        // 便签卡片
        el.noteList.addEventListener('click', function (event) {
            var shareBtn = event.target.closest('[data-share-note]');
            if (shareBtn) {
                event.stopPropagation();
                openShareSheet(shareBtn.getAttribute('data-share-note'));
                return;
            }
            var card = event.target.closest('.note-card');
            if (!card) return;
            openEditor(card.getAttribute('data-note-id'));
        });

        el.noteList.addEventListener('keydown', function (event) {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            if (event.target.closest('[data-share-note]')) return;
            var card = event.target.closest('.note-card');
            if (!card) return;
            event.preventDefault();
            openEditor(card.getAttribute('data-note-id'));
        });

        // 空状态按钮
        el.emptyState.addEventListener('click', function (event) {
            var btn = event.target.closest('[data-empty-action]');
            if (!btn) return;
            var action = btn.getAttribute('data-empty-action');
            if (action === 'new-note') {
                createNote();
            } else if (action === 'clear-search') {
                ui.query = '';
                el.searchInput.value = '';
                updateSearchClear();
                renderFolderStrip();
                renderList();
            } else if (action === 'clear-filter') {
                state.settings.filterMode = 'all';
                persistNow();
                renderHome();
            }
        });

        el.listOptionsBtn.addEventListener('click', function () {
            openListOptionsSheet();
        });

        el.fabBtn.addEventListener('click', function () {
            createNote();
        });

        // 编辑页
        el.editorBackBtn.addEventListener('click', function () {
            flushSave();
            closeEditor();
        });

        el.editorTitle.addEventListener('input', function () {
            var note = currentNote();
            if (!note) return;
            note.title = el.editorTitle.value;
            note.updatedAt = Date.now();
            updateEditorMeta(note);
            scheduleSave();
        });

        el.editorTitle.addEventListener('keydown', function (event) {
            if (event.key === 'Enter' && !event.isComposing) {
                event.preventDefault();
                placeCaretAtStart(el.editorContent);
            }
        });

        el.editorContent.addEventListener('input', function () {
            syncFromEditor();
        });

        el.editorContent.addEventListener('paste', function (event) {
            var clipboard = event.clipboardData || window.clipboardData;
            if (!clipboard) return;
            var text = clipboard.getData('text/plain') || '';
            event.preventDefault();
            insertPlainText(text);
        });

        el.editorContent.addEventListener('drop', function (event) {
            var transfer = event.dataTransfer;
            if (!transfer) return;
            var text = transfer.getData('text/plain') || '';
            if (!text) return;
            event.preventDefault();
            // 将光标放到落点后再插入纯文本
            if (document.caretRangeFromPoint) {
                var range = document.caretRangeFromPoint(event.clientX, event.clientY);
                if (range && isNodeInEditor(range.startContainer)) {
                    setSelection(range);
                }
            }
            insertPlainText(text);
        });

        el.editorContent.addEventListener('click', onEditorClick);

        el.editorContent.addEventListener('click', function (event) {
            var target = event.target;
            if (target && target.tagName === 'IMG' && el.editorContent.contains(target)) {
                event.stopPropagation();
                openImagePopover(target);
            }
        });

        el.editorContent.addEventListener('keyup', saveSelectionRange);
        el.editorContent.addEventListener('mouseup', saveSelectionRange);

        document.addEventListener('selectionchange', function () {
            if (ui.view !== 'editor') return;
            var sel = window.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            var range = sel.getRangeAt(0);
            if (isNodeInEditor(range.startContainer) && isNodeInEditor(range.endContainer)) {
                savedRange = range.cloneRange();
                updateToolbarState();
                if (ui.fontSizeBarOpen) updateFontSizeBarState();
            }
        });

        el.editorPinBtn.addEventListener('click', togglePin);
        el.editorMoreBtn.addEventListener('pointerdown', function () {
            ui.pendingSelectionCapture = getSelectedShareContent();
        });
        el.editorMoreBtn.addEventListener('click', function () {
            closePopover();
            openNoteMenu();
        });
        el.editorFolderBtn.addEventListener('click', function () {
            closePopover();
            openFolderPicker();
        });

        el.editorAddTagBtn.addEventListener('click', function () {
            closePopover();
            openTagEditor();
        });

        // 工具栏（含字号条）
        el.editorToolbar.addEventListener('mousedown', function (event) {
            if (event.target.closest('button')) event.preventDefault();
        });

        el.editorToolbar.addEventListener('click', function (event) {
            var fsChoice = event.target.closest('[data-fontsize-choice]');
            if (fsChoice) {
                event.stopPropagation();
                applyFontSizeChoice(fsChoice.getAttribute('data-fontsize-choice'));
                return;
            }
            if (event.target.closest('[data-fontsize-close]')) {
                event.stopPropagation();
                closeFontSizeBar();
                return;
            }
            var btn = event.target.closest('.tool-btn');
            if (!btn) return;
            event.stopPropagation();
            handleToolbarAction(btn.getAttribute('data-action'));
        });

        el.editorToolbar.addEventListener('touchstart', function () {
            // 保持编辑器选区；不阻止滚动，因此这里不调用 preventDefault。
        }, { passive: true });

        // 段内查找与替换
        el.findInput.addEventListener('input', onFindQueryInput);
        el.findInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                findNext(event.shiftKey ? -1 : 1);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                closeFindBar(true);
            }
        });
        el.replaceInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                replaceCurrentFindMatch();
            } else if (event.key === 'Escape') {
                event.preventDefault();
                closeFindBar(true);
            }
        });
        el.findPrevBtn.addEventListener('click', function () { findNext(-1); });
        el.findNextBtn.addEventListener('click', function () { findNext(1); });
        el.findCloseBtn.addEventListener('click', function () { closeFindBar(true); });
        el.replaceOneBtn.addEventListener('click', replaceCurrentFindMatch);
        el.replaceAllBtn.addEventListener('click', replaceAllFindMatches);

        // 格式浮层
        el.formatPopover.addEventListener('mousedown', function (event) {
            event.preventDefault();
        });

        el.formatPopover.addEventListener('click', function (event) {
            event.stopPropagation();
            if (event.target.closest('[data-popover-close]')) {
                closePopover();
                restoreSelection();
                return;
            }
            var imageWidthBtn = event.target.closest('[data-image-width]');
            if (imageWidthBtn) {
                setSelectedImageWidth(imageWidthBtn.getAttribute('data-image-width'));
                return;
            }
            if (event.target.closest('[data-image-delete]')) {
                deleteSelectedImage();
                return;
            }
            var alignBtn = event.target.closest('[data-align]');
            if (alignBtn) {
                var alignCommand = alignBtn.getAttribute('data-align');
                closePopover();
                restoreSelection();
                try {
                    document.execCommand(alignCommand, false, null);
                } catch (e) {
                    // 忽略不支持的对齐命令
                }
                syncFromEditor();
                saveSelectionRange();
                updateToolbarState();
                return;
            }
            var styleBtn = event.target.closest('[data-style]');
            if (styleBtn) {
                var styleKey = styleBtn.getAttribute('data-style');
                closePopover();
                applyBlockStyle(styleKey);
                return;
            }
            var swatch = event.target.closest('[data-palette]');
            if (swatch) {
                var paletteKind = swatch.getAttribute('data-palette');
                var value = swatch.getAttribute('data-value');
                closePopover();
                applyPalette(paletteKind, value);
            }
        });

        document.addEventListener('click', function (event) {
            if (!ui.popover) return;
            if (event.target.closest('#formatPopover') || event.target.closest('[data-popover-trigger]')) return;
            closePopover();
        });

        // 底部面板
        el.sheetCloseBtn.addEventListener('click', closeSheet);
        el.sheetOverlay.addEventListener('click', function (event) {
            if (event.target === el.sheetOverlay) closeSheet();
        });
        el.sheetBody.addEventListener('click', onSheetClick);
        el.sheetBody.addEventListener('submit', onSheetSubmit);
        el.sheetBody.addEventListener('input', onSheetInput);

        // 浏览器环境下的备份文件选择
        el.importFileInput.addEventListener('change', function (event) {
            var file = event.target && event.target.files && event.target.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () {
                el.importFileInput.value = '';
                handleImportRaw(String(reader.result || ''));
            };
            reader.onerror = function () {
                el.importFileInput.value = '';
                showToast('读取备份文件失败');
            };
            reader.readAsText(file);
        });

        // 浏览器环境下的图片选择
        el.imageFileInput.addEventListener('change', onImageFileSelected);

        // 锁屏键盘（PIN）与密码输入
        el.pinKeypad.addEventListener('click', function (event) {
            var keyBtn = event.target.closest('[data-key]');
            if (!keyBtn) return;
            handlePinKey(keyBtn.getAttribute('data-key'));
        });

        el.lockPasswordInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                submitPasswordUnlock();
            }
        });

        el.lockPasswordSubmit.addEventListener('click', function () {
            submitPasswordUnlock();
        });

        el.lockPasswordToggle.addEventListener('click', function () {
            var showing = el.lockPasswordInput.type === 'text';
            el.lockPasswordInput.type = showing ? 'password' : 'text';
            el.lockPasswordToggle.setAttribute('aria-label', showing ? '显示密码' : '隐藏密码');
            el.lockPasswordInput.focus({ preventScroll: true });
        });

        el.lockBiometricAlt.addEventListener('click', function () {
            requestBiometricUnlock();
        });

        // 确认弹窗
        el.toast.addEventListener('click', function (event) {
            var actionBtn = event.target.closest('.toast-action');
            if (!actionBtn) return;
            var action = toastAction;
            toastAction = null;
            clearTimeout(toastTimer);
            el.toast.classList.remove('show');
            if (typeof action === 'function') action();
        });

        el.confirmCancelBtn.addEventListener('click', function () { closeConfirm(false); });
        el.confirmOkBtn.addEventListener('click', function () { closeConfirm(true); });
        el.confirmOverlay.addEventListener('click', function (event) {
            if (event.target === el.confirmOverlay) closeConfirm(false);
        });

        // 键盘（桌面预览 / 外接键盘）
        document.addEventListener('keydown', function (event) {
            if (ui.locked) {
                // 复杂密码模式下由密码输入框自行处理键盘输入
                if (state.settings.lockType === 'password') return;
                if (/^[0-9]$/.test(event.key)) {
                    event.preventDefault();
                    handlePinKey(event.key);
                    return;
                }
                if (event.key === 'Backspace') {
                    event.preventDefault();
                    handlePinKey('backspace');
                    return;
                }
                if (event.key === 'Enter' && lockState.pin.length === 4) {
                    event.preventDefault();
                    verifyLockPin();
                    return;
                }
                return;
            }
            if (event.key !== 'Escape') return;
            if (ui.confirm) {
                event.preventDefault();
                closeConfirm(false);
            } else if (ui.sheet) {
                event.preventDefault();
                closeSheet();
            } else if (ui.popover) {
                event.preventDefault();
                closePopover();
                restoreSelection();
            }
        });

        // 生命周期：离开页面前落盘
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'hidden') flushSave();
        });
        window.addEventListener('pagehide', function () {
            flushSave();
        });
        window.addEventListener('beforeunload', function () {
            flushSave();
        });
    }

    // ---------------------------------------------------------
    // Android 返回键：优先关闭弹层 / 退出编辑，否则交由原生退出
    // ---------------------------------------------------------

    window.__androidBack = function () {
        if (ui.locked) {
            return false;
        }
        if (ui.confirm) {
            closeConfirm(false);
            return true;
        }
        if (ui.sheet) {
            if (ui.sheet.kind === 'pin-form' && ui.form && ui.form.kind === 'pin' && ui.form.returnTo === 'settings') {
                var returnTop = ui.form.returnScroll || 0;
                ui.form = null;
                openSettingsSheet({ scrollTop: returnTop });
            } else {
                closeSheet();
            }
            return true;
        }
        if (ui.findOpen) {
            closeFindBar(true);
            return true;
        }
        if (ui.fontSizeBarOpen) {
            closeFontSizeBar();
            return true;
        }
        if (ui.popover) {
            closePopover();
            return true;
        }
        if (ui.view === 'editor') {
            flushSave();
            closeEditor();
            return true;
        }
        return false;
    };

    // ---------------------------------------------------------
    // 启动
    // ---------------------------------------------------------

    function init() {
        if (window.matchMedia) {
            systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');
            if (typeof systemDarkQuery.addEventListener === 'function') {
                systemDarkQuery.addEventListener('change', onSystemThemeChanged);
            } else if (typeof systemDarkQuery.addListener === 'function') {
                systemDarkQuery.addListener(onSystemThemeChanged);
            }
        }

        var loaded = loadState();
        var firstRun = !loaded;
        state = loaded || seedState();
        if (firstRun) persistNow();

        applyTheme();
        applyFontSize();

        if (nativeBridge && typeof nativeBridge.setScreenSecurity === 'function') {
            try { nativeBridge.setScreenSecurity(state.settings.screenSecurity !== false); } catch (e) { /* ignore */ }
        }

        purgeExpiredTrash();
        ensureLocalDailySnapshot();

        bindEvents();
        updateSearchClear();
        renderHome();
        syncInert();

        if (state.settings.lockEnabled) {
            showLockScreen(true);
        }

        try {
            document.execCommand('styleWithCSS', false, true);
            document.execCommand('defaultParagraphSeparator', false, 'p');
        } catch (e) {
            // 忽略
        }
    }

    init();
})();
