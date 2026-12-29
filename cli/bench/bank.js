// The model bank: what is saved for good, with a card about what it is and which techniques are worth using again.
const ASIDE = '(?:(?:oh|yeah|yep|yes|ok|okay|alright|right|perfect|great|nice|cool|awesome|good|love it|i love it|i like it|like it|that\'?s (?:good|great|it|perfect|nice)|looks? (?:good|great)|now|so|and|then|please|let\'?s|lets|just|actually|can you|could you|we|i|we\'?ll|i\'?ll|want to|wanna|should|go ahead and)[,.! ]+)*';
const THING = '(?:this|that|it|this one|that one|this model|that model|the model|the [\\w -]{2,30}?|this [\\w -]{2,30}?)', PLACE = '(?:our|the|this|my|a)?\\s*(?:3 ?-?d |three ?-?d |three dee )?(?:model |models )?';
const BANK = new RegExp(`^${ASIDE}(?:want|save|keep|store|put|add|archive|bank|file|need|use)\\s+${THING}\\s*(?:(?:to be |saved )?(?:in|into|to|for|inside)\\s+${PLACE}(?:bank|bang|library|archive|collection))?(?:,? (?:please|too|as well))?[.! ]*$`, 'i');
const GAME = new RegExp(`^${ASIDE}(?:want|save|keep|store|put|add|need|use|mark)\\s+${THING}\\s*(?:in|into|to|for|inside)\\s+(?:our|the|this|my)?\\s*(?:game)(?:,? (?:please|too|as well))?[.! ]*$`, 'i'), SAVE = /\b(save|keep|store|archive|bank|file)\b/i, NAMED = /\b(bank|bang|library|archive|collection)[.! ]*(please|too|as well)?[.! ]*$/i;

/** 'game', 'bank' or null for a whole sentence that asks for nothing else. "Put it on the table" and "use that" are not meant. */
export function wants(t, game) { t = game ? t.replace(game, 'game') : t; t = t.trim(); if (t.length > 110) return null; if (GAME.test(t)) return 'game'; return BANK.test(t) && (NAMED.test(t) || (SAVE.test(t) && /\b(this|that|it|model|one)[.! ]*(please)?[.! ]*$/i.test(t))) ? 'bank' : null; }

export function cardPrompt(m) {
  return `You keep the archive of a small studio's 3D models. Write the index card for this model, for people and for the next model maker. Plain words, concrete, nothing invented: only what the script and the talk show.
Answer with JSON alone: {"about": "one sentence: what it is, its age and state; not where it is filed or sent", "tags": ["3 to 6 lower-case words to find it by"], "materials": ["..."], "techniques": [{"name": "2 to 5 words", "how": "one or two sentences with the helpers and numbers that made it work, useful for another model"}], "watch": "one sentence on its weakest spot or what to mind when using it, or empty"}
2 to 4 techniques, only those worth using again; leave out the obvious.

MODEL: ${m.name}, ${m.size.map((v) => v.toFixed(3)).join(' x ')} m, ${m.parts} parts.
WHAT WAS SAID:
${m.talk.map((t) => `${t.who === 'you' ? 'Person' : 'Maker'}: ${t.text}`).join('\n').slice(-4000)}
SCRIPT:
${m.script}`;
}
export function readCard(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0) return null; let x; try { x = JSON.parse(text.slice(a, b + 1)); } catch { return null; }
  const t = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : ''), list = (v, n) => (Array.isArray(v) ? v.map((w) => t(w, 40)).filter(Boolean).slice(0, n) : []);
  return t(x.about, 300) ? { about: t(x.about, 300), tags: list(x.tags, 6), materials: list(x.materials, 8), techniques: (Array.isArray(x.techniques) ? x.techniques : []).slice(0, 4).map((q) => ({ name: t(q?.name, 60), how: t(q?.how, 400) })).filter((q) => q.name && q.how), watch: t(x.watch, 300) } : null;
}
/** What the bank teaches, for the next model: techniques that worked, and the script of a model that is named. */
export function lessons(kept, ask, id) {
  const banked = kept.filter((d) => d.bank && d.id !== id), T = banked.flatMap((d) => (d.card?.techniques ?? []).map((t) => `- ${t.name} (${d.name}): ${t.how}`)).slice(0, 14), low = ask.toLowerCase(), like = banked.find((d) => low.includes(d.name.toLowerCase()));
  return { techniques: T.join('\n'), like: like ? { name: like.name, script: like.script.slice(0, 24000) } : null };
}
