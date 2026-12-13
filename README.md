# Agent OS

A local macOS dashboard for tasks, projects, and connected updates.

![Agent OS Focus and Daily Digest](portfolio/agent-os.webp)

## Get started

Install Node.js 24 or later and run `npm start` from this directory. Open [Agent OS](http://localhost:47821). The dashboard starts empty and stores its data in `data/agentos.sqlite`. Use Settings to export or import a backup.

For a standalone Mac window, run `zsh desktop/build.sh` with the macOS command-line developer tools installed. Copy `desktop/build/Agent OS.app` to Applications and pin it to the Dock. The app connects to the local server on port 47821. To start that service at login, use a macOS LaunchAgent that runs Node with the absolute path to `server.mjs`.

## Features

- **Focus** — Drag tasks between Now, In Progress, Next, Later, and Done. Edit tasks to add notes, due dates, and reusable custom kinds.
- **Projects and workflows** — Group tasks by project and launch a reviewed set of Mac apps or HTTPS links. Workflows can also point to an existing macOS Shortcut. Keep the Agent OS checkout alongside repositories you want to search. Opening a repository in an editor expects it under `~/Local/Projects`.
- **Daily Digest** — Click **Run Digest** to check connected work apps using a ChatGPT-authenticated Codex CLI. The runner uses GPT-6 Luna with low reasoning effort and writes a local feed. For a recurring digest, schedule `node morning-digest.mjs` in Codex from this directory. See [the feed format](DIGEST.md) for details.
- **Ask AI** — Press ⌘K to search local task and project context. For model answers, copy `.env.example` to `.env` and set `OPENAI_API_KEY`. Review the selected task data and code excerpts before sending them to OpenAI.

Run `npm test` to check storage, workflow validation, and digest publishing.

The HTTP server binds to loopback. Keep your database, connector feed, backups, and API key private. They are specific to your installation.
