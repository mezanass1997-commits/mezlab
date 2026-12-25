package com.mezlab.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;

/** L'app en ligne dans une fenêtre : chaque mise à jour du site arrive ici sans réinstaller. */
public class MainActivity extends Activity {
  private WebView web;
  private ValueCallback<Uri[]> files;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    final String url = getString(R.string.url), host = Uri.parse(url).getHost();
    web = new WebView(this);
    web.setBackgroundColor(0xFF161824);
    if (Build.VERSION.SDK_INT >= 30) web.setOnApplyWindowInsetsListener((v, in) -> {
      android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
      v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED;
    });
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (host.equals(r.getUrl().getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { /* aucune app pour ce lien */ }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='background:#161824;color:#e8ecf4;font:17px sans-serif;display:grid;place-content:center;height:90vh;text-align:center'><p>Pas de connexion internet.</p><p><a style='color:#8ab4ff' href='" + url + "'>Réessayer</a></p>", "text/html", "utf-8", null);
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (files != null) files.onReceiveValue(null);
        files = cb;
        try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 1); } catch (Exception e) { files = null; return false; }
        return true;
      }
    });
    setContentView(web);
    if (b == null || web.restoreState(b) == null) web.loadUrl(url);
  }

  @Override protected void onActivityResult(int q, int r, Intent d) {
    if (q == 1 && files != null) { files.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r, d)); files = null; }
  }

  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }

  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.App && App.back && App.back())", v -> { if (!"true".equals(v)) moveTaskToBack(true); });
  }
}
