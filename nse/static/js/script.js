/* =========================================================
   VRIDHIQ — script.js
   Handles: tab navigation, mobile drawer, search toggle, and
   rendering data panels.

   NSE Announcements is wired to the live Flask backend via
   fetch() against GET /api/announcements (loading / empty /
   error states all handled below). Every other panel is still
   a placeholder with a TODO showing where to plug in a real
   API call — no simulated data is used anywhere.
   ========================================================= */

// ---------------------------------------------------------------
// TAB NAVIGATION (Dashboard / Markets / News / IPO / Screeners /
// AI Insights / NSE Announcements)
// ---------------------------------------------------------------
const navItems = document.querySelectorAll(".navtabs__item");
const mobileItems = document.querySelectorAll(".mobile-nav__item");
const panels = document.querySelectorAll(".tab-panel");
const indicator = document.getElementById("navIndicator");

function setActiveTab(tabName) {
    panels.forEach((p) => p.classList.toggle("is-active", p.id === `panel-${tabName}`));
    navItems.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.tab === tabName));
    mobileItems.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.tab === tabName));
    moveIndicator();
    loadPanelData(tabName);
    closeMobileNav();
}

function moveIndicator() {
    const active = document.querySelector(".navtabs__item.is-active");
    if (!active || !indicator) return;
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
}

navItems.forEach((btn) => btn.addEventListener("click", () => setActiveTab(btn.dataset.tab)));
mobileItems.forEach((btn) => btn.addEventListener("click", () => setActiveTab(btn.dataset.tab)));

window.addEventListener("resize", moveIndicator);
window.addEventListener("load", moveIndicator);

// ---------------------------------------------------------------
// MOBILE NAV DRAWER
// ---------------------------------------------------------------
const navBurger = document.getElementById("navBurger");
const mobileNav = document.getElementById("mobileNav");

function closeMobileNav() {
    mobileNav.classList.remove("is-open");
}

navBurger.addEventListener("click", () => {
    mobileNav.classList.toggle("is-open");
});

// ---------------------------------------------------------------
// SEARCH OVERLAY TOGGLE
// ---------------------------------------------------------------
const searchToggle = document.getElementById("searchToggle");
const searchBar = document.getElementById("searchBar");
const searchInput = document.getElementById("searchInput");

searchToggle.addEventListener("click", () => {
    searchBar.classList.toggle("hidden");
    if (!searchBar.classList.contains("hidden")) searchInput.focus();
});

searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        // TODO: Wire this up to a real search/autocomplete endpoint, e.g.
        //   fetch(`/api/search?q=${encodeURIComponent(searchInput.value)}`)
        console.log("Search submitted (no API connected yet):", searchInput.value);
    }
});

// ---------------------------------------------------------------
// EMPTY STATE RENDERER
// Reusable placeholder shown wherever live data would normally
// appear. Replace the calling code's TODO with a real fetch().
// ---------------------------------------------------------------
function renderEmptyState(container, { title, message, endpoint }) {
    if (!container) return;
    container.dataset.state = "empty";
    container.innerHTML = `
    <div class="empty-state">
      <span class="empty-state__icon">
        <svg viewBox="0 0 24 24" fill="none"><path d="M12 9v4m0 4h.01M10.3 3.86l-8.2 14.2A1.7 1.7 0 0 0 3.5 20.5h17a1.7 1.7 0 0 0 1.4-2.44l-8.2-14.2a1.7 1.7 0 0 0-2.9 0Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
      </span>
      <h4>${title}</h4>
      <p>${message}</p>
      ${endpoint ? `<code>${endpoint}</code>` : ""}
    </div>
  `;
}

