import os
from pathlib import Path

import uvicorn

from .app import allowed_hosts, create_app
from .speech import Speech
from .store import Store

root = Path(os.environ.get("GENESIS_DATA", Path(__file__).parent.parent / "data"))
# shortcut: listens on this Mac only and has no login; add a token before hosting it anywhere else.
uvicorn.run(create_app(Store(root), Speech(), allowed_hosts()), host="127.0.0.1", port=int(os.environ.get("GENESIS_PORT", 8757)))
