package com.mytravels.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;

/** Hosts the bundled web app. Nothing is loaded from the network. */
public class MainActivity extends Activity {
    /** A reserved host name, so the page gets a real https origin and its own storage. */
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html";
    private static final int PICK = 1, CREATE = 2;

    private final Files files = new Files();
    private WebView web;
    private ValueCallback<Uri[]> pending;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        FrameLayout frame = new FrameLayout(this);
        frame.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(frame);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // needed to read the photos the person picks
        web.addJavascriptInterface(files, "AndroidFiles");
        web.setBackgroundColor(0);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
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
        ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.appBack && window.appBack())", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == CREATE) {
            files.created(result == RESULT_OK && data != null ? data.getData() : null);
            return;
        }
        if (code != PICK || pending == null) return;
        ValueCallback<Uri[]> cb = pending;
        pending = null;
        cb.onReceiveValue(result == RESULT_OK ? picked(data) : null);
    }

    static Uri[] picked(Intent data) {
        if (data == null) return null;
        ClipData clip = data.getClipData();
        if (clip != null && clip.getItemCount() > 0) {
            Uri[] all = new Uri[clip.getItemCount()];
            for (int i = 0; i < all.length; i++) all[i] = clip.getItemAt(i).getUri();
            return all;
        }
        return data.getData() == null ? null : new Uri[] {data.getData()};
    }

    /** The backup picker asks for ZIP files, the photo picker for images and videos. */
    static Intent zipIntent() {
        return new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"application/zip", "application/x-zip-compressed", "application/octet-stream"});
    }

    static Intent pickIntent() {
        return new Intent(Intent.ACTION_GET_CONTENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"image/*", "video/*"})
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
    }

    static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1);
        switch (ext) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": return "text/javascript";
            case "json": return "application/json";
            case "woff2": return "font/woff2";
            case "jpg": return "image/jpeg";
            case "webm": return "video/webm";
            case "mp4": return "video/mp4";
            default: return "application/octet-stream";
        }
    }

    WebResourceResponse serve(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.equals("/")) path = "/index.html";
        String type = mime(path);
        String charset = type.startsWith("text/") || type.endsWith("json") ? "utf-8" : null;
        try {
            return new WebResourceResponse(type, charset, 200, "OK",
                    Collections.<String, String>emptyMap(), getAssets().open("www" + path));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    /** Lets the page write a backup, piece by piece, to a file the person chose. */
    private class Files {
        private Uri uri;
        private OutputStream out;

        @JavascriptInterface
        public void create(final String name) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                                .addCategory(Intent.CATEGORY_OPENABLE)
                                .setType("application/zip")
                                .putExtra(Intent.EXTRA_TITLE, name), CREATE);
                    } catch (ActivityNotFoundException e) {
                        tell("error");
                    }
                }
            });
        }

        synchronized void created(Uri target) {
            if (target == null) {
                tell("cancel");
                return;
            }
            try {
                uri = target;
                out = getContentResolver().openOutputStream(target);
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                tell(out == null ? "error" : "ok");
            } catch (IOException | RuntimeException e) {
                tell("error");
            }
        }

        @JavascriptInterface
        public synchronized boolean write(String base64) {
            try {
                out.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException | RuntimeException e) {
                return false;
            }
        }

        @JavascriptInterface
        public synchronized boolean finish() {
            try {
                out.close();
                return true;
            } catch (IOException | RuntimeException e) {
                return false;
            } finally {
                out = null;
                screenMaySleep();
            }
        }

        /** Removes a backup that could not be completed, so it is not mistaken for a good one. */
        @JavascriptInterface
        public synchronized void discard() {
            try {
                if (out != null) out.close();
            } catch (IOException e) {
                // The file is deleted next, so a failed close does not matter.
            }
            out = null;
            screenMaySleep();
            try {
                DocumentsContract.deleteDocument(getContentResolver(), uri);
            } catch (IOException | RuntimeException e) {
                // Some storage apps do not allow deleting; the page has already said the backup failed.
            }
        }

        private void screenMaySleep() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        private void tell(String state) {
            web.evaluateJavascript("window.onSaveFile && onSaveFile('" + state + "')", null);
        }
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            return HOST.equals(r.getUrl().getHost()) ? serve(r.getUrl()) : null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOST.equals(r.getUrl().getHost());
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (pending != null) pending.onReceiveValue(null);
            pending = cb;
            try {
                startActivityForResult(p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE ? pickIntent() : zipIntent(), PICK);
                return true;
            } catch (ActivityNotFoundException e) {
                pending = null;
                Toast.makeText(MainActivity.this, "No app on this phone can pick photos.", Toast.LENGTH_LONG).show();
                return false;
            }
        }
    }
}
