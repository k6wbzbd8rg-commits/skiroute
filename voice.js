/* Sprachansagen während der Navigation, mit der Stimme des Handys. Aus, bis man sie einschaltet.
   Angesagt werden: nächster Lift oder nächste Piste, jeder Kilometer, Ziel, Abweichung, fehlendes GPS und Warnungen. */
const canSpeak = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
let voicePick = null; // null: noch nicht gelesen
const voiceOn = () => canSpeak && (voicePick ??= store.get('sr.voice', false) === true);
function setVoice(on) { voicePick = on; store.set('sr.voice', on); }
/* Zeichen, die auf dem Bildschirm helfen, aber vorgelesen stören */
const spoken = (s) => String(s).replace(/↑ */g, t('voiceLift') + ' ').replace(/↓ */g, t('voiceDown') + ' ').replace(/\s*→\s*/g, ', ').replace(/\s*·\s*/g, '. ').replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
/* Stimme in der Sprache der App. undefined: das Handy hat seine Liste noch nicht geladen, null: es gibt keine */
function voiceFor() { const l = speechSynthesis.getVoices(); if (!l.length) return undefined; const w = LOCALES[li()].slice(0, 2); return l.find((v) => v.lang.toLowerCase().startsWith(w) && v.localService) || l.find((v) => v.lang.toLowerCase().startsWith(w)) || null; }
function speak(text, urgent) {
  if (!text || !voiceOn()) return;
  const v = voiceFor(); if (v === null) return; // lieber still als unverständlich
  if (urgent || speechSynthesis.pending) speechSynthesis.cancel(); // Warnungen zuerst, und nichts Veraltetes nachholen
  const u = new SpeechSynthesisUtterance(spoken(text)); u.lang = LOCALES[li()]; if (v) u.voice = v;
  speechSynthesis.speak(u);
}
/* Einmal je Stück der Route: GPS wackelt an den Übergängen */
function voiceStep(r, along, text, back) {
  const said = (rec.said ||= {});
  const k = rec.goalT && !back ? 'goal' : back ? 'back' : r.steps ? 's' + stepAt(r, along) : 'k' + Math.ceil(rec.remain / 1000);
  if (said[k]) return; said[k] = 1; speak(text);
}
const voiceBtn = () => (canSpeak ? `<button class="btn alt wide" data-voice aria-pressed="${voiceOn()}">${voiceOn() ? '🔊' : '🔇'} ${t(voiceOn() ? 'voiceIsOn' : 'voiceIsOff')}</button>` : '');
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-voice]');
  if (b) {
    setVoice(!voiceOn());
    if (!voiceOn()) speechSynthesis.cancel(); else if (voiceFor() === null) { setVoice(false); toast(t('voiceNone'), 7000); } else speak(t('voiceIsOn'));
    b.outerHTML = voiceBtn(); $('sheetBody').querySelector('[data-voice]')?.focus({ preventScroll: true });
  } else if (canSpeak && e.target.closest?.('#rStop,#drStop')) speechSynthesis.cancel();
  else if (e.target.closest?.('#rStart,#rSim,#dResume')) speak(t('voiceIsOn')); // iPhones erlauben die Stimme erst nach einem Tippen
}, true);
