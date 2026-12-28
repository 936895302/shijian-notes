package com.shijian.notes;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.pdf.PdfDocument;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.text.Html;
import android.text.Layout;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.util.Base64;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * 拾笺：单 Activity + 本地 WebView 界面。
 * 界面资源全部打包在 assets/www 中，离线可用；便签数据保存在应用私有目录。
 */
public class MainActivity extends Activity {
    private static final String TAG = "ShijianNotes";
    private static final String START_URL = "file:///android_asset/www/index.html";
    private static final String DATA_FILE = "notes_data.json";
    private static final String BACKUP_FILE = "notes_data.backup.json";
    private static final String SNAPSHOT_DIR = "snapshots";
    private static final String IMAGE_DIR = "images";
    private static final String IMAGE_HOST = "shijian.local";
    private static final String IMAGE_URL_PREFIX = "https://shijian.local/images/";
    private static final String ACTION_NEW_NOTE = "com.shijian.notes.action.NEW_NOTE";

    private static final int MAX_DATA_BYTES = 32 * 1024 * 1024;
    private static final int MAX_IMAGE_BYTES = 720 * 1024;
    private static final int MAX_IMAGE_FALLBACK_BYTES = 1500 * 1024;
    private static final int MAX_ARCHIVE_IMAGE_BYTES = 12 * 1024 * 1024;
    private static final int MAX_ARCHIVE_TOTAL_IMAGE_BYTES = 80 * 1024 * 1024;
    private static final int MAX_ARCHIVE_IMAGE_COUNT = 500;
    private static final int AUTO_SNAPSHOT_KEEP = 7;
    private static final int PREIMPORT_SNAPSHOT_KEEP = 5;
    private static final int TEXT_EXPORT_MAX_BYTES = 16 * 1024 * 1024;

    private static final int REQ_EXPORT_BACKUP = 1001;
    private static final int REQ_IMPORT_BACKUP = 1002;
    private static final int REQ_PICK_IMAGE = 1003;
    private static final int REQ_EXPORT_TEXT = 1004;

    private static final String PREFS_NAME = "shijian_prefs";
    private static final String PREF_DARK_THEME = "dark_theme";
    private static final String PREF_SCREEN_SECURITY = "screen_security";

    private static final int LIGHT_BG_COLOR = Color.rgb(245, 239, 228);
    private static final int DARK_BG_COLOR = Color.rgb(21, 19, 15);

    private static final Pattern SNAPSHOT_NAME_PATTERN =
            Pattern.compile("^(auto|preimport|manual)-(\\d+)\\.json$");
    private static final Pattern SAFE_IMAGE_NAME_PATTERN =
            Pattern.compile("^[A-Za-z0-9][A-Za-z0-9._-]*$");

    private WebView webView;
    private FrameLayout rootView;
    private boolean darkTheme = false;
    private boolean screenSecurityEnabled = true;
    private boolean pageLoaded = false;

    private final Object dataLock = new Object();
    private final Object pickerLock = new Object();
    private final Object imageLock = new Object();

    private volatile boolean backupPickerActive = false;
    private volatile boolean imagePickerActive = false;
    private volatile boolean skipNextRelock = false;

    private String pendingBackupJson = null;
    private List<String> pendingBackupImages = new ArrayList<>();
    private String pendingImportText = null;
    private String pendingImageUrl = null;

    private String pendingTextExport = null;
    private String pendingTextExportMime = null;

    private boolean pendingNewNote = false;
    private String pendingSharedText = null;
    private final List<Uri> pendingSharedImages = new ArrayList<>();
    private volatile boolean sharedImageProcessing = false;

    // WebView 所见即所得导出（PDF / 长图）
    private WebView exportWebView = null;
    private FrameLayout exportOverlay = null;
    private boolean exportInProgress = false;
    private int exportSession = 0;
    private CancellationSignal exportCancelSignal = null;

    private volatile CancellationSignal biometricCancellationSignal = null;
    private volatile int biometricSession = 0;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 允许把 WebView 完整文档绘制到 Canvas，用于生成所见即所得的 PDF / 长图。
        WebView.enableSlowWholeDocumentDraw();

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        darkTheme = prefs.getBoolean(PREF_DARK_THEME, false);
        screenSecurityEnabled = prefs.getBoolean(PREF_SCREEN_SECURITY, true);
        if (screenSecurityEnabled) {
            getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        }

        rootView = new FrameLayout(this);
        webView = new WebView(this);
        int bgColor = darkTheme ? DARK_BG_COLOR : LIGHT_BG_COLOR;
        rootView.setBackgroundColor(bgColor);
        webView.setBackgroundColor(bgColor);
        rootView.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // 必须先 setContentView：Android 11+ 的 PhoneWindow.getInsetsController()
        // 会访问已创建的 DecorView，在 setContentView 之前调用会触发空指针。
        setContentView(rootView);
        configureWindow();

