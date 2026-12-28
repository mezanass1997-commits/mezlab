package com.mezlab.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.View;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;

/** L'app en ligne dans une fenêtre : chaque mise à jour du site arrive ici sans réinstaller. */
public class MainActivity extends Activity {
  static volatile boolean visible; // l'app est à l'écran : c'est la page qui surveille les alertes, pas le service
  private volatile String voir = ""; // marché à ouvrir après un toucher sur une notification
  private WebView web;
  private ValueCallback<Uri[]> files;
  private FrameLayout root;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); prend(getIntent());
    final String url = getString(R.string.url), host = Uri.parse(url).getHost();
    web = new WebView(this);
    web.setBackgroundColor(0xFF121214);
    // une WebView ignore ses propres marges : c'est le cadre autour qui laisse la place à l'heure, à la caméra, au clavier et à la barre du bas
    root = new FrameLayout(this);
    root.setBackgroundColor(0xFF121214);
    root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener((v, in) -> {
        android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
        v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED;
      });
    }
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "MezAndroid"); // seul le site MezLab s'ouvre ici, les autres liens partent dans le navigateur
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("https".equals(u.getScheme()) && host.equals(u.getHost()) && !u.getPath().endsWith(".apk")) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* aucune app pour ce lien */ }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='background:#121214;color:#f5f5f3;font:17px sans-serif;display:grid;place-content:center;height:90vh;text-align:center'><p>Pas de connexion internet.</p><p><a style='color:#fff' href='" + url + "'>Réessayer</a></p>", "text/html", "utf-8", null);
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; } // mémoire pleine : on repart
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (files != null) files.onReceiveValue(null);
        files = cb;
        try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 1); } catch (Exception e) { files = null; return false; }
        return true;
      }
    });
    setContentView(root);
    if (b == null || web.restoreState(b) == null) web.loadUrl(url);
  }

  private void prend(Intent i) { String v = i == null ? null : i.getStringExtra("voir"); if (v != null && !v.isEmpty()) { voir = v; i.removeExtra("voir"); } }
  private void rappel() { if (web != null) web.evaluateJavascript("window.App&&App.cal&&App.cal.droits&&App.cal.droits()", null); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); prend(i); }
  @Override protected void onStart() { super.onStart(); visible = true; if (Veille.ici != null) Veille.ici.dort(); else Veille.regle(this); }
  @Override protected void onResume() { super.onResume(); rappel(); }
  @Override protected void onStop() { visible = false; if (Veille.ici != null) Veille.ici.reveille(); super.onStop(); }
  @Override protected void onDestroy() { if (web != null) { root.removeAllViews(); web.destroy(); web = null; } super.onDestroy(); } // le service peut garder l'app en mémoire : l'ancienne page ne doit pas rester

  // ---- autorisations pour les alertes : notifications, puis batterie
  private boolean batterieLibre() { return getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()); }
  private void batterie() {
    if (batterieLibre()) return;
    try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
    catch (RuntimeException e) { try { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } catch (RuntimeException x) { /* pas ce réglage sur ce téléphone */ } }
  }
  @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) { super.onRequestPermissionsResult(q, p, r); if (q == 2) { batterie(); rappel(); } }

  /** Ce que la page peut demander au téléphone : enregistrer ou partager un fichier, copier, plein écran, alertes. */
  private class Bridge {
    @JavascriptInterface public int version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; } }
    @JavascriptInterface public void copy(String t) { runOnUiThread(() -> ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("MezLab", t))); }
    @JavascriptInterface public String save(String name, String mime, String data) { return write(name, mime, data) != null ? "ok" : ""; }
    @JavascriptInterface public String share(String name, String mime, String data) {
      Uri u = write(name, mime, data); if (u == null || Build.VERSION.SDK_INT < 29) return "";
      runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Partager")));
      return "ok";
    }
    @JavascriptInterface public void full(boolean on) { runOnUiThread(() -> bars(on)); }
    /** Alertes à surveiller app fermée (JSON), ou "" pour arrêter. */
    @JavascriptInterface public void veille(String cfg) { Veille.garde(MainActivity.this).edit().putString("cfg", cfg).putBoolean("stop", false).apply(); runOnUiThread(() -> Veille.regle(MainActivity.this)); }
    /** Ce que le service a annoncé depuis la dernière fois. */
    @JavascriptInterface public String retour() {
      SharedPreferences p = Veille.garde(MainActivity.this); String e = p.getString("etat", ""); boolean stop = p.getBoolean("stop", false); p.edit().remove("etat").putBoolean("stop", false).apply();
      try { org.json.JSONObject o = e.isEmpty() ? new org.json.JSONObject() : new org.json.JSONObject(e); return o.put("stop", stop).toString(); } catch (org.json.JSONException x) { return ""; }
    }
    @JavascriptInterface public String voir() { String v = voir; voir = ""; return v; }
    @JavascriptInterface public String droits() {
      Veille.canaux(MainActivity.this); NotificationManager m = getSystemService(NotificationManager.class); NotificationChannel c = m.getNotificationChannel("signal");
      return "{\"n\":" + (m.areNotificationsEnabled() && c != null && c.getImportance() != NotificationManager.IMPORTANCE_NONE) + ",\"b\":" + batterieLibre() + ",\"on\":" + (Veille.ici != null) + "}";
    }
    @JavascriptInterface public void demander() { runOnUiThread(() -> { if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 2); else batterie(); }); }
    @JavascriptInterface public void reglages() { runOnUiThread(() -> { try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (RuntimeException e) { /* rien */ } }); }
    @JavascriptInterface public void essai() { Veille.garde(MainActivity.this).edit().putBoolean("essai", true).apply(); }
  }

  /** Écrit dans Téléchargements/MezLab (dossier de l'app avant Android 10). */
  private Uri write(String name, String mime, String data) {
    try {
      byte[] b = Base64.decode(data, Base64.DEFAULT); String n = name.replaceAll("[^\\p{L}\\p{N} ()._-]", "").trim(); if (n.isEmpty()) n = "MezLab";
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.DISPLAY_NAME, n); v.put(MediaStore.MediaColumns.MIME_TYPE, mime); v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MezLab");
        Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (u == null) return null;
        try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(b); } return u;
      }
      File f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), n); try (OutputStream o = new FileOutputStream(f)) { o.write(b); }
      runOnUiThread(() -> Toast.makeText(this, f.getPath(), Toast.LENGTH_LONG).show()); return Uri.fromFile(f);
    } catch (Exception e) { return null; }
  }

  @SuppressWarnings("deprecation")
  private void bars(boolean on) {
    if (Build.VERSION.SDK_INT >= 30) {
      WindowInsetsController c = getWindow().getInsetsController(); if (c == null) return;
      c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
      if (on) c.hide(WindowInsets.Type.systemBars()); else c.show(WindowInsets.Type.systemBars()); root.requestApplyInsets();
    } else getWindow().getDecorView().setSystemUiVisibility(on ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : 0);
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
