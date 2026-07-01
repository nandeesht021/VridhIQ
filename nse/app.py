"""
VRIDHIQ - Flask Backend
========================
A focused Flask API backend for VRIDHIQ, using Flask + Flask-CORS.

Endpoints:
    GET /api/announcements   -> REAL NSE corporate announcements (live fetch)
    GET /api/news            -> sample market news headlines
    GET /api/indices         -> sample market index snapshot

/api/announcements pulls live data from NSE's public corporate-announcements
API — no mock/sample announcement data is used. /api/news and /api/indices
are still sample data (see their TODOs) since only announcements was asked
to be wired to a real source.

Project structure:
    VRIDHIQ/
    ├── app.py                 -> Flask app + API routes (this file)
    ├── requirements.txt       -> Python dependencies
    ├── templates/
    │   └── index.html         -> Existing dashboard frontend (unchanged)
    ├── static/
    │   ├── css/style.css
    │   └── js/script.js
    └── README.md

Run it:
    pip install -r requirements.txt
    python app.py
    -> API available at http://localhost:5000/api/...

IMPORTANT — about the NSE integration below:
    NSE's website blocks plain requests; it expects a browser-like session
    (several cookies obtained by visiting real pages first) before its API
    will respond. Rather than hand-roll that handshake, this uses the
    `nsepython` package, which implements a maintained, working version of
    it (see `nsepython.nsefetch`). NSE also changes its JSON field names
    occasionally without notice, so `normalize_announcement()` checks
    several known key variants for each field — if NSE has renamed a
    field, update the `.get(...)` fallbacks there.

    NOTE: this code could not be tested against live nseindia.com from the
    sandbox this was written in (its network egress proxy blocks that
    domain entirely). Run it locally and verify the response; if NSE has
    changed its API shape, the only thing that should need adjusting is
    `normalize_announcement()`.
"""

from datetime import datetime

import requests
from flask import Flask, render_template, jsonify
from flask_cors import CORS
from nsepython import nsefetch

app = Flask(__name__)

# Enable CORS so this API can be called from a different origin
# (e.g. a frontend running on a different port, or another app entirely).
CORS(app)


# ---------------------------------------------------------------------------
# PAGE ROUTE (existing frontend, left as-is)
# ---------------------------------------------------------------------------
@app.route("/")
def home():
    return render_template("index.html")


# ---------------------------------------------------------------------------
# NSE CORPORATE ANNOUNCEMENTS — live integration
# ---------------------------------------------------------------------------
NSE_ANNOUNCEMENTS_URL = "https://www.nseindia.com/api/corporate-announcements?index=equities"

# Simple in-memory cache so a burst of page loads doesn't hammer NSE.
_announcements_cache = {"data": None, "fetched_at": None}
_CACHE_TTL_SECONDS = 60


def normalize_announcement(item):
    """
    Maps a raw NSE API record onto the shape this app displays:
    company, symbol, category, time, pdf_link.

    NSE's public API has used keys like `sm_name`, `desc`, `an_dt`, and
    `attchmntFile` historically — multiple fallbacks are checked per field
    in case NSE's response shape has shifted since this was written.
    """
    return {
        "company": item.get("sm_name") or item.get("companyName") or item.get("company") or "",
        "symbol": item.get("symbol") or item.get("sm_symbol") or "",
        "category": item.get("desc") or item.get("category") or "General",
        "time": item.get("an_dt") or item.get("attchmntDate") or item.get("broadcastDate") or "",
        "pdf_link": item.get("attchmntFile") or item.get("attchmntUrl") or item.get("pdfLink") or None,
    }


def parse_nse_time(time_str):
    """Best-effort parse of NSE's date-time string for sorting purposes."""
    if not time_str:
        return datetime.min
    for fmt in ("%d-%b-%Y %H:%M:%S", "%d-%b-%Y %H:%M", "%d-%b-%Y"):
        try:
            return datetime.strptime(time_str, fmt)
        except ValueError:
            continue
    return datetime.min


