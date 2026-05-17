/**
 * ABI for the PriceSnapshot consumer contract.
 * Used by the workflow to ABI-encode the report payload sent via writeReport().
 *
 * The workflow does NOT call onReport() or snapshot() directly — those are
 * called by the KeystoneForwarder after it verifies the report signatures.
 *
 * We include onReport here so tools like Etherscan can decode call data,
 * and so the ABI is available for integration tests.
 */
export const PriceSnapshot = [
  // onReport is called by the KeystoneForwarder (not the workflow directly).
  {
    inputs: [
      { internalType: "bytes", name: "metadata", type: "bytes" },
      { internalType: "bytes", name: "report",   type: "bytes" },
    ],
    name: "onReport",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  // Getter: latest record stored (any token).
  {
    inputs: [],
    name: "latestRecord",
    outputs: [
      { internalType: "string",  name: "token",       type: "string"  },
      { internalType: "uint256", name: "price",       type: "uint256" },
      { internalType: "uint256", name: "blockNumber", type: "uint256" },
      { internalType: "uint256", name: "timestamp",   type: "uint256" },
    ],
    stateMutability: "view",
    type: "function",
  },
  // Getter: per-token latest record.
  {
    inputs: [{ internalType: "string", name: "", type: "string" }],
    name: "records",
    outputs: [
      { internalType: "string",  name: "token",       type: "string"  },
      { internalType: "uint256", name: "price",       type: "uint256" },
      { internalType: "uint256", name: "blockNumber", type: "uint256" },
      { internalType: "uint256", name: "timestamp",   type: "uint256" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true,  internalType: "string",  name: "token",       type: "string"  },
      { indexed: false, internalType: "uint256", name: "price",       type: "uint256" },
      { indexed: false, internalType: "uint256", name: "blockNumber", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "timestamp",   type: "uint256" },
    ],
    name: "Snapshot",
    type: "event",
  },
] as const
