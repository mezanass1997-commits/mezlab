// Le site et l'application Android : téléchargement de l'APK, ouverture sans Internet, fichiers, heure exacte.
(() => {
  const App = self.App, Store = self.MB.Store, N = self.MezAndroid, web = !self.claude && /^https?:$/.test(location.protocol), here = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), D = App.device = { v: 0, last: 0 }; if (!web) { App.device = null; return; }
  // donne un fichier au téléphone (l'application Android l'enregistre ou le partage)
  D.send = async (what, name, data, type) => { try { const b = data instanceof Blob ? data : new Blob([data], { type }), u = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); return N[what](name, type, u.slice(u.indexOf(',') + 1)) === 'ok'; } catch { return false; } };
  if (N) { try { D.v = N.version(); } catch { /* ancienne version */ } try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { N.copy(String(t)); } } }); } catch { /* on garde celui du navigateur */ } }
  // APK version 1 : l'heure et la batterie du téléphone étaient dessinées sur la page. On laisse la place ici, sans réinstaller
  if (N && D.v < 2 && screen.height - innerHeight < 8) document.documentElement.classList.add('edge');
  const APK = 'apk/mezlab.apk';
  D.html = () => N ? `<h3>Application</h3>${D.last > D.v ? `<p class="note">Une nouvelle version de l’application est prête.</p><a class="b blue" href="${APK}">Mettre à jour l’application</a>` : '<p class="note">Application à jour. Les nouveautés de MezLab arrivent toutes seules.</p>'}` : `<h3>Application Android</h3><a class="b line" href="${APK}" download="MezLab.apk"><i class="i dl"></i>Télécharger l’APK</a><p class="note">Pour installer MezLab sur un téléphone Android. Ouvre le fichier, puis accepte l’installation.</p>`;
  // accueil : bouton direct quand l’application installée est plus ancienne que celle du site
  D.maj = () => N && D.last > D.v ? `<section class="vd few"><h3>Nouvelle version de l’application</h3><p>Télécharge le fichier, ouvre-le, puis touche « Mettre à jour ». Ne supprime pas l’ancienne : tes stratégies restent.</p><div class="btns"><a class="b blue" href="${APK}">Mettre à jour l’application</a></div></section>` : '';
  if (N) fetch('apk/version.json', { cache: 'no-store' }).then((r) => r.json()).then((j) => { D.last = +j.v || 0; if (D.last > D.v) { if (App.app.dataset.page === 'home') App.showHome(); else App.toast('Nouvelle version de l’application : ouvre Accueil.', 7000); } }).catch(() => {});
  // écart entre l'horloge de l'appareil et l'heure du serveur
  const ls = (v) => { try { if (v === undefined) return +localStorage.getItem('mb.skew') || 0; localStorage.setItem('mb.skew', v); } catch { return 0; } }; Store.skew = ls();
  const t0 = Date.now(); fetch('apk/version.json?t=' + t0, { method: 'HEAD', cache: 'no-store' }).then((r) => { const s = Date.parse(r.headers.get('date')), m = (t0 + Date.now()) / 2, d = s + 500 - m; if (Number.isFinite(d) && +(r.headers.get('age') || 0) < 5) { Store.skew = Math.abs(d) < 5000 ? 0 : Math.round(d); ls(Store.skew); } }).catch(() => {});
  if ('serviceWorker' in navigator && (!here || /[?&]sw\b/.test(location.search))) App.soon(() => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {}));
})();
