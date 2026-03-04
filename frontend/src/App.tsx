import { usePrivy } from '@privy-io/react-auth';
import { Login } from './components/Login';
import { Dashboard } from './components/Dashboard';
import { WalletProvider } from './contexts/WalletContext';

function App() {
  const { ready, authenticated } = usePrivy();

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-alt">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-brand border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-alt">
      {authenticated ? (
        <WalletProvider>
          <Dashboard />
        </WalletProvider>
      ) : (
        <Login />
      )}
    </div>
  );
}

export default App;
