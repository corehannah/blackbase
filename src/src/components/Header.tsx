import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="header-content">
          <div className="header-left">
            <div className="brand-mark">CD</div>
            <div>
              <h1 className="header-title">CipherDocs</h1>
              <p className="header-subtitle">Confidential editing with shared decryption keys</p>
            </div>
          </div>
          <div className="header-right">
            <ConnectButton />
          </div>
        </div>
      </div>
    </header>
  );
}
