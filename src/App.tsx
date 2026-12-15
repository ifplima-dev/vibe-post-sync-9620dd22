import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Index from "./pages/Index";
import Upload from "./pages/Upload";
import BulkUpload from "./pages/BulkUpload";
import Generate from "./pages/Generate";
import Analytics from "./pages/Analytics";
import Profile from "./pages/Profile";
import Scheduled from "./pages/Scheduled";
import Auth from "./pages/Auth";
import AuthCallback from "./pages/AuthCallback";
import YouTubeTest from "./pages/YouTubeTest";
import NotFound from "./pages/NotFound";
import { REAL_PUBLISH_ENABLED } from "@/lib/publishing";

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            {(
              <div role="status" className="sticky top-0 z-50 border-b border-primary/20 bg-background px-4 py-2 text-center text-sm text-muted-foreground">
                {REAL_PUBLISH_ENABLED?'Uso pessoal — publicações habilitadas em Facebook, Instagram e YouTube.':'Homologação — publicações reais bloqueadas.'}
              </div>
            )}
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route
                path="/auth/callback"
                element={
                  <ProtectedRoute>
                    <AuthCallback />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Index />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/upload"
                element={
                  <ProtectedRoute>
                    <Upload />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/generate"
                element={
                  <ProtectedRoute>
                    <Generate />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bulk-upload"
                element={
                  <ProtectedRoute>
                    <BulkUpload />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/scheduled"
                element={
                  <ProtectedRoute>
                    <Scheduled />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/analytics"
                element={
                  <ProtectedRoute>
                    <Analytics />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/youtube-test"
                element={
                  <ProtectedRoute>
                    <YouTubeTest />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
