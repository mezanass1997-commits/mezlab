// Message du matin sur Telegram. node tools/message.cjs attendre : attend 8h au Maroc. node tools/message.cjs envoyer [--essai] : envoie une seule fois par jour.
// Réglage : secrets GitHub TELEGRAM_TOKEN (le bot) et TELEGRAM_CHAT (@nom du canal public, ou le numéro d’un compte ou d’un groupe). Ils ne sont jamais écrits dans le journal, qui est public.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), J = path.join(R, 'app/js/'), MARK = path.join(R, '.github/message-envoye.txt'), { TELEGRAM_TOKEN: T, TELEGRAM_CHAT: C, GITHUB_OUTPUT: OUT } = process.env;
globalThis.MB = require(J + 'data.js'); require(J + 'market.js'); require(J + 'fonda.js');
const rd = (f) => { try { return JSON.parse(fs.readFileSync(path.join(R, 'app/fonda', f), 'utf8')); } catch { return null; } }, d = new Date(), day = d.toISOString().slice(0, 10), m = d.getUTCHours() * 60 + d.getUTCMinutes(), test = process.argv.includes('--essai'); // le Maroc est à GMT toute l'année
const out = (k, v) => { if (OUT) fs.appendFileSync(OUT, `${k}=${v}\n`); }, sent = () => { try { return fs.readFileSync(MARK, 'utf8').trim() === day; } catch { return false; } };
(async () => {
  if (!T || !C) return console.log('Telegram n’est pas encore réglé : aucun message.');
  if (!test && (sent() || [0, 6].includes(d.getUTCDay()) || m < 420 || m > 960)) return console.log('Rien à envoyer maintenant (déjà envoyé, week-end, ou hors de 7h à 16h).');
  if (process.argv[2] === 'attendre') { if (!test && m < 480) await new Promise((k) => setTimeout(k, (480 - m) * 6e4 - d.getUTCSeconds() * 1000)); return out('pret', 'oui'); }
  const text = MB.FD.message(rd('jour.json'), rd('rapport.json'), Math.floor(Date.now() / 6e4), 'https://mezanass1997-commits.github.io/mezlab/'); if (!text) return console.log('Pas d’analyse du jour : aucun message.');
  let r, j; try { r = await fetch(`${process.env.TELEGRAM_API || 'https://api.telegram.org'}/bot${T}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: C, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(20000) }); j = await r.json(); } catch { throw new Error('Telegram ne répond pas.'); }
  if (!j.ok) throw new Error(`Telegram refuse le message (${r.status}) : ${{ 401: 'le token est faux', 404: 'le token est faux', 403: 'ajoute ton bot comme administrateur du canal', 400: 'vérifie TELEGRAM_CHAT (@nom du canal) et que ton bot est administrateur du canal' }[r.status] || 'erreur inconnue'}.`);
  console.log('Message envoyé.'); if (!test) { fs.writeFileSync(MARK, day + '\n'); out('envoye', 'oui'); }
})().catch((e) => { console.error(e.message); process.exit(1); });
