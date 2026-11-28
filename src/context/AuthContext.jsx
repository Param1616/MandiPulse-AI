import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("mandipulse_token") || "");
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("mandipulse_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [role, setRole] = useState(() => {
    const savedRole = localStorage.getItem("mandipulse_role");
    if (savedRole) return savedRole;
    return user?.role || "seller";
  });

  const [sellerUser, setSellerUser] = useState(() => {
    try {
      const saved = localStorage.getItem("mandipulse_seller");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [buyerUser, setBuyerUser] = useState(() => {
    try {
      const saved = localStorage.getItem("mandipulse_buyer");
      return saved ? JSON.parse(saved) : null;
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

  // Sync session on mount
  const checkAuth = useCallback(async () => {
    const savedToken = localStorage.getItem("mandipulse_token");
    if (!savedToken) {
      setLoadingAuth(false);
      return;
    }
    try {
      const res = await api.getMe();
      if (res && res.user) {
        setUser(res.user);
        setRole(res.user.role);
        localStorage.setItem("mandipulse_user", JSON.stringify(res.user));
        localStorage.setItem("mandipulse_role", res.user.role);

        if (res.supplier) {
          setSellerUser(res.supplier);
          localStorage.setItem("mandipulse_seller", JSON.stringify(res.supplier));
        } else {
          setSellerUser(null);
          localStorage.removeItem("mandipulse_seller");
        }
        if (res.buyer) {
          setBuyerUser(res.buyer);
          localStorage.setItem("mandipulse_buyer", JSON.stringify(res.buyer));
        } else {
          setBuyerUser(null);
          localStorage.removeItem("mandipulse_buyer");
        }
      }
    } catch (err) {
      console.warn("Session expired or invalid:", err.message);
      // Clean up invalid token
      localStorage.removeItem("mandipulse_token");
      localStorage.removeItem("mandipulse_user");
      setToken("");
      setUser(null);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  // Load suppliers, buyers and notifications
  const refreshAppData = useCallback(async () => {
    try {
      const [sups, buys] = await Promise.all([api.suppliers(), api.buyers()]);
      setSuppliers(sups);
      setBuyers(buys);

      if (user) {
        const notifs = await api.notifications({ user_id: user.id });
        setNotifications(notifs || []);
      }
    } catch (err) {
      console.error("Failed to load platform entity data:", err);
    }
  }, [user]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    refreshAppData();
  }, [refreshAppData]);

  // Login handler
  const login = async (email, password) => {
    const res = await api.login({ email, password });
    if (res.token && res.user) {
      localStorage.setItem("mandipulse_token", res.token);
      localStorage.setItem("mandipulse_user", JSON.stringify(res.user));
      localStorage.setItem("mandipulse_role", res.user.role);

      setToken(res.token);
      setUser(res.user);
      setRole(res.user.role);

      // Fetch linked entity
      const meRes = await api.getMe();
      if (meRes.supplier) {
        setSellerUser(meRes.supplier);
        localStorage.setItem("mandipulse_seller", JSON.stringify(meRes.supplier));
      } else {
        setSellerUser(null);
        localStorage.removeItem("mandipulse_seller");
      }
      if (meRes.buyer) {
        setBuyerUser(meRes.buyer);
        localStorage.setItem("mandipulse_buyer", JSON.stringify(meRes.buyer));
      } else {
        setBuyerUser(null);
        localStorage.removeItem("mandipulse_buyer");
      }

      setShowLoginModal(false);
      return res;
    }
  };

  // Signup handler
  const signup = async (formData) => {
    const res = await api.signup(formData);
    if (res.token && res.user) {
      localStorage.setItem("mandipulse_token", res.token);
      localStorage.setItem("mandipulse_user", JSON.stringify(res.user));
      localStorage.setItem("mandipulse_role", res.user.role);

      setToken(res.token);
      setUser(res.user);
      setRole(res.user.role);

      const meRes = await api.getMe();
      if (meRes.supplier) {
        setSellerUser(meRes.supplier);
        localStorage.setItem("mandipulse_seller", JSON.stringify(meRes.supplier));
      } else {
        setSellerUser(null);
        localStorage.removeItem("mandipulse_seller");
      }
      if (meRes.buyer) {
        setBuyerUser(meRes.buyer);
        localStorage.setItem("mandipulse_buyer", JSON.stringify(meRes.buyer));
      } else {
        setBuyerUser(null);
        localStorage.removeItem("mandipulse_buyer");
      }

      setShowLoginModal(false);
      return res;
    }
  };

  // Quick Demo account switcher for testing
  const loginDemoAccount = async (targetRole) => {
    const email = targetRole === "seller" ? "farmer@mandipulse.com" : "buyer@mandipulse.com";
    return login(email, "Password123!");
  };

  const logout = () => {
    localStorage.removeItem("mandipulse_token");
    localStorage.removeItem("mandipulse_user");
    localStorage.removeItem("mandipulse_role");
    localStorage.removeItem("mandipulse_seller");
    localStorage.removeItem("mandipulse_buyer");
    setToken("");
    setUser(null);
    setSellerUser(null);
    setBuyerUser(null);
  };

  const openLogin = (mode = "login", targetRole = "seller") => {
    setLoginModalMode(mode);
    setLoginModalRole(targetRole);
    setShowLoginModal(true);
  };

  const closeLogin = () => {
    setShowLoginModal(false);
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
