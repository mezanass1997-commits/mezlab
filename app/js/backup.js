// Sauvegarde : tout dans un fichier, et retour dans l'app (en ligne ou version HTML).
{
  const MB = self.MB, App = self.App, { $, POPS, esc, toast, openPop, closePop } = App, Store = MB.Store, A = App.acts;
  // enregistre un fichier, dans l'app en ligne ou en version HTML
  App.saveFile = async (filename, data, type = 'text/plain') => {
    if (self.MezAndroid) { const ok = await App.device.send('save', filename, data, type); toast(ok ? 'Enregistré dans Téléchargements, dossier MezLab.' : 'Impossible d’enregistrer le fichier.'); return ok; }
    try { const d = self.claude ? await self.claude.use('downloads') : null; if (d) { await d.save({ filename, data }); return true; } if (self.claude) { toast('Le téléchargement n’est pas possible ici.'); return false; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; } catch { toast('Téléchargement annulé.'); return false; }
  };
  const NAMES = { codes: ['stratégie', 'stratégies'], sessions: ['session de replay', 'sessions de replay'], rules: ['groupe de règles', 'groupes de règles'], notes: ['journal', 'journaux'], draws: ['chart avec dessins', 'charts avec dessins'] }, list = (n) => Object.entries(NAMES).filter(([k]) => n[k]).map(([k, [a, b]]) => `${n[k]} ${n[k] > 1 ? b : a}`);
  let q = null;
  A.bkSave = async () => { const o = await Store.dump(), n = Object.fromEntries(Object.keys(NAMES).map((k) => [k, Object.keys(o.c[k]).length])); if (!list(n).length) { toast('Rien à sauvegarder pour l’instant.'); return; } if (await App.saveFile(`MezLab-sauvegarde-${new Date().toLocaleDateString('sv')}.json`, JSON.stringify(o), 'application/json')) toast('Sauvegarde faite : ' + list(n).join(', ') + '.', 7000); };
  POPS.bk = () => { const n = {}; for (const [k] of q.todo) n[k] = (n[k] || 0) + 1; return ['Restaurer', `<p>Sauvegarde du ${new Date(q.at).toLocaleDateString('fr-FR')} : ${esc(list(q.n).join(', ') || 'vide')}.</p>${q.todo.length ? `<p class="note">À ajouter ou à remettre à jour : ${esc(list(n).join(', '))}. Ce qui est plus récent dans l’app ne change pas, et rien n’est supprimé.</p><button type="button" class="b blue big" data-act="bkLoad">Restaurer</button>` : '<p class="note">L’app a déjà tout ce qu’il y a dans ce fichier.</p>'}<button type="button" class="b line" data-close>Fermer</button>`]; };
  A.bkLoad = async (b) => { b.disabled = true; const n = q.todo.length; await Store.load(q); q = null; closePop(); App.page('strat'); toast(`Restauré : ${n} élément${n > 1 ? 's' : ''}.`); };
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'bkFile') return; const f = e.target.files[0]; if (!f) return; let o = null; try { o = Store.look(JSON.parse(await f.text())); } catch { /* pas un fichier lisible */ }
    if (!o) { toast('Ce fichier n’est pas une sauvegarde MezLab.'); return; } q = o; $('toast').hidden = true; closePop(); openPop('bk');
  });
}
