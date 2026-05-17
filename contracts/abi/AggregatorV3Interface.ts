/**
 * ABI for Chainlink AggregatorProxy (AggregatorV3Interface + extras).
 *
 * latestRoundData() returns:
 *   roundId       – uint80  – encoded as (phaseId << 64 | aggregatorRoundId)
 *   answer        – int256  – price with 8 decimal places
 *   startedAt     – uint256 – Unix timestamp the round started
 *   updatedAt     – uint256 – Unix timestamp the answer was last updated
 *   answeredInRound – uint80
 *
 * aggregator() returns the address of the underlying OCR aggregator.
 * That aggregator emits AnswerUpdated(int256 current, uint256 roundId, uint256 updatedAt)
 * which carries the block number we need.
 */
export const AggregatorV3Interface = [
  {
    inputs: [],
    name: "latestRoundData",
    outputs: [
      { internalType: "uint80",  name: "roundId",         type: "uint80"  },
      { internalType: "int256",  name: "answer",          type: "int256"  },
      { internalType: "uint256", name: "startedAt",       type: "uint256" },
      { internalType: "uint256", name: "updatedAt",       type: "uint256" },
      { internalType: "uint80",  name: "answeredInRound", type: "uint80"  },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "decimals",
    outputs: [{ internalType: "uint8", name: "", type: "uint8" }],
    stateMutability: "view",
    type: "function",
  },
  {
    // Returns the address of the current underlying aggregator contract.
    // Used to filter AnswerUpdated events for the exact block number.
    inputs: [],
    name: "aggregator",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  },
] as const
