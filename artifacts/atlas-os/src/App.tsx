import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from 'sonner';

import { Shell } from '@/components/layout/Shell';

import Dashboard from '@/pages/dashboard';
import Projects from '@/pages/projects';
import ProjectDetail from '@/pages/project-detail';
import UploadProject from '@/pages/upload-project';
import Settings from '@/pages/settings';
import WorkflowsPage from '@/pages/workflows';
import ProvidersPage from '@/pages/providers';
import DeploymentPage from '@/pages/deployment';
import DeploymentPlanPage from '@/pages/deployment-plan';
import CredentialsPage from '@/pages/credentials';
import RepositoriesPage from '@/pages/repositories';
import DeploymentRunPage from '@/pages/deployment-run';
import SystemPage from '@/pages/system';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();

function Router() {
  return (
    <Shell>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/projects" component={Projects} />
        <Route path="/projects/:id" component={ProjectDetail} />
        <Route path="/projects/:id/upload" component={UploadProject} />
        <Route path="/workflows" component={WorkflowsPage} />
        <Route path="/providers" component={ProvidersPage} />
        <Route path="/deployment" component={DeploymentPage} />
        <Route path="/deployment-plan" component={DeploymentPlanPage} />
        <Route path="/vault" component={CredentialsPage} />
        <Route path="/repositories" component={RepositoriesPage} />
        <Route path="/deploy" component={DeploymentRunPage} />
        <Route path="/system" component={SystemPage} />
        <Route path="/settings" component={Settings} />
        <Route component={NotFound} />
      </Switch>
    </Shell>
  );
}

function App() {
  return (
    <ThemeProvider defaultTheme="dark">
      <QueryClientProvider client={queryClient}>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster theme="dark" position="bottom-right" className="font-mono text-sm" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
