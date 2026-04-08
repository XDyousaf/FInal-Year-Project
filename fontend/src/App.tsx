// App root with route definitions and auth
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ReactNode } from "react";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";

import Policies from "./pages/Policies";
import Customers from "./pages/Customers";
import Claims from "./pages/Claims";
import Finance from "./pages/Finance";
import PolicyPayments from "./pages/PolicyPayments";
import Agents from "./pages/Agents";
import Quotations from "./pages/Quotations";
import LeadManagement from "./pages/LeadManagement";

// Analytics and predictive modeling pages
import Analytics from "./pages/Analytics";
import PredictiveModeling from "./pages/PredictiveModeling";

// Chatbot and other standalone pages
import Chatbot from "./pages/Chatbot";
import NotFound from "./pages/NotFound";

// Wraps a route so it only renders when the user is logged in
function PrivateRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

// Wraps a route so it shows when logged out and sends logged in users to dashboard
function PublicRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <>{children}</>;
}

// All app routes with public and private guards
function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />

      {/* Root path redirects to dashboard */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* All routes below require authentication */}
      <Route path="/dashboard" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
      <Route path="/policies" element={<PrivateRoute><Policies /></PrivateRoute>} />
      <Route path="/customers" element={<PrivateRoute><Customers /></PrivateRoute>} />
      <Route path="/claims" element={<PrivateRoute><Claims /></PrivateRoute>} />
      <Route path="/finance" element={<PrivateRoute><Finance /></PrivateRoute>} />
      <Route path="/policy-payments" element={<PrivateRoute><PolicyPayments /></PrivateRoute>} />
      <Route path="/agents" element={<PrivateRoute><Agents /></PrivateRoute>} />
      <Route path="/quotations" element={<PrivateRoute><Quotations /></PrivateRoute>} />
      <Route path="/leads" element={<PrivateRoute><LeadManagement /></PrivateRoute>} />
      <Route path="/analytics" element={<PrivateRoute><Analytics /></PrivateRoute>} />
      <Route path="/predictive-modeling" element={<PrivateRoute><PredictiveModeling /></PrivateRoute>} />
      <Route path="/chatbot" element={<PrivateRoute><Chatbot /></PrivateRoute>} />

      {/* Catch all unmatched paths */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

// Root component with auth provider and router
const App = () => (
  <AuthProvider>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </BrowserRouter>
  </AuthProvider>
);

export default App;
