from pathlib import Path
import os

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:
    pass

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("CLIPPING_DATA_DIR", BASE_DIR / "data"))
UPLOADS_DIR = DATA_DIR / "uploads"
CHUNKS_DIR = DATA_DIR / "chunks"
EXPORTS_DIR = DATA_DIR / "exports"
DB_PATH = Path(os.getenv("CLIPPING_DB_PATH", DATA_DIR / "clipping.db"))

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm"}
MAX_UPLOAD_BYTES = int(os.getenv("CLIPPING_MAX_UPLOAD_BYTES", str(2 * 1024 * 1024 * 1024)))  # 2 GB
CHUNK_SIZE_BYTES = int(os.getenv("CLIPPING_CHUNK_SIZE_BYTES", str(5 * 1024 * 1024)))  # 5 MB
MAX_YT_DURATION_SECONDS = int(os.getenv("MAX_YT_DURATION_SECONDS", "7200"))  # 2 hours default
DEFAULT_EXPORT_RESOLUTION = "1080p"

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "base")
LLM_API_BASE = os.getenv("LLM_API_BASE", "")
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_MODEL = os.getenv("LLM_MODEL", "gpt-4o-mini")

FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")

for directory in (DATA_DIR, UPLOADS_DIR, CHUNKS_DIR, EXPORTS_DIR):
    directory.mkdir(parents=True, exist_ok=True)
