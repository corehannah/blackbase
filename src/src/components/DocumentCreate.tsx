import { useState } from 'react';
import { Contract, Wallet } from 'ethers';
import { useAccount, usePublicClient, useReadContract } from 'wagmi';
import type { Address } from 'viem';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../config/contracts';
import '../styles/DocumentCreate.css';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export function DocumentCreate() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [name, setName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createdDocId, setCreatedDocId] = useState('');
  const [generatedKey, setGeneratedKey] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const contractReady = CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS;

  const { data: ownedDocs, refetch: refetchOwned } = useReadContract({
    address: CONTRACT_ADDRESS as Address,
    abi: CONTRACT_ABI,
    functionName: 'getDocumentsByOwner',
    args: address ? [address] : undefined,
    query: {
      enabled: !!address && contractReady,
    },
  });

  const handleCreate = async () => {
    setErrorMessage('');
    setStatusMessage('');
    setCreatedDocId('');
    setGeneratedKey('');

    if (!contractReady) {
      setErrorMessage('Contract address is not configured yet.');
      return;
    }
    if (!address) {
      setErrorMessage('Connect your wallet to create a document.');
      return;
    }
    if (!name.trim()) {
      setErrorMessage('Document name is required.');
      return;
    }
    if (!instance || zamaLoading) {
      setErrorMessage('Encryption service is still warming up.');
      return;
    }
    if (!signerPromise) {
      setErrorMessage('Signer is not available.');
      return;
    }
    if (!publicClient) {
      setErrorMessage('Read client is not ready.');
      return;
    }

    setIsCreating(true);
    setStatusMessage('Generating a new address key...');

    try {
      const randomKey = Wallet.createRandom().address;
      setGeneratedKey(randomKey);

      setStatusMessage('Encrypting the access key with Zama...');
      const input = instance.createEncryptedInput(CONTRACT_ADDRESS, address);
      input.addAddress(randomKey);
      const encryptedInput = await input.encrypt();

      setStatusMessage('Submitting transaction...');
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer is unavailable');
      }

      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.createDocument(name.trim(), encryptedInput.handles[0], encryptedInput.inputProof);
      await tx.wait();

      const docCount = (await publicClient.readContract({
        address: CONTRACT_ADDRESS as Address,
        abi: CONTRACT_ABI,
        functionName: 'getDocumentCount',
      })) as bigint;

      setCreatedDocId(docCount.toString());
      setStatusMessage('Document created on-chain.');
      refetchOwned();
    } catch (error) {
      console.error('Document creation failed:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to create document.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setStatusMessage('Copied to clipboard.');
    } catch (error) {
      console.error('Clipboard copy failed:', error);
      setErrorMessage('Clipboard copy failed.');
    }
  };

  return (
    <div className="create-grid">
      <div className="create-card">
        <h3>Create a document</h3>
        <p>
          A fresh address is generated locally and encrypted with Zama. The document body starts empty until you open it
          and encrypt the content with the decrypted key.
        </p>

        <label className="field">
          <span>Document name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Project Atlas Memo"
          />
        </label>

        <button className="primary" type="button" onClick={handleCreate} disabled={isCreating}>
          {isCreating ? 'Creating...' : 'Create Document'}
        </button>

        {zamaError && <div className="inline-alert error">Encryption service error: {zamaError}</div>}
        {errorMessage && <div className="inline-alert error">{errorMessage}</div>}
        {statusMessage && <div className="inline-alert info">{statusMessage}</div>}
      </div>

      <div className="create-side">
        <div className="side-card">
          <h4>Latest output</h4>
          <div className="output-row">
            <span>Document id</span>
            <button type="button" onClick={() => createdDocId && handleCopy(createdDocId)} disabled={!createdDocId}>
              {createdDocId || '-'}
            </button>
          </div>
          <div className="output-row">
            <span>Generated key</span>
            <button type="button" onClick={() => generatedKey && handleCopy(generatedKey)} disabled={!generatedKey}>
              {generatedKey ? `${generatedKey.slice(0, 6)}...${generatedKey.slice(-4)}` : '-'}
            </button>
          </div>
          <p className="hint">Store the key somewhere safe. You can always decrypt it later from the chain.</p>
        </div>

        <div className="side-card">
          <h4>Your documents</h4>
          <div className="doc-list">
            {ownedDocs && (ownedDocs as bigint[]).length > 0 ? (
              (ownedDocs as bigint[]).map((docId) => (
                <button key={docId.toString()} type="button" onClick={() => handleCopy(docId.toString())}>
                  Doc #{docId.toString()}
                </button>
              ))
            ) : (
              <span>No documents yet.</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
