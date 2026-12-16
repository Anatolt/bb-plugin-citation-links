import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCitations, resolveFileTarget } from "../src/citations";

const citation = (path: string, attrs = '') => `:codex-file-citation{path="${path}" purpose="output"${attrs}}`;

test("Google presentation from the reported message becomes a meaningful link", () => {
  const url = "https://docs.google.com/presentation/d/example-quarterly-review";
  const source = `Готово! ${citation(url)} Конец.`;
  const [result] = parseCitations(source);
  assert.equal(result.label, "Open presentation");
  assert.deepEqual(result.destination, { kind: "url", url });
  assert.equal(source.slice(result.start, result.end), citation(url));
});

test("multiple citations preserve sheet, range, Unicode filenames, and provenance", () => {
  const text = `${citation("/root/Отчёт за год.xlsx", ' sheet="Доходы" range="A1:G5"')} + ${citation("https://example.com/data.pdf")}`;
  const results = parseCitations(text);
  assert.equal(results.length, 2);
  assert.equal(results[0].label, "Отчёт за год.xlsx · Доходы · A1:G5");
  assert.match(results[0].title, /purpose: output/);
  assert.equal(results[1].label, "data.pdf");
});

test("quoted braces, escaped quotes, and supported quote forms", () => {
  const [result] = parseCitations(String.raw`:codex-file-citation{path='/tmp/report {final}.pdf' purpose=source sheet="Name \"A\""}`);
  assert.equal(result.destination.kind, "file");
  assert.equal(result.attributes.sheet, 'Name "A"');
  assert.equal(result.attributes.path, "/tmp/report {final}.pdf");
});

test("incomplete and malformed streaming directives stay literal", () => {
  for (const text of [':codex-file-citation{path="/tmp/a', ':codex-file-citation{path="/tmp/a"', ':codex-file-citation{path="/tmp/a"path="/tmp/b"}', ':codex-file-citation{path="/tmp/a" path="/tmp/b"}', ':codex-file-citation{purpose="output"}']) {
    assert.deepEqual(parseCitations(text), [], text);
  }
  assert.equal(parseCitations(':codex-file-citation{path="broken" ' + citation('/tmp/valid.pdf')).length, 1);
});

test("do not turn unsafe schemes or invalid paths into links", () => {
  for (const path of ['javascript:alert(1)', 'data:text/html,test', 'file:///etc/passwd', 'https://user:password@example.com/x', '//example.com/a', '../private', '/tmp/../private', 'C:\\work\\..\\private', 'https://', ' /tmp/a', '/tmp/a\u0000b', '~/a']) {
    assert.deepEqual(parseCitations(citation(path)), [], path);
  }
  assert.deepEqual(parseCitations('::codex-file-citation{path="/tmp/a"}'), []);
  assert.deepEqual(parseCitations('\\:codex-file-citation{path="/tmp/a"}'), []);
});

test("file targets preserve remote host, workspace, and thread-storage identity", () => {
  const context = { environmentId: 'env_remote', environmentPath: '/root/project', hostId: 'host_remote' };
  assert.deepEqual(resolveFileTarget('/root/project/output.pdf', context), { kind: 'workspace', environmentId: 'env_remote', path: 'output.pdf' });
  assert.deepEqual(resolveFileTarget('output.pdf', context), { kind: 'workspace', environmentId: 'env_remote', path: 'output.pdf' });
  assert.deepEqual(resolveFileTarget('/tmp/output.pdf', context), { kind: 'host', hostId: 'host_remote', path: '/tmp/output.pdf' });
  assert.deepEqual(resolveFileTarget('/home/example/.bb/thread-storage/thr_abc123/Attachments/a.pdf', context), { kind: 'thread-storage', threadId: 'thr_abc123', path: 'Attachments/a.pdf' });
  assert.deepEqual(resolveFileTarget('/root/project-other/a.pdf', context), { kind: 'host', hostId: 'host_remote', path: '/root/project-other/a.pdf' });
  assert.equal(resolveFileTarget('/tmp/a.pdf', { environmentId: null, environmentPath: null, hostId: null }), null);
});
