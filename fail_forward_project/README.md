# Fail Forward Network

    fail_forward_project/
      server.py          backend: Django settings, database models, JSON API, runs the server
      requirements.txt   Python packages (just Django)
      frontend/
        index.html       page shell
        style.css        styling
        app.js           pages (login, register, home, profile, messages) calling /api/...
      ffn.sqlite3        database, created on first run

## Run
    pip install -r requirements.txt
    python server.py
Open http://127.0.0.1:8000
