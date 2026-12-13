import { applyEdit, connectGoogle, copyResume, exportPdf, pickResume, preloadGoogle, readResume } from './google.js';

const find = (id) => document.getElementById(id);
const jobLinkForm = find('job-link-form');
const jobLink = find('job-link');
const loadJob = find('load-job');
const pasteJob = find('paste-job');
const jobSource = find('job-source');
const jobLinkStatus = find('job-link-status');
const importStatus = find('import-status');
const jobPanel = find('job-panel');
const connectPanel = find('connect-panel');
const exportPanel = find('export-panel');
const job = find('job-description');
const role = find('role-name');
const choose = find('choose-resume');
const demo = find('start-demo');
const reset = find('reset-session');
const name = find('resume-name');
const openDoc = find('open-doc');
const editPanel = find('edit-panel');
const paragraphSelect = find('paragraph-select');
const original = find('original-text');
const replacement = find('replacement');
const apply = find('apply-edit');
const preview = find('preview-pdf');
const pdfPanel = find('pdf-panel');
const pdfFrame = find('pdf-frame');
const download = find('download-pdf');
const closePdf = find('close-pdf');
const status = find('status');
const docsPane = find('docs-pane');
const docsFrame = find('docs-frame');
const docsFallback = find('docs-fallback');
const embedTest = find('embed-test');
const embedForm = find('embed-form');
const embedLink = find('embed-link');
const embedError = find('embed-error');
const closeDocsButton = find('close-docs');


const demoParagraphs = [
  'Partnered with engineering to deliver a shared library of reusable interface components.',
  'Led customer interviews and used the findings to simplify onboarding.',
  'Created prototypes to align stakeholders before development.',
];

let config;
let googleReady = false;
let token;
let draft;
let snapshot;
let busy = false;
let pdfUrl;
let mustReconnect = false;
const chooseLabel = choose.textContent;

function announce(message, error = false) {
  status.textContent = message;
  status.dataset.state = error ? 'error' : 'info';
}

function selectedParagraph() {
  return snapshot?.paragraphs[paragraphSelect.selectedIndex];
}

function syncControls() {
  const paragraph = selectedParagraph();
  const changed = replacement.value.trim() && replacement.value.trim() !== paragraph?.text.trim();

  loadJob.disabled = busy || Boolean(draft && !draft.demo);
  pasteJob.disabled = busy;
  jobLink.disabled = loadJob.disabled;
  choose.disabled = busy;
  choose.textContent = mustReconnect ? 'Reconnect Google Drive' : chooseLabel;
  demo.disabled = busy;
  if (reset) reset.disabled = busy;
  job.disabled = busy;
  if (role) role.disabled = busy;
  paragraphSelect.disabled = busy;
  replacement.disabled = busy;
  apply.disabled = busy || mustReconnect || !paragraph || !changed;
  preview.disabled = busy || !draft || draft.demo || mustReconnect;
}

async function run(action) {
  if (busy) return;
  busy = true;
  syncControls();
  try {
    await action();
  } catch (error) {
    if (error.status === 401 && draft && !draft.demo) {
      mustReconnect = true;
      announce('Google Drive access expired. Reconnect to continue with this copy.', true);
    } else {
      announce(error.message || 'Something went wrong. Try again.', true);
    }
  } finally {
    busy = false;
    syncControls();
  }
}

function openWorkspace() {
  const firstOpen = docsPane.hidden;
  docsPane.hidden = false;
  jobPanel.hidden = false;
  connectPanel.hidden = false;
  exportPanel.hidden = false;
  reset.hidden = false;
  if (firstOpen) {
    docsPane.classList.add('reveal');
    docsPane.addEventListener('animationend', () => docsPane.classList.remove('reveal'), { once: true });
  }
}

