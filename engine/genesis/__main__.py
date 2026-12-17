import os
import socket
import threading
from pathlib import Path

import uvicorn

from .app import allowed_hosts, create_app
from .speech import Speech
from .store import Store

root = Path(os.environ.get("GENESIS_DATA", Path(__file__).parent.parent / "data"))
# shortcut: listens on this Mac only and has no login; add a token before hosting it anywhere else.
# Taken before create_app, which empties the previews: a second engine must stop here, not delete the first one's.
listener = socket.create_server(("127.0.0.1", int(os.environ.get("GENESIS_PORT", 8757))))
store, speech = Store(root), Speech()
if warm := os.environ.get("GENESIS_WARM"):  # a voice id to load now, so the first request is quick
    threading.Thread(target=lambda: list(speech.speak("Hello.", store.voice(warm))), daemon=True).start()
try:
    uvicorn.Server(uvicorn.Config(create_app(store, speech, allowed_hosts()))).run(sockets=[listener])
except KeyboardInterrupt:
    pass
