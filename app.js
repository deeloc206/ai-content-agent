// UI for the content agent demo. Static: replies come from engine.js; in production the same
// conversation runs in n8n with Claude (see n8n/content-agent.json). Memory is kept in localStorage.
{
const $ = s => document.querySelector(s), esc = E.esc;
const KEY = 'ai-content-agent-demo-v1';
const fresh = () => ({ samples: E.SAMPLE_POSTS.slice(), ideas: JSON.parse(JSON.stringify(E.SAMPLE_IDEAS)), rules: [], drafts: [], pending: null, last: null, chat: [] });
let st;
try { st = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || 'null') }; } catch (e) { st = fresh(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
const time = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const fmt = t => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>').replace(/\n/g, '<br>');
const slow = !matchMedia('(prefers-reduced-motion: reduce)').matches;

const bubble = (m) => {
  const d = document.createElement('div');
  if (m.who === 'hint') { d.className = 'hint'; d.textContent = m.text; }
  else if (m.voice) { d.className = 'b me voice'; d.innerHTML = `🎤 <i aria-hidden="true"></i> 0:${m.voice}<small>${m.at}</small>`; }
  else { d.className = 'b ' + m.who; d.innerHTML = fmt(m.text) + `<small>${m.at}</small>`; }
  $('#msgs').appendChild(d); $('#msgs').scrollTop = $('#msgs').scrollHeight;
};
const push = m => { st.chat.push(m); st.chat = st.chat.slice(-60); bubble(m); };

const renderSide = () => {
  const p = E.profile(st.samples);
  $('#prof').innerHTML = p.posts ? [
    ['Learned from', `${p.posts} posts`], ['Sentence length', `about ${p.wordsPerSentence} words`], ['Short lines', p.shortLines + '%'],
    ['Lists', p.bullet || 'none'], ['List intro', p.listIntro ? `"${p.listIntro}"` : 'none'], ['Sign-off', p.signatures[0] ? `"${p.signatures[0]}"` : 'none'],
    ['Call to action', p.ctaStart ? `starts "${p.ctaStart}…"` : 'none'], ['Emojis', p.topEmojis.length ? `${p.topEmojis.join(' ')} (${p.emojiPerPost} per post)` : 'none'],
    ['Hashtags', p.topHashtags.slice(0, 3).join(' ') || 'none'], ['Openers', Object.keys(p.openers).join(', ')], ['Voice', p.voice]
  ].map(([k, v]) => `<li><b>${k}:</b> ${esc(v)}</li>`).join('') : '<li>No posts yet</li>';
  $('#ideas').innerHTML = st.ideas.length ? st.ideas.map((x, i) => `<li><span>${i + 1}. ${esc(x.title)}${x.points.length ? ` <span class="mute">(${x.points.length} points)</span>` : ' <span class="mute">(no points yet)</span>'}</span><button data-say="reel from idea ${i + 1}">Reel</button><button data-say="post from idea ${i + 1}">Post</button></li>`).join('') : '<li class="mute">None yet</li>';
  $('#rules').innerHTML = st.rules.length ? st.rules.map((r, i) => `<li><span>${esc(r.text)}</span><button data-unrule="${i}" aria-label="Remove rule ${esc(r.text)}">Remove</button></li>`).join('') : '<li class="mute">None yet. Try: never use "client", or no emojis</li>';
  $('#drafts').innerHTML = st.drafts.length ? st.drafts.slice(0, 5).map((d, i) => `<details${i === 0 ? ' open' : ''}><summary>${d.kind === 'reel' ? 'Reel script' : 'LinkedIn post'}: ${esc(d.topic)}</summary><pre>${esc(d.text.replace(/\*/g, ''))}</pre><button data-copy="${i}">Copy</button></details>`).join('') : '<p class="mute" style="font-size:14px">None yet</p>';
};
const steps = list => { $('#steps').innerHTML = list.map((s, i) => `<li style="animation-delay:${i * 90}ms">${esc(s)}</li>`).join(''); };

const send = async (text, voice) => {
  text = text.trim(); if (!text) return;
  if (voice) { push({ who: 'me', voice: '09', at: time() }); push({ who: 'hint', text: 'Voice note transcribed: "' + text.replace(/\n/g, ' / ') + '"' }); }
  else push({ who: 'me', text, at: time() });
  const res = E.reply(text, st);
  if (voice) res.steps.splice(1, 0, 'Download voice note', 'Speech to text');
  steps(res.steps);
  const t = document.createElement('div'); t.className = 'b bot typing'; t.textContent = 'typing…'; $('#msgs').appendChild(t); $('#msgs').scrollTop = 1e6;
  await new Promise(ok => setTimeout(ok, slow ? 650 : 0)); t.remove();
  res.msgs.forEach(m => push({ who: 'bot', text: m, at: time() }));
  save(); renderSide();
};

const VOICE = 'idea: The one exercise I would keep if I could only pick one\nGoblet squats work legs, core and posture\nYou only need one dumbbell\n3 sets of 10, twice a week';
$('#form').addEventListener('submit', e => { e.preventDefault(); const v = $('#in').value; $('#in').value = ''; send(v); });
$('#in').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#form').requestSubmit(); } });
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.dataset.voice ? send(VOICE, true) : send(b.textContent); });
document.querySelector('.card').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.say) send(b.dataset.say);
  if (b.dataset.unrule) { st.rules.splice(+b.dataset.unrule, 1); save(); renderSide(); }
  if (b.dataset.copy) { const d = st.drafts[+b.dataset.copy]; navigator.clipboard && navigator.clipboard.writeText(d.text.replace(/\*/g, '')).then(() => { b.textContent = 'Copied'; }, () => {}); }
});
const showSamples = () => { $('#samples').value = st.samples.join('\n---\n'); };
$('#learn').addEventListener('click', () => {
  const posts = $('#samples').value.split(/\n-{3,}\n/).map(s => s.trim()).filter(Boolean);
  if (!posts.length) return;
  st.samples = posts; save(); renderSide(); steps(['Read writing samples', 'Claude builds a voice profile', 'Save profile to memory']);
  push({ who: 'hint', text: `Voice profile updated from ${posts.length} posts` });
});
$('#restore').addEventListener('click', () => { st.samples = E.SAMPLE_POSTS.slice(); showSamples(); save(); renderSide(); });
$('#reset').addEventListener('click', () => { st = fresh(); save(); $('#msgs').innerHTML = '<div class="hint">Write as Dan. Try "my ideas" or "reel from idea 1".</div>'; showSamples(); renderSide(); steps([]); });

st.chat.forEach(bubble);
showSamples(); renderSide();
}
