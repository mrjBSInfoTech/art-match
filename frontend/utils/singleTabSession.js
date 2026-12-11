import { API_BASE_URL } from "../src/api/apiBase.js";
import {
  AUTH_LOGIN_EVENT,
  clearAuthData,
  getActiveAuthSections,
  hasStoredAuth,
  isTabDisplaced,
  markTabDisplaced,
} from "./auth.js";

export const SINGLE_TAB_CHANNEL_NAME = "artmatch_single_tab_guard";
export const ACTIVE_TAB_CLAIM_KEY = "artmatch_active_tab_claim";
export const DISPLACED_LOGOUT_MESSAGE =
  "You were automatically signed out because ArtMatch was opened in another tab.";

const ALL_SECTIONS = ["admin", "seller", "buyer"];
const LOGIN_PATHS = {
  admin: "/admin/login",
  seller: "/seller/login",
  buyer: "/buyer/login",
};
const LOGOUT_ENDPOINTS = {
  admin: "/api/admin/authenticate/logout",
  seller: "/api/seller/authenticate/logout",
  buyer: "/api/buyer/authenticate/logout",
};
const TOKEN_KEYS = {
  admin: "admin_token",
  seller: "seller_token",
  buyer: "buyer_token",
};

const createTabId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

// Stable per page-load instance (safe across React StrictMode double-effects)
const DEFAULT_TAB_ID = createTabId();

export function resolveSectionFromPathname(pathname = "") {
  const normalized = String(pathname || "").toLowerCase();
  if (normalized.startsWith("/admin")) return "admin";
  if (normalized.startsWith("/seller")) return "seller";
  return "buyer";
}

export function isLoginPathname(pathname = "") {
  const normalized = String(pathname || "").toLowerCase().replace(/\/+$/, "");
  return (
    normalized === "/admin/login" ||
    normalized === "/seller/login" ||
    normalized === "/buyer/login"
  );
}

export function isExemptSingleTabPathname(pathname = "") {
  const normalized = String(pathname || "").toLowerCase().replace(/\/+$/, "");
  return (
    normalized === "/buyer/terms" ||
    normalized === "/buyer/privacy-policy" ||
    normalized.startsWith("/buyer/certificate/verify/")
  );
}

