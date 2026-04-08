// Auth state and login logout for the whole app
import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: string;
  department?: string;
  phone?: string;
  is_active: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

const API = "http://localhost:8000";

export const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  customer: "Customer",
  datascientist: "Data Scientist",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  // Load saved user and token from storage on startup
  useEffect(() => {
    const savedUser = localStorage.getItem("ethioinsure_user");
    const savedToken = localStorage.getItem("ethioinsure_token");
    if (savedUser && savedToken) {
      try {
        setUser(JSON.parse(savedUser));
        setToken(savedToken);
      } catch {
        localStorage.removeItem("ethioinsure_user");
        localStorage.removeItem("ethioinsure_token");
      }
    }
  }, []);

  // Call login API and save user and token on success
  const login = async (username: string, password: string) => {
    const res = await fetch(`${API}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Login failed");
    }
    const data = await res.json();
    setUser(data.user);
    setToken(data.token);
    localStorage.setItem("ethioinsure_user", JSON.stringify(data.user));
    localStorage.setItem("ethioinsure_token", data.token);
  };

  // Clear auth state and remove data from storage
  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem("ethioinsure_user");
    localStorage.removeItem("ethioinsure_token");
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

// Get auth state and login logout from any component under AuthProvider
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
