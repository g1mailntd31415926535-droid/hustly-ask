"""Tests never call a real LLM: force the local provider before app.main loads .env
(python-dotenv does not override variables that are already set)."""

import os

os.environ["LLM_PROVIDER"] = "local"
os.environ["LLM_API_KEY"] = ""
os.environ["EMBEDDING_MODEL"] = ""
