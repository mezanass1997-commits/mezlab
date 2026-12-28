package com.mezlab.app;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import org.json.JSONObject;

/**
 * Garde les alertes en marche quand l'app est fermée. Une petite notification reste affichée : Android l'exige pour laisser un service tourner.
 * App à l'écran : la page MezLab s'occupe des alertes, le service attend. App cachée ou fermée : il ouvre veille.html dans une WebView sans écran.
 * Tout reste sur le téléphone : les codes sont dans la mémoire privée de l'app.
 */
public class Veille extends Service {
  static Veille ici; // le service en marche, ou null
  private static final String FIXE = "veille", SIGNAL = "signal", STOP = "stop";
  private static int numero = 10;
  private final Handler h = new Handler(Looper.getMainLooper());
  private WebView web;
  private PowerManager.WakeLock lock;
  private String texte = "Alertes en marche";
  private long depuis;

  static SharedPreferences garde(Context c) { return c.getSharedPreferences("veille", MODE_PRIVATE); }
  static boolean utile(Context c) { return !garde(c).getString("cfg", "").isEmpty(); }

  /** Démarre, met à jour ou arrête, selon ce que la page a donné. */
  static void regle(Context c) {
    if (!utile(c)) { c.stopService(new Intent(c, Veille.class)); return; }
    if (ici != null) { if (ici.web != null) { ici.dort(); ici.reveille(); } return; }
    try { c.startForegroundService(new Intent(c, Veille.class)); } catch (RuntimeException e) { /* Android refuse en arrière-plan : ce sera fait à la prochaine ouverture de l'app */ }
  }

  static void canaux(Context c) {
    NotificationManager m = c.getSystemService(NotificationManager.class);
    NotificationChannel a = new NotificationChannel(FIXE, "Alertes en marche", NotificationManager.IMPORTANCE_LOW); a.setShowBadge(false); a.setDescription("Reste affichée pendant que MezLab surveille tes alertes.");
    NotificationChannel b = new NotificationChannel(SIGNAL, "Signaux et prix", NotificationManager.IMPORTANCE_HIGH); b.enableVibration(true); b.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); b.setDescription("Sonne quand un code donne un signal ou quand un prix est touché.");
    m.createNotificationChannel(a); m.createNotificationChannel(b);
  }

  private static PendingIntent ouvrir(Context c, String voir, int n) {
    Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("voir", voir);
    return PendingIntent.getActivity(c, n, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  private Notification fixe() {
    PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, Veille.class).setAction(STOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = new Notification.Builder(this, FIXE).setSmallIcon(R.drawable.ic_note).setContentTitle("MezLab").setContentText(texte).setOngoing(true).setShowWhen(false).setContentIntent(ouvrir(this, "", 1)).addAction(new Notification.Action.Builder(null, "Arrêter", stop).build());
    if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
    return b.build();
  }

  static void signal(Context c, String titre, String message, String voir) {
    int n = ++numero;
    Notification x = new Notification.Builder(c, SIGNAL).setSmallIcon(R.drawable.ic_note).setContentTitle(titre).setContentText(message).setStyle(new Notification.BigTextStyle().bigText(message)).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true).setContentIntent(ouvrir(c, voir, n)).build();
    try { c.getSystemService(NotificationManager.class).notify(n, x); } catch (RuntimeException e) { /* notifications refusées */ }
  }

  @Override public void onCreate() {
    super.onCreate(); canaux(this);
    try {
      if (Build.VERSION.SDK_INT >= 34) startForeground(1, fixe(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, fixe());
    } catch (RuntimeException e) { stopSelf(); return; }
    ici = this;
    lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MezLab:veille"); lock.setReferenceCounted(false);
    if (!MainActivity.visible) reveille();
  }

  @Override public int onStartCommand(Intent i, int f, int id) {
    if (i != null && STOP.equals(i.getAction())) garde(this).edit().putString("cfg", "").putBoolean("stop", true).apply();
    if (!utile(this)) { stopSelf(); return START_NOT_STICKY; }
    return START_STICKY;
  }

  @Override public IBinder onBind(Intent i) { return null; }
  @Override public void onDestroy() { dort(); ici = null; super.onDestroy(); }

  private final Runnable pas = new Runnable() { // toutes les 5 secondes ; page rouverte toutes les 6 heures, pour garder peu de mémoire et prendre les mises à jour du site
    @Override public void run() {
      if (web == null) return;
      if (SystemClock.elapsedRealtime() - depuis > 6 * 3600000L) { dort(); reveille(); return; }
      web.evaluateJavascript("self.tick&&tick()", null); h.postDelayed(this, 5000);
    }
  };
  private final Runnable encore = this::reveille;

  /** L'app n'est plus à l'écran : la page des alertes démarre. */
  void reveille() {
    h.removeCallbacks(encore); if (web != null || MainActivity.visible || !utile(this)) return;
    lock.acquire(); depuis = SystemClock.elapsedRealtime();
    final String url = getString(R.string.url), hote = Uri.parse(url).getHost();
    try { web = new WebView(this); } catch (RuntimeException e) { web = null; h.postDelayed(encore, 60000); return; } // composant WebView en cours de mise à jour
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
    web.addJavascriptInterface(new Pont(), "MezVeille");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; } // cette page ne va nulle part
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return r.isForMainFrame() && !hote.equals(r.getUrl().getHost()) ? new WebResourceResponse("text/plain", "utf-8", new java.io.ByteArrayInputStream(new byte[0])) : null; }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) rate(v); }
      @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame()) rate(v); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { dort(); h.postDelayed(encore, 5000); } return true; }
    });
    web.loadUrl(url + "veille.html"); h.postDelayed(pas, 5000);
  }

  private void rate(WebView v) { if (v != web) return; dort(); dit("Pas de connexion, je réessaie"); h.postDelayed(encore, 30000); }

  /** L'app revient à l'écran : c'est elle qui surveille. */
  void dort() {
    h.removeCallbacks(pas); h.removeCallbacks(encore);
    if (web != null) { WebView w = web; web = null; w.stopLoading(); w.removeJavascriptInterface("MezVeille"); w.destroy(); }
    if (lock != null && lock.isHeld()) lock.release();
  }

  private void dit(String t) { if (ici != this || t.equals(texte)) return; texte = t; getSystemService(NotificationManager.class).notify(1, fixe()); }

  /** Ce que veille.js peut demander. */
  private class Pont {
    @JavascriptInterface public String config() {
      SharedPreferences p = Veille.garde(Veille.this); boolean essai = p.getBoolean("essai", false); if (essai) p.edit().putBoolean("essai", false).apply();
      try { JSONObject o = new JSONObject(); String c = p.getString("cfg", ""), e = p.getString("etat", ""); if (!c.isEmpty()) o.put("cfg", new JSONObject(c)); if (!e.isEmpty()) o.put("etat", new JSONObject(e)); return o.put("essai", essai).toString(); } catch (org.json.JSONException x) { return "{}"; }
    }
    @JavascriptInterface public void garde(String etat) { Veille.garde(Veille.this).edit().putString("etat", etat).apply(); }
    @JavascriptInterface public void alerte(String titre, String message, String voir) { signal(Veille.this, titre, message, voir); }
    @JavascriptInterface public void dit(String t) { h.post(() -> Veille.this.dit(t)); }
  }

  /** Téléphone rallumé, ou APK mis à jour : les alertes repartent. */
  public static class Reprise extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { String a = i.getAction(); if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) regle(c); }
  }
}
