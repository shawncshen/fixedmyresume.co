---
name: fixedmyresume
description: Guide development in the fixedmyresume.co repository, including the Google Docs resume workflow, layout fidelity, bullet selection, and repository maintenance.
---

# Fixed My Resume

Fixed My Resume is a web app for tailoring an existing resume to a specific job. The first version focuses on Google Docs.

## Product workflow

1. Start with a job posting link or pasted text, then reveal the split workspace with a brief, reduced-motion-aware transition. Keep paste available when a posting cannot be imported.
2. Ask for a resume if none is connected. Offer Google sign-in and let the user grant access to a private resume through the Drive picker.
3. Show the job workspace on the left and the live Google Docs editor on the right in an experimental iframe. Offer a separate Google Docs tab if the embedded editor cannot open the document. Keep the suggestion review and chat in the job workspace. Show proposed changes as inline deletions and additions with a reason tied to the posting. Let the user accept, dismiss, or edit each proposal. Give individual suggestions a chat that can ask about missing details and propose a revised bullet using the user's answers.
4. Keep a reusable bank of confirmed bullets grouped by past role. Suggest a subset for each posting and let the user swap bullets before exporting. Ask for confirmation when a proposed accomplishment, skill, or metric lacks supporting information.
5. Apply accepted changes to a per-job copy of the source Google Doc. Preserve the user's styling and show a preview rendered from Google's PDF export so the user can catch wrapping or page breaks. Download the same PDF shown in the approved preview. Offer a link to the copy for full editing in Google Docs.
6. For signed-in users, keep the posting and resume versions in their application history. Record the exact version sent when the user marks the job as applied.

## Folder documentation

- Keep a README.md at the root of each project folder explaining its purpose and key contents. Add it when creating a folder or when changing an existing folder that lacks one. This applies to repository-owned folders.
- Every agent reads the README.md for each affected folder before editing. Update it in the same change to describe the work and keep the folder's responsibilities, structure, and usage current.

## Git workflow

- Make one focused commit per completed feature or logical change. Include the corresponding folder documentation and any fixes made during validation in that commit.
- Validate before committing. Stage only the files belonging to the change and exclude secrets and generated build output.
- Push to the appropriate remote branch, verify the push, and report the commit and branch. Preserve shared history and report any push blocker.