function postingText(html = '') {
  if (!html) return '';
  const template = document.createElement('template');
  template.innerHTML = html;
  if (!template.content.firstElementChild && /<[a-z][^>]*>/i.test(template.content.textContent)) {
    template.innerHTML = template.content.textContent;
  }
  for (const element of template.content.querySelectorAll('script, style, noscript')) element.remove();
  for (const element of template.content.querySelectorAll('br, p, div, li, h1, h2, h3, h4, ul, ol')) {
    element.after('\n');
    if (element.tagName === 'LI') element.prepend('• ');
  }
  return template.content.textContent.replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

jobLinkForm.addEventListener('submit', (event) => {
  event.preventDefault();
  run(async () => {
    const url = URL.parse(jobLink.value.trim());
    if (url?.protocol !== 'https:' || url.username || url.password) {
      jobLinkStatus.textContent = 'Enter a public HTTPS job posting link.';
      return;
    }

    if (draft && !draft.demo) return;
    jobLinkStatus.textContent = 'Checking the link…';
    const posting = await fetch(`/job.json?url=${encodeURIComponent(url.href)}`)
      .then((response) => response.ok ? response.json() : null)
      .catch(() => null);
    const description = posting && [
      posting.text || postingText(posting.html),
      ...(posting.sections ?? []).map(({ heading, html }) => [heading, postingText(html)].filter(Boolean).join('\n')),
      posting.additional,
    ].filter(Boolean).join('\n\n');

    jobSource.href = url.href;
    jobSource.hidden = false;
    if (description) {
      if (role) role.value = (posting.title || '').slice(0, 120);
      job.value = description;
      importStatus.textContent = '';
    } else {
      importStatus.textContent = 'Couldn’t import this posting. Open the source and paste the job description here.';
    }
    jobLinkStatus.textContent = '';
    openWorkspace();
    find('job-heading').focus();
  });
});

pasteJob.addEventListener('click', () => {
  openWorkspace();
  job.focus();
});

function docUrl(id) {
  return `https://docs.google.com/document/d/${encodeURIComponent(id)}/edit`;
}

function openDocsPane(id, tabId) {
  const url = new URL(docUrl(id));
  if (tabId) url.searchParams.set('tab', tabId);
  docsFallback.href = url.href;
  url.searchParams.set('embedded', 'true');
  if (docsFrame.src !== url.href) docsFrame.src = url.href;
  openWorkspace();
  docsFrame.hidden = false;
  docsFallback.hidden = false;
  closeDocsButton.hidden = Boolean(draft && !draft.demo);
  embedTest.hidden = true;
}

function closeDocsPane() {
  docsFrame.hidden = true;
  docsFallback.hidden = true;
  closeDocsButton.hidden = true;
  embedTest.hidden = false;
  docsFrame.removeAttribute('src');
  docsFallback.removeAttribute('href');
}

embedForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const url = URL.parse(embedLink.value.trim());
  const match = /^\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)(?:\/(?:edit|view|preview))?\/?$/.exec(url?.pathname ?? '');
  if (url?.origin !== 'https://docs.google.com' || !match || url.username || url.password) {
    embedError.textContent = 'Enter a link to a Google Doc.';
    return;
  }
  embedError.textContent = '';
  openDocsPane(match[1], url.searchParams.get('tab'));
  if (matchMedia('(max-width: 58rem)').matches) docsPane.scrollIntoView({ block: 'start' });
});

closeDocsButton.addEventListener('click', () => {
  closeDocsPane();
  embedLink.focus();
});

function clearPdf() {
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  pdfUrl = undefined;
  pdfPanel.hidden = true;
  pdfFrame.removeAttribute('src');
  download.removeAttribute('href');
}

function showParagraph() {
  original.textContent = selectedParagraph()?.text ?? '';
  replacement.value = original.textContent;
  syncControls();
}

function showDraft(paragraphIndex = 0) {
  name.textContent = draft?.name ?? 'No resume selected';
  openDoc.hidden = !draft || draft.demo;
  if (draft && !draft.demo) {
    openDoc.href = docUrl(draft.id);
  } else {
    openDoc.removeAttribute('href');
  }
  reset.hidden = docsPane.hidden;

  editPanel.hidden = !snapshot?.paragraphs.length;
  const options = (snapshot?.paragraphs ?? []).map((paragraph, index) => {
    const text = paragraph.text.trim();
    const label = text.length > 95 ? `${text.slice(0, 92)}…` : text;
    return new Option(label, String(index));
  });
  paragraphSelect.replaceChildren(...options);
  if (options.length) paragraphSelect.selectedIndex = Math.min(paragraphIndex, options.length - 1);
  showParagraph();
}

async function readDraft() {
  snapshot = await readResume(token, draft.id);
  showDraft();
  if (snapshot.paragraphs.length) {
    announce('Your copy is ready in the Google Docs pane.');
  } else {
    announce('Your copy is ready. It has no lines this workspace can edit. Open it in Google Docs to continue.');
  }
}

choose.addEventListener('click', () => run(async () => {
  if (!config?.googleClientId || !config.googleApiKey || !config.googleAppId) {
    announce('Google Drive needs configuration. See the project README or try the demo.', true);
    return;
  }
  if (!googleReady) {
    announce('Google Drive is still loading. Try again in a moment.', true);
    return;
  }
  if (!job.value.trim()) {
    announce('Paste the job description before choosing your resume.', true);
    return;
  }

  announce('Connect Google Drive to choose your resume.');
  token = await connectGoogle(config);
  if (draft && !draft.demo && (mustReconnect || !snapshot)) {
    await readDraft();
    mustReconnect = false;
    return;
  }
  const source = await pickResume(config, token);
  if (!source) {
    announce('Resume selection closed.');
    return;
  }

  const title = role?.value.trim() || 'Tailored resume';
  announce('Making a copy of your resume in Google Drive…');
  const copy = await copyResume(token, source.id, `${source.name} — ${title}`);
  clearPdf();
  draft = copy;
  openDocsPane(copy.id);
  snapshot = undefined;
  showDraft();
  await readDraft();
}));

