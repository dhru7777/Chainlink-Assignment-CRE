/*
  Hey Chainlink team! Here is my workflow for the CRE assignment.
  When someone sends {"token": "ETH"} to the HTTP trigger, I read the live price
  from the Chainlink Data Feed on Sepolia using latestRoundData(). The tricky part
  was getting the block number — latestRoundData() only gives a timestamp, not a block.
  So I call aggregator() on the proxy to get the underlying OCR contract, then search
  its AnswerUpdated event logs to find exactly which block the price last changed on-chain.
  Finally I pack everything into a Record struct and write it to my PriceSnapshot contract
  via the CRE forwarder, which verifies the report before the contract accepts it.
*/


import {
  HTTPCapability,
  EVMClient,
  handler,
  Runner,
  type Runtime,
  type HTTPPayload,
  getNetwork,
  encodeCallMsg,
  bytesToHex,
  LAST_FINALIZED_BLOCK_NUMBER,
  protoBigIntToBigint,
  blockNumber as toBlockNumber,
  hexToBase64,
} from "@chainlink/cre-sdk"
import {
  type Address,
  encodeFunctionData,
  decodeFunctionResult,
  encodeAbiParameters,
  zeroAddress,
} from "viem"
import { AggregatorV3Interface } from "../contracts/abi"

type PriceFeedMap = Record<string, string> 

type Config = {
 
  snapshotContractAddress: string
  
  chainName: string  
  gasLimit: string
  
  priceFeeds: PriceFeedMap

  authorizedEVMAddress: string
}

type RequestBody = {
  token: string
}

type WorkflowResult = {
  token: string
  
  rawPrice: bigint
  
  updatedAtBlock: bigint
  
  updatedAtTimestamp: bigint
  txHash: string
}

const ANSWER_UPDATED_TOPIC =
  "0x0559884fd3a460db3073b7fc896cc77986f16e378210ded43186175bf646fc5f"


