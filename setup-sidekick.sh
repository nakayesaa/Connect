#!/usr/bin/env bash
set -euo pipefail

config_dir="${XDG_CONFIG_HOME:-$HOME/.config}/nvim"
command -v nvim >/dev/null
command -v codex >/dev/null

python3 - "$config_dir" <<'PY'
import json
from datetime import datetime
from pathlib import Path
import shutil
import sys

config = Path(sys.argv[1])
extras_file = config / "lazyvim.json"
plugin_file = config / "lua/plugins/codex.lua"
settings = json.loads(extras_file.read_text())
extra = "lazyvim.plugins.extras.ai.sidekick"
backup = config / "sidekick-backup" / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
backup.mkdir(parents=True)
shutil.copy2(extras_file, backup / extras_file.name)
if plugin_file.exists():
    shutil.copy2(plugin_file, backup / plugin_file.name)

extras = settings.setdefault("extras", [])
if extra not in extras:
    extras.append(extra)
    extras.sort()
    extras_file.write_text(json.dumps(settings, indent=2) + "\n")

plugin_file.write_text(r'''return {
  {
    "folke/sidekick.nvim",
    opts = {
      nes = { enabled = false },
      cli = { win = { layout = "right" } },
    },
    keys = {
      {
        "<C-\\>",
        function()
          require("sidekick.cli").toggle({ name = "codex", focus = true })
        end,
        desc = "Toggle Codex",
        mode = { "n", "t" },
      },
      {
        "<leader>ac",
        function()
          require("sidekick.cli").toggle({ name = "codex", focus = true })
        end,
        desc = "Toggle Codex",
      },
    },
  },
}
''')
print(f"Backup: {backup}")
PY

if ! nvim --version >/dev/null 2>&1; then
  export APPIMAGE_EXTRACT_AND_RUN=1
fi
nvim --headless '+Lazy! install sidekick.nvim' '+lua if not pcall(require, "sidekick.cli") then vim.cmd("cquit") end' +qa
printf '\nSidekick installed. Open Neovim and press Space a c or Ctrl+\\.\n'