// Same visual language as renderEmptyState, used when a fetch() call
// itself fails (network error / non-2xx response) rather than simply
// returning zero results. Accepts an optional onRetry callback that's
// wired to a "Try again" button.
function renderErrorState(container, { title, message, onRetry }) {
    if (!container) return;
    container.dataset.state = "error";
    container.innerHTML = `
    <div class="empty-state empty-state--error">
      <span class="empty-state__icon">
        <svg viewBox="0 0 24 24" fill="none"><path d="M12 8v5m0 4h.01M10.3 3.86l-8.2 14.2A1.7 1.7 0 0 0 3.5 20.5h17a1.7 1.7 0 0 0 1.4-2.44l-8.2-14.2a1.7 1.7 0 0 0-2.9 0Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>
      </span>
      <h4>${title}</h4>
      <p>${message}</p>
      ${onRetry ? `<button type="button" class="btn btn--ghost btn--sm" id="retryBtn">Try again</button>` : ""}
    </div>
  `;
    if (onRetry) {
        container.querySelector("#retryBtn").addEventListener("click", onRetry);
    }
}

// ---------------------------------------------------------------
// NSE ANNOUNCEMENTS — live fetch from the Flask backend
// GET /api/announcements -> { status, count, data: [...] }
// ---------------------------------------------------------------
const announcementsBody = document.querySelector("#card-announcements .panel-card__body");
const announcementsStatus = document.getElementById("announcementsStatus");

function setAnnouncementsStatus(text, variant) {
    if (!announcementsStatus) return;
    announcementsStatus.textContent = text;
    announcementsStatus.className = `badge badge--${variant}`;
}

function renderAnnouncementCards(container, items) {
    container.dataset.state = "success";
    container.innerHTML = `
    <div class="announcement-list">
      ${items
            .map(
                (item, i) => `
        <div class="announcement-card" style="animation-delay:${i * 60}ms">
          <div class="announcement-card__top">
            <span class="announcement-card__symbol">${item.symbol ?? ""}</span>
            <span class="badge badge--pending">${item.category ?? "Announcement"}</span>
          </div>
          <p class="announcement-card__subject">${item.subject ?? "Untitled announcement"}</p>
          <div class="announcement-card__meta">
            <span>${item.company ?? ""}</span>
            <span>${item.date ?? ""}${item.time ? " · " + item.time : ""}</span>
          </div>
        </div>`
            )
            .join("")}
    </div>
  `;
}

async function loadAnnouncements() {
    if (!announcementsBody) return;

    // 1. Loading state — the shimmer skeleton is driven purely by CSS
    //    via [data-state="loading"], so clearing the container is enough.
    announcementsBody.dataset.state = "loading";
    announcementsBody.innerHTML = "";
    setAnnouncementsStatus("Connecting to feed…", "pending");

    try {
        const res = await fetch("/api/announcements");

        // 3. Server error (4xx / 5xx) — fetch() doesn't reject for these,
        //    so they have to be checked explicitly via res.ok.
        if (!res.ok) {
            throw new Error(`Server responded with ${res.status}`);
        }

        const payload = await res.json();
        const items = payload.data ?? [];

        // 2. Empty response — request succeeded but there's nothing to show.
        if (items.length === 0) {
            setAnnouncementsStatus("No announcements", "pending");
            renderEmptyState(announcementsBody, {
                title: "No announcements right now",
                message: "There are no NSE announcements to show at the moment. Check back shortly.",
            });
            return;
        }

        // Success
        setAnnouncementsStatus(`${items.length} live`, "success");
        renderAnnouncementCards(announcementsBody, items);
    } catch (err) {
        // Covers both network failures (server down, CORS, offline) and
        // the explicit non-2xx case thrown above.
        console.error("Failed to load announcements:", err);
        setAnnouncementsStatus("Connection failed", "error");
        renderErrorState(announcementsBody, {
            title: "Couldn't load announcements",
            message: "We weren't able to reach the announcements feed. Check that the Flask server is running and try again.",
            onRetry: loadAnnouncements,
        });
    }
}

