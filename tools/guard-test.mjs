#!/usr/bin/env node
// Gives the guard things that it has to refuse and things that it has to let through, in throwaway repos.
// Usage: node tools/guard-test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const guard = path.join(import.meta.dirname, 'guard.mjs'), hooks = path.join(import.meta.dirname, '../.githooks'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-test-'));
const ME = '1+someone@users.noreply.github.com', WORDS = 'secret castle\nzorgblatt\nz\u00f6rgbl\u00e4tt\nQ7x\nred fox\nonly in texts: q8y\nOnly in text:quillfeather';
let bad = 0, many = 0;
// Windows links folders for everybody and files only with a special right. The mode of a file says nothing there, and so
// the guard uses no private file with grants.
const WINDOWS = process.platform === 'win32', NOT_THERE = 'on Windows nobody can say';
const link = (to, from) => fs.symlinkSync(to, from, WINDOWS ? 'junction' : undefined);
// Put together here, so that the guard doesn't find them in this very file.
const at = (a, b) => `${a}@${b}`, folder = ['', 'Users', 'somebody', 'x'].join('/'), key = `gh${'p'}_${'a'.repeat(36)}`;

function repo(files, { mail = ME, name = 'a', message = 'one', then } = {}) {
  const dir = fs.mkdtempSync(path.join(base, 'r')), env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: name, GIT_COMMITTER_NAME: name, GIT_AUTHOR_EMAIL: mail, GIT_COMMITTER_EMAIL: mail, ORC_BLOOD_GRANTS: '{}', ORC_BLOOD_PRIVATE_WORDS: WORDS };
  for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) delete env[k];
  const git = (...a) => execFileSync('git', a, { cwd: dir, env, stdio: 'pipe' }).toString().trim();
  const put = (fs_) => { for (const [n, c] of Object.entries(fs_)) { fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true }); if (c === null) fs.rmSync(path.join(dir, n)); else fs.writeFileSync(path.join(dir, n), c); } git('add', '-A'); };
  git('init', '-q', '-b', 'main'); put(files);
  const run = (...a) => spawnSync('node', [guard, ...a], { cwd: dir, env, encoding: 'utf8' });
  const staged = run('--staged', '--need-words');
  git('commit', '-q', '-m', message);
  if (then) { put(then); git('commit', '-q', '-m', 'two'); }
  return { dir, env, run, git, staged, all: run('--need-words') };
}
function want(name, r, code, text) {
  many += 1;
  const said = r.stdout + r.stderr, ok = r.status === code && (!text || said.includes(text)) && !/castle|zorgblatt|z\u00f6rgbl|Q7x|q8y|quillfeather/i.test(said.normalize('NFC'));      // it never says the word
  if (!ok) { bad += 1; console.log(`FAIL ${name}: exit ${r.status}, wanted ${code}${text ? ` with "${text}"` : ''}\n${said}`); } else console.log(`ok   ${name}`);
}
const both = (name, files, code, text, o) => { const r = repo(files, o); want(`${name}, before the commit`, r.staged, code, text); want(`${name}, in the history`, r.all, code, text); };

