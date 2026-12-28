---
name: console
description: "Open the Amanu Intelligence console, a local web GUI for recall search, usage numbers, the plugin stack, and the About page. Usage: '/amanu-intelligence:console'."
disable-model-invocation: true
---

# Console

The console is optional. Everything it shows is also available as text from `/amanu-intelligence:recall` and `/amanu-intelligence:audit`.

Pick the branch that matches where this session runs.

**Desktop app, or any session with a browser pane tool.** Start the server in the background without opening a system browser, then open the address in the side panel so the user stays in the app.

```bash
python3 "${CLAUDE_PLUGIN_ROOT}/scripts/console.py" --no-open --port 4747
```

**Terminal.** Start it in the background and let it open the default browser.

```bash
python3 "${CLAUDE_PLUGIN_ROOT}/scripts/console.py" --port 4747
```

**Cloud or mobile session.** Do not start it. It serves on the machine running the session, which the user cannot reach. Say so in one line and answer with recall or audit output as text.

It serves on `http://127.0.0.1:4747` only, reads local files, and sends nothing anywhere. If the port is taken, retry with `--port 4748`. Recall searches the folder the command was started from. Tell the user the address either way.
