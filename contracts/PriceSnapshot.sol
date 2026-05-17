// SPDX-License-Identifier: MIT
// This contract receives price snapshots from my CRE workflow and stores them on-chain.
// The forwarder check on line 77 is the key security piece — only Chainlink's trusted contract can write here.

pragma solidity ^0.8.0;

import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ISnapshot} from "./interfaces/ISnapshot.sol";

/// @title IReceiver - receives keystone reports
interface IReceiver is IERC165 {
    function onReport(bytes calldata metadata, bytes calldata report) external;
}

/// @title PriceSnapshot
/// @notice Receives CRE workflow reports containing Chainlink Data Feed price snapshots
///         and stores them on-chain. Only accepts reports from the trusted Chainlink
///         KeystoneForwarder contract (the forwarder check).
/// @dev Inherits ISnapshot for the Record struct and implements IReceiver + ERC165.
///      The constructor enforces a non-zero forwarder address so the contract is
///      protected from the moment it is deployed.
contract PriceSnapshot is ISnapshot, IReceiver, Ownable {
    // -----------------------------------------------------------------------
    // Errors
    // -----------------------------------------------------------------------

    error InvalidForwarderAddress();
    error InvalidSender(address sender, address expected);

    // -----------------------------------------------------------------------
    // Events
    // -----------------------------------------------------------------------

    event ForwarderUpdated(address indexed previous, address indexed next);
    event Snapshot(
        string indexed token,
        uint256 price,
        uint256 blockNumber,
        uint256 timestamp
    );

    // -----------------------------------------------------------------------
    // State
    // -----------------------------------------------------------------------

    /// @notice Address of the trusted Chainlink KeystoneForwarder (or MockKeystoneForwarder
    ///         during simulation). This is the first – and required – security layer:
    ///         only the forwarder may call `onReport`.
    address private s_forwarder;

    /// @notice Most-recently stored record (any token).
    Record public latestRecord;

    /// @notice Per-token latest record.
    mapping(string => Record) public records;

    // -----------------------------------------------------------------------
    // Constructor
    // -----------------------------------------------------------------------

    /// @param _forwarder Address of the Chainlink KeystoneForwarder contract.
    ///                   Must not be address(0) – the forwarder check requires a real address.
    constructor(address _forwarder) Ownable(msg.sender) {
        if (_forwarder == address(0)) revert InvalidForwarderAddress();
        s_forwarder = _forwarder;
        emit ForwarderUpdated(address(0), _forwarder);
    }

    // -----------------------------------------------------------------------
    // IReceiver implementation
    // -----------------------------------------------------------------------

    /// @inheritdoc IReceiver
    /// @notice Entry-point called by the KeystoneForwarder after it has verified
    ///         the report signatures. The forwarder check (require sender == s_forwarder)
    ///         is the primary security gate.
    function onReport(bytes calldata /*metadata*/, bytes calldata report) external override {
        // ---- Forwarder check ----
        if (msg.sender != s_forwarder) revert InvalidSender(msg.sender, s_forwarder);

        Record memory record = abi.decode(report, (Record));
        snapshot(record);
    }

    // -----------------------------------------------------------------------
    // Public write: snapshot
    // -----------------------------------------------------------------------

    /// @notice Stores a price snapshot record on-chain.
    /// @dev    Callable only from within `onReport` (internal call path).
    ///         Direct external calls revert because the function is `internal`.
    ///         The forwarder check in `onReport` is the authorisation gate.
    function snapshot(Record memory record) internal {
        latestRecord = record;
        records[record.token] = record;
        emit Snapshot(record.token, record.price, record.blockNumber, record.timestamp);
    }

    // -----------------------------------------------------------------------
    // ERC165
    // -----------------------------------------------------------------------

    function supportsInterface(bytes4 interfaceId)
        public
        pure
        override(IERC165)
        returns (bool)
    {
        return
            interfaceId == type(IReceiver).interfaceId ||
            interfaceId == type(IERC165).interfaceId;
    }

    // -----------------------------------------------------------------------
    // Admin
    // -----------------------------------------------------------------------

    /// @notice Update the forwarder address (owner-only). Useful when migrating
    ///         from the simulation MockKeystoneForwarder to the production contract.
    function setForwarder(address _forwarder) external onlyOwner {
        if (_forwarder == address(0)) revert InvalidForwarderAddress();
        emit ForwarderUpdated(s_forwarder, _forwarder);
        s_forwarder = _forwarder;
    }

    function getForwarder() external view returns (address) {
        return s_forwarder;
    }
}