function parseClaim(raw) {
  if (!raw) return null;
  if (typeof raw === "object") {
    return raw.tabId ? raw : null;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.tabId === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function revokeSectionOnServer(
  section,
  { token = null, fetchImpl = globalThis.fetch, apiBaseUrl = API_BASE_URL } = {},
) {
  const endpoint = LOGOUT_ENDPOINTS[section];
  if (!endpoint || typeof fetchImpl !== "function") return;

  const headers = {
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    Promise.resolve(
      fetchImpl(`${apiBaseUrl}${endpoint}`, {
        method: "POST",
        credentials: "include",
        keepalive: true,
        headers,
      }),
    ).catch(() => {
      // Ignore network/abort errors during forced tab logout
    });
  } catch {
    // Ignore synchronous fetch errors
  }
}

/**
 * Enforces strictly ONE active ArtMatch tab per browser:
 * - Opening a new ArtMatch tab claims active tab ownership and immediately
 *   logs out any previously open ArtMatch tab(s), over and over again.
 * - Switching panels (e.g. Admin -> Seller -> Buyer) also revokes the previous
 *   panel's server cookie and clears its localStorage session.
 * - Signing in on a previously logged-out tab re-claims ownership and logs out
 *   any other open ArtMatch tab.
 */
export function initSingleTabSessionGuard({
  tabId = DEFAULT_TAB_ID,
  win = typeof window !== "undefined" ? window : null,
  doc = typeof document !== "undefined" ? document : null,
  storage = typeof localStorage !== "undefined" ? localStorage : null,
  createChannel =
    typeof BroadcastChannel !== "undefined"
      ? (name) => new BroadcastChannel(name)
      : null,
  fetchImpl = typeof fetch !== "undefined" ? fetch : null,
  apiBaseUrl = API_BASE_URL,
  redirect = (url) => {
    if (win?.location?.replace) {
      win.location.replace(url);
    }
  },
} = {}) {
  if (!win || !storage) {
    return () => {};
  }

  const getPathname = () => String(win.location?.pathname || "/");
  const initialPathname = getPathname();

  if (isExemptSingleTabPathname(initialPathname)) {
    return () => {};
  }

  let isDisplacing = false;
  const initialSection = resolveSectionFromPathname(initialPathname);
  let tabHadActiveSession =
    !isTabDisplaced() &&
    (hasStoredAuth(initialSection) || getActiveAuthSections().length > 0);

  let channel = null;
  if (typeof createChannel === "function") {
    try {
      channel = createChannel(SINGLE_TAB_CHANNEL_NAME);
    } catch {
      channel = null;
    }
  }

  const broadcastTabClaim = (section, reason = "tab_open") => {
    const claim = {
      type: "TAB_CLAIM",
      tabId,
      section,
      pathname: getPathname(),
      reason,
      ts: Date.now(),
    };

    try {
      storage.setItem(ACTIVE_TAB_CLAIM_KEY, JSON.stringify(claim));
    } catch {
      // Ignore storage errors
    }

    if (channel && typeof channel.postMessage === "function") {
      try {
        channel.postMessage(claim);
      } catch {
        // Ignore closed channel errors
      }
    }
  };

  const revokeOtherSections = (activeSection, preCapturedTokens = null) => {
    const targets =
      Array.isArray(preCapturedTokens) && preCapturedTokens.length > 0
        ? preCapturedTokens
        : ALL_SECTIONS.filter(
            (other) => other !== activeSection && hasStoredAuth(other),
          ).map((other) => ({
            section: other,
            token: storage.getItem(TOKEN_KEYS[other]) || null,
          }));

    for (const { section: other, token } of targets) {
      revokeSectionOnServer(other, { token, fetchImpl, apiBaseUrl });
      clearAuthData(other);
    }
  };

  const handleDisplacement = (incomingClaim) => {
    if (!incomingClaim || incomingClaim.tabId === tabId) return;
    if (isDisplacing || isTabDisplaced()) return;

    const currentPath = getPathname();
    if (isExemptSingleTabPathname(currentPath)) return;

    const mySection = resolveSectionFromPathname(currentPath);
    const hasMyAuth = hasStoredAuth(mySection);
    const otherActive = ALL_SECTIONS.filter(
      (sec) => sec !== incomingClaim.section && hasStoredAuth(sec),
    );
    const wasLoggedIn = hasMyAuth || otherActive.length > 0 || tabHadActiveSession;

    // If this tab is already on a login screen or browsing publicly as a guest,
    // do not trigger a redirect loop.
    if (!wasLoggedIn || isLoginPathname(currentPath)) {
      if (otherActive.length > 0) {
        revokeOtherSections(incomingClaim.section);
      }
      return;
    }

    isDisplacing = true;

    // If the newly opened tab is a different panel/role (e.g. Admin -> Seller
    // or Buyer -> Admin), revoke the old panel's cookie & localStorage so two
    // different roles can never stay authenticated simultaneously.
    if (mySection !== incomingClaim.section) {
      const token = storage.getItem(TOKEN_KEYS[mySection]) || null;
      revokeSectionOnServer(mySection, { token, fetchImpl, apiBaseUrl });
      clearAuthData(mySection);
    }
    for (const sec of otherActive) {
      if (sec === mySection) continue;
      const token = storage.getItem(TOKEN_KEYS[sec]) || null;
      revokeSectionOnServer(sec, { token, fetchImpl, apiBaseUrl });
      clearAuthData(sec);
    }

    // Mark THIS tab displaced in sessionStorage so:
    // 1. isAuthenticated() returns false inside this tab (prevents login page bounce-back).
    // 2. When this tab loads /login, it does NOT broadcast TAB_CLAIM back (no ping-pong loop).
    // 3. The newer tab remains active, so opening a 3rd tab logs out the 2nd tab, and so on.
    markTabDisplaced(DISPLACED_LOGOUT_MESSAGE);
    redirect(LOGIN_PATHS[mySection] || LOGIN_PATHS.buyer);
  };

  const onChannelMessage = (event) => {
    const claim = parseClaim(event?.data);
    if (claim?.type === "TAB_CLAIM") {
      handleDisplacement(claim);
    }
  };

  const onStorageEvent = (event) => {
    if (event?.key !== ACTIVE_TAB_CLAIM_KEY || !event?.newValue) return;
    const claim = parseClaim(event.newValue);
    if (claim?.type === "TAB_CLAIM") {
      handleDisplacement(claim);
    }
  };

  const onWakeCheck = () => {
    if (doc && doc.visibilityState && doc.visibilityState !== "visible") return;
    if (isDisplacing || isTabDisplaced()) return;
    const latest = parseClaim(storage.getItem(ACTIVE_TAB_CLAIM_KEY));
    if (latest && latest.tabId !== tabId) {
      handleDisplacement(latest);
    }
  };

  const onAuthLogin = (event) => {
    const section =
      event?.detail?.section || resolveSectionFromPathname(getPathname());
    const displacedOtherSections = event?.detail?.displacedOtherSections || [];
    isDisplacing = false;
    tabHadActiveSession = true;
    broadcastTabClaim(section, "login");
    if (displacedOtherSections.length > 0) {
      revokeOtherSections(section, displacedOtherSections);
    }
  };

  if (channel) {
    if (typeof channel.addEventListener === "function") {
      channel.addEventListener("message", onChannelMessage);
    } else {
      channel.onmessage = onChannelMessage;
    }
  }

  win.addEventListener("storage", onStorageEvent);
  win.addEventListener("focus", onWakeCheck);
  win.addEventListener(AUTH_LOGIN_EVENT, onAuthLogin);
  if (doc && typeof doc.addEventListener === "function") {
    doc.addEventListener("visibilitychange", onWakeCheck);
  }

  // On boot: if this tab was NOT just displaced to a login screen, immediately
  // claim active-tab ownership so any previous ArtMatch tab logs itself out.
  if (!isTabDisplaced()) {
    broadcastTabClaim(initialSection, "tab_open");
    // Also clean up any leftover session belonging to a different panel.
    revokeOtherSections(initialSection);
  }

  return () => {
    if (channel) {
      if (typeof channel.removeEventListener === "function") {
        channel.removeEventListener("message", onChannelMessage);
      }
      if (typeof channel.close === "function") {
        try {
          channel.close();
        } catch {
          // Ignore close errors
        }
      }
    }
    win.removeEventListener("storage", onStorageEvent);
    win.removeEventListener("focus", onWakeCheck);
    win.removeEventListener(AUTH_LOGIN_EVENT, onAuthLogin);
    if (doc && typeof doc.removeEventListener === "function") {
      doc.removeEventListener("visibilitychange", onWakeCheck);
    }
  };
}
