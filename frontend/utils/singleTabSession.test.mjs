import test from "node:test";
import assert from "node:assert/strict";
import {
  clearAuthData,
  consumeTabDisplacedNotice,
  hasStoredAuth,
  isAuthenticated,
  isTabDisplaced,
  setToken,
} from "./auth.js";
import {
  DISPLACED_LOGOUT_MESSAGE,
  initSingleTabSessionGuard,
} from "./singleTabSession.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(String(key), String(value)),
    removeItem: (key) => map.delete(String(key)),
    clear: () => map.clear(),
  };
}

function createMultiTabEnv() {
  const sharedLocalStorage = createMemoryStorage();
  const channelsByName = new Map();
  const fetchCalls = [];

  globalThis.localStorage = sharedLocalStorage;

  function createChannelForTab(name, tabContext) {
    if (!channelsByName.has(name)) {
      channelsByName.set(name, new Set());
    }
    const listeners = new Set();
    const peer = {
      tabContext,
      addEventListener: (_type, fn) => listeners.add(fn),
      removeEventListener: (_type, fn) => listeners.delete(fn),
      postMessage: (data) => {
        for (const other of channelsByName.get(name)) {
          if (other === peer) continue;
          other.deliver(data);
        }
      },
      deliver: (data) => {
        const prevSession = globalThis.sessionStorage;
        const prevWindow = globalThis.window;
        globalThis.sessionStorage = tabContext.sessionStorage;
        globalThis.window = tabContext.win;
        try {
          for (const fn of listeners) {
            fn({ data });
          }
        } finally {
          globalThis.sessionStorage = prevSession;
          globalThis.window = prevWindow;
        }
      },
      close: () => {
        channelsByName.get(name)?.delete(peer);
      },
    };
    channelsByName.get(name).add(peer);
    return peer;
  }

  function openTab(tabId, pathname, { existingSession = null } = {}) {
    const sessionStorage = existingSession || createMemoryStorage();
    const listeners = new Map();
    const redirects = [];

    const tabContext = {
      tabId,
      sessionStorage,
      redirects,
      win: {
        location: {
          pathname,
          replace: (url) => {
            redirects.push(url);
            tabContext.win.location.pathname = url;
          },
        },
        addEventListener: (type, fn) => {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type).add(fn);
        },
        removeEventListener: (type, fn) => {
          listeners.get(type)?.delete(fn);
        },
        dispatchEvent: (event) => {
          const prevSession = globalThis.sessionStorage;
          const prevWindow = globalThis.window;
          globalThis.sessionStorage = sessionStorage;
          globalThis.window = tabContext.win;
          try {
            for (const fn of listeners.get(event.type) || []) {
              fn(event);
            }
          } finally {
            globalThis.sessionStorage = prevSession;
            globalThis.window = prevWindow;
          }
        },
      },
      doc: {
        visibilityState: "visible",
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    };

    const runInTab = (fn) => {
      const prevSession = globalThis.sessionStorage;
      const prevWindow = globalThis.window;
      globalThis.sessionStorage = sessionStorage;
      globalThis.window = tabContext.win;
      try {
        return fn();
      } finally {
        globalThis.sessionStorage = prevSession;
        globalThis.window = prevWindow;
      }
    };

    const cleanup = runInTab(() =>
      initSingleTabSessionGuard({
        tabId,
        win: tabContext.win,
        doc: tabContext.doc,
        storage: sharedLocalStorage,
        createChannel: (name) => createChannelForTab(name, tabContext),
        fetchImpl: async (url, options) => {
          fetchCalls.push({ url, options });
          return { ok: true, status: 200 };
        },
        apiBaseUrl: "https://api.example.test",
      }),
    );

    return {
      ...tabContext,
      runInTab,
      cleanup,
    };
  }

  return { sharedLocalStorage, fetchCalls, openTab };
}

