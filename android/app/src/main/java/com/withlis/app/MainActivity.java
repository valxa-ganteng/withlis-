package com.withlis.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private WebView webView;
    private volatile String pendingAuthUrl = "";
    private String pendingShare = "";
    private boolean pageLoaded;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(246, 242, 236));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        readIncomingIntent(getIntent());

        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(false);
        webView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && APP_HOST.equals(uri.getHost())) return false;
                if ("withlis".equals(uri.getScheme()) && "auth".equals(uri.getHost())) {
                    pendingAuthUrl = queryFrom(uri);
                    view.reload();
                    return true;
                }
                openExternal(uri.toString());
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                deliverPendingShare();
            }
        });
        setContentView(webView);
        loadApp();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readIncomingIntent(intent);
        if (webView == null) return;
        if (!pendingAuthUrl.isEmpty()) {
            pageLoaded = false;
            loadApp();
        } else {
            deliverPendingShare();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    private void readIncomingIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && "withlis".equals(data.getScheme()) && "auth".equals(data.getHost())) {
            pendingAuthUrl = queryFrom(data);
        }
        if (Intent.ACTION_SEND.equals(intent.getAction())
                && "text/plain".equals(intent.getType())) {
            CharSequence shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (shared != null) pendingShare = shared.toString();
        }
    }

    private static String queryFrom(Uri uri) {
        String query = uri.getEncodedQuery();
        return query == null || query.isEmpty() ? "" : "?" + query;
    }

    private void loadApp() {
        String url = "https://" + APP_HOST + "/assets/www/index.html" + pendingAuthUrl;
        pendingAuthUrl = "";
        webView.loadUrl(url);
    }

    private void deliverPendingShare() {
        if (!pageLoaded || pendingShare.isEmpty()) return;
        String text = pendingShare;
        pendingShare = "";
        webView.evaluateJavascript(
                "if(window.WithlisOnShare){window.WithlisOnShare("
                        + JSONObject.quote(text)
                        + ");}else{localStorage.setItem('withlis.share.pending',"
                        + JSONObject.quote(text) + ");}", null);
    }

    private void openExternal(String value) {
        Uri uri = Uri.parse(value);
        String scheme = uri.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)
                && !"mailto".equals(scheme) && !"tel".equals(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException exception) {
            Toast.makeText(this, "Tidak ada aplikasi untuk membuka tautan ini", Toast.LENGTH_SHORT).show();
        }
    }

}
