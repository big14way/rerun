import api, { route } from '@forge/api';

const LABEL = {
  reproduced: 'Reproduced',
  'not-reproduced': 'Not reproduced',
  'could-not-run': 'Could not run the steps',
  recorded: 'Recorded, not checked',
};

// Collects the words and link addresses a person wrote in a rich-text field.
function written(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (typeof node.text === 'string') out.push(node.text);
  for (const key of ['url', 'href']) if (typeof node.attrs?.[key] === 'string') out.push(node.attrs[key]);
  for (const mark of node.marks ?? []) if (typeof mark.attrs?.href === 'string') out.push(mark.attrs.href);
  for (const child of node.content ?? []) written(child, out);
  return out;
}

// Everything people wrote in the report (summary, description, environment
// and comments) as one lower-case string, or null when it cannot be read.
export async function reportText(issueKey) {
  const response = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,environment,comment`);
  if (!response.ok) return null;
  const { fields } = await response.json();
  const parts = [String(fields.summary ?? '')];
  written(fields.description, parts);
  written(fields.environment, parts);
  const comments = fields.comment?.comments ?? [];
  for (const entry of comments) written(entry.body, parts);
  return parts.join('\n').toLowerCase();
}

// The text of the newest comment on the work item, or '' when there is none.
export async function lastCommentText(issueKey) {
  const response = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=1`);
  if (!response.ok) return '';
  const { comments } = await response.json();
  return comments?.[0] ? written(comments[0].body).join(' ') : '';
}

// Uploads files to the work item in one request.
export async function attach(issueKey, files) {
  const boundary = `----rerun${Date.now()}${Math.round(Math.random() * 1e6)}`;
  const parts = [];
  for (const file of files) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\n` +
          `Content-Type: ${file.type}\r\n\r\n`,
      ),
      file.data,
      Buffer.from('\r\n'),
    );
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/attachments`, {
    method: 'POST',
    headers: { 'X-Atlassian-Token': 'no-check', 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: Buffer.concat(parts),
  });
  return response.status;
}

const text = (value, marks) => ({ type: 'text', text: value, ...(marks ? { marks } : {}) });
const paragraph = (...content) => ({ type: 'paragraph', content });
const item = (...content) => ({ type: 'listItem', content: [paragraph(...content)] });

// The comment the whole team sees: the result first, then each step.
export function buildComment(run, steps, fileNames) {
  const label = LABEL[run.verdict] ?? run.verdict;
  const rest = run.summary.startsWith(`${label}.`) ? run.summary.slice(label.length + 1).trim() : run.summary;
  const content = [paragraph(text(`Rerun: ${label}. `, [{ type: 'strong' }]), text(rest))];
  const done = new Map(run.steps.map((step) => [step.n, step]));
  content.push({
    type: 'orderedList',
    content: steps.map((line, index) => {
      const step = done.get(index + 1);
      if (!step) return item(text(line), text('  (not run)', [{ type: 'em' }]));
      // The first line already lists what is on the page; do not repeat it here.
      const why = step.note.split(/\. (?:Controls|Things) on the page:/)[0];
      return item(text(line, [{ type: 'code' }]), text(step.ok ? `  ✓ ${step.note}` : `  ✗ ${why}`));
    }),
  });
  if (run.pageErrors?.length) {
    content.push(paragraph(text('Errors the page logged while this ran:')));
    content.push({ type: 'bulletList', content: run.pageErrors.map((line) => item(text(line, [{ type: 'code' }]))) });
  }
  if (fileNames.length) content.push(paragraph(text(`Attached: ${fileNames.join(', ')}. The run took ${run.seconds} seconds.`)));
  return { type: 'doc', version: 1, content };
}

// The comment for a report that cannot be replayed yet.
export function missingComment(what) {
  return {
    type: 'doc',
    version: 1,
    content: [
      paragraph(
        text('Rerun: Not run. ', [{ type: 'strong' }]),
        text(`This report cannot be replayed yet. It does not give ${what.join(', or ')}.`),
      ),
      paragraph(text('Add that to the description, then assign Rerun again.')),
    ],
  };
}

export async function comment(issueKey, body) {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  return response.status;
}

// Small notes Rerun keeps on the work item itself (entity properties), so no
// extra storage is needed.
async function readNote(issueKey, name) {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${name}`);
  if (!response.ok) return null;
  return (await response.json()).value ?? null;
}

async function writeNote(issueKey, name, value) {
  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${name}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}

// How many times the agent has looked at the page for this work item in the
// current attempt. An attempt older than ten minutes starts again.
const LOOKS = 'rerun-looks';
const ATTEMPT_MS = 10 * 60 * 1000;

export async function countLook(issueKey) {
  const note = await readNote(issueKey, LOOKS);
  const fresh = note && Date.now() - note.since < ATTEMPT_MS;
  const next = { count: (fresh ? note.count : 0) + 1, since: fresh ? note.since : Date.now() };
  await writeNote(issueKey, LOOKS, next);
  return next.count;
}

export const resetLooks = (issueKey) => writeNote(issueKey, LOOKS, { count: 0, since: 0 });

// The replay now running, or just finished, for this work item. Jira's agent
// sometimes calls an action a second time while the first call is still at
// work; this is how the second call finds out.
const RUN = 'rerun-run';
export const readRun = (issueKey) => readNote(issueKey, RUN);
export const writeRun = (issueKey, value) => writeNote(issueKey, RUN, value);

// The id of the work type to file a bug as: "Bug" when the space has one,
// otherwise its first ordinary work type. Null when the space cannot be used.
export async function bugTypeId(projectKey) {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
  if (!response.ok) return null;
  const body = await response.json();
  const types = (body.issueTypes ?? body.values ?? []).filter((type) => !type.subtask);
  const bug = types.find((type) => type.name.toLowerCase() === 'bug');
  return (bug ?? types.find((type) => type.hierarchyLevel === 0) ?? types[0])?.id ?? null;
}

// Creates one work item. Returns { key } or { problem }.
export async function createWorkItem(projectKey, typeId, summary, description) {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { project: { key: projectKey }, issuetype: { id: typeId }, summary, description } }),
  });
  if (response.status === 201) return { key: (await response.json()).key };
  const text = await response.text();
  return { problem: `Jira answered ${response.status}: ${text.slice(0, 200)}` };
}