// ---------------------------------------------------------------
// PER-TAB DATA LOADING
// Each function simulates a brief loading shimmer (UI only, no
// numbers) before showing the "not connected" empty state. Swap
// the body of each function for a real fetch() call against your
// backend / market-data provider when ready.
// ---------------------------------------------------------------
const loadedTabs = new Set();

function loadPanelData(tab) {
    if (loadedTabs.has(tab)) return; // only animate-in once per session
    loadedTabs.add(tab);

    const delay = 500; // gives the shimmer skeleton a moment to be visible

    switch (tab) {
        case "dashboard":
            setTimeout(() => {
                renderEmptyState(document.querySelector("#card-indices .panel-card__body"), {
                    title: "No index data yet",
                    message: "Connect a market-data provider to show NIFTY 50, SENSEX, and sector indices here.",
                    endpoint: "GET /api/markets/indices",
                });
                renderEmptyState(document.querySelector("#card-watchlist .panel-card__body"), {
                    title: "Your watchlist is empty",
                    message: "Once connected, symbols you track will appear here with live LTP and change.",
                    endpoint: "GET /api/watchlist",
                });
                renderEmptyState(document.querySelector("#card-activity .panel-card__body"), {
                    title: "No recent activity",
                    message: "Trade confirmations, alerts, and order updates will show up here.",
                    endpoint: "GET /api/activity",
                });
            }, delay);
            break;

        case "markets":
            setTimeout(() => {
                const tbody = document.querySelector("#card-markets-table tbody");
                tbody.dataset.state = "empty";
                tbody.innerHTML = `
          <tr><td colspan="5">
            <div class="empty-state">
              <span class="empty-state__icon">
                <svg viewBox="0 0 24 24" fill="none"><path d="M4 19h16M7 19V9m5 10V5m5 14v-7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
              </span>
              <h4>No market data connected</h4>
              <p>Wire this table up to a live quotes feed to populate symbol, LTP, change, and volume.</p>
              <code>GET /api/markets?segment=equity</code>
            </div>
          </td></tr>
        `;
            }, delay);
            break;

        case "news":
            setTimeout(() => {
                renderEmptyState(document.getElementById("card-news"), {
                    title: "No news source connected",
                    message: "Headlines, sentiment tags, and source links will populate this grid once a news API is wired in.",
                    endpoint: "GET /api/news",
                });
            }, delay);
            break;

        case "ipo":
            setTimeout(() => {
                renderEmptyState(document.getElementById("card-ipo"), {
                    title: "No IPO feed connected",
                    message: "Upcoming, open, and listed IPOs with price bands and subscription status will appear here.",
                    endpoint: "GET /api/ipo",
                });
            }, delay);
            break;

        case "screeners":
            setTimeout(() => {
                renderEmptyState(document.querySelector("#card-screeners .panel-card__body"), {
                    title: "Screener engine not connected",
                    message: "Build and save custom filters (momentum, value, breakout) once a screening service is wired in.",
                    endpoint: "POST /api/screeners/run",
                });
            }, delay);
            break;

        case "ai-insights":
            setTimeout(() => {
                renderEmptyState(document.getElementById("card-ai"), {
                    title: "AI engine not connected",
                    message: "Connect an LLM/analytics backend to surface summarized insights, risk flags, and Q&A here.",
                    endpoint: "POST /api/ai/insights",
                });
            }, delay);
            break;

        case "announcements":
            loadAnnouncements();
            break;
    }
}

// AI input form — disabled until backend is wired, prevented from submitting
document.getElementById("aiForm").addEventListener("submit", (e) => {
    e.preventDefault();
    // TODO: POST the query to your AI insights backend, e.g.
    //   fetch("/api/ai/insights", { method: "POST", body: JSON.stringify({ query }) })
});

// ---------------------------------------------------------------
// INIT
// ---------------------------------------------------------------
document.getElementById("year").textContent = new Date().getFullYear();
loadPanelData("dashboard");