demo.addEventListener('click', () => {
  if (busy) return;
  clearPdf();
  openWorkspace();
  closeDocsPane();
  draft = { name: 'Sample resume · Demo', demo: true };
  mustReconnect = false;
  snapshot = { paragraphs: demoParagraphs.map((text) => ({ text })) };
  if (!job.value.trim()) {
    job.value = 'Product Designer\n\nHelp build a shared design system alongside engineering. Speak with customers to improve the onboarding experience and prototype new flows before development.';
    if (role && !role.value.trim()) role.value = 'Product Designer';
  }
  showDraft();
  const paragraph = selectedParagraph();
  if (paragraph) replacement.value = 'Built reusable design system components in partnership with engineering.';
  syncControls();
  announce('This demo edits a sample in this tab. Connect Google Drive to edit and export a live Doc.');
});

apply.addEventListener('click', () => run(async () => {
  const paragraph = selectedParagraph();
  const index = paragraphSelect.selectedIndex;
  const proposed = replacement.value.trim();
  if (!paragraph || !proposed || proposed === paragraph.text.trim()) return;
  if (/[\r\n]/.test(proposed)) {
    announce('Keep the replacement on one line to preserve the paragraph layout.', true);
    return;
  }

  if (draft.demo) {
    paragraph.text = proposed;
    showDraft(index);
    announce('Applied to the sample resume.');
    return;
  }

  announce('Applying the edit to your Google Doc…');
  try {
    await applyEdit(token, draft.id, snapshot, paragraph, proposed);
  } catch (error) {
    if (error.code === 'revision_conflict') {
      clearPdf();
      snapshot = await readResume(token, draft.id);
      showDraft(index);
      announce('The edit was rejected. Review the freshly loaded text before trying again.', true);
      return;
    }
    throw error;
  }

  clearPdf();
  snapshot = undefined;
  showDraft();
  try {
    snapshot = await readResume(token, draft.id);
  } catch (error) {
    if (error.status === 401) mustReconnect = true;
    announce('The edit was saved. Choose your Google Doc again to reload the working copy.', true);
    return;
  }
  showDraft(index);
  announce('Edit applied. Check your Google Doc for the updated line.');
}));

preview.addEventListener('click', () => run(async () => {
  if (!draft || draft.demo) return;
  announce('Exporting the current Google Doc…');
  const file = await exportPdf(token, draft.id);
  clearPdf();
  pdfUrl = URL.createObjectURL(file);
  pdfFrame.src = pdfUrl;
  download.href = pdfUrl;
  download.download = `${draft.name || 'Tailored resume'}.pdf`;
  pdfPanel.hidden = false;
  pdfPanel.scrollIntoView({ block: 'nearest' });
  announce('Check the page layout, then download this PDF.');
}));

closePdf.addEventListener('click', () => {
  clearPdf();
  preview.focus();
});

reset?.addEventListener('click', () => {
  if (busy) return;
  draft = undefined;
  snapshot = undefined;
  token = undefined;
  mustReconnect = false;
  job.value = '';
  jobLink.value = '';
  jobLinkStatus.textContent = '';
  importStatus.textContent = '';
  jobSource.hidden = true;
  jobSource.removeAttribute('href');
  jobPanel.hidden = true;
  connectPanel.hidden = true;
  exportPanel.hidden = true;
  docsPane.hidden = true;
  docsPane.classList.remove('reveal');
  embedLink.value = '';
  embedError.textContent = '';
  closeDocsPane();
  if (role) role.value = '';
  clearPdf();
  showDraft();
  jobLink.focus();
  announce('Workspace cleared.');
});

paragraphSelect.addEventListener('change', showParagraph);
replacement.addEventListener('input', syncControls);

try {
  const response = await fetch('/config.json');
  if (!response.ok) throw new Error();
  config = await response.json();
} catch {
  announce('Google Drive configuration could not be loaded. You can still try the demo.', true);
}
if (config?.googleClientId && config.googleApiKey && config.googleAppId) {
  try {
    await preloadGoogle();
    googleReady = true;
  } catch {
    announce('Google Drive could not load. Reload this page or try the demo.', true);
  }
}
syncControls();
