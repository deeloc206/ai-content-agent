// Offline engine for the content agent demo: learns a voice profile from sample posts, keeps memory
// (ideas, rules, drafts) and assembles Reel scripts and LinkedIn posts from the author's own points.
// Pure functions, no network calls. In production Claude writes the drafts (see n8n/).
const E = {};
E.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EMOJI = /\p{Extended_Pictographic}️?/gu;

/* ---------- sample author: made up ---------- */
E.AUTHOR = { name: 'Dan Reyes', about: 'strength coach for people with desk jobs' };
E.SAMPLE_POSTS = [
`Your back doesn't hate you. Your chair does.

8 hours sitting → tight hips → sore lower back.
It's not age. It's position.

Here's what I tell every client:
→ Stand up every 45 minutes
→ 10 hip hinges, slow
→ Walk while you take calls

Takes 2 minutes. Works better than another massage gun.

Move a little, often. 💪
Save this for your next long day at the desk.
#deskjob #mobility #backpain`,
`Most people quit the gym in week 3.

Not because they're lazy.
Because the plan was built for someone with no job and no kids.

Here's what I tell every client:
→ 3 sessions a week, 40 minutes
→ Same 5 lifts for 8 weeks
→ Miss a day? Just do the next one

Boring works. Boring is how you get strong.

Move a little, often. 💪
Save this if you're starting again on Monday.
#strengthtraining #busyparents #fitness`,
`I used to train 6 days a week. I was tired all the time.

Now I train 3 days. I'm stronger than at 25.

What changed:
→ I sleep 7 hours, minimum
→ I stopped chasing sweat
→ I track lifts, not calories burned

More isn't better. Better is better. ⏱️

Move a little, often. 💪
#strengthtraining #over40 #mobility`,
`Can you get fit with 20 minutes a day?

Yes. If the 20 minutes are honest.

Here's what I tell every client:
→ 5 minutes warm-up, no skipping
→ 2 big lifts, 3 sets each
→ 5 minutes walking to finish

That's it. No 90-minute sessions needed.

Move a little, often. 💪
Save this for your lunch break.
#deskjob #fitness #20minuteworkout`
];
E.SAMPLE_IDEAS = [
  { title: 'The 2-minute stretch I do between calls', points: ['Hip flexor stretch, 30 seconds each side', 'Doorway chest stretch, 30 seconds', '10 slow neck rolls', 'Do it every time a call ends'] },
  { title: 'Why your shoulders hurt after a laptop day', points: ['A low screen pulls your head forward all day', 'Raise the laptop to eye level and use a separate keyboard', 'Every hour: 10 band pull-aparts or wall slides'] },
  { title: 'Walking is underrated', points: [] }
];

