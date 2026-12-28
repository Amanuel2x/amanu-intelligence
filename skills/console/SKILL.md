---
name: console
description: "Open the Amanu Intelligence console, a local web GUI for recall search, usage numbers, the plugin stack, and the About page. Usage: '/amanu-intelligence:console'."
disable-model-invocation: true
---

# Console

Start the console for the current project in the background, then tell the user the address.

```bash
python3 "${CLAUDE_PLUGIN_ROOT}/scripts/console.py" --port 4747
```

It serves on `http://127.0.0.1:4747` only, reads local files, and sends nothing anywhere. If the port is taken, retry with `--port 4748`. Recall searches the folder the command was started from.
