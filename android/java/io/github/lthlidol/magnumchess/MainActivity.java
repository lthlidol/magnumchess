package io.github.lthlidol.magnumchess;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * The site inside the app. Its files are in the APK (assets/site) and are answered here, so it opens without internet.
 * The rules of the game stay in js/; here is only what a page cannot do by itself on Android.
 */
public class MainActivity extends Activity {
    // reserved by Google for files inside an app: no real site answers there. Progress is tied to this address, so it can never change
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    private static final int OPEN = 1, SAVE = 2, LIMIT = 2_000_000; // bytes of a game from another app
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        String[] all = {"html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "webmanifest", "application/manifest+json",
            "wasm", "application/wasm", "png", "image/png", "svg", "image/svg+xml", "woff2", "font/woff2", "mp3", "audio/mpeg", "txt", "text/plain"};
        for (int i = 0; i < all.length; i += 2) TYPES.put(all[i], all[i + 1]);
    }

    private FrameLayout root;
    private WebView web;
    private ValueCallback<Uri[]> chosen; // the page waits for a file
    private byte[] toSave;
    private Intent given; // a game from another app, until the page takes it

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        root.setOnApplyWindowInsetsListener((v, in) -> { // the page stays clear of the bars, the camera and the keyboard
            if (Build.VERSION.SDK_INT < 30) return in; // the system itself keeps the page clear there
            Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        if (state == null) given = gameOf(getIntent()); // turned or brought back by the system: that game was already opened
        open(state);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Intent game = gameOf(intent);
        if (game == null) return;
        synchronized (this) { given = game; }
        web.evaluateJavascript("window.MC && MC.incoming && MC.incoming()", null);
    }

    private static Intent gameOf(Intent i) {
        boolean again = (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0; // reopened from the recent apps
        return !again && (Intent.ACTION_VIEW.equals(i.getAction()) || Intent.ACTION_SEND.equals(i.getAction())) ? i : null;
    }

    /** The text of the game; "!" when it cannot be read. The page checks it by the rules of chess. */
    @SuppressWarnings("deprecation") // the typed getParcelableExtra only exists from Android 13 on
    private String read(Intent i) {
        Uri file = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData() : (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM);
        if (file == null) {
            CharSequence text = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            return text == null || text.length() > LIMIT ? "!" : text.toString();
        }
        if (!"content".equals(file.getScheme())) return "!"; // never a path: it could point to the files of this very app
        try (InputStream in = getContentResolver().openInputStream(file)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] part = new byte[16384];
            for (int n; (n = in.read(part)) > 0;) {
                out.write(part, 0, n);
                if (out.size() > LIMIT) return "!";
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException | RuntimeException e) {
            return "!";
        }
    }

    private void open(Bundle state) {
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); // only in the copy the tests use
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "MagnumAndroid");
        web.setWebViewClient(new Files());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams params) {
                if (chosen != null) chosen.onReceiveValue(null);
                chosen = done;
                // any type: many file managers do not know .json, and the page checks what it gets
                return ask(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN);
            }
        });
        root.addView(web);
        web.requestFocus(); // without it the page thinks nobody is looking until the first touch
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    private boolean ask(Intent what, int code) {
        try {
            startActivityForResult(what, code);
            return true;
        } catch (ActivityNotFoundException e) {
            onActivityResult(code, RESULT_CANCELED, null);
            return true;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        Uri file = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == OPEN && chosen != null) {
            chosen.onReceiveValue(file == null ? null : new Uri[] {file});
            chosen = null;
        } else if (code == SAVE) {
            boolean ok = false;
            if (file != null && toSave != null) {
                try (OutputStream out = getContentResolver().openOutputStream(file, "wt")) {
                    out.write(toSave);
                    ok = true;
                } catch (IOException | RuntimeException e) {
                    ok = false; // the page says it was not saved
                }
            }
            toSave = null;
            web.evaluateJavascript("MC.saved(" + ok + ")", null);
        }
    }

    /** What js/core/app.js may ask for. Only the page in the APK is ever opened here, so nobody else can call it. */
    private class Bridge {
        @JavascriptInterface
        public void save(String name, String type, String base64) {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> {
                toSave = bytes;
                ask(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
            });
        }

        @JavascriptInterface
        public String incoming() { // each game is given once. Runs outside the thread of the screen, so a slow file does not freeze it
            Intent game;
            synchronized (MainActivity.this) {
                game = given;
                given = null;
            }
            return game == null ? "" : read(game);
        }

        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)));
        }
    }

    private class Files extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
            Uri url = req.getUrl();
            if (!HOST.equals(url.getHost())) return null; // Lichess and Chess.com: the network
            String path = url.getPath() == null || url.getPath().length() < 2 ? "index.html" : url.getPath().substring(1);
            String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
            try {
                return new WebResourceResponse(type == null ? "application/octet-stream" : type, type != null && type.startsWith("text/") ? "utf-8" : null, getAssets().open("site/" + path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
            Uri url = req.getUrl();
            if (HOST.equals(url.getHost())) return false;
            if ("https".equals(url.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException e) {
                    return true; // no browser on the device
                }
            }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) { // the system took the memory: open again instead of closing the app
            root.removeView(v);
            v.destroy();
            open(null);
            return true;
        }
    }

    // The page itself goes back: WebView.goBack() jumps over screens opened without a touch. With nothing behind, the app stays as it is, like with the Home button
    private void back() {
        if (web.copyBackForwardList().getCurrentIndex() > 0) web.evaluateJavascript("history.back()", null);
        else moveTaskToBack(true);
    }

    @Override
    @SuppressWarnings("deprecation") // only Android 12 and older call it; the newer ones use the callback of onCreate
    public void onBackPressed() {
        back();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        root.removeAllViews();
        web.destroy();
        super.onDestroy();
    }
}
