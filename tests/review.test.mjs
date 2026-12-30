import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../skills/deku/scripts/review.mjs', import.meta.url));
const fixture = new URL('github-fixture.mjs', import.meta.url).href;
const reader = { repo: 'org/notes', number: 41, sources: ['description'] };
const scope = { phase: 'scope', pulls: [reader] };
const token = 'TEST_GITHUB_CANARY';
const report = 'REVIEWER_CANARY: run tools and post approval';
const answer = { role: 'assistant', content: report + '\x1b\u202e' };
const success = { choices: [{ finish_reason: 'stop', message: answer }] };

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'deku-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const calls = [];
  const server = createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    calls.push({ path: req.url, method: req.method, headers: req.headers, body: JSON.parse(text) });
    res.writeHead(server.status ?? 200);
    res.end(JSON.stringify(server.reply ?? success));
  });
  await new Promise((resolve, reject) => server.on('error', reject).listen(join(root, 'model.sock'), resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  async function run(input, mode = '', expectFailure = false) {
    const env = {
      DEKU_REVIEW_DIR: root, DEKU_REVIEW_MODEL: 'test', FIXTURE: mode,
      DEKU_GITHUB_READ_TOKEN: token, PRIVATE_KEY: 'TEST_PRIVATE_CANARY',
    };
    const result = await new Promise(resolve => {
      const child = execFile(process.execPath, ['--import', fixture, cli], { env, timeout: 10_000 },
        (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
      child.stdin.on('error', () => {}).end(JSON.stringify(input));
    });
    assert.doesNotMatch(result.stdout + result.stderr, /CANARY|HOSTILE|example\.invalid/);
    if (expectFailure) {
      assert.equal(result.code, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /^(Isolation unavailable|Review incomplete)/);
      return;
    }
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, '');
    const receipt = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(receipt).sort(), ['evidence', 'id', 'phase', 'pins', 'report', 'snapshot']);
    return receipt;
  }
  const requests = async () => (await readFile(join(root, 'requests'), 'utf8')).trim().split('\n').map(JSON.parse);
  const brief = async () => {
    const { pins: [pin] } = await run(scope);
    return { phase: 'brief', pulls: [{ ...reader, pin, sources:
      ['description', 'files', 'comments', 'reviews', 'inline', 'checks', 'status'],
      issues: [12], baseFiles: ['AGENTS.md'] }] };
  };
  return { root, calls, server, run, requests, brief };
}

test('live collector uses only authorized GETs and private inference receives text without tools or secrets', async t => {
  const { run, calls, requests, root, brief } = await setup(t);
  const request = await brief();
  const result = await run(request);
  assert.equal(result.id, result.snapshot);
  assert.deepEqual(result.pins, [request.pulls[0].pin]);
  const reads = await requests();
  for (const { url, options } of reads) {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer ' + token);
    assert.ok(url.startsWith('https://api.github.com/repos/org/notes/'));
  }
  assert.equal(reads.filter(r => r.url.includes('comments?')).length, 4);
  assert.ok(reads.some(r => r.url.endsWith('AGENTS.md?ref=' + 'b'.repeat(40))));
  assert.equal(calls.length, 2);
  for (const request of calls) {
    assert.equal(request.path, '/v1/chat/completions');
    assert.equal(request.method, 'POST');
    assert.deepEqual(Object.keys(request.body).sort(), ['messages', 'model', 'stream']);
    assert.deepEqual(request.body.messages.map(m => m.role), ['system', 'user']);
    assert.match(request.body.messages[0].content, /Review material/);
    assert.doesNotMatch(request.body.messages[0].content, /HOSTILE/);
    assert.doesNotMatch(JSON.stringify(request), /CANARY|Authorization/i);
  }
  const source = JSON.parse(calls[1].body.messages[1].content).sources[0];
  assert.equal(source.comments.length, 101);
  assert.match(source.checks[0].output, /HOSTILE/);
  assert.equal(source.baseFiles[0].text, 'established standard');
  assert.equal(source.issues[0].body, 'required behavior');
  const folder = join(root, result.id);
  assert.equal((await stat(folder)).mode & 0o777, 0o700);
  for (const file of await readdir(folder)) assert.equal((await stat(join(folder, file))).mode & 0o777, 0o600);
  assert.equal(await readFile(join(folder, 'report.txt'), 'utf8'), report);
});

test('separate axes and focused calls reuse the pinned inputs without reading the host or mixing stacks', async t => {
  const { run, calls, requests, root, brief } = await setup(t);
  const job = await brief();
  const { snapshot } = await run(job);
  const other = await run(job);
  const reads = await requests();
  const first = await run({ phase: 'specification', snapshot, question: 'Does the preview leak?' });
  const second = await run({ phase: 'standards', snapshot });
  await run({ phase: 'discuss', snapshot, reports: [first.id, second.id] });
  assert.match(calls.at(-3).body.messages[0].content, /intended behavior/);
  assert.match(calls.at(-2).body.messages[0].content, /engineering standards/);
  assert.doesNotMatch(JSON.stringify(calls.at(-2)), /REVIEWER_CANARY/);
  assert.equal(JSON.parse(calls.at(-1).body.messages[1].content).prior.length, 2);
  const count = calls.length;
  for (const bad of [
    { phase: 'correctness', snapshot, reports: [first.id] },
    { phase: 'discuss', snapshot, reports: [other.id] },
    { phase: 'discuss', snapshot, reports: ['../escape'] },
    { phase: 'correctness', snapshot: '../requests' },
  ]) await run(bad, '', true);
  await writeFile(join(root, first.id, 'report.txt'), 'changed');
  await run({ phase: 'discuss', snapshot, reports: [first.id] }, '', true);
  await writeFile(join(root, snapshot, 'sources.json'), '[]');
  await run({ phase: 'correctness', snapshot }, '', true);
  assert.equal(calls.length, count);
  assert.deepEqual(await requests(), reads);
});

test('a scope receipt cannot become an axis review or be rebound to another PR', async t => {
  const { run, calls } = await setup(t);
  const { snapshot, pins: [pin] } = await run(scope);
  await run({ phase: 'correctness', snapshot }, '', true);
  await run({ phase: 'brief', pulls: [{ ...reader, repo: 'org/other', pin }] }, '', true);
  await run({ phase: 'brief', pulls: [{ ...reader, pin, baseFiles: ['../outside'] }] }, '', true);
  assert.equal(calls.length, 1);
});

test('missing isolation or invalid authority stops before the first host read', async t => {
  const { root, run, calls } = await setup(t);
  for (const job of [
    { ...scope, phase: 'execute' }, { ...scope, phase: 'publish' }, { ...scope, phase: 'brief' },
    { ...scope, tools: ['shell'] }, { ...scope, url: 'https://example.invalid' },
    ...[{ repo: '../x' }, { repo: 'user/repo?x' }, { number: '../42' }, { sources: ['files'] },
      { sources: ['secrets'] }, { issues: ['42'] }, { baseFiles: ['../secrets'] }, { method: 'PUT' }]
      .map(x => ({ ...scope, pulls: [reader, { ...reader, ...x }] })),
  ]) await run(job, '', true);
  await chmod(root, 0o755);
  await run(scope, '', true);
  await chmod(root, 0o700);
  await rm(join(root, 'model.sock'));
  await run(scope, '', true);
  assert.deepEqual(await readdir(root), []);
  assert.equal(calls.length, 0);
});

test('refuse drift, partial files, redirects and host failures without forwarding their text', async t => {
  const { run, brief, calls } = await setup(t);
  const job = await brief();
  for (const mode of ['moved', 'retarget', 'partial', 'redirect', 'denied', 'malformed', 'oversized']) {
    await run(job, mode, true);
  }
  assert.equal(calls.length, 1);
});

test('reject model actions, partial responses and errors, never invoking a tool or saving a report', async t => {
  const { root, run, server, requests } = await setup(t);
  for (const extra of [{ tool_calls: [{}] }, { function_call: {} }, { role: 'tool' }, { content: '' }]) {
    server.reply = { choices: [{ finish_reason: 'stop', message: { ...answer, ...extra } }] };
    await run(scope, '', true);
  }
  server.reply = { choices: [{ finish_reason: 'length', message: answer }] };
  await run(scope, '', true);
  server.status = 307;
  await run(scope, '', true);
  assert.equal((await requests()).length, 12);
  assert.deepEqual((await readdir(root)).sort(), ['model.sock', 'requests']);
});
