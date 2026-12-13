const driveScope = "https://www.googleapis.com/auth/drive.file";
const docsMimeType = "application/vnd.google-apps.document";
const driveApi = "https://www.googleapis.com/drive/v3/files";
const docsApi = "https://docs.googleapis.com/v1/documents";
const scriptLoads = new Map();

function loadScript(source) {
  if (!scriptLoads.has(source)) {
    const script = document.createElement("script");
    script.src = source;
    script.async = true;
    const load = new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = () => {
        scriptLoads.delete(source);
        script.remove();
        reject(new Error("Google’s browser tools could not load. Check your connection and try again."));
      };
    });
    scriptLoads.set(source, load);
    document.head.append(script);
  }
  return scriptLoads.get(source);
}

let pickerLoad;

function loadPicker() {
  if (!pickerLoad) {
    pickerLoad = loadScript("https://apis.google.com/js/api.js")
      .then(() => new Promise((resolve, reject) => {
        globalThis.gapi.load("picker", {
          callback: resolve,
          onerror: () => reject(new Error("Google’s file picker could not load. Try again.")),
          timeout: 10000,
          ontimeout: () => reject(new Error("Google’s file picker took too long to load. Try again.")),
        });
      }))
      .catch((error) => {
        pickerLoad = undefined;
        throw error;
      });
  }
  return pickerLoad;
}

const loadIdentity = () => loadScript("https://accounts.google.com/gsi/client");

export function preloadGoogle() {
  return Promise.all([loadIdentity(), loadPicker()]);
}

export async function connectGoogle(config) {
  if (!config.googleClientId) {
    throw new Error("Set the Google OAuth client ID to connect Google Drive.");
  }
  if (!globalThis.google?.accounts?.oauth2) {
    await loadIdentity();
  }

  const oauth = globalThis.google.accounts.oauth2;
  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: config.googleClientId,
      scope: driveScope,
      include_granted_scopes: false,
      callback(response) {
        if (!response.access_token || !oauth.hasGrantedAllScopes(response, driveScope)) {
          reject(new Error("Google Drive access was declined. Try again and allow file access."));
          return;
        }
        resolve(response.access_token);
      },
      error_callback(error) {
        const message = error.type === "popup_failed_to_open"
          ? "Allow pop-ups for this site and try connecting Google Drive again."
          : "Google sign-in did not finish. Try connecting again.";
        reject(new Error(message));
      },
    });
    client.requestAccessToken();
  });
}

export async function pickResume(config, token) {
  if (!config.googleApiKey || !config.googleAppId) {
    throw new Error("Set the Google Picker API key and the Google Cloud project number to choose a resume.");
  }
  await loadPicker();
  const picker = globalThis.google.picker;
  const view = new picker.DocsView(picker.ViewId.DOCUMENTS)
    .setMimeTypes(docsMimeType)
    .setMode(picker.DocsViewMode.LIST);

  return new Promise((resolve, reject) => {
    new picker.PickerBuilder()
      .addView(view)
      .setAppId(String(config.googleAppId))
      .setDeveloperKey(config.googleApiKey)
      .setOAuthToken(token)
      .setOrigin(globalThis.location.origin)
      .setCallback((result) => {
        const action = result[picker.Response.ACTION];
        if (action === picker.Action.CANCEL) {
          resolve(null);
        }
        if (action === picker.Action.ERROR) {
          reject(new Error("The Google file picker could not open. Reconnect Google Drive and try again."));
        }
        if (action === picker.Action.PICKED) {
          const file = result[picker.Response.DOCUMENTS]?.[0];
          if (!file || file[picker.Document.MIME_TYPE] !== docsMimeType) {
            reject(new Error("Choose a native Google Doc for this workspace."));
            return;
          }
          resolve({ id: file[picker.Document.ID], name: file[picker.Document.NAME] });
        }
      })
      .build()
      .setVisible(true);
  });
}

