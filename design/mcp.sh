#!/bin/sh
set -eu
design=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
export OPENPENCIL_MCP_ROOT="$design"

# The Snap launcher cannot run under no_new_privs. Use the same Node installation directly.
node=$(command -v node)
if [ "$node" = /snap/bin/node ] && [ -x /snap/node/current/bin/node ]; then
  node=/snap/node/current/bin/node
fi
exec "$node" "$design/node_modules/@open-pencil/mcp/dist/stdio.mjs" "$@"