        configureWebView();
        handleIntent(getIntent());
        // 始终重新加载本地页面；便签内容保存在私有数据文件中，进程重建后自动恢复。
        webView.loadUrl(START_URL);
    }

    @SuppressWarnings("deprecation")
    private void configureWindow() {
        Window window = getWindow();
        window.getDecorView();
        int bgColor = darkTheme ? DARK_BG_COLOR : LIGHT_BG_COLOR;
        window.setStatusBarColor(bgColor);
        window.setNavigationBarColor(bgColor);
        if (Build.VERSION.SDK_INT >= 28) {
            window.setNavigationBarDividerColor(bgColor);
        }
        applySystemBarAppearance();
        window.getDecorView().post(this::applySystemBarAppearance);
    }

    @SuppressWarnings("deprecation")
    private void applySystemBarAppearance() {
        Window window = getWindow();
        if (window == null) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                if (darkTheme) {
                    controller.setSystemBarsAppearance(0, mask);
                } else {
                    controller.setSystemBarsAppearance(mask, mask);
                }
            }
        } else {
            int flags = 0;
            if (!darkTheme) {
                flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= 26) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            }
            window.getDecorView().setSystemUiVisibility(flags);
        }
    }

    @Override
    protected void onPostResume() {
        super.onPostResume();
        applySystemBarAppearance();
    }

    @Override
    protected void onStart() {
        super.onStart();
        skipNextRelock = false;
        if (webView != null && pageLoaded) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.__onAppShown){window.__onAppShown();}}catch(e){}})()", null);
        }
    }

    @Override
    protected void onStop() {
        boolean skip = backupPickerActive || imagePickerActive || skipNextRelock;
        skipNextRelock = false;
        if (!skip && webView != null && pageLoaded) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.__onAppHidden){window.__onAppHidden();}}catch(e){}})()", null);
        }
        super.onStop();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
        deliverPendingIntentActions();
    }

    @SuppressWarnings("deprecation")
    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (ACTION_NEW_NOTE.equals(action)) {
            pendingNewNote = true;
        } else if (Intent.ACTION_SEND.equals(action)) {
            if (type != null && type.startsWith("text/")) {
                String text = intent.getStringExtra(Intent.EXTRA_TEXT);
                if (text != null && !text.isEmpty()) {
                    pendingSharedText = text;
                }
            } else if (type != null && type.startsWith("image/")) {
                Uri uri = null;
                Object stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (stream instanceof Uri) uri = (Uri) stream;
                if (uri == null && intent.getClipData() != null && intent.getClipData().getItemCount() > 0) {
                    uri = intent.getClipData().getItemAt(0).getUri();
                }
                if (uri == null) uri = intent.getData();
                addPendingSharedImage(uri);
            }
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)
                && type != null && type.startsWith("image/")) {
            ClipData clip = intent.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount() && pendingSharedImages.size() < 10; i++) {
                    addPendingSharedImage(clip.getItemAt(i).getUri());
                }
            }
            if (pendingSharedImages.isEmpty()) {
                ArrayList<Uri> streams = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (streams != null) {
                    for (Uri uri : streams) addPendingSharedImage(uri);
                }
            }
        }
    }

    private void addPendingSharedImage(Uri uri) {
        if (uri != null && pendingSharedImages.size() < 10 && !pendingSharedImages.contains(uri)) {
            pendingSharedImages.add(uri);
        }
    }

    private void deliverPendingIntentActions() {
        if (webView == null || !pageLoaded) return;
        if (pendingSharedText != null) {
            String text = pendingSharedText;
            pendingSharedText = null;
            webView.evaluateJavascript(
                    "(function(){try{if(window.__receiveSharedText){window.__receiveSharedText("
                            + JSONObject.quote(text) + ");}}catch(e){}})()", null);
        }
        if (!pendingSharedImages.isEmpty() && !sharedImageProcessing) {
            sharedImageProcessing = true;
            final List<Uri> batch = new ArrayList<>(pendingSharedImages);
            pendingSharedImages.clear();
            new Thread(() -> {
                final List<String> urls = new ArrayList<>();
                for (Uri uri : batch) {
                    try {
                        String url = decodeAndSaveImage(uri);
                        if (url != null && !url.isEmpty()) urls.add(url);
                    } catch (Throwable t) {
                        Log.w(TAG, "Could not import shared image", t);
                    }
                }
                sharedImageProcessing = false;
                runOnUiThread(() -> {
                    if (urls.isEmpty()) {
                        Toast.makeText(MainActivity.this, "无法读取分享的图片", Toast.LENGTH_SHORT).show();
                    } else if (webView != null) {
                        webView.evaluateJavascript(
                                "(function(){try{if(window.__receiveSharedImages){window.__receiveSharedImages("
                                        + new JSONArray(urls).toString() + ");}}catch(e){}})()", null);
                    }
                    deliverPendingIntentActions();
                });
            }, "shijian-share-images").start();
        }
        if (pendingNewNote) {
            pendingNewNote = false;
            webView.evaluateJavascript(
                    "(function(){try{if(window.__openNewNote){window.__openNewNote();}}catch(e){}})()", null);
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= 33) {
            settings.setAlgorithmicDarkeningAllowed(false);
        } else if (Build.VERSION.SDK_INT >= 29) {
            settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        }

        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.addJavascriptInterface(new NativeBridge(), "NotesNative");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                Log.d(TAG, message.message() + " @" + message.lineNumber());
                return true;
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("file".equals(scheme) || "https".equals(scheme) && IMAGE_HOST.equals(uri.getHost())) {
                    return false;
                }
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    try {
                        skipNextRelock = true;
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException ignored) {
                        skipNextRelock = false;
                    }
                }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse intercepted = interceptImageRequest(request.getUrl());
                if (intercepted != null) return intercepted;
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                deliverPendingIntentActions();
            }
        });

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
    }

    private WebResourceResponse interceptImageRequest(Uri uri) {
        if (uri == null || !"https".equals(uri.getScheme()) || !IMAGE_HOST.equals(uri.getHost())) {
            return null;
        }
        String path = uri.getPath();
        if (path != null && path.startsWith("/images/")) {
            String name = path.substring("/images/".length());
            if (isSafeImageName(name)) {
                File file = new File(imagesDir(), name);
                if (file.isFile()) {
                    try {
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Cache-Control", "public, max-age=31536000, immutable");
                        return new WebResourceResponse("image/webp", null, 200, "OK",
                                headers, new FileInputStream(file));
                    } catch (IOException e) {
                        Log.w(TAG, "Could not open image " + name, e);
                    }
                }
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (exportInProgress) {
            cancelWysiwygExport(true);
            return;
        }
        if (webView == null || !pageLoaded) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return !!(window.__androidBack && window.__androidBack());}catch(e){return false;}})()",
                value -> {
                    if (!"true".equals(value)) {
                        finish();
                    }
                });
    }

    @Override
    protected void onPause() {
        if (webView != null && pageLoaded) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.__flushSave){window.__flushSave();}}catch(e){}})()", null);
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        cancelWysiwygExport(false);
        biometricSession++;
        CancellationSignal signal = biometricCancellationSignal;
        if (signal != null) {
            try {
                signal.cancel();
            } catch (Exception ignored) {
                // 忽略
            }
            biometricCancellationSignal = null;
        }
        if (webView != null) {
            webView.removeJavascriptInterface("NotesNative");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    // ---------------------------------------------------------
    // 系统文件选择器（备份 ZIP / 文本导出 / 导入 / 图片）
    // ---------------------------------------------------------

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_EXPORT_BACKUP) {
            backupPickerActive = false;
            final String json;
            final List<String> images;
            synchronized (pickerLock) {
                json = pendingBackupJson;
                images = pendingBackupImages;
                pendingBackupJson = null;
                pendingBackupImages = new ArrayList<>();
            }
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            if (json == null) return;
            final Uri uri = data.getData();
            new Thread(() -> {
                final boolean ok = writeBackupZip(uri, json, images);
                runOnUiThread(() -> {
                    if (!isFinishing()) {
                        Toast.makeText(MainActivity.this, ok ? "备份 ZIP 已导出" : "导出备份失败", Toast.LENGTH_SHORT).show();
                    }
                });
            }, "shijian-export").start();
            return;
        }

        if (requestCode == REQ_EXPORT_TEXT) {
            backupPickerActive = false;
            final String text;
            final String mime;
            synchronized (pickerLock) {
                text = pendingTextExport;
                mime = pendingTextExportMime;
                pendingTextExport = null;
                pendingTextExportMime = null;
            }
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            if (text == null) return;
            final Uri uri = data.getData();
            new Thread(() -> {
                boolean ok = false;
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out != null) {
                        out.write(text.getBytes(StandardCharsets.UTF_8));
                        out.flush();
                        ok = true;
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Text export failed", e);
                }
                final boolean result = ok;
                runOnUiThread(() -> {
                    if (!isFinishing()) {
                        Toast.makeText(MainActivity.this, result ? "文件已导出" : "导出文件失败", Toast.LENGTH_SHORT).show();
                    }
                });
            }, "shijian-export-text").start();
            return;
        }

        if (requestCode == REQ_IMPORT_BACKUP) {
            backupPickerActive = false;
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                notifyImport(false, "");
                return;
            }
            final Uri uri = data.getData();
            new Thread(() -> {
                final String text = readBackupFromUri(uri);
                if (text == null) {
                    runOnUiThread(() -> notifyImport(false, "读取备份文件失败"));
                    return;
                }
                synchronized (pickerLock) {
                    pendingImportText = text;
                }
                runOnUiThread(() -> notifyImport(true, ""));
            }, "shijian-import").start();
            return;
        }

        if (requestCode == REQ_PICK_IMAGE) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                imagePickerActive = false;
                return;
            }
            final Uri uri = data.getData();
            new Thread(() -> {
                String url = null;
                try {
                    url = decodeAndSaveImage(uri);
                } catch (Throwable t) {
                    Log.w(TAG, "Image decode failed", t);
                } finally {
                    imagePickerActive = false;
                }
                if (url == null || url.isEmpty()) {
                    runOnUiThread(() -> notifyImagePicked(false, "无法读取这张图片"));
                    return;
                }
                synchronized (imageLock) {
                    pendingImageUrl = url;
                }
                runOnUiThread(() -> notifyImagePicked(true, ""));
            }, "shijian-image").start();
        }
    }

    private File imagesDir() {
        File dir = new File(getFilesDir(), IMAGE_DIR);
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private File snapshotsDir() {
        File dir = new File(getFilesDir(), SNAPSHOT_DIR);
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private File shareCacheDir() {
        File dir = new File(getCacheDir(), "share");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private boolean isSafeImageName(String name) {
        return name != null && name.length() <= 96 && !name.contains("..")
                && SAFE_IMAGE_NAME_PATTERN.matcher(name).matches();
    }

    // ---------------------------------------------------------
    // ZIP 备份写入与读取
    // ---------------------------------------------------------

    private boolean writeBackupZip(Uri uri, String json, List<String> imageNames) {
        OutputStream rawOut;
        try {
            rawOut = getContentResolver().openOutputStream(uri, "wt");
        } catch (Exception e) {
            Log.w(TAG, "Could not open export destination", e);
            return false;
        }
        if (rawOut == null) return false;
        try (OutputStream os = rawOut;
             ZipOutputStream zos = new ZipOutputStream(os)) {
            zos.putNextEntry(new ZipEntry("backup.json"));
            zos.write(json.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();

            File dir = imagesDir();
            for (String name : imageNames) {
                if (!isSafeImageName(name)) continue;
                File file = new File(dir, name);
                if (!file.isFile() || file.length() <= 0 || file.length() > MAX_ARCHIVE_IMAGE_BYTES) continue;
                zos.putNextEntry(new ZipEntry("images/" + name));
                try (FileInputStream in = new FileInputStream(file)) {
                    byte[] buffer = new byte[32 * 1024];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        zos.write(buffer, 0, read);
                    }
                }
                zos.closeEntry();
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Could not write backup zip", e);
            return false;
        }
    }

    private String readBackupFromUri(Uri uri) {
        try (InputStream raw = getContentResolver().openInputStream(uri)) {
            if (raw == null) return null;
            BufferedInputStream in = new BufferedInputStream(raw);
            in.mark(8);
            byte[] head = new byte[4];
            int read = 0;
            while (read < 4) {
                int n = in.read(head, read, 4 - read);
                if (n < 0) break;
                read += n;
            }
            in.reset();
            boolean isZip = read == 4 && head[0] == 'P' && head[1] == 'K'
                    && (head[2] == 3 || head[2] == 5 || head[2] == 7);
            if (isZip) {
                return extractBackupZip(in);
            }
            return readLimitedText(in, MAX_DATA_BYTES);
        } catch (Exception e) {
            Log.w(TAG, "Could not read backup", e);
            return null;
        }
    }

    private String readLimitedText(InputStream in, int maxBytes) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[32 * 1024];
            int total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) return null;
                out.write(buffer, 0, read);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    private String extractBackupZip(InputStream input) {
        ZipInputStream zis = new ZipInputStream(input);
        String backupJson = null;
        long totalImageBytes = 0;
        int imageCount = 0;
        byte[] buffer = new byte[32 * 1024];
        File dir = imagesDir();
        try {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                String name = entry.getName();
                if (entry.isDirectory() || name == null) {
                    zis.closeEntry();
                    continue;
                }
                if ("backup.json".equals(name)) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    int total = 0;
                    int read;
                    while ((read = zis.read(buffer)) != -1) {
                        total += read;
                        if (total > MAX_DATA_BYTES) return null;
                        out.write(buffer, 0, read);
                    }
                    backupJson = new String(out.toByteArray(), StandardCharsets.UTF_8);
                } else if (name.startsWith("images/") && name.indexOf('/', 7) == -1) {
                    String imageName = name.substring(7);
                    if (!isSafeImageName(imageName)) return null;
                    if (++imageCount > MAX_ARCHIVE_IMAGE_COUNT) return null;
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    int total = 0;
                    int read;
                    while ((read = zis.read(buffer)) != -1) {
                        total += read;
                        totalImageBytes += read;
                        if (total > MAX_ARCHIVE_IMAGE_BYTES || totalImageBytes > MAX_ARCHIVE_TOTAL_IMAGE_BYTES) {
                            return null;
                        }
                        out.write(buffer, 0, read);
                    }
                    if (total > 0) {
                        writeBytesAtomic(new File(dir, imageName), out.toByteArray());
                    }
                }
                zis.closeEntry();
            }
        } catch (Exception e) {
            Log.w(TAG, "Could not extract backup zip", e);
            return null;
        }
        return backupJson;
    }

    // ---------------------------------------------------------
    // 快照（每日自动 / 导入前自动）
    // ---------------------------------------------------------

    private void ensureDailySnapshot(File primary) {
        if (primary == null || !primary.isFile()) return;
        String today = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date());
        File dir = snapshotsDir();
        File[] files = dir.listFiles();
        boolean hasToday = false;
        if (files != null) {
            for (File file : files) {
                Matcher matcher = SNAPSHOT_NAME_PATTERN.matcher(file.getName());
                if (!matcher.matches()) continue;
                if (!"auto".equals(matcher.group(1))) continue;
                long ts = parseLong(matcher.group(2));
                if (ts > 0 && today.equals(new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date(ts)))) {
                    hasToday = true;
                    break;
                }
            }
        }
        if (!hasToday) {
            try {
                byte[] bytes = readFileBytes(primary, MAX_DATA_BYTES);
                if (bytes != null && bytes.length > 0) {
                    File target = new File(dir, "auto-" + System.currentTimeMillis() + ".json");
                    writeBytesAtomic(target, bytes);
                }
            } catch (Exception e) {
                Log.w(TAG, "Could not create daily snapshot", e);
            }
        }
        pruneSnapshots("auto-", AUTO_SNAPSHOT_KEEP);
    }

    private void pruneSnapshots(String prefix, int keep) {
        File dir = snapshotsDir();
        File[] files = dir.listFiles();
        if (files == null) return;
        List<File> matching = new ArrayList<>();
        for (File file : files) {
            Matcher matcher = SNAPSHOT_NAME_PATTERN.matcher(file.getName());
            if (matcher.matches() && (prefix + matcher.group(1) + "-").equals(prefix)) {
                matching.add(file);
            }
        }
        Collections.sort(matching, new Comparator<File>() {
            @Override
            public int compare(File a, File b) {
                return Long.compare(snapshotTimestamp(b.getName()), snapshotTimestamp(a.getName()));
            }
        });
        for (int i = keep; i < matching.size(); i++) {
            //noinspection ResultOfMethodCallIgnored
            matching.get(i).delete();
        }
    }

    private long snapshotTimestamp(String name) {
        Matcher matcher = SNAPSHOT_NAME_PATTERN.matcher(name == null ? "" : name);
        if (matcher.matches()) return parseLong(matcher.group(2));
        return 0;
    }

    private long parseLong(String value) {
        try {
            return Long.parseLong(value);
        } catch (Exception e) {
            return 0;
        }
    }

    // ---------------------------------------------------------
    // 图片压缩：EXIF 旋转、缩放、WebP 编码，保存到私有目录
    // ---------------------------------------------------------

    @SuppressWarnings("deprecation")
    private String decodeAndSaveImage(Uri uri) throws IOException {
        int orientation = ExifInterface.ORIENTATION_NORMAL;
        try (InputStream exifStream = getContentResolver().openInputStream(uri)) {
            if (exifStream != null) {
                ExifInterface exif = new ExifInterface(exifStream);
                orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            }
        } catch (Exception e) {
            Log.d(TAG, "EXIF read skipped: " + e.getMessage());
        }

        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("No image stream");
            BitmapFactory.decodeStream(in, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            throw new IOException("Invalid image dimensions");
        }

        int longest = Math.max(bounds.outWidth, bounds.outHeight);
        int sampleSize = 1;
        while (longest / sampleSize > 1920) sampleSize *= 2;

        BitmapFactory.Options decodeOptions = new BitmapFactory.Options();
        decodeOptions.inSampleSize = sampleSize;
        decodeOptions.inPreferredConfig = Bitmap.Config.ARGB_8888;
        Bitmap decoded;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("No image stream");
            decoded = BitmapFactory.decodeStream(in, null, decodeOptions);
        }
        if (decoded == null) throw new IOException("Bitmap decode failed");

        Bitmap oriented = applyExifOrientation(decoded, orientation);
        if (oriented != decoded) decoded.recycle();

        Bitmap current = scaleToMaxSide(oriented, 1280);
        if (current != oriented) oriented.recycle();

        int[] maxSides = {1280, 1080, 900, 720};
        int[] qualities = {82, 72, 64, 58};
        Bitmap.CompressFormat format = Build.VERSION.SDK_INT >= 30
                ? Bitmap.CompressFormat.WEBP_LOSSY : Bitmap.CompressFormat.WEBP;
        byte[] bestBytes = null;

        try {
            for (int i = 0; i < maxSides.length; i++) {
                if (Math.max(current.getWidth(), current.getHeight()) > maxSides[i]) {
                    Bitmap scaled = scaleToMaxSide(current, maxSides[i]);
                    if (scaled != current) {
                        current.recycle();
                        current = scaled;
                    }
                }
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                boolean ok = current.compress(format, qualities[i], baos);
                if (!ok || baos.size() == 0) continue;
                byte[] bytes = baos.toByteArray();
                if (bytes.length <= MAX_IMAGE_BYTES) {
                    bestBytes = bytes;
                    break;
                }
                bestBytes = bytes;
            }
        } finally {
            if (current != null && !current.isRecycled()) current.recycle();
        }

        if (bestBytes == null || bestBytes.length == 0 || bestBytes.length > MAX_IMAGE_FALLBACK_BYTES) {
            throw new IOException("Image too large after compression");
        }

        String name = "img_" + Long.toString(System.currentTimeMillis(), 36) + "_"
                + UUID.randomUUID().toString().replace("-", "").substring(0, 8) + ".webp";
        File target = new File(imagesDir(), name);
        if (!writeBytesAtomic(target, bestBytes)) {
            throw new IOException("Could not save image");
        }
        return IMAGE_URL_PREFIX + name;
    }

    private Bitmap scaleToMaxSide(Bitmap source, int maxSide) {
        int width = source.getWidth();
        int height = source.getHeight();
        int longest = Math.max(width, height);
        if (longest <= maxSide) return source;
        float scale = maxSide / (float) longest;
        int newWidth = Math.max(1, Math.round(width * scale));
        int newHeight = Math.max(1, Math.round(height * scale));
        return Bitmap.createScaledBitmap(source, newWidth, newHeight, true);
    }

    private Bitmap applyExifOrientation(Bitmap bitmap, int orientation) {
        Matrix matrix = new Matrix();
        switch (orientation) {
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
                matrix.setScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_180:
                matrix.setRotate(180);
                break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL:
                matrix.setRotate(180);
                matrix.postScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_TRANSPOSE:
                matrix.setRotate(90);
                matrix.postScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_90:
                matrix.setRotate(90);
                break;
            case ExifInterface.ORIENTATION_TRANSVERSE:
                matrix.setRotate(-90);
                matrix.postScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_270:
                matrix.setRotate(-90);
                break;
            default:
                return bitmap;
        }
        try {
            Bitmap transformed = Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), matrix, true);
            return transformed != null ? transformed : bitmap;
        } catch (Throwable t) {
            Log.w(TAG, "Could not rotate bitmap", t);
            return bitmap;
        }
    }

    // ---------------------------------------------------------
    // 回调到网页层（必须运行在 UI 线程）
    // ---------------------------------------------------------

    private void notifyImport(boolean success, String message) {
        evaluateJsCallback("__onImportReady", success, message, null);
    }

    private void notifyImagePicked(boolean success, String message) {
        evaluateJsCallback("__onImagePicked", success, message, null);
    }

    private void notifyBiometricResult(boolean success, String message, boolean canceled) {
        evaluateJsCallback("__onBiometricResult", success, message, canceled);
    }

    private void evaluateJsCallback(String functionName, boolean success, String message, Boolean canceled) {
        if (webView == null) return;
        StringBuilder js = new StringBuilder();
        js.append("(function(){try{if(window.").append(functionName).append("){window.")
                .append(functionName).append("(").append(success)
                .append(",").append(JSONObject.quote(message == null ? "" : message));
        if (canceled != null) {
            js.append(",").append(canceled.booleanValue());
        }
        js.append(");}}catch(e){}})()");
        webView.evaluateJavascript(js.toString(), null);
    }

    // ---------------------------------------------------------
    // 系统栏 / 防截屏 / 主题切换
    // ---------------------------------------------------------

    private void applyAppTheme(boolean dark) {
        darkTheme = dark;
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(PREF_DARK_THEME, dark).apply();
        int bgColor = dark ? DARK_BG_COLOR : LIGHT_BG_COLOR;
        if (rootView != null) rootView.setBackgroundColor(bgColor);
        if (webView != null) webView.setBackgroundColor(bgColor);
        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(bgColor);
            window.setNavigationBarColor(bgColor);
            if (Build.VERSION.SDK_INT >= 28) {
                window.setNavigationBarDividerColor(bgColor);
            }
        }
        applySystemBarAppearance();
    }

    private void applyScreenSecurity(boolean enabled) {
        screenSecurityEnabled = enabled;
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(PREF_SCREEN_SECURITY, enabled).apply();
        Window window = getWindow();
        if (window != null) {
            if (enabled) {
                window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        }
    }

    // ---------------------------------------------------------
    // WebView 所见即所得导出（PDF / 长图）：复用 App 的 HTML + styles.css
    // ---------------------------------------------------------

    private String activeExportHtml = null;
    private String activeExportTitle = null;
    private String activeExportSuggestedName = null;
    private String activeExportMode = null;
    private File activeExportHtmlFile = null;

    private void closeExportWebView() {
        if (activeExportHtmlFile != null) {
            //noinspection ResultOfMethodCallIgnored
            activeExportHtmlFile.delete();
            activeExportHtmlFile = null;
        }
        if (exportWebView != null) {
            try {
                exportWebView.stopLoading();
            } catch (Exception ignored) {
                // 忽略
            }
            if (exportWebView.getParent() instanceof ViewGroup) {
                ((ViewGroup) exportWebView.getParent()).removeView(exportWebView);
            }
            try {
                exportWebView.destroy();
            } catch (Exception ignored) {
                // 忽略
            }
            exportWebView = null;
        }
        if (exportOverlay != null) {
            if (exportOverlay.getParent() instanceof ViewGroup) {
                ((ViewGroup) exportOverlay.getParent()).removeView(exportOverlay);
            }
            exportOverlay = null;
        }
        exportCancelSignal = null;
    }

    private void cancelWysiwygExport(boolean notifyUser) {
        if (!exportInProgress && exportWebView == null && exportOverlay == null) return;
        exportSession++;
        exportInProgress = false;
        activeExportHtml = null;
        CancellationSignal signal = exportCancelSignal;
        if (signal != null) {
            try {
                signal.cancel();
            } catch (Exception ignored) {
                // 忽略
            }
        }
        closeExportWebView();
        if (notifyUser && !isFinishing()) {
            Toast.makeText(this, "已取消生成分享文件", Toast.LENGTH_SHORT).show();
        }
    }

    private void startWysiwygExport(String html, String title, String suggestedName, String mode) {
        if (rootView == null || html == null) return;
        if (exportInProgress) {
            Toast.makeText(this, "正在生成分享文件，请稍候", Toast.LENGTH_SHORT).show();
            return;
        }
        exportSession++;
        final int session = exportSession;
        exportInProgress = true;
        activeExportHtml = html;
        activeExportTitle = title;
        activeExportSuggestedName = suggestedName;
        activeExportMode = mode;
        cleanShareCache();

        File htmlFile = new File(shareCacheDir(), "export-" + session + ".html");
        String preparedHtml = html;
        if (preparedHtml.contains("<head>")) {
            preparedHtml = preparedHtml.replaceFirst("<head>",
                    "<head><base href=\"file:///android_asset/www/\">");
        }
        try {
            if (!writeBytesAtomic(htmlFile, preparedHtml.getBytes(StandardCharsets.UTF_8))) {
                throw new IOException("Could not prepare export HTML");
            }
        } catch (Throwable t) {
            Log.w(TAG, "Could not write export HTML", t);
            exportInProgress = false;
            activeExportHtml = null;
            Toast.makeText(this, "生成分享文件失败", Toast.LENGTH_SHORT).show();
            return;
        }
        activeExportHtmlFile = htmlFile;

        int bg = shareBackgroundColor();
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(bg);
        TextView label = new TextView(this);
        label.setText("pdf".equals(mode) ? "正在生成 PDF…" : "正在生成长图…");
        label.setTextColor(shareTextColor());
        label.setTextSize(16f);
        label.setGravity(Gravity.CENTER);
        overlay.addView(label, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebView wv = new WebView(this);
        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= 33) {
            settings.setAlgorithmicDarkeningAllowed(false);
        } else if (Build.VERSION.SDK_INT >= 29) {
            settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        }
        wv.setBackgroundColor(bg);
        wv.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse intercepted = interceptImageRequest(request.getUrl());
                if (intercepted != null) return intercepted;
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pollExportReady(view, session, 0);
            }
        });

        exportWebView = wv;
        exportOverlay = overlay;
        rootView.addView(wv, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        rootView.addView(overlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        wv.loadUrl(Uri.fromFile(htmlFile).toString());
    }

    private int parseIntSafe(String value, int fallback) {
        try {
            return Integer.parseInt(value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private void pollExportReady(final WebView wv, final int session, final int attempt) {
        if (session != exportSession || exportWebView != wv) return;
        if (attempt > 80) {
            failWysiwygExport(session, "页面加载超时");
            return;
        }
        wv.evaluateJavascript(
                "(function(){var e=document.querySelector('.export-view');"
                        + "var h=e?Math.ceil(e.getBoundingClientRect().height):Math.ceil(document.body.scrollHeight);"
                        + "var w=window.innerWidth;"
                        + "return (window.__exportReady?1:0)+'|'+h+'|'+w;})()",
                value -> {
                    if (session != exportSession || exportWebView != wv) return;
                    String decoded = value == null ? "" : value;
                    try {
                        Object parsed = new JSONTokener(decoded).nextValue();
                        if (parsed instanceof String) decoded = (String) parsed;
                    } catch (Exception ignored) {
                        // 使用原始值
                    }
                    String[] parts = decoded.split("\\|");
                    if (parts.length >= 3 && "1".equals(parts[0])) {
                        int height = parseIntSafe(parts[1], 0);
                        int width = parseIntSafe(parts[2], 0);
                        if (height > 0 && width > 0) {
                            beginWysiwygCapture(session, width, height);
                            return;
                        }
                    }
                    wv.postDelayed(() -> pollExportReady(wv, session, attempt + 1), 80);
                });
    }

    private void beginWysiwygCapture(final int session, final int cssWidth, final int cssHeight) {
        final WebView wv = exportWebView;
        if (session != exportSession || wv == null) return;
        int widthPx = wv.getWidth();
        if (widthPx <= 0 && rootView != null) widthPx = rootView.getWidth();
        if (widthPx <= 0) widthPx = 1080;
        final int safeCssWidth = Math.max(280, cssWidth);
        long viewHeightLong = Math.round(cssHeight * (widthPx / (float) safeCssWidth));
        if (viewHeightLong < 100) viewHeightLong = 100;
        if (viewHeightLong > 32000) {
            failWysiwygExport(session, "内容过长，无法生成导出文件");
            return;
        }
        wv.setLayoutParams(new FrameLayout.LayoutParams(widthPx, (int) viewHeightLong));
        wv.requestLayout();
        final int finalWidthPx = widthPx;
        wv.postDelayed(() -> {
            if (session != exportSession || exportWebView != wv) return;
            generateWysiwygPdf(session, safeCssWidth, cssHeight, finalWidthPx);
        }, 180);
    }

    private void generateWysiwygPdf(final int session, int cssWidth, int cssHeight, int widthPx) {
        final WebView wv = exportWebView;
        if (session != exportSession || wv == null) return;
        try {
            if ("pdf".equals(activeExportMode)) {
                String fileName = sanitizeFileName(activeExportSuggestedName, "shijian-note.pdf");
                if (!fileName.toLowerCase().endsWith(".pdf")) fileName = fileName + ".pdf";
                final String finalName = fileName;
                File target = new File(shareCacheDir(), finalName);
                createPdfFromExportWebView(wv, target, widthPx, cssWidth, cssHeight);
                final String title = activeExportTitle;
                closeExportWebView();
                exportInProgress = false;
                activeExportHtml = null;
                launchFileShare(shareUri(finalName), "application/pdf", title, finalName);
            } else {
                File intermediate = new File(shareCacheDir(), "wysiwyg-" + session + ".pdf");
                createPdfFromExportWebView(wv, intermediate, widthPx, cssWidth, cssHeight);
                final String title = activeExportTitle;
                new Thread(() -> {
                    try {
                        List<File> files = rasterizePdfToImages(intermediate, title);
                        //noinspection ResultOfMethodCallIgnored
                        intermediate.delete();
                        if (files.isEmpty()) throw new IOException("No image generated");
                        final List<Uri> uris = new ArrayList<>();
                        for (File file : files) {
                            if (isFinishing()) return;
                            uris.add(shareUri(file.getName()));
                        }
                        final String displayName = files.size() > 1 ? "拾笺长图" : files.get(0).getName();
                        runOnUiThread(() -> {
                            if (session != exportSession) return;
                            closeExportWebView();
                            exportInProgress = false;
                            activeExportHtml = null;
                            launchMultipleFileShare(uris, "image/jpeg", title, displayName);
                        });
                    } catch (Throwable t) {
                        Log.w(TAG, "Could not rasterize long image", t);
                        runOnUiThread(() -> failWysiwygExport(session, "生成长图失败"));
                    }
                }, "shijian-wysiwyg-image").start();
            }
        } catch (Throwable t) {
            Log.w(TAG, "Could not render WebView export", t);
            failWysiwygExport(session, "pdf".equals(activeExportMode) ? "生成 PDF 失败" : "生成长图失败");
        }
    }

    private void createPdfFromExportWebView(WebView wv, File target, int widthPx, int cssWidth, int cssHeight) throws IOException {
        final int pageWidthPt = Math.max(120, Math.round(cssWidth * 72f / 96f));
        final int maxPageCssHeight = 8000;
        PdfDocument document = new PdfDocument();
        try {
            int startCss = 0;
            int pageNumber = 1;
            int safeHeight = Math.max(1, cssHeight);
            while (true) {
                int remaining = safeHeight - startCss;
                int pageCssHeight = Math.min(maxPageCssHeight, Math.max(1, remaining));
                boolean lastPage = startCss + pageCssHeight >= safeHeight;
                int contentHeightPt = Math.max(20, Math.round(pageCssHeight * 72f / 96f));
                int pageHeightPt = contentHeightPt + (lastPage ? Math.round(24 * 72f / 96f) : 0);

                PdfDocument.PageInfo info = new PdfDocument.PageInfo.Builder(
                        pageWidthPt, pageHeightPt, pageNumber).create();
                PdfDocument.Page page = document.startPage(info);
                Canvas canvas = page.getCanvas();
                canvas.drawColor(shareBackgroundColor());

                canvas.save();
                canvas.clipRect(0, 0, pageWidthPt, contentHeightPt);
                float scale = pageWidthPt / (float) widthPx;
                canvas.scale(scale, scale);
                float offsetPx = startCss * (widthPx / (float) cssWidth);
                canvas.translate(0, -offsetPx);
                wv.draw(canvas);
                canvas.restore();

                document.finishPage(page);
                if (lastPage) break;
                startCss += pageCssHeight;
                pageNumber++;
            }
            try (FileOutputStream out = new FileOutputStream(target)) {
                document.writeTo(out);
            }
        } finally {
            document.close();
        }
        if (!target.isFile() || target.length() == 0) {
            throw new IOException("PDF output is empty");
        }
    }

    private List<File> rasterizePdfToImages(File pdfFile, String title) throws IOException {
        String rawTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "便签";
        String stem = sanitizeFileName("shijian-" + rawTitle, "shijian-note");
        stem = stem.replaceAll("[.\\s]+$", "");
        if (stem.isEmpty()) stem = "shijian-note";

        List<File> files = new ArrayList<>();
        try (ParcelFileDescriptor pfd = ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer renderer = new PdfRenderer(pfd)) {
            int pageCount = renderer.getPageCount();
            if (pageCount <= 0) throw new IOException("Empty PDF");
            int firstPageWidth;
            try (PdfRenderer.Page first = renderer.openPage(0)) {
                firstPageWidth = first.getWidth();
            }
            int targetWidthPx = firstPageWidth <= 450 ? 900
                    : Math.min(1600, Math.round(firstPageWidth * 2.2f));
            int maxChunkPx = Math.max(2400, Math.round(5_400_000f / targetWidthPx));

            int totalChunks = 0;
            for (int i = 0; i < pageCount; i++) {
                try (PdfRenderer.Page page = renderer.openPage(i)) {
                    float scale = targetWidthPx / (float) page.getWidth();
                    int fullHeightPx = Math.round(page.getHeight() * scale);
                    totalChunks += Math.max(1, (int) Math.ceil(fullHeightPx / (double) maxChunkPx));
                }
            }

            int chunkIndex = 0;
            for (int i = 0; i < pageCount; i++) {
                try (PdfRenderer.Page page = renderer.openPage(i)) {
                    float scale = targetWidthPx / (float) page.getWidth();
                    int fullHeightPx = Math.round(page.getHeight() * scale);
                    int chunks = Math.max(1, (int) Math.ceil(fullHeightPx / (double) maxChunkPx));
                    for (int c = 0; c < chunks; c++) {
                        int offsetY = c * maxChunkPx;
                        int chunkHeight = Math.min(maxChunkPx, fullHeightPx - offsetY);
                        if (chunkHeight <= 0) continue;

                        Bitmap bitmap = Bitmap.createBitmap(targetWidthPx, chunkHeight, Bitmap.Config.ARGB_8888);
                        try {
                            Canvas canvas = new Canvas(bitmap);
                            canvas.drawColor(shareBackgroundColor());
                            Matrix matrix = new Matrix();
                            matrix.setScale(scale, scale);
                            matrix.postTranslate(0, -offsetY);
                            page.render(bitmap, new Rect(0, 0, targetWidthPx, chunkHeight),
                                    matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);

                            String fileName = totalChunks > 1
                                    ? stem + "-" + (chunkIndex + 1) + ".jpg" : stem + ".jpg";
                            File outFile = new File(shareCacheDir(), fileName);
                            try (FileOutputStream out = new FileOutputStream(outFile)) {
                                if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 92, out)) {
                                    throw new IOException("JPEG compression failed");
                                }
                            }
                            files.add(outFile);
                            chunkIndex++;
                        } finally {
                            bitmap.recycle();
                        }
                    }
                }
            }
        }
        return files;
    }

    private String extractBodyForFallback(String html) {
        if (html == null) return "";
        Matcher matcher = Pattern.compile("<body[^>]*>([\\s\\S]*)</body>", Pattern.CASE_INSENSITIVE).matcher(html);
        String body = matcher.find() ? matcher.group(1) : html;
        body = body.replaceAll("(?is)<script[^>]*>.*?</script>", "");
        return body;
    }

    private void fallbackWysiwygExport(final int session, final String html,
                                       final String title, final String suggestedName, final String mode) {
        String body = extractBodyForFallback(html);
        if ("pdf".equals(mode)) {
            new Thread(() -> {
                try {
                    cleanShareCache();
                    String fileName = sanitizeFileName(suggestedName, "shijian-note.pdf");
                    if (!fileName.toLowerCase().endsWith(".pdf")) fileName = fileName + ".pdf";
                    final String finalName = fileName;
                    File target = new File(shareCacheDir(), finalName);
                    if (!generatePdfToFile(body, target)) throw new IOException("Fallback PDF failed");
                    runOnUiThread(() -> {
                        if (session != exportSession || isFinishing()) return;
                        exportInProgress = false;
                        Toast.makeText(MainActivity.this, "已使用兼容模式生成 PDF", Toast.LENGTH_SHORT).show();
                        launchFileShare(shareUri(finalName), "application/pdf", title, finalName);
                    });
                } catch (Throwable t) {
                    Log.w(TAG, "Fallback PDF failed", t);
                    runOnUiThread(() -> {
                        if (session != exportSession) return;
                        exportInProgress = false;
                        Toast.makeText(MainActivity.this, "生成 PDF 失败", Toast.LENGTH_SHORT).show();
                    });
                }
            }, "shijian-fallback-pdf").start();
        } else {
            new Thread(() -> {
                try {
                    final List<File> files = generateNoteImages(body, title);
                    if (files.isEmpty()) throw new IOException("Fallback image failed");
                    final List<Uri> uris = new ArrayList<>();
                    for (File file : files) uris.add(shareUri(file.getName()));
                    final String displayName = files.size() > 1 ? "拾笺长图" : files.get(0).getName();
                    runOnUiThread(() -> {
                        if (session != exportSession || isFinishing()) return;
                        exportInProgress = false;
                        Toast.makeText(MainActivity.this, "已使用兼容模式生成长图", Toast.LENGTH_SHORT).show();
                        launchMultipleFileShare(uris, "image/jpeg", title, displayName);
                    });
                } catch (Throwable t) {
                    Log.w(TAG, "Fallback long image failed", t);
                    runOnUiThread(() -> {
                        if (session != exportSession) return;
                        exportInProgress = false;
                        Toast.makeText(MainActivity.this, "生成长图失败", Toast.LENGTH_SHORT).show();
                    });
                }
            }, "shijian-fallback-image").start();
        }
    }

    private void failWysiwygExport(final int session, final String reason) {
        if (session != exportSession) return;
        final String html = activeExportHtml;
        final String title = activeExportTitle;
        final String suggestedName = activeExportSuggestedName;
        final String mode = activeExportMode;
        exportSession++;
        final int fallbackSession = exportSession;
        closeExportWebView();
        activeExportHtml = null;
        if (html != null && !isFinishing()) {
            fallbackWysiwygExport(fallbackSession, html, title, suggestedName, mode);
        } else {
            exportInProgress = false;
            if (!isFinishing()) {
                Toast.makeText(this, reason != null ? reason : "生成分享文件失败", Toast.LENGTH_SHORT).show();
            }
        }
    }

    // ---------------------------------------------------------
    // 分享文件生成：HTML / PDF / 长图
    // ---------------------------------------------------------

    private Uri shareUri(String fileName) {
        return new Uri.Builder()
                .scheme("content")
                .authority(ShareFileProvider.AUTHORITY)
                .appendPath(fileName)
                .build();
    }

    private void cleanShareCache() {
        File[] oldFiles = shareCacheDir().listFiles();
        if (oldFiles != null) {
            for (File old : oldFiles) {
                //noinspection ResultOfMethodCallIgnored
                old.delete();
            }
        }
    }

    private void launchFileShare(Uri uri, String mime, String title, String displayName) {
        String safeTitle = (title != null && !title.isEmpty()) ? title : "便签";
        try {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
            send.putExtra(Intent.EXTRA_TITLE, safeTitle);
            send.setClipData(ClipData.newUri(getContentResolver(), displayName, uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "分享便签");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            skipNextRelock = true;
            startActivity(chooser);
        } catch (Exception e) {
            skipNextRelock = false;
            Log.w(TAG, "Could not launch file share", e);
            Toast.makeText(this, "无法分享文件", Toast.LENGTH_SHORT).show();
        }
    }

    private void launchMultipleFileShare(List<Uri> uris, String mime, String title, String displayName) {
        if (uris == null || uris.isEmpty()) return;
        if (uris.size() == 1) {
            launchFileShare(uris.get(0), mime, title, displayName);
            return;
        }
        String safeTitle = (title != null && !title.isEmpty()) ? title : "便签";
        try {
            Intent send = new Intent(Intent.ACTION_SEND_MULTIPLE);
            send.setType(mime);
            send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, new ArrayList<>(uris));
            send.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
            send.putExtra(Intent.EXTRA_TITLE, safeTitle);
            ClipData clip = ClipData.newUri(getContentResolver(), displayName, uris.get(0));
            for (int i = 1; i < uris.size(); i++) {
                clip.addItem(new ClipData.Item(uris.get(i)));
            }
            send.setClipData(clip);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "分享便签");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            skipNextRelock = true;
            startActivity(chooser);
        } catch (Exception e) {
            skipNextRelock = false;
            Log.w(TAG, "Could not launch multiple file share", e);
            Toast.makeText(this, "无法分享图片", Toast.LENGTH_SHORT).show();
        }
    }

    private String embedImagesInHtml(String html) {
        if (html == null) return "";
        Pattern pattern = Pattern.compile("https://shijian\\.local/images/([A-Za-z0-9._-]+)(?:\\?[^\"'\\s)<>]*)?");
        Matcher matcher = pattern.matcher(html);
        StringBuffer sb = new StringBuffer();
        int embedded = 0;
        long totalBytes = 0;
        while (matcher.find() && embedded < 40) {
            String name = matcher.group(1);
            if (!isSafeImageName(name)) continue;
            byte[] bytes = readFileBytes(new File(imagesDir(), name), MAX_ARCHIVE_IMAGE_BYTES);
            if (bytes == null || bytes.length == 0) continue;
            if (totalBytes + bytes.length > 40L * 1024 * 1024) break;
            totalBytes += bytes.length;
            String lower = name.toLowerCase();
            String mime = lower.endsWith(".png") ? "image/png"
                    : (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) ? "image/jpeg" : "image/webp";
            String data = "data:" + mime + ";base64," + Base64.encodeToString(bytes, Base64.NO_WRAP);
            matcher.appendReplacement(sb, Matcher.quoteReplacement(data));
            embedded++;
        }
        matcher.appendTail(sb);
        return sb.toString();
    }

    private int shareBackgroundColor() {
        return darkTheme ? Color.rgb(25, 22, 18) : Color.rgb(251, 247, 240);
    }

    private int shareTextColor() {
        return darkTheme ? Color.rgb(239, 231, 218) : Color.rgb(43, 39, 34);
    }

    private int shareAccentColor() {
        return darkTheme ? Color.rgb(224, 123, 83) : Color.rgb(200, 92, 54);
    }

    private int shareMutedColor() {
        return darkTheme ? Color.rgb(143, 131, 117) : Color.rgb(147, 135, 121);
    }

    /** 绘制与 App 内编辑页一致的底色和柔和暖色 / 鼠尾草绿光晕。 */
    private void drawShareBackground(Canvas canvas, int width, int height) {
        canvas.drawColor(shareBackgroundColor());
        Paint glow = new Paint(Paint.ANTI_ALIAS_FLAG);
        int accentStart = darkTheme
                ? Color.argb(18, 224, 123, 83) : Color.argb(42, 222, 148, 98);
        int accentEnd = Color.argb(0, 222, 148, 98);
        glow.setShader(new RadialGradient(width, 0, Math.max(width, height) * 0.55f,
                accentStart, accentEnd, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, width, height, glow);

        int sageStart = darkTheme
                ? Color.argb(16, 127, 165, 143) : Color.argb(24, 126, 155, 131);
        int sageEnd = Color.argb(0, 126, 155, 131);
        glow.setShader(new RadialGradient(0, height * 0.22f, Math.max(width, height) * 0.5f,
                sageStart, sageEnd, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, width, height, glow);
    }

    private Bitmap roundBitmapCorners(Bitmap source, int bgColor, float radius) {
        if (source == null || radius <= 0.5f) return source;
        int width = source.getWidth();
        int height = source.getHeight();
        Bitmap output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        canvas.drawColor(bgColor);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        android.graphics.Path clip = new android.graphics.Path();
        clip.addRoundRect(new RectF(0, 0, width, height), radius, radius, android.graphics.Path.Direction.CW);
        canvas.save();
        canvas.clipPath(clip);
        canvas.drawBitmap(source, 0, 0, paint);
        canvas.restore();
        return output;
    }

    private Bitmap finishShareBitmap(Bitmap decoded) {
        if (decoded == null) return null;
        float minSide = Math.min(decoded.getWidth(), decoded.getHeight());
        float radius = Math.min(52f, Math.max(12f, minSide * 0.045f));
        Bitmap rounded = roundBitmapCorners(decoded, shareBackgroundColor(), radius);
        if (rounded != decoded) decoded.recycle();
        return rounded;
    }

    private Bitmap loadShareBitmap(String source) {
        if (source == null || source.isEmpty()) return null;
        try {
            if (source.startsWith("data:image/")) {
                int comma = source.indexOf(',');
                if (comma < 0) return null;
                String meta = source.substring(0, comma);
                if (!meta.contains(";base64")) return null;
                byte[] bytes = Base64.decode(source.substring(comma + 1), Base64.DEFAULT);
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
                int sample = 1;
                int longest = Math.max(bounds.outWidth, bounds.outHeight);
                while (longest > 0 && longest / sample > 1600) sample *= 2;
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = sample;
                return finishShareBitmap(BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts));
            }
            String filePart = source;
            int q = filePart.indexOf('?');
            if (q >= 0) filePart = filePart.substring(0, q);
            int idx = filePart.indexOf("/images/");
            if (idx < 0) return null;
            String name = filePart.substring(idx + "/images/".length());
            if (!isSafeImageName(name)) return null;
            File file = new File(imagesDir(), name);
            if (!file.isFile()) return null;
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
            int sample = 1;
            int longest = Math.max(bounds.outWidth, bounds.outHeight);
            while (longest > 0 && longest / sample > 1600) sample *= 2;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            return finishShareBitmap(BitmapFactory.decodeFile(file.getAbsolutePath(), opts));
        } catch (Throwable t) {
            Log.w(TAG, "Could not load share image", t);
            return null;
        }
    }

    @SuppressWarnings("deprecation")
    private Spanned htmlToShareSpanned(final String html, final int contentWidth, final int maxImageHeight) {
        Html.ImageGetter imageGetter = source -> {
            if (source == null) return null;
            String src = source;
            float fraction = 1f;
            int q = src.indexOf('?');
            if (q >= 0) {
                String query = src.substring(q + 1);
                Matcher matcher = Pattern.compile("(?:^|&)w=(\\d+)").matcher(query);
                if (matcher.find()) {
                    try {
                        fraction = Math.max(0.25f, Math.min(1f, Integer.parseInt(matcher.group(1)) / 100f));
                    } catch (Exception ignored) {
                        fraction = 1f;
                    }
                }
                src = src.substring(0, q);
            }
            Bitmap bitmap = loadShareBitmap(src);
            if (bitmap == null) {
                Bitmap tiny = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);
                BitmapDrawable placeholder = new BitmapDrawable(getResources(), tiny);
                placeholder.setBounds(0, 0, 1, 1);
                return placeholder;
            }
            float w = contentWidth * fraction;
            float h = w * bitmap.getHeight() / (float) Math.max(1, bitmap.getWidth());
            if (maxImageHeight > 0 && h > maxImageHeight) {
                float scale = maxImageHeight / h;
                w *= scale;
                h *= scale;
            }
            if (w < 1) w = 1;
            if (h < 1) h = 1;
            Drawable drawable = new BitmapDrawable(getResources(), bitmap);
            drawable.setBounds(0, 0, Math.round(w), Math.round(h));
            return drawable;
        };
        return Html.fromHtml(html == null ? "" : html, imageGetter, null);
    }

    private boolean generatePdfToFile(String html, File target) throws IOException {
        final int pageWidth = 595;
        final int pageHeight = 842;
        final float marginLeft = 48f;
        final float marginTop = 54f;
        final float marginBottom = 48f;
        final int contentWidth = (int) (pageWidth - marginLeft * 2); // 499
        final int contentHeight = (int) (pageHeight - marginTop - marginBottom); // 740

        Spanned spanned = htmlToShareSpanned(html, contentWidth, (int) (contentHeight * 0.86f));
        TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(shareTextColor());
        paint.setTextSize(12.5f);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        StaticLayout layout = StaticLayout.Builder
                .obtain(spanned, 0, spanned.length(), paint, contentWidth)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setLineSpacing(0f, 1.42f)
                .setIncludePad(false)
                .build();

        List<Integer> pageStartLines = new ArrayList<>();
        int lineCount = layout.getLineCount();
        if (lineCount <= 0) {
            pageStartLines.add(0);
        } else {
            int line = 0;
            while (line < lineCount) {
                pageStartLines.add(line);
                float pageLimit = layout.getLineTop(line) + contentHeight;
                int next = line + 1;
                while (next < lineCount && layout.getLineBottom(next) <= pageLimit + 0.5f) next++;
                if (next <= line) next = line + 1;
                line = next;
            }
        }

        PdfDocument document = new PdfDocument();
        int totalPages = pageStartLines.size();
        Paint footerPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        footerPaint.setColor(shareMutedColor());
        footerPaint.setTextSize(9f);
        footerPaint.setTextAlign(Paint.Align.RIGHT);
        Paint brandPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        brandPaint.setColor(shareMutedColor());
        brandPaint.setTextSize(8.5f);
        Paint accentPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        accentPaint.setColor(shareAccentColor());

        try {
            for (int p = 0; p < totalPages; p++) {
                PdfDocument.PageInfo info = new PdfDocument.PageInfo.Builder(pageWidth, pageHeight, p + 1).create();
                PdfDocument.Page page = document.startPage(info);
                Canvas canvas = page.getCanvas();
                drawShareBackground(canvas, pageWidth, pageHeight);
                canvas.drawRect(marginLeft, 30f, marginLeft + 32f, 34f, accentPaint);

                canvas.save();
                canvas.clipRect(marginLeft, marginTop, marginLeft + contentWidth, marginTop + contentHeight);
                int startLine = pageStartLines.get(p);
                float offset = lineCount > 0 ? layout.getLineTop(startLine) : 0f;
                canvas.translate(marginLeft, marginTop - offset);
                layout.draw(canvas);
                canvas.restore();

                canvas.drawText("来自「拾笺」", marginLeft, pageHeight - 26f, brandPaint);
                canvas.drawText((p + 1) + " / " + totalPages, pageWidth - marginLeft, pageHeight - 26f, footerPaint);
                document.finishPage(page);
            }
            try (FileOutputStream out = new FileOutputStream(target)) {
                document.writeTo(out);
            }
        } finally {
            document.close();
        }
        return target.isFile() && target.length() > 0;
    }

    private List<File> generateNoteImages(String html, String title) throws IOException {
        final int width = 900;
        final int margin = 64;
        final int topPad = 78;
        final int bottomPad = 94;
        final int contentWidth = width - margin * 2;
        final int maxChunkHeight = 7200;
        final int maxContentHeight = maxChunkHeight - topPad - bottomPad;

        Spanned spanned = htmlToShareSpanned(html, contentWidth, 1900);
        TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(shareTextColor());
        paint.setTextSize(36f);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        StaticLayout layout = StaticLayout.Builder
                .obtain(spanned, 0, spanned.length(), paint, contentWidth)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setLineSpacing(0f, 1.45f)
                .setIncludePad(false)
                .build();

        int lineCount = layout.getLineCount();
        List<int[]> chunks = new ArrayList<>();
        if (lineCount <= 0) {
            chunks.add(new int[]{0, 0});
        } else {
            int start = 0;
            while (start < lineCount) {
                float chunkTop = layout.getLineTop(start);
                int end = start + 1;
                while (end < lineCount && (layout.getLineBottom(end) - chunkTop) <= maxContentHeight) {
                    end++;
                }
                chunks.add(new int[]{start, end});
                start = end;
            }
        }

        cleanShareCache();
        String rawTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "便签";
        String stem = sanitizeFileName("shijian-" + rawTitle, "shijian-note");
        stem = stem.replaceAll("[.\\s]+$", "");
        if (stem.isEmpty()) stem = "shijian-note";

        List<File> files = new ArrayList<>();
        Paint accentPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        accentPaint.setColor(shareAccentColor());
        Paint footerPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        footerPaint.setColor(shareMutedColor());
        footerPaint.setTextSize(24f);
        footerPaint.setTextAlign(Paint.Align.CENTER);

        for (int c = 0; c < chunks.size(); c++) {
            int startLine = chunks.get(c)[0];
            int endLine = chunks.get(c)[1];
            float chunkTop = lineCount > 0 ? layout.getLineTop(startLine) : 0f;
            float chunkBottom = (lineCount > 0 && endLine > startLine)
                    ? layout.getLineBottom(endLine - 1) : chunkTop;
            int contentHeight = (int) Math.ceil(Math.max(1f, chunkBottom - chunkTop));
            int height = Math.min(8200, topPad + contentHeight + bottomPad);

            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            try {
                Canvas canvas = new Canvas(bitmap);
                drawShareBackground(canvas, width, height);
                canvas.drawRect(margin, 32f, margin + 76f, 38f, accentPaint);

                canvas.save();
                canvas.clipRect(margin, topPad, margin + contentWidth, topPad + contentHeight);
                canvas.translate(margin, topPad - chunkTop);
                layout.draw(canvas);
                canvas.restore();

                String footerText = chunks.size() > 1
                        ? "来自「拾笺」 · " + (c + 1) + " / " + chunks.size()
                        : "来自「拾笺」";
                canvas.drawText(footerText, width / 2f, height - 34f, footerPaint);

                String fileName = chunks.size() > 1 ? stem + "-" + (c + 1) + ".jpg" : stem + ".jpg";
                File file = new File(shareCacheDir(), fileName);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)) {
                        throw new IOException("JPEG compress failed");
                    }
                }
                files.add(file);
            } finally {
                bitmap.recycle();
            }
        }
        return files;
    }

    // ---------------------------------------------------------
    // 提供给网页层调用的原生能力
    // ---------------------------------------------------------

    private final class NativeBridge {

        @JavascriptInterface
        public String loadData() {
            synchronized (dataLock) {
                File primaryFile = new File(getFilesDir(), DATA_FILE);
                String primary = readValidJson(primaryFile);
                if (primary != null) {
                    ensureDailySnapshot(primaryFile);
                    return primary;
                }
                String backup = readValidJson(new File(getFilesDir(), BACKUP_FILE));
                return backup != null ? backup : "";
            }
        }

        @JavascriptInterface
        public boolean saveData(String json) {
            if (json == null) return false;
            synchronized (dataLock) {
                byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                if (bytes.length == 0 || bytes.length > MAX_DATA_BYTES) {
                    Log.w(TAG, "Refuse to save data: invalid size " + bytes.length);
                    return false;
                }
                try {
                    if (bytes.length <= 512 * 1024) {
                        new JSONObject(json);
                    } else {
                        String trimmed = json.trim();
                        if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
                            return false;
                        }
                    }
                    File dir = getFilesDir();
                    Path dataPath = new File(dir, DATA_FILE).toPath();
                    Path backupPath = new File(dir, BACKUP_FILE).toPath();
                    Path tempPath = new File(dir, DATA_FILE + ".tmp").toPath();

                    try (FileOutputStream out = new FileOutputStream(tempPath.toFile())) {
                        out.write(bytes);
                        out.flush();
                        out.getFD().sync();
                    }

                    if (Files.exists(dataPath)) {
                        try {
                            Files.copy(dataPath, backupPath, StandardCopyOption.REPLACE_EXISTING);
                        } catch (IOException e) {
                            Log.w(TAG, "Could not refresh backup", e);
                        }
                    }

                    try {
                        Files.move(tempPath, dataPath,
                                StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
                    } catch (AtomicMoveNotSupportedException e) {
                        Files.move(tempPath, dataPath, StandardCopyOption.REPLACE_EXISTING);
                    }
                    return true;
                } catch (Exception e) {
                    Log.e(TAG, "Failed to save notes", e);
                    return false;
                }
            }
        }

        @JavascriptInterface
        public boolean createSnapshot(String json, String kind) {
            if (json == null) return false;
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            if (bytes.length == 0 || bytes.length > MAX_DATA_BYTES) return false;
            String normalizedKind = "preimport".equals(kind) || "manual".equals(kind) ? kind : "auto";
            long now = System.currentTimeMillis();
            File target = new File(snapshotsDir(), normalizedKind + "-" + now + ".json");
            while (target.exists()) {
                now++;
                target = new File(snapshotsDir(), normalizedKind + "-" + now + ".json");
            }
            boolean ok = writeBytesAtomic(target, bytes);
            if (ok) {
                int keep = "preimport".equals(normalizedKind)
                        ? PREIMPORT_SNAPSHOT_KEEP : AUTO_SNAPSHOT_KEEP;
                pruneSnapshots(normalizedKind + "-", keep);
            }
            return ok;
        }

        @JavascriptInterface
        public String listSnapshots() {
            File[] files = snapshotsDir().listFiles();
            JSONArray result = new JSONArray();
            if (files == null) return "[]";
            List<File> valid = new ArrayList<>();
            for (File file : files) {
                if (SNAPSHOT_NAME_PATTERN.matcher(file.getName()).matches() && file.isFile()) {
                    valid.add(file);
                }
            }
            Collections.sort(valid, new Comparator<File>() {
                @Override
                public int compare(File a, File b) {
                    return Long.compare(snapshotTime(b), snapshotTime(a));
                }
            });
            for (File file : valid) {
                try {
                    JSONObject obj = new JSONObject();
                    Matcher matcher = SNAPSHOT_NAME_PATTERN.matcher(file.getName());
                    String kind = "auto";
                    long createdAt = file.lastModified();
                    if (matcher.matches()) {
                        kind = matcher.group(1);
                        long parsed = parseLong(matcher.group(2));
                        if (parsed > 0) createdAt = parsed;
                    }
                    obj.put("name", file.getName());
                    obj.put("kind", kind);
                    obj.put("createdAt", createdAt);
                    obj.put("size", file.length());
                    result.put(obj);
                } catch (Exception ignored) {
                    // 忽略单个条目
                }
            }
            return result.toString();
        }

        private long snapshotTime(File file) {
            Matcher matcher = SNAPSHOT_NAME_PATTERN.matcher(file.getName());
            if (matcher.matches()) {
                long parsed = parseLong(matcher.group(2));
                if (parsed > 0) return parsed;
            }
            return file.lastModified();
        }

        @JavascriptInterface
        public String readSnapshot(String name) {
            if (name == null || !SNAPSHOT_NAME_PATTERN.matcher(name).matches()) return "";
            File file = new File(snapshotsDir(), name);
            if (!file.isFile()) return "";
            String text = readText(file);
            return text == null ? "" : text;
        }

        @JavascriptInterface
        public void shareText(final String title, final String text) {
            runOnUiThread(() -> {
                String safeTitle = (title != null && !title.isEmpty()) ? title : "便签";
                String safeText = text != null ? text : "";
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
                send.putExtra(Intent.EXTRA_TITLE, safeTitle);
                send.putExtra(Intent.EXTRA_TEXT, safeText);
                send.setClipData(ClipData.newPlainText(safeTitle, safeText));
                try {
                    skipNextRelock = true;
                    startActivity(Intent.createChooser(send, "分享便签"));
                } catch (ActivityNotFoundException e) {
                    skipNextRelock = false;
                    Toast.makeText(MainActivity.this, "没有可用于分享的应用", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public boolean shareRichText(final String title, final String plainText, final String htmlText) {
            runOnUiThread(() -> {
                String safeTitle = (title != null && !title.isEmpty()) ? title : "便签";
                String safePlain = plainText != null ? plainText : "";
                String safeHtml = htmlText != null ? htmlText : "";
                try {
                    Spanned spanned = Html.fromHtml(safeHtml, Html.FROM_HTML_MODE_LEGACY);
                    Intent send = new Intent(Intent.ACTION_SEND);
                    // 使用 text/plain 保持对所有文本分享目标的兼容，同时携带 HTML 与带样式的 Spanned
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
                    send.putExtra(Intent.EXTRA_TITLE, safeTitle);
                    send.putExtra(Intent.EXTRA_TEXT, spanned);
                    send.putExtra(Intent.EXTRA_HTML_TEXT, safeHtml);
                    send.setClipData(ClipData.newHtmlText(safeTitle, safePlain, safeHtml));
                    skipNextRelock = true;
                    startActivity(Intent.createChooser(send, "分享便签"));
                } catch (Exception e) {
                    skipNextRelock = false;
                    Log.w(TAG, "Rich share failed", e);
                    Toast.makeText(MainActivity.this, "无法分享富文本", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean shareTextFile(final String text, final String suggestedName,
                                     final String mime, final String title) {
            if (text == null) return false;
            runOnUiThread(() -> {
                String safeTitle = (title != null && !title.isEmpty()) ? title : "便签";
                try {
                    File dir = shareCacheDir();
                    File[] oldFiles = dir.listFiles();
                    if (oldFiles != null) {
                        for (File old : oldFiles) {
                            //noinspection ResultOfMethodCallIgnored
                            old.delete();
                        }
                    }
                    String fileName = sanitizeFileName(suggestedName, "shijian-note.md");
                    File target = new File(dir, fileName);
                    if (!writeBytesAtomic(target, text.getBytes(StandardCharsets.UTF_8))) {
                        throw new IOException("Could not write share cache file");
                    }
                    Uri uri = new Uri.Builder()
                            .scheme("content")
                            .authority(ShareFileProvider.AUTHORITY)
                            .appendPath(fileName)
                            .build();
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(mime == null || mime.isEmpty() ? "text/plain" : mime);
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
                    send.putExtra(Intent.EXTRA_TITLE, safeTitle);
                    send.setClipData(ClipData.newUri(getContentResolver(), fileName, uri));
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    Intent chooser = Intent.createChooser(send, "分享便签");
                    chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    skipNextRelock = true;
                    startActivity(chooser);
                } catch (Exception e) {
                    skipNextRelock = false;
                    Log.w(TAG, "File share failed", e);
                    Toast.makeText(MainActivity.this, "无法分享文件", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean shareHtmlFile(final String html, final String suggestedName, final String title) {
            if (html == null) return false;
            new Thread(() -> {
                try {
                    cleanShareCache();
                    String embedded = embedImagesInHtml(html);
                    String fileName = sanitizeFileName(suggestedName, "shijian-note.html");
                    String lower = fileName.toLowerCase();
                    if (!lower.endsWith(".html") && !lower.endsWith(".htm")) fileName = fileName + ".html";
                    final String finalHtmlName = fileName;
                    File target = new File(shareCacheDir(), finalHtmlName);
                    if (!writeBytesAtomic(target, embedded.getBytes(StandardCharsets.UTF_8))) {
                        throw new IOException("Could not write HTML file");
                    }
                    final Uri uri = shareUri(finalHtmlName);
                    runOnUiThread(() -> {
                        if (!isFinishing()) launchFileShare(uri, "text/html", title, finalHtmlName);
                    });
                } catch (Throwable t) {
                    Log.w(TAG, "Could not share HTML file", t);
                    runOnUiThread(() -> {
                        if (!isFinishing()) {
                            Toast.makeText(MainActivity.this, "生成 HTML 文件失败", Toast.LENGTH_SHORT).show();
                        }
                    });
                }
            }, "shijian-share-html").start();
            return true;
        }

        @JavascriptInterface
        public boolean shareNotePdf(final String html, final String title, final String suggestedName) {
            if (html == null) return false;
            runOnUiThread(() -> startWysiwygExport(html, title, suggestedName, "pdf"));
            return true;
        }

        @JavascriptInterface
        public boolean shareNoteImage(final String html, final String title) {
            if (html == null) return false;
            runOnUiThread(() -> startWysiwygExport(html, title, "image", "image"));
            return true;
        }

        @JavascriptInterface
        public boolean copyText(final String text) {
            if (text == null) return false;
            runOnUiThread(() -> {
                try {
                    ClipboardManager clipboard =
                            (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (clipboard != null) {
                        clipboard.setPrimaryClip(ClipData.newPlainText("拾笺便签", text));
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Clipboard write failed", e);
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean copyRichText(final String plainText, final String htmlText) {
            runOnUiThread(() -> {
                try {
                    ClipboardManager clipboard =
                            (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (clipboard != null) {
                        clipboard.setPrimaryClip(ClipData.newHtmlText(
                                "拾笺便签",
                                plainText != null ? plainText : "",
                                htmlText != null ? htmlText : ""));
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Clipboard rich write failed", e);
                }
            });
            return true;
        }

        @JavascriptInterface
        public void setSystemBarStyle(final boolean dark) {
            runOnUiThread(() -> applyAppTheme(dark));
        }

        @JavascriptInterface
        public void setScreenSecurity(final boolean enabled) {
            runOnUiThread(() -> applyScreenSecurity(enabled));
        }

        @JavascriptInterface
        public boolean exportBackup(String json, String suggestedName, String imageNamesJson) {
            if (json == null) return false;
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            if (bytes.length == 0 || bytes.length > MAX_DATA_BYTES) return false;

            List<String> names = new ArrayList<>();
            if (imageNamesJson != null) {
                try {
                    JSONArray array = new JSONArray(imageNamesJson);
                    for (int i = 0; i < array.length() && names.size() < MAX_ARCHIVE_IMAGE_COUNT; i++) {
                        String name = array.optString(i, "");
                        if (isSafeImageName(name)) names.add(name);
                    }
                } catch (Exception ignored) {
                    // 忽略图片列表解析问题，仅导出 JSON
                }
            }

            synchronized (pickerLock) {
                if (backupPickerActive) return false;
                backupPickerActive = true;
                pendingBackupJson = json;
                pendingBackupImages = names;
            }
            final String fileName = sanitizeFileName(suggestedName, "shijian-backup.zip");
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/zip");
                    intent.putExtra(Intent.EXTRA_TITLE, fileName);
                    startActivityForResult(intent, REQ_EXPORT_BACKUP);
                } catch (Exception e) {
                    Log.w(TAG, "Cannot launch export picker", e);
                    synchronized (pickerLock) {
                        backupPickerActive = false;
                        pendingBackupJson = null;
                        pendingBackupImages = new ArrayList<>();
                    }
                    Toast.makeText(MainActivity.this, "无法打开文件选择器", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean exportTextFile(String text, String suggestedName, String mime) {
            if (text == null) return false;
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            if (bytes.length == 0 || bytes.length > TEXT_EXPORT_MAX_BYTES) return false;
            synchronized (pickerLock) {
                if (backupPickerActive) return false;
                backupPickerActive = true;
                pendingTextExport = text;
                pendingTextExportMime = (mime == null || mime.isEmpty()) ? "text/plain" : mime;
            }
            final String fileName = sanitizeFileName(suggestedName, "shijian-note.md");
            final String exportMime = (mime == null || mime.isEmpty()) ? "text/plain" : mime;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(exportMime);
                    intent.putExtra(Intent.EXTRA_TITLE, fileName);
                    startActivityForResult(intent, REQ_EXPORT_TEXT);
                } catch (Exception e) {
                    Log.w(TAG, "Cannot launch text export picker", e);
                    synchronized (pickerLock) {
                        backupPickerActive = false;
                        pendingTextExport = null;
                        pendingTextExportMime = null;
                    }
                    Toast.makeText(MainActivity.this, "无法打开文件选择器", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean importBackup() {
            synchronized (pickerLock) {
                if (backupPickerActive) return false;
                backupPickerActive = true;
            }
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "application/zip", "application/json", "text/plain", "application/octet-stream"
                    });
                    startActivityForResult(intent, REQ_IMPORT_BACKUP);
                } catch (Exception e) {
                    Log.w(TAG, "Cannot launch import picker", e);
                    backupPickerActive = false;
                    Toast.makeText(MainActivity.this, "无法打开备份文件", Toast.LENGTH_SHORT).show();
                    notifyImport(false, "");
                }
            });
            return true;
        }

        @JavascriptInterface
        public String consumeImport() {
            synchronized (pickerLock) {
                String text = pendingImportText;
                pendingImportText = null;
                return text == null ? "" : text;
            }
        }

        @JavascriptInterface
        public boolean pickImage() {
            if (imagePickerActive) return false;
            imagePickerActive = true;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("image/*");
                    startActivityForResult(Intent.createChooser(intent, "选择图片"), REQ_PICK_IMAGE);
                } catch (Exception e) {
                    Log.w(TAG, "Cannot launch image picker", e);
                    imagePickerActive = false;
                    notifyImagePicked(false, "无法打开图片选择器");
                }
            });
            return true;
        }

        @JavascriptInterface
        public String consumePickedImage() {
            synchronized (imageLock) {
                String url = pendingImageUrl;
                pendingImageUrl = null;
                return url == null ? "" : url;
            }
        }

        @JavascriptInterface
        public String getBiometricStatus() {
            if (Build.VERSION.SDK_INT < 28) return "unsupported";
            try {
                return BiometricHelper.getStatus(MainActivity.this);
            } catch (Throwable t) {
                Log.w(TAG, "Biometric status check failed", t);
                return "unavailable";
            }
        }

        @JavascriptInterface
        public boolean authenticateBiometric() {
            if (Build.VERSION.SDK_INT < 28) return false;
            String status = getBiometricStatus();
            if (!"available".equals(status)) return false;
            runOnUiThread(() -> {
                try {
                    BiometricHelper.authenticate(MainActivity.this);
                } catch (Throwable t) {
                    Log.w(TAG, "Cannot start biometric prompt", t);
                    notifyBiometricResult(false, "无法启动指纹验证，请使用密码解锁", false);
                }
            });
            return true;
        }
    }

    private String sanitizeFileName(String suggestedName, String fallback) {
        String name = (suggestedName == null || suggestedName.trim().isEmpty())
                ? fallback : suggestedName.trim();
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        if (name.length() > 90) {
            int dot = name.lastIndexOf('.');
            String ext = (dot > 0 && name.length() - dot <= 8) ? name.substring(dot) : "";
            name = name.substring(0, 80) + ext;
        }
        return name;
    }

    private boolean writeBytesAtomic(File target, byte[] bytes) {
        File tmp = new File(target.getParentFile(), target.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(bytes);
            out.flush();
            out.getFD().sync();
        } catch (Exception e) {
            Log.w(TAG, "Could not write temp file", e);
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            return false;
        }
        try {
            try {
                Files.move(tmp.toPath(), target.toPath(),
                        StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Could not move temp file", e);
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            return false;
        }
    }

    private byte[] readFileBytes(File file, int maxBytes) {
        try (FileInputStream in = new FileInputStream(file);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16 * 1024];
            int total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) return null;
                out.write(buffer, 0, read);
            }
            return out.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private void deliverBiometricResult(int session, boolean success, String message, boolean canceled) {
        if (session != biometricSession) return;
        runOnUiThread(() -> {
            if (session == biometricSession) {
                notifyBiometricResult(success, message, canceled);
            }
        });
    }

    @TargetApi(28)
    private static final class BiometricHelper {

        @SuppressWarnings("deprecation")
        static String getStatus(MainActivity activity) {
            if (Build.VERSION.SDK_INT >= 29) {
                BiometricManager manager = activity.getSystemService(BiometricManager.class);
                if (manager == null) return "unavailable";
                int result;
                if (Build.VERSION.SDK_INT >= 30) {
                    result = manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK);
                } else {
                    result = manager.canAuthenticate();
                }
                if (result == BiometricManager.BIOMETRIC_SUCCESS) return "available";
                if (result == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) return "not_enrolled";
                if (result == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) return "no_hardware";
                return "unavailable";
            }

            FingerprintManager fingerprintManager =
                    (FingerprintManager) activity.getSystemService(Context.FINGERPRINT_SERVICE);
            if (fingerprintManager == null) return "unavailable";
            if (!fingerprintManager.isHardwareDetected()) return "no_hardware";
            if (!fingerprintManager.hasEnrolledFingerprints()) return "not_enrolled";
            KeyguardManager keyguardManager =
                    (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
            if (keyguardManager != null && !keyguardManager.isKeyguardSecure()) return "unavailable";
            return "available";
        }

        static void authenticate(final MainActivity activity) {
            CancellationSignal previous = activity.biometricCancellationSignal;
            if (previous != null) {
                try {
                    previous.cancel();
                } catch (Exception ignored) {
                    // 忽略
                }
            }

            final int session = ++activity.biometricSession;
            final CancellationSignal signal = new CancellationSignal();
            activity.biometricCancellationSignal = signal;

            final BiometricPrompt.AuthenticationCallback callback =
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                            activity.deliverBiometricResult(session, true, "", false);
                        }

                        @Override
                        public void onAuthenticationFailed() {
                            // 指纹不匹配时系统弹窗会自动允许重试。
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, CharSequence errString) {
                            boolean canceled = errorCode == 5 || errorCode == 10 || errorCode == 13;
                            String message = "";
                            if (!canceled) {
                                if (errorCode == 7 || errorCode == 9) {
                                    message = "尝试次数过多，请使用密码解锁";
                                } else if (errorCode == 11) {
                                    message = "请先在系统设置中录入指纹或面容";
                                } else if (errorCode == 1 || errorCode == 12) {
                                    message = "指纹识别暂时不可用，请使用密码解锁";
                                } else {
                                    message = (errString == null || errString.length() == 0)
                                            ? "指纹验证未通过，请使用密码解锁" : errString.toString();
                                }
                            }
                            activity.deliverBiometricResult(session, false, message, canceled);
                        }
                    };

            BiometricPrompt prompt = new BiometricPrompt.Builder(activity)
                    .setTitle("解锁拾笺")
                    .setSubtitle("验证指纹或面容")
                    .setNegativeButton("使用密码", activity.getMainExecutor(), (dialog, which) ->
                            activity.deliverBiometricResult(session, false, "", true))
                    .build();
            prompt.authenticate(signal, activity.getMainExecutor(), callback);
        }
    }

    private String readValidJson(File file) {
        if (!file.isFile()) return null;
        String text = readText(file);
        if (text == null || text.isEmpty()) return null;
        try {
            new JSONObject(text);
            return text;
        } catch (Exception e) {
            Log.w(TAG, "Ignoring invalid data file: " + file.getName());
            return null;
        }
    }

    private String readText(File file) {
        byte[] bytes = readFileBytes(file, MAX_DATA_BYTES);
        return bytes == null ? null : new String(bytes, StandardCharsets.UTF_8);
    }
}