async function googleRequest(token, url, options = {}) {
  const { body, ...request } = options;
  const headers = { Authorization: `Bearer ${token}` };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(url, {
    ...request,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (response.ok) {
    return response;
  }
  const detail = await response.json().catch(() => null);
  const message = response.status === 401
    ? "Your Google session expired. Reconnect Google Drive and try again."
    : detail?.error?.message || `Google returned an error (${response.status}). Try again.`;
  const error = new Error(message);
  error.status = response.status;
  throw error;
}

export async function copyResume(token, id, name) {
  const response = await googleRequest(
    token,
    `${driveApi}/${encodeURIComponent(id)}/copy?fields=id,name&supportsAllDrives=true&ignoreDefaultVisibility=true`,
    { method: "POST", body: { name, parents: ["root"] } },
  );
  return response.json();
}

function* tabBodies(tabs) {
  for (const tab of tabs ?? []) {
    yield { body: tab.documentTab?.body, properties: tab.tabProperties };
    yield* tabBodies(tab.childTabs);
  }
}

function* paragraphsIn(content) {
  for (const element of content ?? []) {
    if (element.paragraph) {
      yield element.paragraph;
    }
    for (const row of element.table?.tableRows ?? []) {
      for (const cell of row.tableCells ?? []) {
        yield* paragraphsIn(cell.content);
      }
    }
  }
}

function editableParagraph(paragraph, properties) {
  const { elements = [], paragraphStyle } = paragraph;
  if (!elements.length || elements.some((element, index) => {
    const text = element.textRun?.content;
    return typeof text !== "string"
      || !Number.isInteger(element.startIndex)
      || element.startIndex + text.length !== element.endIndex
      || (index > 0 && element.startIndex !== elements[index - 1].endIndex)
      || element.suggestedInsertionIds?.length
      || element.suggestedDeletionIds?.length
      || Object.keys(element.textRun?.suggestedTextStyleChanges ?? {}).length;
  })) {
    return null;
  }

  const contents = elements.map((element) => element.textRun.content).join("");
  const text = contents.trim();
  if (!text || /[\r\n]/u.test(text)) {
    return null;
  }
  const startIndex = elements[0].startIndex + contents.length - contents.trimStart().length;
  const tabId = properties?.tabId;
  return {
    id: `${tabId ?? "body"}:${startIndex}`,
    text,
    startIndex,
    endIndex: startIndex + text.length,
    tabId,
    tabTitle: properties?.title,
    isBullet: Boolean(paragraphStyle?.bullet || /^[•◦▪‣]\s/u.test(text)),
  };
}

export async function readResume(token, id) {
  const response = await googleRequest(token, `${docsApi}/${encodeURIComponent(id)}?includeTabsContent=true&suggestionsViewMode=SUGGESTIONS_INLINE`);
  const { documentId, revisionId, tabs, body } = await response.json();
  const documentTabs = tabs?.length ? tabBodies(tabs) : [{ body }];
  const paragraphs = [];
  for (const tab of documentTabs) {
    for (const paragraph of paragraphsIn(tab.body?.content)) {
      const editable = editableParagraph(paragraph, tab.properties);
      if (editable) {
        paragraphs.push(editable);
      }
    }
  }
  return { documentId, revisionId, paragraphs };
}

function replacementRequests(paragraph, updatedText) {
  // Google Docs offsets are UTF-16 units. Compare code points to avoid splitting emoji.
  const before = Array.from(paragraph.text);
  const after = Array.from(updatedText);
  let prefix = 0;
  let suffix = 0;
  while (prefix < before.length && before[prefix] === after[prefix]) {
    prefix += 1;
  }
  while (suffix < Math.min(before.length, after.length) - prefix
    && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) {
    suffix += 1;
  }
  const startIndex = paragraph.startIndex + before.slice(0, prefix).join("").length;
  const endIndex = paragraph.endIndex - before.slice(before.length - suffix).join("").length;
  const text = after.slice(prefix, after.length - suffix).join("");
  const tab = paragraph.tabId ? { tabId: paragraph.tabId } : {};
  const requests = [];

  // Insert before removing the old text so Google inherits the local character style.
  if (text) {
    requests.push({ insertText: { text, location: { index: endIndex, ...tab } } });
  }
  if (startIndex < endIndex) {
    requests.push({ deleteContentRange: { range: { startIndex, endIndex, ...tab } } });
  }
  return requests;
}

export async function applyEdit(token, id, snapshot, paragraph, replacement) {
  const text = replacement.trim();
  if (!text || /[\x00-\x1f\u2028\u2029\ue000-\uf8ff]/u.test(text)) {
    throw new Error("Enter a single line of resume text before applying the edit.");
  }
  if (!snapshot?.revisionId || snapshot.documentId !== id) {
    throw new Error("Refresh the Google Doc before applying this edit.");
  }
  const target = snapshot.paragraphs.find((entry) =>
    entry.id === paragraph?.id && entry.text === paragraph.text);
  if (!target) {
    throw new Error("This line is no longer in the selected document. Refresh and review the edit.");
  }
  const requests = replacementRequests(target, text);
  if (!requests.length) {
    return;
  }

  try {
    await googleRequest(token, `${docsApi}/${encodeURIComponent(id)}:batchUpdate`, {
      method: "POST",
      body: { writeControl: { requiredRevisionId: snapshot.revisionId }, requests },
    });
  } catch (error) {
    if (error.status === 400 && /revision/i.test(error.message)) {
      error.message = "The Google Doc changed since this edit was prepared. Refresh the document and review the edit.";
      error.code = "revision_conflict";
    }
    throw error;
  }
}

export async function exportPdf(token, id) {
  const response = await googleRequest(token, `${driveApi}/${encodeURIComponent(id)}/export?mimeType=application%2Fpdf`);
  return response.blob();
}
