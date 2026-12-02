import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api } from "../api";
import {
  initializeUserStore,
  getActiveSession,
  clearSession,
  loginLocalUser,
  registerLocalUser,
  getUserPartition,
  saveUserPartition,
} from "../utils/userStore";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Initialize store on startup
  useEffect(() => {
    initializeUserStore();
  }, []);

  const [session, setSession] = useState(() => getActiveSession());
  const [token, setToken] = useState(() => session?.token || localStorage.getItem("mandipulse_token") || "");
  const [user, setUser] = useState(() => session?.user || null);
  const [role, setRole] = useState(() => session?.user?.role || localStorage.getItem("mandipulse_role") || "seller");

  const [sellerUser, setSellerUser] = useState(() => {
    try {
      const saved = localStorage.getItem("mandipulse_seller");
      return saved ? JSON.parse(saved) : (session?.user?.role === "seller" ? session.user : null);
    } catch {
      return null;
    }
  });

  const [buyerUser, setBuyerUser] = useState(() => {
    try {
      const saved = localStorage.getItem("mandipulse_buyer");
      return saved ? JSON.parse(saved) : (session?.user?.role === "buyer" ? session.user : null);
    } catch {
      return null;
    }
  });

  const [suppliers, setSuppliers] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginModalMode, setLoginModalMode] = useState("login"); // "login" | "signup" | "demo"
  const [loginModalRole, setLoginModalRole] = useState("seller");
  const [loadingAuth, setLoadingAuth] = useState(true);

  // Sync session with backend or local store on mount
  const checkAuth = useCallback(async () => {
    const active = getActiveSession();
    if (!active) {
      setLoadingAuth(false);
      return;
    }

    // Try backend verification first
    try {
      const res = await api.getMe();
      if (res && res.user) {
        setUser(res.user);
        setRole(res.user.role);
        if (res.supplier) setSellerUser(res.supplier);
        if (res.buyer) setBuyerUser(res.buyer);
      }
    } catch {
      // Backend not running or token is local - retain active local session
      setUser(active.user);
      setRole(active.user.role);
      if (active.user.role === "seller") {
        setSellerUser({
          id: active.user.supplier_id || 1,
          name: active.user.name,
          location: active.user.location,
          contact: active.user.phone,
        });
      } else {
        setBuyerUser({
          id: active.user.buyer_id || 1,
          name: active.user.name,
          location: active.user.location,
          contact: active.user.phone,
        });
      }
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  // Load notifications and entities
  const refreshAppData = useCallback(async () => {
    try {
      const [sups, buys] = await Promise.all([
        api.suppliers().catch(() => []),
        api.buyers().catch(() => []),
      ]);
      setSuppliers(sups);
      setBuyers(buys);

      if (user) {
        const notifs = await api.notifications({ user_id: user.id }).catch(() => null);
        if (notifs && notifs.length > 0) {
          setNotifications(notifs);
        } else {
          // Read from user partition
          const partition = getUserPartition(user.id);
          if (partition?.notifications) {
            setNotifications(partition.notifications);
          }
        }
      }
    } catch (err) {
      console.warn("Entity data refresh failed:", err);
    }
  }, [user]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    refreshAppData();
  }, [refreshAppData]);

  // Login handler with Dual Backend + Local Resilience
  const login = async (emailOrCreds, password) => {
    const payload =
      emailOrCreds && typeof emailOrCreds === "object"
        ? { ...emailOrCreds, password }
        : { email: emailOrCreds, password };

    let res = null;
    try {
      res = await api.login(payload);
    } catch (err) {
      if (err.status) throw err;
      // Backend unreachable: use secure local store
      res = await loginLocalUser(emailOrCreds, password);
    }

    if (res && res.user) {
      localStorage.setItem("mandipulse_token", res.token);
      localStorage.setItem("mandipulse_user", JSON.stringify(res.user));
      localStorage.setItem("mandipulse_role", res.user.role);
      localStorage.setItem(
        "mandipulse_session",
        JSON.stringify({
          token: res.token,
          user: res.user,
          expiresAt: Date.now() + 7 * 24 * 3600 * 1000,
        })
      );

      setToken(res.token);
      setUser(res.user);
      setRole(res.user.role);
      setSession(res);

      if (res.user.role === "seller") {
        const sellerObj = res.supplier || {
          id: res.user.supplier_id || 1,
          name: res.user.name,
          location: res.user.location,
          contact: res.user.phone,
        };
        localStorage.setItem("mandipulse_seller", JSON.stringify(sellerObj));
        localStorage.removeItem("mandipulse_buyer");
        setSellerUser(sellerObj);
        setBuyerUser(null);
      } else {
        const buyerObj = res.buyer || {
          id: res.user.buyer_id || 1,
          name: res.user.name,
          location: res.user.location,
          contact: res.user.phone,
        };
        localStorage.setItem("mandipulse_buyer", JSON.stringify(buyerObj));
        localStorage.removeItem("mandipulse_seller");
        setBuyerUser(buyerObj);
        setSellerUser(null);
      }

      setShowLoginModal(false);
      return res;
    }
    throw new Error("Unable to log in. Please check your credentials.");
  };

  // Signup handler with Dual Backend + Local Resilience
  const signup = async (formData) => {
    let res = null;
    try {
      res = await api.signup(formData);
    } catch (err) {
      if (err.status) throw err;
      // Backend unreachable: use local user store
      res = await registerLocalUser(formData);
    }

    if (res && res.user) {
      localStorage.setItem("mandipulse_token", res.token);
      localStorage.setItem("mandipulse_user", JSON.stringify(res.user));
      localStorage.setItem("mandipulse_role", res.user.role);
      localStorage.setItem(
        "mandipulse_session",
        JSON.stringify({
          token: res.token,
          user: res.user,
          expiresAt: Date.now() + 7 * 24 * 3600 * 1000,
        })
      );

      setToken(res.token);
      setUser(res.user);
      setRole(res.user.role);
      setSession(res);

      if (res.user.role === "seller") {
        const sellerObj = res.supplier || {
          id: res.user.supplier_id || 1,
          name: res.user.name,
          location: res.user.location,
          contact: res.user.phone,
        };
        localStorage.setItem("mandipulse_seller", JSON.stringify(sellerObj));
        localStorage.removeItem("mandipulse_buyer");
        setSellerUser(sellerObj);
        setBuyerUser(null);
      } else {
        const buyerObj = res.buyer || {
          id: res.user.buyer_id || 1,
          name: res.user.name,
          location: res.user.location,
          contact: res.user.phone,
        };
        localStorage.setItem("mandipulse_buyer", JSON.stringify(buyerObj));
        localStorage.removeItem("mandipulse_seller");
        setBuyerUser(buyerObj);
        setSellerUser(null);
      }

      setShowLoginModal(false);
      return res;
    }
    throw new Error("Failed to create account.");
  };

  // Demo account switcher
  const loginDemoAccount = async (targetRole) => {
    const email = targetRole === "seller" ? "farmer@mandipulse.com" : "buyer@mandipulse.com";
    return login(email, "Password123!");
  };

  // Logout handler
  const logout = () => {
    clearSession();
    setToken("");
    setUser(null);
    setSellerUser(null);
    setBuyerUser(null);
    setSession(null);
  };

  const openLogin = (mode = "login", targetRole = "seller") => {
    setLoginModalMode(mode);
    setLoginModalRole(targetRole);
    setShowLoginModal(true);
  };

  const closeLogin = () => {
    setShowLoginModal(false);
  };

  // User's own isolated data partition helpers
  const getCurrentUserPartition = () => {
    if (!user) return null;
    return getUserPartition(user.id);
  };

  const updateCurrentUserPartition = (data) => {
    if (!user) return;
    saveUserPartition(user.id, data);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        role,
        setRole,
        isAuthenticated: Boolean(user && token),
        sellerUser,
        buyerUser,
        suppliers,
        buyers,
        notifications,
        login,
        signup,
        loginDemoAccount,
        logout,
        openLogin,
        closeLogin,
        showLoginModal,
        loginModalMode,
        setLoginModalMode,
        loginModalRole,
        setLoginModalRole,
        refreshAppData,
        loadingAuth,
        getCurrentUserPartition,
        updateCurrentUserPartition,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
