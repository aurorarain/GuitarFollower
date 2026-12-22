package com.fretflow.lite;

import android.Manifest;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.ContentValues;
import android.content.Context;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * 弦境 FretFlow 安卓精简版：全屏 WebView 加载随包的 web 界面（与电脑版同一套页面），
 * 页面里的 android.js 代替电脑版的 C# 外壳。应用只从安装包内读取页面，
 * 拦截并拒绝所有外部网络请求；导出文件保存到「下载/弦境」。
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String TAG = "FretFlow";
    static final int PICK = 1, MIC = 2;
    WebView web;
    ValueCallback<Uri[]> chooser;
    PermissionRequest pending;
    OutputStream out;
    String outName;
    volatile boolean playing;
    boolean background, asked;
    final BroadcastReceiver pauseReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            web.evaluateJavascript("window.ffPause&&ffPause()", null);
            stopBackground();
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0A0C11);
        setContentView(web);
        immersive();
        // The page lays itself out for the real window size (split screen, floating window, tablets).
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            if (r - l == or - ol && b - t == ob - ot) return;
            float d = getResources().getDisplayMetrics().density;
            web.evaluateJavascript("window.ffFit&&ffFit(" + Math.round((r - l) / d) + "," + Math.round((b - t) / d) + ")", null);
        });
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        IntentFilter pf = new IntentFilter(PlaybackService.PAUSE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(pauseReceiver, pf, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(pauseReceiver, pf);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        web.addJavascriptInterface(new Bridge(), "FretFlowAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return asset(u.getPath());
                return blocked();   // offline: nothing leaves the phone
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try { startActivityForResult(i, PICK); }
                catch (Exception e) { chooser = null; cb.onReceiveValue(null); return false; }
                return true;
            }
            @Override
            public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(() -> {
                    boolean audio = false;
                    for (String x : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) audio = true;
                    if (!audio) { r.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        pending = r;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
                    }
                });
            }
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(TAG, m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });
        if (state != null) web.restoreState(state);
        else web.loadUrl("https://" + HOST + "/web/index.html");
    }

    static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html"); MIME.put("js", "text/javascript"); MIME.put("mjs", "text/javascript");
        MIME.put("css", "text/css"); MIME.put("json", "application/json"); MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png"); MIME.put("jpg", "image/jpeg"); MIME.put("webp", "image/webp");
        MIME.put("mp3", "audio/mpeg"); MIME.put("woff2", "font/woff2"); MIME.put("glb", "model/gltf-binary");
        MIME.put("wasm", "application/wasm");
    }

    WebResourceResponse asset(String path) {
        if (path == null || path.contains("..")) return notFound();
        String p = path.startsWith("/") ? path.substring(1) : path;
        if (p.isEmpty() || p.endsWith("/")) p += "index.html";
        try {
            InputStream in = getAssets().open(p);
            String ext = p.substring(p.lastIndexOf('.') + 1).toLowerCase();
            String mime = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
            boolean text = mime.startsWith("text/") || mime.equals("application/json") || mime.equals("image/svg+xml");
            WebResourceResponse r = new WebResourceResponse(mime, text ? "utf-8" : null, in);
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-cache");
            r.setResponseHeaders(h);
            return r;
        } catch (Exception e) {
            return notFound();
        }
    }
    static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }
    static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "utf-8", 403, "Offline", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    void immersive() {
        if (Build.VERSION.SDK_INT >= 24 && isInMultiWindowMode()) {   // split screen / floating window: keep the system bars
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == PICK && chooser != null) {
            chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            chooser = null;
            return;
        }
        super.onActivityResult(code, result, data);
    }
    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == MIC && pending != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED)
                pending.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pending.deny();
            pending = null;
        }
    }
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.ffBack?ffBack():false", v -> { if (!"true".equals(v)) finish(); });
    }
    @Override
    public void onMultiWindowModeChanged(boolean multi, android.content.res.Configuration c) {
        super.onMultiWindowModeChanged(multi, c);
        immersive();
    }
    @Override
    protected void onPause() {
        super.onPause();
        // In split screen the window stays visible while another app has focus: keep everything running.
        if (Build.VERSION.SDK_INT >= 24 && isInMultiWindowMode()) return;
        // The page saves the open song on pagehide (this also closes the microphone).
        web.evaluateJavascript("window.dispatchEvent(new Event('pagehide'))", null);
    }
    @Override
    protected void onStop() {
        super.onStop();
        if (playing) startBackground();   // keep playing behind other apps and with the screen off
        else web.onPause();
    }
    @Override
    protected void onStart() {
        super.onStart();
        stopBackground();
        web.onResume();
    }
    @Override
    protected void onResume() {
        super.onResume();
        immersive();
    }
    void startBackground() {
        if (background) return;
        background = true;
        Intent i = new Intent(this, PlaybackService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
        } catch (Exception e) { background = false; Log.w(TAG, e); }
    }
    void stopBackground() {
        if (!background) return;
        background = false;
        stopService(new Intent(this, PlaybackService.class));
    }
    void askNotifications() {
        if (Build.VERSION.SDK_INT < 33 || asked) return;
        asked = true;
        SharedPreferences p = getSharedPreferences("lite", MODE_PRIVATE);
        if (p.getBoolean("askedNotify", false)) return;
        p.edit().putBoolean("askedNotify", true).apply();
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3);
    }
    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        web.saveState(b);
    }
    @Override
    protected void onDestroy() {
        closeOut();
        stopBackground();
        try { unregisterReceiver(pauseReceiver); } catch (Exception ignored) {}
        web.destroy();
        super.onDestroy();
    }
    void closeOut() {
        if (out != null) try { out.close(); } catch (Exception ignored) {}
        out = null;
    }

    static String mimeOf(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".mp3")) return "audio/mpeg";
        if (n.endsWith(".mid")) return "audio/midi";
        if (n.endsWith(".txt")) return "text/plain";
        if (n.endsWith(".musicxml")) return "application/vnd.recordare.musicxml+xml";
        return "application/octet-stream";
    }

    class Bridge {
        /** Starts a file in 下载/弦境; returns "" or an error message. */
        @JavascriptInterface
        public String begin(String name) {
            closeOut();
            String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mimeOf(safe));
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/弦境");
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) return "无法在「下载」里创建文件。";
                    out = getContentResolver().openOutputStream(u);
                    outName = "下载/弦境/" + safe;
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "弦境");
                    if (!dir.isDirectory() && !dir.mkdirs()) return "无法创建保存目录。";
                    File f = new File(dir, safe);
                    out = new FileOutputStream(f);
                    outName = f.getAbsolutePath();
                }
                return out == null ? "无法写入文件。" : "";
            } catch (Exception e) {
                closeOut();
                return "保存失败：" + e.getMessage();
            }
        }
        @JavascriptInterface
        public boolean chunk(String b64) {
            try { out.write(Base64.decode(b64, Base64.DEFAULT)); return true; }
            catch (Exception e) { closeOut(); return false; }
        }
        @JavascriptInterface
        public String end() {
            closeOut();
            return outName == null ? "" : outName;
        }
        @JavascriptInterface
        public void print(final String title) {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                final PrintDocumentAdapter a = web.createPrintDocumentAdapter(title);
                PrintDocumentAdapter wrap = new PrintDocumentAdapter() {
                    @Override public void onStart() { a.onStart(); }
                    @Override public void onLayout(PrintAttributes o, PrintAttributes n, CancellationSignal c, LayoutResultCallback cb, Bundle x) { a.onLayout(o, n, c, cb, x); }
                    @Override public void onWrite(PageRange[] p, ParcelFileDescriptor d, CancellationSignal c, WriteResultCallback cb) { a.onWrite(p, d, c, cb); }
                    @Override public void onFinish() { a.onFinish(); web.evaluateJavascript("window.ffPrinted&&ffPrinted()", null); }
                };
                pm.print(title, wrap, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            });
        }
        @JavascriptInterface
        public void openUrl(String url) {
            if (url == null || !url.startsWith("https://github.com/aurorarain/GuitarFollower")) return;
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface
        public void exit() { runOnUiThread(MainActivity.this::finish); }
        /** Size of the page in dp (the window may be split or floating). */
        @JavascriptInterface
        public String size() {
            float d = getResources().getDisplayMetrics().density;
            return Math.round(web.getWidth() / d) + "," + Math.round(web.getHeight() / d);
        }
        /** The page reports whether audio is playing, so leaving the app can keep it going. */
        @JavascriptInterface
        public void playing(boolean on) {
            playing = on;
            runOnUiThread(() -> {
                if (on) askNotifications();
                else if (background) { stopBackground(); web.onPause(); }
            });
        }
    }
}
