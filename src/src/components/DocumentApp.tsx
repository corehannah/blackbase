import { useState } from 'react';
import { Header } from './Header';
import { DocumentCreate } from './DocumentCreate';
import { DocumentShare } from './DocumentShare';
import { DocumentWorkspace } from './DocumentWorkspace';
import '../styles/DocumentApp.css';

type TabKey = 'create' | 'workspace' | 'share';

export function DocumentApp() {
  const [activeTab, setActiveTab] = useState<TabKey>('create');

  return (
    <div className="app-shell">
      <Header />
      <main className="app-main">
        <section className="hero">
          <div className="hero-text">
            <span className="eyebrow">Sepolia / Zama FHE / Shared access</span>
            <h2 className="hero-title">Write once, reveal when invited.</h2>
            <p className="hero-subtitle">
              Generate a secret address, encrypt it with Zama, and lock your document body behind that key.
              Share access and collaborators can decrypt and publish edits without ever seeing the key on-chain.
            </p>
          </div>
          <div className="hero-card">
            <h3>How it flows</h3>
            <ol>
              <li>Create a document and encrypt the access key.</li>
              <li>Decrypt the key locally and encrypt the body.</li>
              <li>Grant access to collaborators to edit safely.</li>
            </ol>
          </div>
        </section>

        <section className="panel">
          <nav className="tab-strip">
            <button
              onClick={() => setActiveTab('create')}
              className={activeTab === 'create' ? 'tab active' : 'tab'}
              type="button"
            >
              New Document
            </button>
            <button
              onClick={() => setActiveTab('workspace')}
              className={activeTab === 'workspace' ? 'tab active' : 'tab'}
              type="button"
            >
              Open & Edit
            </button>
            <button
              onClick={() => setActiveTab('share')}
              className={activeTab === 'share' ? 'tab active' : 'tab'}
              type="button"
            >
              Share Access
            </button>
          </nav>

          <div className="tab-panel">
            {activeTab === 'create' && <DocumentCreate />}
            {activeTab === 'workspace' && <DocumentWorkspace />}
            {activeTab === 'share' && <DocumentShare />}
          </div>
        </section>
      </main>
    </div>
  );
}