/* ---------- 1. voice profile ---------- */
const norm = l => l.toLowerCase().replace(EMOJI, '').replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
const count = (arr) => { const m = new Map(); arr.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const CTA = /^(save|follow|share|comment|dm|tag|send|bookmark|repost|drop|reply)\b/i;
E.profile = posts => {
  posts = posts.map(p => p.trim()).filter(Boolean);
  const p = { posts: posts.length };
  if (!posts.length) return p;
  const lines = posts.flatMap(x => x.split('\n').map(l => l.trim()).filter(Boolean));
  const textLines = lines.filter(l => !/^#/.test(l));
  const sentences = textLines.flatMap(l => l.replace(/^[→•\-*]\s*/, '').split(/(?<=[.!?])\s+/)).filter(s => /\p{L}/u.test(s));
  p.wordsPerSentence = Math.round(sentences.reduce((a, s) => a + s.split(/\s+/).length, 0) / sentences.length * 10) / 10;
  p.shortLines = Math.round(100 * textLines.filter(l => l.split(/\s+/).length <= 8).length / textLines.length);
  const emojis = posts.flatMap(x => x.match(EMOJI) || []);
  p.emojiPerPost = Math.round(emojis.length / posts.length * 10) / 10;
  p.topEmojis = count(emojis).slice(0, 3).map(x => x[0]);
  const tags = posts.flatMap(x => x.match(/#[\p{L}\p{N}_]+/gu) || []);
  p.hashtagsPerPost = Math.round(tags.length / posts.length);
  p.topHashtags = count(tags.map(t => t.toLowerCase())).slice(0, 6).map(x => x[0]);
  const bullets = count(lines.map(l => (l.match(/^(→|•|-|\*|\d+[.)])\s/) || [])[1]).filter(Boolean).map(b => /\d/.test(b) ? '1.' : b));
  p.bullet = bullets.length ? bullets[0][0] : null;
  // lines the author repeats across posts: catchphrases and list intros
  const perPost = posts.map(x => new Set(x.split('\n').map(l => l.trim()).filter(l => l && !/^#/.test(l) && !CTA.test(l)).map(l => norm(l)).filter(l => l.split(' ').length >= 2)));
  const rep = count(perPost.flatMap(s => [...s])).filter(([, n]) => n >= 2).map(([k]) => k);
  const original = k => lines.find(l => norm(l) === k);
  p.listIntro = rep.map(original).find(l => /:$/.test(l)) || null;
  p.signatures = rep.map(original).filter(l => l && !/:$/.test(l));
  const ctas = lines.filter(l => CTA.test(l));
  p.ctas = ctas;
  p.ctaStart = ctas.length ? count(ctas.map(l => l.split(/\s+/).slice(0, 2).join(' '))).at(0)[0] : null;
  const first = posts.map(x => x.split('\n')[0].trim());
  const kind = l => /\?\s*$/.test(l) ? 'question' : /^(i|i'm|i've|my|last|when i)\b/i.test(l) ? 'story' : /\d/.test(l) ? 'number' : 'statement';
  p.openers = Object.fromEntries(count(first.map(kind)));
  const words = posts.join(' ').toLowerCase().match(/\b[a-z']+\b/g) || [];
  const you = words.filter(w => /^(you|your|you're)$/.test(w)).length, me = words.filter(w => /^(i|my|me|i'm)$/.test(w)).length;
  p.voice = you >= me ? 'talks to the reader ("you")' : 'tells own stories ("I")';
  p.lastLineQuestion = Math.round(100 * posts.filter(x => /\?\s*$/.test(x.split('\n').filter(l => l.trim() && !/^#/.test(l.trim())).at(-1) || '')).length / posts.length);
  return p;
};

/* ---------- 2. memory rules from feedback ---------- */
E.parseRule = t => {
  const s = t.trim();
  if (/\bno (emojis?|emoji)\b|\b(stop|don't|do not|never)\b.*\bemojis?\b/i.test(s)) return { kind: 'noEmoji', text: 'No emojis' };
  if (/\bno hashtags?\b|\b(stop|don't|do not|never)\b.*\bhashtags?\b/i.test(s)) return { kind: 'noHashtags', text: 'No hashtags' };
  let m = s.match(/\b(?:never|don't|do not|stop)\s+(?:use|using|say|saying|write|writing)\s+(?:the\s+(?:word|phrase)\s+)?["'“‘]?([^"'”’.!]+?)["'”’]?\s*[.!]?$/i);
  if (m) return { kind: 'ban', word: m[1].trim(), text: `Never use "${m[1].trim()}"` };
  m = s.match(/\b(?:always)\s+(?:end|finish|close)\s+with\s+["'“‘]?([^"'”’]+?)["'”’]?\s*[.!]?$/i);
  if (m) return { kind: 'closer', line: m[1].trim(), text: `Always end with "${m[1].trim()}"` };
  return null;
};

/* ---------- 3. topic and hooks ---------- */
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const lf = s => /^(I|I'm|I've|LinkedIn|[A-Z]{2,})\b/.test(s) ? s : s ? s[0].toLowerCase() + s.slice(1) : s;
E.cleanTopic = t => String(t).replace(/^\s*(please\s+)?(can you\s+|could you\s+)?(write|make|draft|create|do|give me|turn)?\s*(me\s+)?(this\s+into\s+)?(a|an|one|another)?\s*(short\s+)?(instagram\s+|ig\s+|tiktok\s+)?(reels?|video|script|linkedin|post|caption|carousel)?\s*(script|post)?\s*(for|about|on|from)?\s*/i, '').replace(/[.!\s]+$/, '').trim();
const isQuestion = t => /^(why|how|what|when|where|should|can|could|is|are|do|does)\b/i.test(t);
const isClause = t => /\b(is|are|was|were|isn't|aren't|can|can't|will|won't|makes?|hurts?|works?|kills?|beats?|matters?)\b/i.test(t) && !/^(the|a|an|my|your)\b.*\b(i|you)\b/i.test(t);
E.hooks = (topic, p = {}, n = 0) => {
  const t = topic.replace(/\?$/, '');
  let list;
  if (/^how to\b/i.test(t)) list = [`${cap(t)}.`, `${cap(t)}, the simple version.`, `Here's ${lf(t)}.`];
  else if (isQuestion(t)) list = [`${cap(t)}?`, `${cap(t)}? Here's the short answer.`, `Quick one: ${lf(t)}?`];
  else if (isClause(t)) list = [`${cap(t)}.`, `Unpopular opinion: ${lf(t)}.`, `I'll say it: ${lf(t)}.`];
  else list = [`${cap(t)}.`, `Let's talk about ${lf(t)}.`, `Nobody tells you this about ${lf(t)}.`];
  if (n > 0 && p.openers && p.openers.number && !isQuestion(t) && !isClause(t)) list.splice(1, 0, `${n} things about ${lf(t)}.`);
  return list;
};

/* ---------- 4. drafts ---------- */
const apply = (text, rules, p) => {
  let out = text;
  for (const r of rules) {
    if (r.kind === 'noEmoji') out = out.replace(EMOJI, '').replace(/ +$/gm, '');
    if (r.kind === 'noHashtags') out = out.split('\n').filter(l => !/^#/.test(l.trim())).join('\n');
    if (r.kind === 'ban') out = out.replace(new RegExp(`\\s*\\b${r.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), '');
  }
  return out.replace(/\n{3,}/g, '\n\n').trim();
};
const shortLine = (s, max) => { const w = s.split(/\s+/); return w.length <= max ? s : w.slice(0, max).join(' ') + '…'; };
const PUNCH = /\b(really|just|very|actually|basically|literally|simply|honestly)\s+/gi;
const fill = points => points.length ? points : null;

// opts: { kind: 'reel'|'post', topic, points[], variant, shorter, punchier }
E.compose = (opts, p, rules = []) => {
  let points = (opts.points || []).map(x => cap(x.trim())).filter(Boolean);
  const banned = rules.filter(r => r.kind === 'ban').map(r => new RegExp(`\\b${r.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'));
  const clean = l => !banned.some(b => b.test(l));
  if (opts.shorter) points = points.slice(0, 2);
  if (opts.punchier) points = points.map(x => x.replace(PUNCH, ''));
  const hooks = E.hooks(opts.topic, p, points.length);
  const hook = hooks[(opts.variant || 0) % hooks.length];
  const emoji = p.topEmojis && p.topEmojis[0] && p.emojiPerPost >= 0.5 ? ' ' + p.topEmojis[0] : '';
  const closerRule = rules.find(r => r.kind === 'closer');
  const sign = closerRule ? closerRule.line : ((p.signatures || []).find(clean) || '');
  const ctas = (p.ctas || []).filter(clean);
  const cta = ctas.length ? ctas[(opts.variant || 0) % ctas.length] : 'Save this for later.';
  const intro = p.listIntro && clean(p.listIntro) ? p.listIntro : "Here's what works:";
  const tags = (p.topHashtags || []).slice(0, Math.max(0, Math.min(p.hashtagsPerPost || 0, 3))).join(' ');
  const bullet = p.bullet === '1.' ? null : (p.bullet || '-');
  const list = points.map((x, i) => bullet ? `${bullet} ${x}` : `${i + 1}. ${x}`);
  let text;
  if (opts.kind === 'post') {
    const parts = [hook, '', intro, ...list, ''];
    if (sign) parts.push(sign + (sign.match(EMOJI) ? '' : emoji));
    if (!opts.shorter) parts.push(cta);
    if (p.lastLineQuestion >= 50) parts.push('What would you add?');
    if (tags) parts.push(tags);
    text = parts.join('\n');
  } else {
    let t = 3; const beats = [];
    const sec = opts.shorter ? 5 : 7;
    points.forEach((x, i) => { beats.push(`*${i + 1}. ${t}–${t + sec} s*\nOn screen: "${shortLine(x.replace(/[.,]$/, ''), 5)}"\nSay: "${x.replace(/\.?$/, '.')}"`); t += sec; });
    const end = t + 4;
    text = [`🎬 *Reel script · about ${end} seconds*`, '', `*Hook · 0–3 s*\nOn screen: "${shortLine(hook.replace(/[.?]$/, ''), 6)}"\nSay: "${hook}"`, '', beats.join('\n\n'), '', `*Close · ${t}–${end} s*\nSay: "${[sign.replace(EMOJI, '').trim(), cta].filter(Boolean).join(' ')}"`, '', `*Caption*\n${hook}${emoji}\n${cta}${tags ? '\n' + tags : ''}`].join('\n');
  }
  return apply(text, rules, p);
};
E.placeholders = () => ['[the most common mistake people make here]', '[the simple fix that works]', '[a quick result or a short story]'];
E.researchBrief = () => ({
  angles: ['The most common mistake people make here', 'The simplest version someone at a desk can do today', 'What changes after 2 weeks of doing it', 'A popular myth about it that you would push back on'],
  questions: ['Is it worth it if I only have 10 minutes?', 'What should I do first?', 'How do I know it is working?']
});

/* ---------- 5. matching ideas ---------- */
const STOP = new Set('the a an and or of to for in on at with my your i you is are it this that about why how what do does be after before between'.split(' '));
const toks = s => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(w => !STOP.has(w) && w.length > 2);
E.matchIdea = (topic, ideas) => {
  const a = new Set(toks(topic)); if (!a.size) return null;
  let best = null, score = 0;
  ideas.forEach((idea, i) => { const b = toks(idea.title); const hit = b.filter(w => a.has(w)).length; const s = hit / Math.max(2, Math.min(a.size, b.length)); if (hit >= 2 || s >= 0.6) if (s > score) { score = s; best = i; } });
  return best;
};

/* ---------- 6. the agent ---------- */
// state: { samples[], ideas[], rules[], drafts[], pending, last }
const KIND = t => /\b(reels?|video|tiktok|shorts?|script)\b/i.test(t) ? 'reel' : /\b(linkedin|post|caption|carousel)\b/i.test(t) ? 'post' : null;
const NAME = { reel: 'Reel script', post: 'LinkedIn post' };
E.reply = (input, st) => {
  const text = String(input).trim(), low = text.toLowerCase();
  const p = E.profile(st.samples);
  const steps = ['WhatsApp message in', 'Load memory'];
  const done = (msgs, extra = []) => ({ msgs: [].concat(msgs), steps: steps.concat(extra) });
  const draft = (kind, topic, points, from) => {
    const opts = { kind, topic, points, variant: 0 };
    const d = E.compose(opts, p, st.rules);
    st.last = { ...opts, ideaIdx: from };
    st.drafts.unshift({ kind, topic, text: d });
    st.drafts = st.drafts.slice(0, 8);
    st.pending = null;
    return done([d, `Want it *shorter*, *punchier* or *another hook*? Saved to your drafts.`], ['Claude writes in your voice', 'Save draft', 'Send WhatsApp reply']);
  };

  if (!text) return done('Send me an idea, or ask for a Reel or a LinkedIn post.');
  if (/^(hi|hello|hey|help|start|menu)\b/i.test(low)) return done(`Hi ${E.AUTHOR.name.split(' ')[0]}! I'm your content agent. I write in your voice, from your points.\n\n• *idea: …* saves an idea\n• *reel about …* or *LinkedIn post about …*\n• *my ideas* lists what's saved\n• *research …* gives angles to cover\n• *never use "…"* teaches me a rule`, ['Send WhatsApp reply']);

  const rule = E.parseRule(text);
  if (rule) {
    if (!st.rules.some(r => r.text === rule.text)) st.rules.push(rule);
    const extra = st.last ? '\n\nHere is your last draft with the rule applied:\n\n' + E.compose(st.last, p, st.rules) : '';
    if (st.last) st.drafts.unshift({ kind: st.last.kind, topic: st.last.topic, text: E.compose(st.last, p, st.rules) });
    return done(`Got it: ${rule.text.toLowerCase()}. Saved to memory, so it applies to every draft from now on.${extra}`, ['Save rule to memory', 'Send WhatsApp reply']);
  }
  if (/\b(my|show|list|what)\b.*\bideas?\b|^ideas\??$/i.test(low)) {
    if (!st.ideas.length) return done('No ideas saved yet. Send one like *idea: …*');
    return done(`Your ideas:\n${st.ideas.map((x, i) => `${i + 1}. ${x.title}${x.points.length ? ` (${x.points.length} points)` : ''}`).join('\n')}\n\nSay *reel from idea 1* or *post from idea 2*.`, ['Read ideas from memory', 'Send WhatsApp reply']);
  }
  if (/\b(my style|my voice|how do i write|voice profile)\b/i.test(low)) {
    if (!p.posts) return done('I have no posts of yours yet. Paste a few in *Your writing samples*.');
    return done(`From your ${p.posts} posts:\n• Short lines, about ${p.wordsPerSentence} words per sentence\n• Lists with ${p.bullet || 'numbers'}${p.listIntro ? `, introduced by "${p.listIntro}"` : ''}\n• ${p.voice}\n• Sign-off: "${p.signatures[0] || '—'}"\n• Usual call to action starts "${p.ctaStart || '—'}"\n• ${p.topEmojis.join(' ') || 'no emojis'}, ${p.hashtagsPerPost} hashtags per post`, ['Read voice profile', 'Send WhatsApp reply']);
  }
  let m = text.match(/^(?:idea|save(?: this)?(?: idea)?|note|remember)\s*[:\-–]\s*([\s\S]+)$/i);
  if (m) {
    const [title, ...rest] = m[1].split('\n').map(s => s.replace(/^[→•\-*]\s*/, '').trim()).filter(Boolean);
    st.ideas.push({ title: title.replace(/[.!]$/, ''), points: rest });
    st.pending = { want: 'kind', ideaIdx: st.ideas.length - 1 };
    return done(`Saved as idea ${st.ideas.length}: "${title.replace(/[.!]$/, '')}"${rest.length ? ` with ${rest.length} points` : ''}. Want a *Reel script* or a *LinkedIn post* from it?`, ['Save idea to memory', 'Send WhatsApp reply']);
  }
  if (st.last && /^(shorter|shorten|punchier|more punchy|another hook|new hook|different hook|other hook|try again|again)\b/i.test(low)) {
    const o = { ...st.last };
    if (/short/.test(low)) o.shorter = true;
    if (/punch/.test(low)) o.punchier = true;
    if (/hook|again/.test(low)) o.variant = (o.variant || 0) + 1;
    st.last = o;
    const d = E.compose(o, p, st.rules); st.drafts.unshift({ kind: o.kind, topic: o.topic, text: d });
    return done(d, ['Claude revises the last draft', 'Save draft', 'Send WhatsApp reply']);
  }
  m = text.match(/^research\s*(?:on|about)?\s*:?\s*(.*)$/i);
  if (m || /^research it\b/i.test(low)) {
    const topic = (m && m[1] && !/^it\b/i.test(m[1])) ? E.cleanTopic(m[1]) : st.pending?.topic || st.last?.topic;
    if (!topic) return done('What should I research? For example *research desk posture*.');
    const r = E.researchBrief(topic);
    st.pending = { want: 'points', kind: st.pending?.kind || st.last?.kind || 'post', topic, research: true };
    return done([`Research brief: *${topic}*\n\nAngles worth covering:\n${r.angles.map((a, i) => `${i + 1}. ${a}`).join('\n')}\n\nQuestions people ask:\n${r.questions.map(q => `• ${q}`).join('\n')}`, `In the live version I search the web and send sources with each point. Send me your 2–3 points, or say *go* and I'll draft with [brackets] where your experience goes.`], ['Web search', 'Summarise sources', 'Send WhatsApp reply']);
  }
  m = low.match(/\bidea\s*#?\s*(\d+)\b/);
  const kind = KIND(text);
  if (m) {
    const i = +m[1] - 1, idea = st.ideas[i];
    if (!idea) return done(`I don't have idea ${m[1]}. Say *my ideas* to see the list.`);
    if (!kind) { st.pending = { want: 'kind', ideaIdx: i }; return done(`Idea ${i + 1}: "${idea.title}". Reel script or LinkedIn post?`); }
    if (!idea.points.length) { st.pending = { want: 'points', kind, topic: idea.title, ideaIdx: i }; return done(`"${idea.title}" has no points yet. What are the 2–3 things you want to say? One per line. Or say *research it*.`); }
    return draft(kind, idea.title, idea.points, i);
  }
  if (st.pending && st.pending.want === 'kind' && kind && !E.cleanTopic(text)) {
    const idea = st.ideas[st.pending.ideaIdx];
    if (!idea.points.length) { st.pending = { want: 'points', kind, topic: idea.title, ideaIdx: st.pending.ideaIdx }; return done(`What are the 2–3 points you want to make about "${idea.title}"? One per line. Or say *research it*.`); }
    return draft(kind, idea.title, idea.points, st.pending.ideaIdx);
  }
  if (st.pending && st.pending.want === 'kind-topic' && kind && !E.cleanTopic(text)) {
    const topic = st.pending.topic, i = E.matchIdea(topic, st.ideas);
    if (i != null && st.ideas[i].points.length) return draft(kind, st.ideas[i].title, st.ideas[i].points, i);
    st.pending = { want: 'points', kind, topic };
    return done(`${NAME[kind]} about *${topic}*. What are the 2–3 points you want to make? One per line. Or say *research it*.`);
  }
  if (kind) {
    const topic = E.cleanTopic(text);
    if (!topic) { st.pending = { want: 'topic', kind }; return done(`Sure, a ${NAME[kind]}. What's it about?`); }
    const i = E.matchIdea(topic, st.ideas);
    if (i != null && st.ideas[i].points.length) return draft(kind, st.ideas[i].title, st.ideas[i].points, i);
    st.pending = { want: 'points', kind, topic };
    return done(`${NAME[kind]} about *${topic}*. What are the 2–3 points you want to make? One per line. I write from your points so it stays accurate. Or say *research it* for angles first.`, ['Check ideas in memory', 'Send WhatsApp reply']);
  }
  if (st.pending && st.pending.want === 'topic') { const topic = E.cleanTopic(text) || text; st.pending = { want: 'points', kind: st.pending.kind, topic }; return done(`Got it: *${topic}*. Your 2–3 points? One per line. Or *research it*.`); }
  if (st.pending && st.pending.want === 'points') {
    const pend = st.pending;
    const pts = /^(go|ok|yes|draft it|just write it)\b/i.test(low) ? E.placeholders(pend.topic) : (text.includes('\n') ? text.split('\n') : text.split(/;|\.\s+/)).map(s => s.replace(/^[→•\-*\d.)]+\s*/, '').trim()).filter(Boolean);
    if (pend.ideaIdx != null && !/^\[/.test(pts[0])) st.ideas[pend.ideaIdx].points = pts;
    return draft(pend.kind, pend.topic, pts, pend.ideaIdx);
  }
  if (st.pending && st.pending.want === 'kind') return done('Reel script or LinkedIn post?');
  st.pending = { want: 'kind-topic', topic: E.cleanTopic(text) || text };
  return done(`Want *${st.pending.topic}* as a Reel script or a LinkedIn post? Or send *idea: ${st.pending.topic}* to save it for later.`);
};

if (typeof module !== 'undefined') module.exports = E;
