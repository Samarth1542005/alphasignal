"""Deploy the AlphaSignal FastAPI service with `modal deploy modal_app.py`."""
import os
from pathlib import Path

import modal

app = modal.App("alphasignal")
backend = Path(__file__).resolve().parent


def cache_finbert():
    from transformers import pipeline

    model = pipeline("text-classification", model="ProsusAI/finbert", device=-1)
    # Fail the build if the model cannot actually run.
    model("Company reports quarterly earnings.")


image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch==2.11.0", index_url="https://download.pytorch.org/whl/cpu")
    .pip_install_from_requirements(str(backend / "requirements.txt"))
    .env({"OMP_NUM_THREADS": "2", "OPENBLAS_NUM_THREADS": "1"})
    .run_function(cache_finbert, memory=4096)
    .env({"DEBUG": "False", "HF_HUB_OFFLINE": "1"})
    .add_local_dir(backend / "app", "/root/app", ignore=lambda path: path.suffix != ".py")
)

# Without a named secret the existing Yahoo and Google RSS feeds still work.
news_secret = os.getenv("ALPHASIGNAL_NEWS_SECRET")


@app.function(
    image=image,
    cpu=2,
    memory=4096,
    timeout=120,
    min_containers=0,
    max_containers=3,
    scaledown_window=120,
    secrets=[modal.Secret.from_name(news_secret)] if news_secret else [],
)
@modal.concurrent(max_inputs=8)
@modal.asgi_app()
def api():
    from app.main import app as fastapi_app

    return fastapi_app


@app.function(
    image=modal.Image.debian_slim(python_version="3.11"),
    schedule=modal.Cron("0 */6 * * *", timezone="Asia/Kolkata"),
    secrets=[modal.Secret.from_name(
        "alphasignal-supabase-public",
        required_keys=["SUPABASE_URL", "SUPABASE_ANON_KEY"],
    )],
    timeout=30,
    retries=1,
    scaledown_window=2,
)
def check_supabase():
    """Exercise the public database API without retrieving any holdings."""
    import re
    from contextlib import closing
    from http.client import HTTPSConnection

    project = re.fullmatch(r"https://([a-z0-9]+\.supabase\.co)/?", os.environ["SUPABASE_URL"])
    if not project:
        raise ValueError("Expected a Supabase project HTTPS URL")

    with closing(HTTPSConnection(project[1], timeout=10)) as conn:
        conn.request(
            "GET",
            "/rest/v1/holdings?select=ticker&limit=0",
            headers={"apikey": os.environ["SUPABASE_ANON_KEY"]},
        )
        response = conn.getresponse()
        if response.status != 200 or response.read(64).strip() != b"[]":
            raise RuntimeError(f"Supabase zero-row check failed (HTTP {response.status})")
    print("Supabase database check passed (HTTP 200, zero rows)")
