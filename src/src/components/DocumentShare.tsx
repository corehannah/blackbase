import { useState } from 'react';
import { Contract, ethers } from 'ethers';
import { useAccount } from 'wagmi';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../config/contracts';
import '../styles/DocumentShare.css';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export function DocumentShare() {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();

  const [docId, setDocId] = useState('');
  const [grantee, setGrantee] = useState('');
  const [isGranting, setIsGranting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const contractReady = CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS;

  const handleGrant = async () => {
    setErrorMessage('');
    setStatusMessage('');

    if (!contractReady) {
      setErrorMessage('Contract address is not configured yet.');
      return;
    }
    if (!address) {
      setErrorMessage('Connect your wallet to grant access.');
      return;
    }
    if (!docId.trim()) {
      setErrorMessage('Document id is required.');
      return;
    }
    let parsedDocId: bigint;
    try {
      parsedDocId = BigInt(docId.trim());
    } catch {
      setErrorMessage('Document id must be a number.');
      return;
    }
    if (!ethers.isAddress(grantee)) {
      setErrorMessage('Enter a valid recipient address.');
      return;
    }
    if (!signerPromise) {
      setErrorMessage('Signer is not available.');
      return;
    }

    setIsGranting(true);
    try {
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer unavailable');
      }

      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.grantAccess(parsedDocId, grantee);
      await tx.wait();

      setStatusMessage('Access granted. The recipient can now decrypt the key.');
    } catch (error) {
      console.error('Grant access failed:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to grant access.');
    } finally {
      setIsGranting(false);
    }
  };

  return (
    <div className="share-card">
      <h3>Share access</h3>
      <p>Grant decryption permission to another address so they can edit the encrypted document body.</p>

      <label className="field">
        <span>Document id</span>
        <input
          type="number"
          min="1"
          value={docId}
          onChange={(event) => setDocId(event.target.value)}
          placeholder="1"
        />
      </label>

      <label className="field">
        <span>Recipient address</span>
        <input
          type="text"
          value={grantee}
          onChange={(event) => setGrantee(event.target.value)}
          placeholder="0x..."
        />
      </label>

      <button type="button" className="primary" onClick={handleGrant} disabled={isGranting}>
        {isGranting ? 'Granting...' : 'Grant Access'}
      </button>

      {errorMessage && <div className="inline-alert error">{errorMessage}</div>}
      {statusMessage && <div className="inline-alert info">{statusMessage}</div>}
    </div>
  );
}