def fetch_nse_announcements():
    """Fetches, normalizes, and sorts (newest first) live NSE announcements."""
    now = datetime.utcnow()
    cached = _announcements_cache["data"]
    fetched_at = _announcements_cache["fetched_at"]
    if cached is not None and fetched_at and (now - fetched_at).total_seconds() < _CACHE_TTL_SECONDS:
        return cached

    raw_items = nsefetch(NSE_ANNOUNCEMENTS_URL)

    announcements = [normalize_announcement(item) for item in raw_items]
    announcements.sort(key=lambda a: parse_nse_time(a["time"]), reverse=True)

    _announcements_cache["data"] = announcements
    _announcements_cache["fetched_at"] = now
    return announcements


# ---------------------------------------------------------------------------
# SAMPLE DATA (news, indices — unchanged; only announcements was requested
# to move to a live source)
# TODO: Replace each of these with a real data source.
# ---------------------------------------------------------------------------

# TODO: Replace with a real financial news API (e.g. NewsAPI, Benzinga,
# or a curated RSS aggregation pipeline).
SAMPLE_NEWS = [
    {
        "id": "NW2001",
        "headline": "Markets end higher led by IT and banking stocks",
        "summary": "Benchmark indices closed in the green as IT and banking counters rallied on positive global cues.",
        "source": "Market Wire",
        "category": "Markets",
        "published_at": "2026-06-30T15:40:00+05:30",
        "url": "https://example.com/news/markets-end-higher",
    },
    {
        "id": "NW2002",
        "headline": "RBI keeps repo rate unchanged in latest policy review",
        "summary": "The central bank maintained its key policy rate, citing balanced inflation and growth outlook.",
        "source": "Economy Desk",
        "category": "Economy",
        "published_at": "2026-06-30T12:15:00+05:30",
        "url": "https://example.com/news/rbi-repo-rate-unchanged",
    },
    {
        "id": "NW2003",
        "headline": "FII inflows turn positive after three weeks of outflows",
        "summary": "Foreign institutional investors returned as net buyers, citing improved earnings visibility.",
        "source": "Capital Flows Daily",
        "category": "Institutional Flows",
        "published_at": "2026-06-29T18:05:00+05:30",
        "url": "https://example.com/news/fii-inflows-turn-positive",
    },
    {
        "id": "NW2004",
        "headline": "Auto sector stocks rev up on strong monthly sales data",
        "summary": "Passenger vehicle and two-wheeler makers reported double-digit volume growth for the month.",
        "source": "Sector Spotlight",
        "category": "Sectors",
        "published_at": "2026-06-29T10:30:00+05:30",
        "url": "https://example.com/news/auto-sector-sales-data",
    },
]

# TODO: Replace with a real index feed (NSE/BSE index API or market-data provider).
SAMPLE_INDICES = [
    {"symbol": "NIFTY50", "name": "NIFTY 50", "value": 24812.35,
        "change": 96.40, "change_percent": 0.39},
    {"symbol": "SENSEX", "name": "S&P BSE SENSEX",
        "value": 81643.20, "change": 312.10, "change_percent": 0.38},
    {"symbol": "BANKNIFTY", "name": "NIFTY Bank", "value": 53210.85,
        "change": -84.55, "change_percent": -0.16},
    {"symbol": "NIFTYIT", "name": "NIFTY IT", "value": 39875.60,
        "change": 421.75, "change_percent": 1.07},
    {"symbol": "NIFTYAUTO", "name": "NIFTY Auto", "value": 25934.10,
        "change": 158.90, "change_percent": 0.62},
]


# ---------------------------------------------------------------------------
# API ROUTES
# ---------------------------------------------------------------------------
@app.route("/api/announcements")
def get_announcements():
    try:
        data = fetch_nse_announcements()
    except requests.exceptions.RequestException as exc:
        return jsonify({
            "status": "error",
            "message": f"Failed to fetch live NSE announcements: {exc}",
            "data": [],
        }), 502

    return jsonify({
        "status": "success",
        "count": len(data),
        "data": data,
    })


@app.route("/api/news")
def get_news():
    return jsonify({
        "status": "success",
        "count": len(SAMPLE_NEWS),
        "data": SAMPLE_NEWS,
    })


@app.route("/api/indices")
def get_indices():
    return jsonify({
        "status": "success",
        "count": len(SAMPLE_INDICES),
        "data": SAMPLE_INDICES,
    })


# ---------------------------------------------------------------------------
# ENTRY POINT
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    # debug=True is fine for local development; turn it off in production.
    app.run(debug=True, host="0.0.0.0", port=5000)