test("opening a 2nd and 3rd ArtMatch tab logs out the previous tab over and over (same role)", () => {
  const env = createMultiTabEnv();

  // Tab 1 logs in as Buyer
  const tab1 = env.openTab("tab-1", "/buyer/login");
  tab1.runInTab(() => {
    setToken("buyer", "buyer-jwt-1");
    tab1.win.location.pathname = "/buyer/main";
    assert.equal(isAuthenticated("buyer"), true);
  });

  // Tab 2 opens ArtMatch Buyer Shop -> Tab 1 automatically logs out, Tab 2 stays logged in
  const tab2 = env.openTab("tab-2", "/buyer/shop");
  assert.deepEqual(tab1.redirects, ["/buyer/login"]);
  tab1.runInTab(() => {
    assert.equal(isTabDisplaced(), true);
    assert.equal(isAuthenticated("buyer"), false);
    assert.equal(consumeTabDisplacedNotice(), DISPLACED_LOGOUT_MESSAGE);
  });
  tab2.runInTab(() => {
    assert.equal(isTabDisplaced(), false);
    assert.equal(isAuthenticated("buyer"), true);
  });

  // Simulate Tab 1 completing reload on /buyer/login (same sessionStorage) -> MUST NOT kick Tab 2!
  const tab1Reloaded = env.openTab("tab-1-reloaded", "/buyer/login", {
    existingSession: tab1.sessionStorage,
  });
  assert.deepEqual(tab2.redirects, []);
  tab2.runInTab(() => {
    assert.equal(isAuthenticated("buyer"), true);
  });

  // Tab 3 opens ArtMatch Buyer Cart -> Tab 2 automatically logs out, Tab 3 stays active!
  const tab3 = env.openTab("tab-3", "/buyer/cart");
  assert.deepEqual(tab2.redirects, ["/buyer/login"]);
  tab2.runInTab(() => {
    assert.equal(isAuthenticated("buyer"), false);
  });
  tab3.runInTab(() => {
    assert.equal(isAuthenticated("buyer"), true);
  });

  tab1.cleanup();
  tab1Reloaded.cleanup();
  tab2.cleanup();
  tab3.cleanup();
  clearAuthData();
});

test("opening a different panel tab (Admin -> Seller -> Buyer) revokes previous role session and redirects it", () => {
  const env = createMultiTabEnv();

  // Tab 1: Admin logs in
  const tab1 = env.openTab("tab-admin", "/admin/login");
  tab1.runInTab(() => {
    setToken("admin", "admin-jwt-1");
    tab1.win.location.pathname = "/admin/dashboard";
    assert.equal(isAuthenticated("admin"), true);
  });

  // Tab 2: User opens Seller login -> Tab 1 (Admin) logs out & admin cookie is revoked
  const tab2 = env.openTab("tab-seller", "/seller/login");
  assert.deepEqual(tab1.redirects, ["/admin/login"]);
  assert.equal(hasStoredAuth("admin"), false);
  assert.ok(
    env.fetchCalls.some((c) => c.url.endsWith("/api/admin/authenticate/logout")),
    "Admin server logout should be called when Seller tab opens",
  );

  // Tab 2 logs in as Seller
  tab2.runInTab(() => {
    setToken("seller", "seller-jwt-1");
    tab2.win.location.pathname = "/seller/dashboard";
    assert.equal(isAuthenticated("seller"), true);
  });

  // Tab 3: User opens Buyer main -> Tab 2 (Seller) logs out & seller cookie is revoked
  const tab3 = env.openTab("tab-buyer", "/buyer/main");
  assert.deepEqual(tab2.redirects, ["/seller/login"]);
  assert.equal(hasStoredAuth("seller"), false);
  assert.ok(
    env.fetchCalls.some((c) => c.url.endsWith("/api/seller/authenticate/logout")),
    "Seller server logout should be called when Buyer tab opens",
  );

  // User returns to displaced Tab 1 (/admin/login) and logs in again -> Tab 3 (if logged in) gets kicked
  tab3.runInTab(() => {
    setToken("buyer", "buyer-jwt-2");
    assert.equal(isAuthenticated("buyer"), true);
  });
  tab1.runInTab(() => {
    setToken("admin", "admin-jwt-2");
    assert.equal(isTabDisplaced(), false);
    assert.equal(isAuthenticated("admin"), true);
  });
  assert.deepEqual(tab3.redirects, ["/buyer/login"]);
  assert.equal(hasStoredAuth("buyer"), false);

  tab1.cleanup();
  tab2.cleanup();
  tab3.cleanup();
  clearAuthData();
});

test("opening Terms/Privacy popup tab does not log out active Seller tab", () => {
  const env = createMultiTabEnv();

  const sellerTab = env.openTab("tab-seller-active", "/seller/dashboard");
  sellerTab.runInTab(() => {
    setToken("seller", "seller-jwt-ok");
    assert.equal(isAuthenticated("seller"), true);
  });

  const privacyTab = env.openTab("tab-privacy", "/buyer/privacy-policy");
  assert.deepEqual(sellerTab.redirects, []);
  sellerTab.runInTab(() => {
    assert.equal(isAuthenticated("seller"), true);
  });

  sellerTab.cleanup();
  privacyTab.cleanup();
  clearAuthData();
});
