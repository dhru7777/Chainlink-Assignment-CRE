import type { HardhatUserConfig } from "hardhat/types/config.js"
import "@nomicfoundation/hardhat-ethers"
import dotenv from "dotenv"
import { fileURLToPath } from "url"
import path from "path"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, ".env") })

const PRIVATE_KEY = process.env.CRE_ETH_PRIVATE_KEY
  ? `0x${process.env.CRE_ETH_PRIVATE_KEY}`
  : undefined

const SEPOLIA_RPC_URL =
  process.env.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com"

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    sepolia: {
      type: "http",
      url: SEPOLIA_RPC_URL,
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
      chainId: 11155111,
    },
  },
  paths: {
    sources: "./contracts",
    artifacts: "./deploy/artifacts",
    cache: "./deploy/cache",
  },
}

export default config
