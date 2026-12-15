# fixedmyresume.co

Fixed My Resume helps job seekers tailor an existing Google Docs resume to a specific posting. The workspace opens from a job posting link or pasted description and lets you edit a resume bullet in a per-job copy and preview and download the PDF exported by Google.

## Run locally

Requires Node.js 22 or later. Run `npm start` and open http://localhost:3000. The sample workspace lets you try the edit flow with fictional content before connecting Google.

To use a real resume, copy `.env.example` to `.env` and configure one Google Cloud project.

1. Enable Google Docs API, Google Drive API, and Google Picker API.
2. Configure the OAuth consent screen. Add your Google account as a test user if the project uses external testing.
3. Create a web OAuth client. Add `http://localhost:3000` to its authorized JavaScript origins and set `GOOGLE_CLIENT_ID` to the client ID.
4. Set `GOOGLE_APP_ID` to the numeric Cloud project number. Set `GOOGLE_API_KEY` to a browser key from the same project. For website restrictions, allow the app origin and `https://docs.google.com/*` for Google Picker. These values are public browser configuration. Keep OAuth client secrets out of this file.
5. Restart the server, open a job posting, and choose a resume through Drive. The workspace loads the per-job copy in the embedded Google Docs pane. Use **Open in new tab** if the iframe cannot open the document.

To test the iframe without configuring Drive, open the workspace with a job link or **Paste a description**, then paste a full Google Docs URL in the right pane. Use a blank, disposable Doc for edit tests and open the browser with the Google account that owns it. The app loads the Google URL directly. Edits in the iframe affect the exact Doc you provided. Public viewing has been verified. Editing and saving a private Doc from the iframe still needs live validation.

The app requests per-file Drive access. The Google access token stays in browser memory. The Node server serves the workspace and public configuration. Document requests are made from the browser to Google.

## Job links

The start screen opens job links directly in the left iframe without fetching or parsing their descriptions. Paste a description remains a separate option. The reveal animation respects reduced-motion preferences.

## Repository guide

- `index.html` and `styles.css` define the job and edit workspace.
- `app.js` handles the workspace flow and sample mode.
- `google.js` connects the workspace to Google Picker, Docs, and Drive.
- `jobs.js` retrieves public job descriptions from supported providers.
- `server.js` serves the local workspace. Run `npm run check` to check JavaScript syntax.
- [SKILL.md](SKILL.md) defines the product workflow. [AGENTS.md](AGENTS.md) routes agents to those instructions.

The current slice starts with manual bullet edits. Automatic suggestions, chat, the reusable bullet bank, and application history are subsequent milestones.

## Embedded job page

Opening a job link immediately loads the original posting in a sandboxed iframe on the left, alongside Google Docs on the right. The link flow hides the description form and does not import or parse the website. Open in new tab remains available because some job sites reject embedding through their response headers. The app does not bypass those restrictions. Clearing the workspace unloads the job frame.
