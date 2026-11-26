import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Index from './pages/Index';
import AuthCallback from './pages/AuthCallback';
import AuthError from './pages/AuthError';
import Projects from './pages/Projects';
import Workspace from './pages/Workspace';
import PublicApp from './pages/PublicApp';
import AppPreview from './pages/AppPreview';
// MODULE_IMPORTS_START
import { AuthProvider } from './contexts/AuthContext';
import HomePage from './pages/HomePage';
import LogoutCallbackPage from './pages/LogoutCallbackPage';
// MODULE_IMPORTS_END

const queryClient = new QueryClient();

const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<Index />} />
    <Route path="/projects" element={<Projects />} />
    <Route path="/project/:id" element={<Workspace />} />
    <Route path="/p/:slug" element={<PublicApp />} />
    <Route path="/preview/:id" element={<AppPreview />} />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/auth/error" element={<AuthError />} />
    {/* MODULE_ROUTES_START */}
    <Route path='/profile' element={<HomePage />} />
    <Route path='/logout-callback' element={<LogoutCallbackPage />} />
    {/* MODULE_ROUTES_END */}
  </Routes>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    {/* MODULE_PROVIDERS_START */}
    <AuthProvider>
    {/* MODULE_PROVIDERS_END */}
    <TooltipProvider>
      <Toaster />
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </TooltipProvider>
    </AuthProvider>
    {/* MODULE_PROVIDERS_CLOSE */}
  </QueryClientProvider>
);

export default App;
export { AppRoutes };
