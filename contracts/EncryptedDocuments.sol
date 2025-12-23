// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, eaddress, externalEaddress} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title EncryptedDocuments
/// @notice Stores document metadata with an encrypted access key and encrypted body payload.
contract EncryptedDocuments is ZamaEthereumConfig {
    struct Document {
        string name;
        string encryptedBody;
        eaddress encryptedKey;
        address owner;
        uint256 updatedAt;
        bool exists;
    }

    uint256 private _documentCount;
    mapping(uint256 => Document) private _documents;
    mapping(address => uint256[]) private _documentsByOwner;
    mapping(uint256 => mapping(address => bool)) private _access;

    event DocumentCreated(uint256 indexed docId, address indexed owner, string name);
    event DocumentUpdated(uint256 indexed docId, address indexed editor);
    event AccessGranted(uint256 indexed docId, address indexed owner, address indexed grantee);

    error DocumentNotFound(uint256 docId);
    error NameRequired();
    error AccessDenied();
    error OnlyOwner();
    error InvalidAddress();

    modifier documentExists(uint256 docId) {
        if (!_documents[docId].exists) {
            revert DocumentNotFound(docId);
        }
        _;
    }

    modifier onlyOwner(uint256 docId) {
        if (_documents[docId].owner != msg.sender) {
            revert OnlyOwner();
        }
        _;
    }

    modifier onlyAuthorized(uint256 docId) {
        if (!_access[docId][msg.sender]) {
            revert AccessDenied();
        }
        _;
    }

    /// @notice Creates a new document with an encrypted address key and empty body.
    /// @param name The document name
    /// @param encryptedKey The encrypted address handle
    /// @param inputProof The proof for the encrypted input
    /// @return docId The created document id
    function createDocument(
        string calldata name,
        externalEaddress encryptedKey,
        bytes calldata inputProof
    ) external returns (uint256 docId) {
        if (bytes(name).length == 0) {
            revert NameRequired();
        }

        docId = ++_documentCount;
        eaddress key = FHE.fromExternal(encryptedKey, inputProof);

        _documents[docId] = Document({
            name: name,
            encryptedBody: "",
            encryptedKey: key,
            owner: msg.sender,
            updatedAt: block.timestamp,
            exists: true
        });

        _documentsByOwner[msg.sender].push(docId);
        _access[docId][msg.sender] = true;

        FHE.allowThis(key);
        FHE.allow(key, msg.sender);

        emit DocumentCreated(docId, msg.sender, name);
    }

    /// @notice Updates the encrypted document body.
    /// @param docId The document id
    /// @param encryptedBody The encrypted body payload (off-chain encrypted)
    function updateDocument(uint256 docId, string calldata encryptedBody) external documentExists(docId) onlyAuthorized(docId) {
        _documents[docId].encryptedBody = encryptedBody;
        _documents[docId].updatedAt = block.timestamp;

        emit DocumentUpdated(docId, msg.sender);
    }

    /// @notice Grants access to decrypt the document key and edit the document.
    /// @param docId The document id
    /// @param grantee The address to grant access to
    function grantAccess(uint256 docId, address grantee) external documentExists(docId) onlyOwner(docId) {
        if (grantee == address(0)) {
            revert InvalidAddress();
        }
        if (_access[docId][grantee]) {
            return;
        }

        _access[docId][grantee] = true;
        FHE.allow(_documents[docId].encryptedKey, grantee);

        emit AccessGranted(docId, msg.sender, grantee);
    }

    /// @notice Returns the total number of documents.
    function getDocumentCount() external view returns (uint256) {
        return _documentCount;
    }

    /// @notice Returns document ids owned by an address.
    /// @param owner The owner address
    function getDocumentsByOwner(address owner) external view returns (uint256[] memory) {
        return _documentsByOwner[owner];
    }

    /// @notice Returns public document info.
    /// @param docId The document id
    function getDocumentInfo(uint256 docId) external view documentExists(docId) returns (string memory name, address owner, uint256 updatedAt) {
        Document storage doc = _documents[docId];
        return (doc.name, doc.owner, doc.updatedAt);
    }

    /// @notice Returns encrypted key and body for a viewer that has access.
    /// @param docId The document id
    /// @param viewer The address requesting access
    function getDocumentCiphertext(
        uint256 docId,
        address viewer
    ) external view documentExists(docId) returns (string memory encryptedBody, eaddress encryptedKey) {
        if (!_access[docId][viewer]) {
            revert AccessDenied();
        }
        Document storage doc = _documents[docId];
        return (doc.encryptedBody, doc.encryptedKey);
    }

    /// @notice Returns whether a viewer has access to a document.
    /// @param docId The document id
    /// @param viewer The viewer address
    function hasAccess(uint256 docId, address viewer) external view documentExists(docId) returns (bool) {
        return _access[docId][viewer];
    }
}