try {
  both('plain text', { 'a.md': `Write to ${at('you', 'example.com')}, or clone ${at('git', 'github.com')}:a/b. picture${at('', '2x.png')}` }, 0);
  both('a mail address', { 'a.md': `x\n${at('jo.doe', 'mail.example-company.com')}` }, 1, 'a.md:2: a mail address');
  both('a folder of a computer', { 'a.mjs': `open('${folder}')` }, 1, 'a folder of somebody');
  both('an access key', { 'a.json': `"${key}"` }, 1, 'an access key');
  both('a private word', { 'a.blood': 'let secret_castle = 1' }, 1, 'line 1 of the list');
  both('a private word in capitals', { 'a.wgsl': '// ZorgBlatt' }, 1, 'line 2 of the list');
  both('a private word as a file name', { 'zorgblatt.md': 'x' }, 1, 'line 2 of the list');
  both('a picture without a licence', { 'a.png': Buffer.from([1, 0, 2]) }, 1, 'tools/files.json');
  both('a picture with one', { 'a.png': Buffer.from([1, 0, 2]), 'tools/files.json': '{"a.png":{"from":"made here","licence":"MIT"}}' }, 0);
  both('a program that calls itself text', { 'a.md': Buffer.from([65, 0, 66]) }, 1, 'not a kind of text file');
  both('a large file', { 'a.txt': 'x'.repeat(1100000) }, 1, 'over 1 MB');
  both('an address of one\'s own', { 'a.md': 'x' }, 1, 'hidden one', { mail: at('jo', 'home.example-company.com') });
  want('a word that a later commit took out', repo({ 'a.md': 'zorgblatt' }, { then: { 'a.md': 'fine' } }).all, 1, 'line 2 of the list');
  want('a file that a later commit took out', repo({ 'a.md': 'x', 'b.md': 'zorgblatt' }, { then: { 'b.md': null } }).all, 1, 'line 2 of the list');
  want('a private word in an old message', repo({ 'a.md': 'x' }, { message: 'for the Secret-Castle' }).all, 1, 'line 1 of the list');
  const r = repo({ 'a.md': 'x' });
  fs.writeFileSync(path.join(r.dir, 'm'), 'about zorgblatt\n# comment'); want('a private word in the next message', r.run('--message', 'm'), 1, 'message');
  fs.mkdirSync(path.join(r.dir, 'out')); want('an empty built folder', r.run('--built', 'out'), 2);
  fs.writeFileSync(path.join(r.dir, 'out/game.wasm'), Buffer.concat([Buffer.from([0, 255]), Buffer.from('zorgblatt')])); want('a private word in a built game', r.run('--built', 'out'), 1, 'line 2 of the list');
  fs.writeFileSync(path.join(r.dir, 'out/game.wasm'), Buffer.from([0, 255, 3])); want('a clean built game', r.run('--built', 'out'), 0);
  const none = { ...r.env, ORC_BLOOD_PRIVATE_WORDS: '', HOME: r.dir, USERPROFILE: r.dir };
  want('no list, but it is needed', spawnSync('node', [guard, '--need-words'], { cwd: r.dir, env: none, encoding: 'utf8' }), 2, 'no list');
  want('no list says so', spawnSync('node', [guard], { cwd: r.dir, env: none, encoding: 'utf8' }), 0, 'not checked');

  // What the first review got past it (26 December 2026), in its order.
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), swap = (s) => Buffer.from(s, 'utf16le').swap16();
  const chunk = (kind, data) => { const h = Buffer.alloc(8); h.writeUInt32BE(data.length); h.write(kind, 4); return Buffer.concat([h, data, Buffer.alloc(4)]); };
  const listed = (name, entry = {}) => ({ 'tools/files.json': JSON.stringify({ [name]: { from: 'made here', licence: 'MIT OR Apache-2.0', ...entry } }) });
  const built = (name, files, code, text) => { const d = fs.mkdtempSync(path.join(base, 'b')); for (const [n, c] of Object.entries(files)) fs.writeFileSync(path.join(d, n), c); want(`${name}, in a built game`, r.run('--built', d), code, text); return d; };

  // 1: letters beyond English
  both('a word with other letters', { 'a.md': 'Z\u00d6RGBL\u00c4TT' }, 1, 'line 3 of the list');
  both('one whose letters are put together', { 'a.md': 'zo\u0308rgbla\u0308tt' }, 1, 'line 3 of the list');
  both('one in an old encoding', { 'a.md': Buffer.from('z\u00f6rgbl\u00e4tt', 'latin1') }, 1, 'line 3 of the list');
  built('a word with other letters', { 'a.wasm': Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from('z\u00f6rgbl\u00e4tt')]) }, 1, 'line 3 of the list');
  { const q = repo({ 'a.md': 'x' }), id = q.git('hash-object', '-w', 'a.md'); q.git('config', 'core.precomposeunicode', 'false'); q.git('update-index', '--add', '--cacheinfo', `100644,${id},zo\u0308rgbla\u0308tt.md`); want('a file\'s name whose letters are put together', q.run('--staged'), 1, 'line 3 of the list'); }

  // 2: branches, tags, notes, merged tags, and the way out
  { const q = repo({ 'a.md': 'x' }); q.git('tag', '-a', 'v1', '-m', 'for the secret castle'); want('a tag\'s words', q.run(), 1, 'tag '); }
  { const q = repo({ 'a.md': 'x' }); q.env.GIT_COMMITTER_EMAIL = at('jo', 'home.example-company.com'); q.git('tag', '-a', 'v1', '-m', 'fine'); want('a tagger\'s address', q.run(), 1, 'hidden one'); }
  { const q = repo({ 'a.md': 'x' }); q.git('tag', '-a', 'v1', '-m', 'fine'); want('a good tag', q.run(), 0, '1 signed'); }
  { const q = repo({ 'a.md': 'x' }); q.git('branch', 'zorgblatt-things'); want('a branch\'s name', q.run(), 1, 'line 2 of the list'); }
  { const q = repo({ 'a.md': 'x' }); q.git('switch', '-qc', 'other'); fs.writeFileSync(path.join(q.dir, 'b.md'), 'zorgblatt'); q.git('add', 'b.md'); q.git('commit', '-qm', 'b'); q.git('switch', '-q', 'main'); want('a file on another branch', q.run(), 1, 'line 2 of the list'); }
  { const q = repo({ 'a.md': 'x' }); q.git('notes', 'add', '-m', 'fine'); want('Git notes', q.run(), 1, 'Git notes'); }
  { const q = repo({ 'a.md': 'x' }), raw = q.git('cat-file', 'commit', 'HEAD').split('\n'), i = raw.findIndex((l) => l.startsWith('committer')) + 1;
    raw.splice(i, 0, `mergetag object ${q.git('rev-parse', 'HEAD')}`, ' type commit', ' tag t', ` tagger a <${ME}> 1 +0000`, ' ', ' about zorgblatt');
    fs.writeFileSync(path.join(q.dir, 'c'), `${raw.join('\n')}\n`); q.git('update-ref', 'refs/heads/main', q.git('hash-object', '-t', 'commit', '-w', 'c')); want('a merged tag\'s words inside a commit', q.run(), 1, 'line 2 of the list'); }
  { // the hooks themselves, with a repo to push to
    const q = repo({ 'a.md': 'x', 'tools/guard.mjs': fs.readFileSync(guard), 'tools/check-copied.mjs': fs.readFileSync(path.join(import.meta.dirname, 'check-copied.mjs')), 'tools/files.json': '{}', 'packages/copied.json': '{}' }), far = fs.mkdtempSync(path.join(base, 'far')), go = (...a) => spawnSync('git', a, { cwd: q.dir, env: q.env, encoding: 'utf8' });
    q.git('init', '-q', '--bare', far); q.git('remote', 'add', 'far', far); q.git('config', 'core.hooksPath', hooks);
    want('pushing what is clean', go('push', '-q', 'far', 'main'), 0);
    const clean = q.git('rev-parse', 'HEAD');
    q.git('switch', '-qc', 'side'); fs.writeFileSync(path.join(q.dir, 'b.md'), 'zorgblatt'); q.git('add', 'b.md'); want('committing with the hook', go('commit', '-qm', 'b'), 1, 'line 2 of the list');
    q.git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'b'); const leak = q.git('rev-parse', 'HEAD'); q.git('switch', '-q', 'main'); fs.writeFileSync(path.join(q.dir, 'c.md'), 'c'); q.git('add', 'c.md'); q.git('commit', '-qm', 'c');
    want('merging it', go('merge', '-q', '--no-edit', 'side'), 1, 'line 2 of the list'); go('merge', '--abort');
    q.git('cherry-pick', leak); want('pushing after a cherry-pick, which no hook sees', go('push', '-q', 'far', 'main'), 1, 'line 2 of the list');
    q.git('reset', '-q', '--hard', clean); q.git('branch', '-qD', 'side');
    { q.git('switch', '-qc', 'hand'); fs.mkdirSync(path.join(q.dir, 'packages/a')); fs.writeFileSync(path.join(q.dir, 'packages/a/x.blood'), 'x'); q.git('add', '-A'); q.git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'hand'); q.git('switch', '-q', 'main'); want('pushing another branch with a package changed by hand', go('push', '-q', 'far', 'hand'), 1, 'packages/a isn\'t in'); want('and main beside it', go('push', '-q', 'far', 'main'), 0); q.git('branch', '-qD', 'hand'); }
    want('pushing a commit that no branch has', go('push', '-q', 'far', `${leak}:refs/heads/x`), 1, 'line 2 of the list');
    want('pushing under a private name', go('push', '-q', 'far', 'main:refs/heads/zorgblatt'), 1, 'the name it gets there');
    { const blob = q.git('rev-parse', `${leak}:b.md`); want('pushing a bare file', go('push', '-q', 'far', `${blob}:refs/tags/x`), 1, 'no commit'); }
    q.git('--git-dir', far, 'update-ref', 'refs/heads/zorgblatt', clean); want('deleting a private name there', go('push', '-q', 'far', '--delete', 'zorgblatt'), 0);
    { q.git('commit', '-q', '--allow-empty', '-m', 'about apples'); want('a clean history, remembered', q.run(), 0); want('a new word looks at everything again', spawnSync('node', [guard, '--need-words'], { cwd: q.dir, env: { ...q.env, ORC_BLOOD_PRIVATE_WORDS: 'apples' }, encoding: 'utf8' }), 1, 'line 1 of the list'); q.git('reset', '-q', '--hard', clean); }
    want('nothing of that arrived', { status: 0, stdout: q.git('--git-dir', far, 'for-each-ref', '--format=%(refname) %(objectname)') === `refs/heads/main ${clean}` ? 'only the clean one' : 'something else', stderr: '' }, 0, 'only the clean one');
  }

  { const q = repo({ 'a.md': 'x' }); q.git('switch', '-qc', 's'); q.git('commit', '-q', '--allow-empty', '-m', 's'); q.git('switch', '-q', 'main'); q.git('commit', '-q', '--allow-empty', '-m', 'm'); q.git('merge', '-q', '--no-commit', '--no-ff', 's'); fs.writeFileSync(path.join(q.dir, 'only-here.md'), 'zorgblatt'); q.git('add', '-A'); q.git('commit', '-qm', 'merged'); q.git('rm', '-q', 'only-here.md'); q.git('commit', '-qm', 'gone'); want('what only a merge brought', q.run(), 1, 'line 2 of the list'); }
  { const q = repo({ 'a.png': Buffer.from([1, 0, 2]), 'tools/files.json': '{"a.png":{"from":"made here","licence":"MIT"}}' }, { then: { 'tools/files.json': '{}' } }); want('a picture that lost its line in a later commit', q.run(), 1, 'a.png: not a kind'); }

  // 3: two bytes a letter, and packed files
  const all4 = [['with UTF-16', Buffer.from('zorgblatt', 'utf16le')], ['with UTF-16 the other way', swap('zorgblatt')], ['with UTF-16 at an odd place', Buffer.concat([Buffer.from([7]), Buffer.from('zorgblatt', 'utf16le')])], ['packed with gzip', zlib.gzipSync('zorgblatt')], ['packed twice', zlib.gzipSync(zlib.gzipSync('zorgblatt'))]];
  for (const [n, c] of all4) { both(`a file ${n}`, { 'a.bin': c, ...listed('a.bin') }, 1, 'line 2 of the list'); built(`a file ${n}`, { 'a.bin': c }, 1, 'line 2 of the list'); }
  built('a file packed with Brotli', { 'a.wasm.br': zlib.brotliCompressSync(Buffer.from('zorgblatt')) }, 1, 'line 2 of the list');
  built('packed words in a picture', { 'a.png': Buffer.concat([PNG, chunk('zTXt', Buffer.concat([Buffer.from('k\0\0'), zlib.deflateSync('zorgblatt')]))]) }, 1, 'line 2 of the list');
  built('packed words of the other kind', { 'a.png': Buffer.concat([PNG, chunk('iTXt', Buffer.concat([Buffer.from('k\0\x01\0en\0k\0'), zlib.deflateSync('zorgblatt')]))]) }, 1, 'line 2 of the list');
  built('a zip', { 'a.zip': Buffer.from([0x50, 0x4b, 3, 4, 0, 0]) }, 1, 'an archive');
  built('a gzip file that is broken', { 'a.gz': Buffer.from([0x1f, 0x8b, 1, 2]) }, 1, 'can\'t be opened');
  { const noise = Buffer.alloc(3 << 20); let x = 1; for (let i = 0; i < noise.length; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; noise[i] = x >>> 16; } built('three megabytes of noise', { 'a.bin': noise }, 0); }

  // 4: lines that begin with #
  fs.writeFileSync(path.join(r.dir, 'm'), 'fine\n# zorgblatt'); want('a line with # in a message', r.run('--message', 'm'), 1, 'line 2 of the list');

  // 5: names, and private words in a hidden address
  both('a private word as somebody\'s name', { 'a.md': 'x' }, 1, 'line 2 of the list', { name: 'Zorgblatt' });
  both('one in a hidden address', { 'a.md': 'x' }, 1, 'line 2 of the list', { mail: at('1+zorgblatt', 'users.noreply.github.com') });

  // 6: licences
  const pic = { 'a.png': Buffer.from([1, 0, 2]) };
  both('a picture with an empty licence', { ...pic, ...listed('a.png', { from: ' ', licence: ' ' }) }, 1, 'tools/files.json');
  both('a picture we may not take', { ...pic, ...listed('a.png', { licence: 'GPL-3.0' }) }, 1, 'isn\'t on our list');
  both('a picture by others without a notice', { ...pic, ...listed('a.png', { from: 'somebody', licence: 'MIT' }) }, 1, 'THIRD-PARTY-NOTICES.md');
  both('one with its notice', { ...pic, ...listed('a.png', { from: 'somebody', licence: 'MIT' }), 'THIRD-PARTY-NOTICES.md': '`a.png`: MIT' }, 0);
  both('a program with a foreign licence', { 'a.c': '/* All rights ' + 'reserved. */' }, 1, 'a licence we can\'t take');
  both('a text that only talks about one', { 'a.md': 'No G' + 'PL-3.0 here.', ...listed('a.md', { mentions: 'says what we don\'t take' }) }, 0);
  both('an address that a licence wants kept', { 'a.md': `by ${at('old', 'company-x.com')}`, ...listed('a.md', { addresses: [at('old', 'company-x.com')] }) }, 0);
  both('a folder and a key called addresses', { 'a.md': `${folder} ${key}`, ...listed('a.md', { addresses: [folder, folder.slice(0, -2), key] }) }, 1, 'an access key');
  // The page of licences in a published game, with the list as it is in this repo.
  {
    const [known, ...rest] = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'files.json'), 'utf8'))['publish/licences.html'].addresses, other = at('new', 'company-x.com');
    const as = (sign) => other.replace('@', sign);
    built('the addresses of the licence texts on licences.html', { 'licences.html': `<pre>by &lt;${known}&gt; ${rest.join(' ')}</pre>` }, 0);
    built('an unknown one beside them', { 'licences.html': `<pre>by ${known}\nand ${other}</pre>` }, 1, 'licences.html:2: a mail address');
    for (const sign of ['&#64;', '&#064;', '&#00000064;', '&#x0000040;', `&#${'0'.repeat(5000)}64;`, '&#x40;', '&#X40;', '&commat;', '&#64']) built(`an unknown one written with ${sign}`, { 'licences.html': `by ${known} and ${as(sign)}` }, 1, 'a mail address');
    // An unknown one that is the end of one that may stand there: it must not hide behind it.
    for (const whole of [known, ...rest]) built('an encoded one inside a known one', { 'licences.html': `${whole}\n${whole.slice(1).replace('@', '&#64;')}` }, 1, 'licences.html:2: a mail address');
    built('an encoded one inside one that is always fine', { 'index.html': `<!-- ${at('noreply', 'github.com')} --> ${at('reply', 'github.com').replace('@', '&#64;')}` }, 1, 'index.html:1: a mail address');
    built('a known one, encoded', { 'licences.html': known.replace('@', '&#64;') }, 0);
    built('a known one in another file', { 'main.js': `// ${known}` }, 1, 'main.js:1: a mail address');
    built('a known one with something before it', { 'licences.html': `x${known}` }, 1, 'a mail address');
    built('a private word written with numbers', { 'index.html': 'z&#111;rgblatt' }, 1, 'line 2 of the list');
    both('an address written with &#64;, in the repo', { 'a.html': as('&#64;') }, 1, 'a mail address');
  }
  both('another one beside it', { 'a.md': `by ${at('old', 'company-x.com')} and ${at('new', 'company-x.com')}`, ...listed('a.md', { addresses: [at('old', 'company-x.com')] }) }, 1, 'a mail address');
  { const q = repo({ ...pic, ...listed('a.png') }); fs.writeFileSync(path.join(q.dir, 'tools/files.json'), '{}'); q.git('add', '-A'); want('a picture that loses its line', q.run('--staged'), 1, 'a.png: not a kind'); }

  // 7 and 8: links, and another repo inside
  { const q = repo({ 'a.md': 'x' }); fs.writeFileSync(path.join(q.dir, 'to'), '/etc/hosts'); q.git('update-index', '--add', '--cacheinfo', `120000,${q.git('hash-object', '-w', 'to')},l.md`); want('a link, before the commit', q.run('--staged'), 1, 'l.md: a link'); q.git('commit', '-qm', 'l'); want('a link, in the history', q.run(), 1, 'l.md: a link'); }
  { const d = built('a clean page', { 'a.html': 'x' }, 0); link(r.dir, path.join(d, 'there')); link(path.join(base, 'nowhere'), path.join(d, 'gone')); want('links in a built game', r.run('--built', d), 1, 'there: a link'); }
  { const q = repo({ 'a.md': 'x' }); q.git('update-index', '--add', '--cacheinfo', `160000,${q.git('rev-parse', 'HEAD')},sub`); want('another repo inside, before the commit', q.run('--staged'), 1, 'another repo'); q.git('commit', '-qm', 's'); want('another repo inside, in the history', q.run(), 1, 'another repo'); }

  // 9: ways to write it
  const A = 'a'.repeat(36), lines = [['a folder in small letters', ['', 'users', 'alice', 'x'].join('/'), 'a folder of'], ['a Windows folder', 'c:' + '\\users\\alice', 'a folder of'], ['an address with an ending', at('alice', 'company-x.com') + '.json', 'a mail address'], ['one like a picture', at('bob', 'company-x.com') + '.png', 'a mail address'],
    ...[`TOKEN_gh${'p'}_${A}`, `key_s${'k'}-${'a1'.repeat(18)}`, `s${'k'}_live_${'a1'.repeat(12)}`, `AS${'IA'}${'A'.repeat(16)}`, `np${'m'}_${A}`, `glp${'at'}-${A}`].map((k) => [`a key like ${k.slice(0, 9)}`, k, 'an access key']), ['a private key block', '-----BEGIN PGP PRIVATE' + ' KEY BLOCK-----', 'a private key'], ['a phrase with a dot', 'secret.castle', 'line 1 of the list'], ['a phrase with a slash', 'secret/castle', 'line 1 of the list'], ['a short word', 'on Q7x.', 'line 4 of the list']];
  lines.forEach(([n, text, says], i) => { fs.writeFileSync(path.join(r.dir, 'm'), text); want(`${n} (${i + 1})`, r.run('--message', 'm'), 1, says); });
  fs.writeFileSync(path.join(r.dir, 'm'), `aQ7xb, q7x, example.com/users/list, ${at('', '2x.png')}, picture${at('', '2x.png')}, react${at('', '18.3.1')}, ${at('icon', '1.5x.svg')}, ${at('kit', '1.2.3-beta.alpha')}, sk_vertex_buffer_layout, mesh_sk_bind_pose_inverse_matrix, .sk-loading-progress-bar-container, sk_joint_matrices_4x4_for_skin`); want('what only looks like it', r.run('--message', 'm'), 0);

  // 10: a private name is never said
  both('a file with a private name and more in it', { 'zorgblatt.md': `mail ${at('alice', 'company-x.com')}` }, 1, '[...].md:1: a mail address');

  // What the second review got past it (notes 4 to 6 of 26 December 2026).
  const old = Buffer.from('z\u00f6rgbl\u00e4tt', 'latin1'), pic8 = (kind, data) => ({ 'a.png': Buffer.concat([PNG, chunk(kind, data)]), ...listed('a.png') });
  // so long that Brotli packs the word's letters and doesn't keep them as they are
  const much = Buffer.from(Array.from({ length: 900 }, (_, i) => `line ${i * 7919 % 1000} of zorg and blatt\n`).join('') + 'zorgblatt'), br = zlib.brotliCompressSync(much);
  want('that test is one: the word doesn\'t stand in the packed bytes', { status: br.includes('zorgblatt') ? 1 : 0, stdout: '', stderr: '' }, 0);
  both('words in a picture, in an old encoding', pic8('tEXt', Buffer.concat([Buffer.from('k\0'), old])), 1, 'line 3 of the list');
  both('packed words in a picture, in an old encoding', pic8('zTXt', Buffer.concat([Buffer.from('k\0\0'), zlib.deflateSync(old)])), 1, 'line 3 of the list');
  both('a short word in a picture', pic8('tEXt', Buffer.from('k\0Q7x')), 1, 'line 4 of the list');
  both('an old encoding between other bytes', { 'a.bin': Buffer.concat([Buffer.from([0, 255, 1]), old, Buffer.from([2])]), ...listed('a.bin') }, 1, 'line 3 of the list');
  for (const [n, c] of [['a.wasm.brotli', br], ['a.wasm.br.gz', zlib.gzipSync(br)], ['a.wasm.brotli.gz', zlib.gzipSync(br)], ['a.WASM.BR', br]]) built(`packed with Brotli as ${n}`, { [n]: c }, 1, 'line 2 of the list');
  built('clean, packed twice', { 'a.js.br.gz': zlib.gzipSync(zlib.brotliCompressSync(Buffer.from('let a = 1'))) }, 0);
  for (const kind of ['wOF2', 'wOFF']) built(`a font as ${kind}`, { 'a.woff2': Buffer.concat([Buffer.from(kind), Buffer.alloc(60)]) }, 1, 'a packed font');
  built('a short word between zeros', { 'a.wasm': Buffer.from('\0\x01\0Q7x\0\x02') }, 1, 'line 4 of the list');
  built('a short word behind its length', { 'a.wasm': Buffer.from([0, 255, 3, ...Buffer.from('Q7x'), 0x7f]) }, 1, 'line 4 of the list');
  built('a short word with two bytes a letter', { 'a.wasm': Buffer.concat([Buffer.from([0, 0]), Buffer.from('Q7x', 'utf16le'), Buffer.from([0, 0])]) }, 1, 'line 4 of the list');
  built('a short word, packed', { 'a.gz': zlib.gzipSync('Q7x\n') }, 1, 'line 4 of the list');
  built('a phrase over two lines, packed', { 'a.gz': zlib.gzipSync('red\nfox\n') }, 1, 'line 5 of the list');
  built('a phrase over two lines between other bytes', { 'a.wasm': Buffer.from('\0\x01red\nfox\0') }, 1, 'line 5 of the list');
  // found before those, and still
  built('a phrase with blank lines and an indent', { 'a.wasm': Buffer.from('\0\x01secret\r\n\r\n\r\n castle\0') }, 1, 'line 1 of the list');
  built('a phrase with a bit between', { 'a.gz': zlib.gzipSync('my secret\nab\ncastle\n') }, 1, 'line 1 of the list');
  built('what only looks like a short one', { 'a.wasm': Buffer.from('\0aQ7xb\0q7x\0\x04Q7xb\0\x05Q7\0x\0') }, 0);
  // a list or notices that change count for files that don't
  const loses = (name, files, entry, text) => { const q = repo({ ...files, ...listed(Object.keys(files)[0], entry) }); want(`${name}, with its line`, q.staged, 0); fs.writeFileSync(path.join(q.dir, 'tools/files.json'), '{}'); q.git('add', '-A'); want(`${name}, without it`, q.run('--staged'), 1, text); };
  loses('a program that calls itself text', { 'a.md': Buffer.from([65, 0, 66]) }, {}, 'a.md: not a kind');
  loses('a large text', { 'a.txt': 'x'.repeat(1100000) }, { large: 'why' }, 'over 1 MB');
  loses('a text that talks about a licence', { 'a.md': 'No G' + 'PL-3.0 here.' }, { mentions: 'why' }, 'a licence we can\'t take');
  loses('an address that a licence wants kept', { 'a.md': `by ${at('old', 'company-x.com')}` }, { addresses: [at('old', 'company-x.com')] }, 'a mail address');
  { const q = repo({ 'a.md': Buffer.from([65, 0, 66]), ...listed('a.md', { from: 'somebody' }), 'THIRD-PARTY-NOTICES.md': '`a.md`: MIT' }); want('a file by others with its notice', q.staged, 0); fs.writeFileSync(path.join(q.dir, 'THIRD-PARTY-NOTICES.md'), 'nothing'); q.git('add', '-A'); want('one that loses its notice', q.run('--staged'), 1, 'its path isn\'t in'); }
  { const q = repo({ 'a.md': 'x' }); fs.writeFileSync(path.join(q.dir, 'tools-list'), 'x'); fs.mkdirSync(path.join(q.dir, 'tools')); fs.writeFileSync(path.join(q.dir, 'tools/files.json'), '{'); q.git('add', 'tools'); q.git('commit', '-qm', 'broken'); fs.writeFileSync(path.join(q.dir, 'tools/files.json'), '{}'); q.git('add', 'tools'); want('mending a list that couldn\'t be read', q.run('--staged'), 0); }
  for (const other of ['banana.png', 'x/a.png', 'a.png.txt', 'a.png/b', '\u00fca.png', 'my-a.png']) both(`a notice for ${other} is none for a.png`, { ...pic, ...listed('a.png', { from: 'somebody', licence: 'MIT' }), 'THIRD-PARTY-NOTICES.md': `\`${other}\`: MIT` }, 1, 'its path isn\'t in');
  both('a notice at the end of a sentence', { ...pic, ...listed('a.png', { from: 'somebody', licence: 'MIT' }), 'THIRD-PARTY-NOTICES.md': 'MIT is the licence of banana.png and a.png.' }, 0);

  // The mark `only in texts`: lines 6 and 7
  both('a marked word in a text', { 'a.blood': 'let q8y = 1' }, 1, 'line 6 of the list');
  both('a marked long word in a text, in capitals', { 'a.md': 'QuillFeather' }, 1, 'line 7 of the list');
  both('a marked word as a file name', { 'q8y.md': 'x' }, 1, 'line 6 of the list');
  both('a marked word as the name of a file that is no text', { 'q8y.bin': Buffer.from([1, 0]), ...listed('q8y.bin') }, 1, 'line 6 of the list');
  both('a marked word as somebody\'s name', { 'a.md': 'x' }, 1, 'line 6 of the list', { name: 'q8y' });
  both('a marked word written into a picture', pic8('tEXt', Buffer.from('k\0by q8y')), 1, 'line 6 of the list');
  want('a marked word in an old message', repo({ 'a.md': 'x' }, { message: 'for q8y' }).all, 1, 'line 6 of the list');
  fs.writeFileSync(path.join(r.dir, 'm'), 'for q8y'); want('a marked word in the next message', r.run('--message', 'm'), 1, 'line 6 of the list');
  { const q = repo({ 'a.md': 'x' }); q.git('branch', 'q8y'); want('a marked word as a branch', q.run(), 1, 'line 6 of the list'); q.git('branch', '-D', 'q8y'); q.git('tag', '-a', 'v1', '-m', 'for q8y'); want('a marked word in a tag', q.run(), 1, 'line 6 of the list'); }
  built('a marked word in a script', { 'a.js': 'let q8y = 1' }, 1, 'line 6 of the list');
  for (const [n, c] of [['between zeros', Buffer.from('\0\x01\0q8y\0quillfeather\0')], ['among readable ones', Buffer.from('\0\xffa (q8y) and quillfeather\0', 'latin1')], ['with two bytes a letter', Buffer.from('\0q8y\0 quillfeather', 'utf16le')], ['packed', zlib.gzipSync('by q8y\nand quillfeather')]]) both(`marked words ${n}`, { 'a.bin': c, ...listed('a.bin') }, 0);
  both('one without the mark beside them', { 'a.bin': Buffer.from('\0q8y\0Q7x\0'), ...listed('a.bin') }, 1, 'line 4 of the list');
  want('a mark without a word', spawnSync('node', [guard, '--need-words'], { cwd: r.dir, env: { ...r.env, ORC_BLOOD_PRIVATE_WORDS: 'zorgblatt\nonly in texts: ' }, encoding: 'utf8' }), 2, 'line 2 of the list');

  // A grant: one finished folder may say exactly this, in exactly these files
  {
    const page = '<h1>Zorgblatt Quest</h1> <a href="https://zorgblatt.example/">play</a> <img src="pics/zorgblatt.webp">', d = built('a page with private words and no grant', { 'index.html': page }, 1, 'line 2 of the list');
    const g = { folder: d, texts: { 'index.html': { 'Zorgblatt Quest': 2, 'https://zorgblatt.example/': 1, 'pics/zorgblatt.webp': 1 } }, names: ['pics/zorgblatt.webp'] }, put = (n, c) => { fs.mkdirSync(path.dirname(path.join(d, n)), { recursive: true }); fs.writeFileSync(path.join(d, n), c); };
    const go = (grants, ...a) => spawnSync('node', [guard, '--need-words', ...a], { cwd: r.dir, env: { ...r.env, ORC_BLOOD_GRANTS: typeof grants === 'string' ? grants : JSON.stringify(grants) }, encoding: 'utf8' }), use = (x = {}, dir = d) => go({ page: { ...g, ...x } }, '--built', dir, '--grant', 'page');
    put('pics/zorgblatt.webp', Buffer.from([1, 0, 2]));
    want('what the grant gives', use(), 0, '4 finds covered');
    want('the same folder without naming it', go({ page: g }, '--built', d), 1, 'line 2 of the list');
    const page1 = (more, says = 1, n = 'line 2 of the list') => { put('index.html', `${page}\n${more}`); return [use(), says, n]; };
    for (const [n, more] of [['in small letters', 'zorgblatt quest'], ['a part of it', 'Zorgblatt'], ['inside a longer name', 'https://zorgblatt.example/secret'], ['with something before it', 'my-Zorgblatt Quest'], ['with an ending', 'Zorgblatt Quest.exe'], ['written with numbers', 'z&#111;rgblatt'], ['in a comment', '<!-- the zorgblatt repo -->'], ['with a question behind it', 'https://zorgblatt.example/?secret=1'], ['with a mark behind it', 'https://zorgblatt.example/#a'], ['with a port', 'https://zorgblatt.example/:8080']]) want(`the word ${n} is not in the grant`, ...page1(more));
    // Seen as the granted text on the page, but not written so. The count leaves room for one more, so that only the writing is wrong.
    for (const [n, more] of [['a number for a letter', 'Z&#111;rgblatt Quest'], ['a number for its first letter', '&#90;orgblatt Quest'], ['a name for its space', 'Zorgblatt&nbsp;Quest'], ['a letter behind it as a number', 'Zorgblatt Quest&#115;'], ['an ending as a number', 'Zorgblatt Quest&#46;exe'], ['a letter before it as a number', '&#120;Zorgblatt Quest']]) { put('index.html', page.replace('Zorgblatt Quest', more)); want(`${n} is not in the grant`, use(), 1, 'line 2 of the list'); }
    want('other letters written as numbers beside it', ...page1('Tom &amp; Jo, &#169; &commat; all', 0, '4 finds covered'));
    want('the name at the end of a question', ...page1('Do you know Zorgblatt Quest?', 0, '5 finds'));
    want('another word written as a number beside it', ...page1('the s&#101;cret castle', 1, 'line 1 of the list'));
    want('another word', ...page1('the secret castle', 1, 'line 1 of the list'));
    want('a key beside it', ...page1(key, 1, 'an access key'));
    want('an address beside it', ...page1(at('jo', 'zorgblatt.example'), 1, 'a mail address'));
    want('once more, at the end of a sentence', ...page1('This is Zorgblatt Quest.', 0, '5 finds'));
    want('more often than it says', ...page1('Zorgblatt Quest, Zorgblatt Quest', 1, 'index.html:2'));
    want('the address a second time', ...page1('https://zorgblatt.example/', 1, 'index.html:2'));
    put('index.html', page);
    put('other.html', 'Zorgblatt Quest'); want('the same text in another file', use(), 1, 'other.html:1'); fs.rmSync(path.join(d, 'other.html'));
    put('deep/index.html', 'Zorgblatt Quest'); want('a file of that name in another folder', use(), 1, 'deep/index.html:1'); fs.rmSync(path.join(d, 'deep'), { recursive: true });
    put('pics/zorgblatt.png', Buffer.from([1, 0])); want('another file called so', use(), 1, 'name of pics/[...].png'); fs.rmSync(path.join(d, 'pics/zorgblatt.png'));
    put('pics/zorgblatt.webp', Buffer.from('\0by zorgblatt\0')); want('the word inside the picture', use(), 1, 'line 2 of the list');
    want('nor when the picture is in the texts', use({ texts: { ...g.texts, 'pics/zorgblatt.webp': { 'by zorgblatt': 1, zorgblatt: 1 } } }), 1, 'line 2 of the list'); put('pics/zorgblatt.webp', Buffer.from([1, 0, 2]));
    const copy = fs.mkdtempSync(path.join(base, 'c')); fs.cpSync(d, copy, { recursive: true });
    want('a copy of the folder', use({}, copy), 2, 'another folder'); want('a folder inside it', use({}, path.join(d, 'pics')), 2, 'another folder');
    link(d, path.join(base, 'link')); want('a link to the folder', use({}, path.join(base, 'link')), 2, 'another folder'); want('a link to it with a / at the end', use({}, `${path.join(base, 'link')}/`), 2, 'another folder');
    want('a grant for a link', use({ folder: path.join(base, 'link') }), 2, 'another folder'); want('a grant for a link with a / at the end', use({ folder: `${path.join(base, 'link')}/` }), 2, 'another folder');
    want('a grant for a folder that isn\'t there', use({ folder: path.join(base, 'gone') }), 2, 'another folder'); want('the folder with a / at the end', use({}, `${d}/`), 0, '4 finds covered');
    want('an empty grant list doesn\'t fall back to the file', go('', '--built', d, '--grant', 'page'), 2, 'no grants');
    want('two names', go({ page: g, two: g }, '--built', d, '--grant', 'page', '--grant', 'two'), 2, 'not more'); want('two folders', go({ page: g }, '--built', d, '--built', copy, '--grant', 'page'), 2, 'not more');
    want('an unknown name', go({ page: g }, '--built', d, '--grant', 'pag'), 2, 'no grant of that name'); want('a name that every object has', go({ page: g }, '--built', d, '--grant', 'constructor'), 2, 'no grant of that name');
    want('no name', go({ page: g }, '--built', d, '--grant'), 2, 'no grant of that name');
    want('grants that can\'t be read', go('{ "zorgblatt', '--built', d, '--grant', 'page'), 2, 'no grants');
    for (const [n, x] of [['no folder', { folder: undefined }], ['a folder without its beginning', { folder: 'out' }], ['a text by itself', { texts: { 'index.html': 'Zorgblatt Quest' } }], ['a list without numbers', { texts: { 'index.html': ['Zorgblatt Quest'] } }], ['an empty text', { texts: { 'index.html': { '': 1 } } }], ['no real number', { texts: { 'index.html': { 'Zorgblatt Quest': true } } }], ['a letter written as a number', { texts: { 'index.html': { 'Z&#111;rgblatt Quest': 1 } } }], ['a word too many', { all: true }]]) want(`a grant with ${n}`, use(x), 2, 'isn\'t written as');
    // the file itself: yours alone, or nothing
    const house = fs.mkdtempSync(path.join(base, 'h')), file = path.join(house, '.config/orc-blood/grants.json'), { ORC_BLOOD_GRANTS: _, ...env } = r.env, atHome = () => spawnSync('node', [guard, '--need-words', '--built', d, '--grant', 'page'], { cwd: r.dir, env: { ...env, HOME: house, USERPROFILE: house }, encoding: 'utf8' });
    want('no file with grants', atHome(), 2, 'no grants'); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ page: g }), { mode: 0o600 });
    if (WINDOWS) want('a file of one\'s own', atHome(), 2, NOT_THERE); else {
    want('a file of one\'s own', atHome(), 0, '4 finds covered');
      for (const mode of [0o640, 0o604, 0o620, 0o602, 0o644]) { fs.chmodSync(file, mode); want(`a file with mode ${mode.toString(8)}`, atHome(), 2, 'chmod 600'); }
      fs.chmodSync(file, 0o600); fs.renameSync(file, `${file}.real`); fs.symlinkSync(`${file}.real`, file); want('a link to such a file', atHome(), 2, 'chmod 600');
    }
    fs.rmSync(file); fs.writeFileSync(file, '{ "zorgblatt', { mode: 0o600 }); want('a broken file', atHome(), 2, WINDOWS ? NOT_THERE : 'no grants');
    // never for the repo, whatever is asked for
    const q = repo({ 'index.html': page, ...listed('x') }), repoGrant = JSON.stringify({ page: { ...g, folder: q.dir } }), ask = (...a) => spawnSync('node', [guard, ...a], { cwd: q.dir, env: { ...q.env, ORC_BLOOD_GRANTS: repoGrant }, encoding: 'utf8', input: '' });
    fs.writeFileSync(path.join(r.dir, 'm'), 'for Zorgblatt Quest'); fs.appendFileSync(path.join(q.dir, 'index.html'), '\n'); q.git('add', '-A');
    for (const a of [[], ['--staged'], ['--push'], ['--message', path.join(r.dir, 'm')]]) { want(`the repo with a grant lying there, ${a[0] ?? 'all of it'}`, ask(...a), 1, 'line 2 of the list'); want(`the repo naming one, ${a[0] ?? 'all of it'}`, ask(...a, '--grant', 'page'), 2, 'only for a finished folder'); want(`the repo naming one beside --built, ${a[0] ?? 'all of it'}`, ask(...a, '--built', q.dir, '--grant', 'page'), 2, a.length ? 'only for a finished folder' : 'never for a repo'); }
    fs.writeFileSync(path.join(r.dir, 'm'), 'all clean'); want('a clean message beside a grant', ask('--message', path.join(r.dir, 'm'), '--built', q.dir, '--grant', 'page'), 2, 'only for a finished folder');
  }

  // The one picture that is shown and given to nobody
  {
    const listedAs = (name, licence) => ({ [name]: Buffer.from([0, 1]), 'tools/files.json': JSON.stringify({ [name]: { from: 'made here', licence } }) }), ours = 'docs/readme/our-game.webp';
    both('the picture that is only shown', listedAs(ours, 'only shown, no licence'), 0);
    for (const [name, licence] of [['docs/readme/other.webp', 'only shown, no licence'], ['our-game.webp', 'only shown, no licence'], ['docs/readme/our-game.webp.png', 'only shown, no licence'], [ours, 'GPL-3.0'], [ours, 'Only shown, no licence'], ['constructor', 'only shown, no licence']]) both(`${name} as ${licence}`, listedAs(name, licence), 1, 'a licence that isn\'t on our list');
  }
  // One line of this repo's README.md: as it stands in the private file, once, there and nowhere else
  {
    const line = '<a href="https://zorgblatt.example">Zorgblatt Quest, early demo</a>', older = '[Zorgblatt Quest](https://zorgblatt.example)', q = repo({ 'README.md': '# Hello\n' }), first = q.git('rev-parse', 'HEAD');
    const gives = (x = {}) => JSON.stringify({ repo: { first, 'README.md': [line], ...x } }), run = (grants, ...a) => spawnSync('node', [guard, '--need-words', ...a], { cwd: q.dir, env: { ...q.env, ORC_BLOOD_GRANTS: grants }, encoding: 'utf8', input: '' });
    const write = (files) => { for (const [n, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(q.dir, n)), { recursive: true }); fs.writeFileSync(path.join(q.dir, n), c); } q.git('add', '-A'); };
    // Staged, in the history and at a push; then the throwaway commit is taken back.
    const three = (n, files, code, text, grants = gives(), message = 'more') => {
      write(files); want(`${n}, for the next commit`, run(grants, '--staged'), message === 'more' ? code : 0, message === 'more' ? text : undefined);
      q.git('commit', '-q', '-m', message); want(`${n}, in the history`, run(grants), code, text); want(`${n}, at a push`, run(grants, '--push'), code, text); q.git('reset', '-q', '--hard', first);
    };
    const readme = (body) => ({ 'README.md': `# Hello\n${body}\nand more\n` }), no = [1, 'line 2 of the list'];
    three('the line in README.md', readme(line), 0);
    three('the line without a grant', readme(line), ...no, '{}');
    three('the line as the last one, without an end', { 'README.md': `# Hello\n${line}` }, 0);
    three('the line beside letters written as numbers', readme(`Tom &amp; Jo &#169;\n${line}`), 0);
    for (const [n, body] of [['a second time', `${line}\n${line}`], ['the name once more', `${line}\nMore about Zorgblatt.`], ['the name without the line', 'Zorgblatt Quest'], ['only a part of it', 'Zorgblatt Quest, early demo'], ['with something behind it', `${line} now`], ['with a space behind it', `${line} `], ['with a space before it', ` ${line}`], ['with the end of a line from Windows', `${line}\r`], ['with another capital', line.replace('Quest', 'quest')], ['with a number for a letter', line.replace('Z', '&#90;')], ['with an address that goes on', line.replace('.example', '.example/more')]]) three(`the line, ${n}`, readme(body), ...no);
    three('another word beside it', readme(`${line}\nthe secret castle`), 1, 'line 1 of the list'); three('a mail address beside it', readme(`${line}\n${at('jo', 'corp.com')}`), 1, 'a mail address');
    for (const n of ['docs/README.md', 'NOTES.md', 'readme.txt', 'README.md.txt', 'starters/README.md']) three(`the line in ${n}`, { [n]: `${line}\n` }, 1, n);
    three('the line in both', { ...readme(line), 'docs/a.md': `${line}\n` }, 1, 'docs/a.md');
    three('the name in a message', readme(line), ...no, gives(), 'the picture of Zorgblatt Quest'); three('the whole line as a message', readme(line), ...no, gives(), line);
    fs.writeFileSync(path.join(r.dir, 'm'), line); want('the line in the next message', run(gives(), '--message', path.join(r.dir, 'm')), ...no);
    three('the name as a file', { ...readme(line), 'zorgblatt.md': 'x' }, 1, 'name of');
    q.git('branch', 'zorgblatt'); want('the name as a branch', run(gives()), ...no); q.git('branch', '-D', 'zorgblatt'); q.git('tag', '-a', 'v1', '-m', line); want('the line in a tag', run(gives()), ...no); q.git('tag', '-d', 'v1');
    // Only for the repo that begins with this commit, and only written as it has to be.
    three('a grant for another repo', readme(line), ...no, gives({ first: 'a'.repeat(40) }));
    for (const [n, x] of [['no first commit', { first: undefined }], ['a short one', { first: first.slice(0, 12) }], ['a line by itself', { 'README.md': line }], ['no line', { 'README.md': [] }], ['two lines in one', { 'README.md': [`${line}\nand more`] }], ['an empty line', { 'README.md': [''] }], ['another file', { 'README.md': [line], 'a.md': [line] }], ['a letter as a number', { 'README.md': [line.replace('Z', '&#90;')] }]]) { write(readme(line)); const k = run(gives(x), '--staged'); want(`${n} in the grant`, k, ...no); want(`${n} in the grant, and it says so`, k, 1, 'isn\'t written as'); q.git('reset', '-q', '--hard', first); }
    write(readme(line)); want('grants that can\'t be read, for the repo', run('{ "zorgblatt', '--staged'), ...no); want('and it says so', run('{ "zorgblatt', '--staged'), 1, 'isn\'t used');
    want('naming it doesn\'t help a folder', run(gives(), '--built', q.dir, '--grant', 'repo'), 2, 'isn\'t written as'); want('nor does it count without a name', run(gives(), '--built', q.dir), ...no); q.git('reset', '-q', '--hard', first);
    // An older version stays in the history, and both together are one too many.
    three('two lines that were there one after the other, both at once', readme(`${older}\n${line}`), ...no, gives({ 'README.md': [older, line] }));
    write(readme(older)); q.git('commit', '-q', '-m', 'two'); write(readme(line)); q.git('commit', '-q', '-m', 'three');
    want('one after the other', run(gives({ 'README.md': [older, line] })), 0); want('and without the older one', run(gives()), ...no); want('what was clean is looked at again without the grant', run('{}'), ...no);
    const copy = path.join(base, 'copy'); execFileSync('git', ['clone', '-q', q.dir, copy], { env: q.env, stdio: 'pipe' }); want('a clone is the same repo', spawnSync('node', [guard, '--need-words'], { cwd: copy, env: { ...q.env, ORC_BLOOD_GRANTS: gives({ 'README.md': [older, line] }) }, encoding: 'utf8' }), 0);
    // The file itself, as it lies in somebody's home
    const house = fs.mkdtempSync(path.join(base, 'h')), file = path.join(house, '.config/orc-blood/grants.json'), { ORC_BLOOD_GRANTS: _, ...env } = q.env, atHome = () => spawnSync('node', [guard, '--need-words'], { cwd: q.dir, env: { ...env, HOME: house, USERPROFILE: house }, encoding: 'utf8' });
    want('no private file', atHome(), ...no); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, gives({ 'README.md': [older, line] }), { mode: 0o600 }); if (!WINDOWS) want('the private file', atHome(), 0);
    fs.chmodSync(file, 0o644); want('one that others can read', atHome(), ...no); want('and it says why', atHome(), 1, WINDOWS ? NOT_THERE : 'chmod 600');
  }
} finally { fs.rmSync(base, { recursive: true, force: true }); }
console.log(bad ? `${bad} of ${many} wrong` : `all ${many} right`);
process.exit(bad ? 1 : 0);
