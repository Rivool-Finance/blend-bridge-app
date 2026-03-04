import { useLogin } from '@privy-io/react-auth';
import rivoolLogo from '../assets/rivool-finance-logo.svg';

export function Login() {
  const { login } = useLogin();

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-surface/80 backdrop-blur-xl border-b border-divider">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center">
          <img src={rivoolLogo} alt="Rivool Finance" className="h-7 object-contain" />
        </div>
      </header>

      {/* Hero */}
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6">
        <div className="max-w-lg w-full text-center animate-fade-in-up">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-brand-light rounded-full mb-6">
            <div className="w-1.5 h-1.5 rounded-full bg-brand" />
            <span className="text-xs font-semibold text-brand">Powered by Stellar</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight leading-tight mb-4">
            DeFi yield with<br />
            <span className="text-brand">fintech simplicity</span>
          </h1>

          <p className="text-base sm:text-lg text-muted leading-relaxed mb-8 max-w-md mx-auto">
            Earn yield on the Blend protocol. Login with email, get a wallet automatically, and start investing in one click.
          </p>

          <button
            onClick={() => login()}
            className="inline-flex items-center justify-center px-8 py-3 bg-gradient-to-b from-brand to-brand-dark text-white font-semibold text-sm rounded-xl shadow-lg shadow-brand/25 hover:shadow-xl hover:shadow-brand/30 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
          >
            Connect with Privy
          </button>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mt-12 pt-8 border-t border-divider">
            <div>
              <p className="text-2xl font-bold text-foreground">4</p>
              <p className="text-xs text-muted mt-1">DeFi Operations</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">5</p>
              <p className="text-xs text-muted mt-1">Assets Supported</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">0</p>
              <p className="text-xs text-muted mt-1">Extensions Needed</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
