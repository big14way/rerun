import api, { route } from '@forge/api';

const LABEL = {
  reproduced: 'Reproduced',
  'not-reproduced': 'Not reproduced',
  'could-not-run': 'Could not run the steps',
  recorded: 'Recorded, not checked',
};

// Everything written in the report (summary, description, environment and
// comments) as one lower-case string, or null when it cannot be read.
export async function reportText(issueKey) {
  const response = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,environment,comment`);
  if (!response.ok) return null;
  const { fields } = await response.json();
  return JSON.stringify(fields).toLowerCase();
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
      return item(text(line, [{ type: 'code' }]), text(step.ok ? `  ✓ ${step.note}` : `  ✗ ${step.note}`));
    }),
  });
  if (run.pageErrors?.length) {
    content.push(paragraph(text('Errors the page logged while this ran:')));
    content.push({ type: 'bulletList', content: run.pageErrors.map((line) => item(text(line, [{ type: 'code' }]))) });
  }
  if (fileNames.length) content.push(paragraph(text(`Attached: ${fileNames.join(', ')}. The run took ${run.seconds} seconds.`)));
  return { type: 'doc', version: 1, content };
}

export async function comment(issueKey, body) {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  return response.status;
}
