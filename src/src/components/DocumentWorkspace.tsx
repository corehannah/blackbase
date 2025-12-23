import { useState } from 'react';
import { Contract, ethers } from 'ethers';
import { useAccount, usePublicClient } from 'wagmi';
import type { Address } from 'viem';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { decryptDocumentBody, encryptDocumentBody } from '../utils/crypto';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../config/contracts';
import '../styles/DocumentWorkspace.css';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

type DocumentData = {
  id: bigint;
  name: string;
  owner: string;
  updatedAt: bigint;
  encryptedBody: string;
  encryptedKey: string;
  hasAccess: boolean;
};

export function DocumentWorkspace() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading } = useZamaInstance();

  const [docIdInput, setDocIdInput] = useState('');
  const [docData, setDocData] = useState<DocumentData | null>(null);
  const [docKey, setDocKey] = useState('');
  const [plainText, setPlainText] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const contractReady = CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS;

  const resetMessages = () => {
    setStatusMessage('');
    setErrorMessage('');
  };

  const handleLoad = async () => {
    resetMessages();
    setDocData(null);
    setDocKey('');
    setPlainText('');

    if (!contractReady) {
      setErrorMessage('Contract address is not configured yet.');
      return;
    }
    if (!publicClient) {
      setErrorMessage('Read client is not ready.');
      return;
    }
    if (!address) {
      setErrorMessage('Connect your wallet to load a document.');
      return;
    }
    if (!docIdInput.trim()) {
      setErrorMessage('Enter a document id.');
      return;
    }

    let docId: bigint;
    try {
      docId = BigInt(docIdInput.trim());
    } catch {
      setErrorMessage('Document id must be a number.');
      return;
    }

    setIsLoading(true);
    try {
      const [name, owner, updatedAt] = (await publicClient.readContract({
        address: CONTRACT_ADDRESS as Address,
        abi: CONTRACT_ABI,
        functionName: 'getDocumentInfo',
        args: [docId],
      })) as readonly [string, string, bigint];

      const hasAccess = (await publicClient.readContract({
        address: CONTRACT_ADDRESS as Address,
        abi: CONTRACT_ABI,
        functionName: 'hasAccess',
        args: [docId, address],
      })) as boolean;

      let encryptedBody = '';
      let encryptedKey = '';
      if (hasAccess) {
        const result = (await publicClient.readContract({
          address: CONTRACT_ADDRESS as Address,
          abi: CONTRACT_ABI,
          functionName: 'getDocumentCiphertext',
          args: [docId, address],
        })) as readonly [string, string];
        encryptedBody = result[0];
        encryptedKey = result[1];
      }

      setDocData({
        id: docId,
        name,
        owner,
        updatedAt,
        encryptedBody,
        encryptedKey,
        hasAccess,
      });
      setStatusMessage('Document loaded.');
    } catch (error) {
      console.error('Failed to load document:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to load document.');
    } finally {
      setIsLoading(false);
    }
  };

  const normalizeDecryptedAddress = (value: string | number | bigint) => {
    const valueString = typeof value === 'string' ? value : value.toString();
    if (valueString.startsWith('0x')) {
      return ethers.getAddress(valueString);
    }
    const asBigInt = BigInt(valueString);
    return ethers.getAddress(ethers.toBeHex(asBigInt, 20));
  };

  const handleDecryptKey = async () => {
    resetMessages();

    if (!docData) {
      setErrorMessage('Load a document first.');
      return;
    }
    if (!docData.hasAccess) {
      setErrorMessage('You do not have access to decrypt this key.');
      return;
    }
    if (!instance || zamaLoading) {
      setErrorMessage('Encryption service is still warming up.');
      return;
    }
    if (!address) {
      setErrorMessage('Connect your wallet.');
      return;
    }
    if (!signerPromise) {
      setErrorMessage('Signer is not available.');
      return;
    }

    setIsDecrypting(true);
    try {
      const keypair = instance.generateKeypair();
      const handleContractPairs = [
        {
          handle: docData.encryptedKey,
          contractAddress: CONTRACT_ADDRESS,
        },
      ];

      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [CONTRACT_ADDRESS];

      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer unavailable');
      }

      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      const decryptedValue = result[docData.encryptedKey as string];
      if (!decryptedValue) {
        throw new Error('Decryption returned an empty value.');
      }

      const normalized = normalizeDecryptedAddress(decryptedValue);
      setDocKey(normalized);
      setStatusMessage('Key decrypted locally.');
    } catch (error) {
      console.error('Key decryption failed:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to decrypt key.');
    } finally {
      setIsDecrypting(false);
    }
  };

  const handleDecryptBody = async () => {
    resetMessages();
    if (!docKey) {
      setErrorMessage('Decrypt the key first.');
      return;
    }
    if (!docData) {
      setErrorMessage('Load a document first.');
      return;
    }
    if (!docData.encryptedBody) {
      setPlainText('');
      setStatusMessage('Document body is empty.');
      return;
    }

    try {
      const decrypted = await decryptDocumentBody(docData.encryptedBody, docKey);
      setPlainText(decrypted);
      setStatusMessage('Document body decrypted.');
    } catch (error) {
      console.error('Body decryption failed:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to decrypt document.');
    }
  };

  const handleSave = async () => {
    resetMessages();
    if (!docData) {
      setErrorMessage('Load a document first.');
      return;
    }
    if (!docKey) {
      setErrorMessage('Decrypt the key first.');
      return;
    }
    if (!signerPromise) {
      setErrorMessage('Signer is not available.');
      return;
    }

    setIsSaving(true);
    try {
      const encryptedBody = await encryptDocumentBody(plainText, docKey);
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer unavailable');
      }

      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.updateDocument(docData.id, encryptedBody);
      await tx.wait();

      setDocData({ ...docData, encryptedBody });
      setStatusMessage('Encrypted document saved on-chain.');
    } catch (error) {
      console.error('Save failed:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save document.');
    } finally {
      setIsSaving(false);
    }
  };

  const formattedUpdatedAt = docData
    ? new Date(Number(docData.updatedAt) * 1000).toLocaleString()
    : '-';

  return (
    <div className="workspace-grid">
      <div className="workspace-card">
        <h3>Open a document</h3>
        <p>Enter a document id. If you have access, decrypt the key and load the body.</p>

        <label className="field">
          <span>Document id</span>
          <input
            type="number"
            min="1"
            value={docIdInput}
            onChange={(event) => setDocIdInput(event.target.value)}
            placeholder="1"
          />
        </label>
        <button type="button" onClick={handleLoad} disabled={isLoading}>
          {isLoading ? 'Loading...' : 'Load Document'}
        </button>

        {errorMessage && <div className="inline-alert error">{errorMessage}</div>}
        {statusMessage && <div className="inline-alert info">{statusMessage}</div>}
      </div>

      <div className="workspace-card">
        <h4>Document overview</h4>
        <div className="meta-grid">
          <div>
            <span>Name</span>
            <strong>{docData?.name || '-'}</strong>
          </div>
          <div>
            <span>Owner</span>
            <strong>{docData ? `${docData.owner.slice(0, 6)}...${docData.owner.slice(-4)}` : '-'}</strong>
          </div>
          <div>
            <span>Updated</span>
            <strong>{formattedUpdatedAt}</strong>
          </div>
          <div>
            <span>Access</span>
            <strong>{docData ? (docData.hasAccess ? 'Granted' : 'Not granted') : '-'}</strong>
          </div>
        </div>

        <div className="key-row">
          <button type="button" onClick={handleDecryptKey} disabled={isDecrypting || !docData?.hasAccess}>
            {isDecrypting ? 'Decrypting...' : 'Decrypt Key'}
          </button>
          <div className="key-display">{docKey ? `${docKey.slice(0, 10)}...${docKey.slice(-6)}` : 'Key locked'}</div>
        </div>

        <div className="body-controls">
          <button type="button" onClick={handleDecryptBody} disabled={!docKey || !docData?.hasAccess}>
            Decrypt Body
          </button>
          <button type="button" className="primary" onClick={handleSave} disabled={isSaving || !docKey}>
            {isSaving ? 'Saving...' : 'Encrypt & Save'}
          </button>
        </div>

        <label className="field">
          <span>Document body</span>
          <textarea
            rows={10}
            value={plainText}
            onChange={(event) => setPlainText(event.target.value)}
            placeholder="Write your edits here..."
          />
        </label>
      </div>
    </div>
  );
}