const onHttpTrigger = (runtime: Runtime<Config>, payload: HTTPPayload): WorkflowResult => {
  // ---- 1. Parse request body --------------------------------------------------
  const body = JSON.parse(new TextDecoder().decode(payload.input)) as RequestBody
  const token = body.token?.toUpperCase()
  if (!token) throw new Error("Request body must include a 'token' field")

  const feedAddress = runtime.config.priceFeeds[token]
  if (!feedAddress) {
    throw new Error(
      `Unsupported token "${token}". Supported: ${Object.keys(runtime.config.priceFeeds).join(", ")}`
    )
  }

  runtime.log(`Processing price snapshot for ${token} using feed ${feedAddress}`)

  
  const network = getNetwork({ chainFamily: "evm", chainSelectorName: runtime.config.chainName })
  if (!network) throw new Error(`Unknown chain: ${runtime.config.chainName}`)

  const evmClient = new EVMClient(network.chainSelector.selector)

 
  const latestRoundCallData = encodeFunctionData({
    abi: AggregatorV3Interface,
    functionName: "latestRoundData",
  })

  const latestRoundReply = evmClient
    .callContract(runtime, {
      call: encodeCallMsg({
        from: zeroAddress,
        to: feedAddress as Address,
        data: latestRoundCallData,
      }),
      blockNumber: LAST_FINALIZED_BLOCK_NUMBER,
    })
    .result()

  const [, answer, , updatedAt] = decodeFunctionResult({
    abi: AggregatorV3Interface,
    functionName: "latestRoundData",
    data: bytesToHex(latestRoundReply.data),
  }) as [bigint, bigint, bigint, bigint, bigint]

  runtime.log(`${token}/USD raw price (8 dec): ${answer.toString()}`)
  runtime.log(`Feed last updated at timestamp: ${updatedAt.toString()}`)

  // ---- 4. Resolve the underlying OCR aggregator address ----------------------
  const aggregatorCallData = encodeFunctionData({
    abi: AggregatorV3Interface,
    functionName: "aggregator",
  })

  const aggregatorReply = evmClient
    .callContract(runtime, {
      call: encodeCallMsg({
        from: zeroAddress,
        to: feedAddress as Address,
        data: aggregatorCallData,
      }),
      blockNumber: LAST_FINALIZED_BLOCK_NUMBER,
    })
    .result()

  const underlyingAggregator = decodeFunctionResult({
    abi: AggregatorV3Interface,
    functionName: "aggregator",
    data: bytesToHex(aggregatorReply.data),
  }) as unknown as Address

  runtime.log(`Underlying OCR aggregator: ${underlyingAggregator}`)



  const latestHeader = evmClient.headerByNumber(runtime, {}).result()
  if (!latestHeader.header?.blockNumber) {
    throw new Error("Failed to retrieve latest block header")
  }
  const latestBlockNum = protoBigIntToBigint(latestHeader.header.blockNumber)
  const fromBlock = latestBlockNum > 5000n ? latestBlockNum - 5000n : 0n

  const logsReply = evmClient
    .filterLogs(runtime, {
      filterQuery: {
        // proto bytes fields in JSON must be base64-encoded
        addresses: [hexToBase64(underlyingAggregator)],
        topics: [{ topic: [hexToBase64(ANSWER_UPDATED_TOPIC)] }],
        fromBlock: toBlockNumber(fromBlock),
        toBlock: toBlockNumber(latestBlockNum),
      },
    })
    .result()


  const logs = logsReply.logs
  if (logs.length === 0) {
    throw new Error(
      `No AnswerUpdated events found in the last 5000 blocks for aggregator ${underlyingAggregator}. ` +
        "Try increasing the block search window."
    )
  }

  const latestLog = logs[logs.length - 1]
  const updatedAtBlock: bigint = latestLog.blockNumber
    ? protoBigIntToBigint(latestLog.blockNumber)
    : 0n

  runtime.log(`AnswerUpdated last emitted at block: ${updatedAtBlock.toString()}`)


  const reportPayload = encodeAbiParameters(
    [
      {
        type: "tuple",
        components: [
          { name: "token",       type: "string"  },
          { name: "price",       type: "uint256" },
          { name: "blockNumber", type: "uint256" },
          { name: "timestamp",   type: "uint256" },
        ],
      },
    ],
    [
      {
        token:       token,
        price:       answer,       
        blockNumber: updatedAtBlock,
        timestamp:   updatedAt,
      },
    ]
  )

  runtime.log(
    `Submitting Record: token=${token}, price=${answer}, block=${updatedAtBlock}, ts=${updatedAt}`
  )

  const report = runtime
    .report({
      encodedPayload: hexToBase64(reportPayload),
      encoderName: "evm",
      signingAlgo: "ecdsa",
      hashingAlgo: "keccak256",
    })
    .result()

  const writeResult = evmClient
    .writeReport(runtime, {
      receiver: runtime.config.snapshotContractAddress,
      report,
      gasConfig: { gasLimit: runtime.config.gasLimit },
    })
    .result()

  const txHash = bytesToHex(writeResult.txHash || new Uint8Array(32))
  runtime.log(`Write succeeded! tx: ${txHash}`)
  runtime.log(`View at: https://sepolia.etherscan.io/tx/${txHash}`)

  return {
    token,
    rawPrice:          answer,
    updatedAtBlock,
    updatedAtTimestamp: updatedAt,
    txHash,
  }
}


const initWorkflow = (config: Config) => {
  const httpCapability = new HTTPCapability()

  const triggerConfig =
    config.authorizedEVMAddress
      ? {
          authorizedKeys: [
            { type: "KEY_TYPE_ECDSA_EVM" as const, publicKey: config.authorizedEVMAddress },
          ],
        }
      : {}

  return [handler(httpCapability.trigger(triggerConfig), onHttpTrigger)]
}

export async function main() {
  const runner = await Runner.newRunner<Config>()
  await runner.run(initWorkflow)
}
