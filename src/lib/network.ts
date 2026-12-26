import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  fallback,
  formatEther,
  http,
  keccak256,
  parseAbi,
  TransactionReceiptNotFoundError,
  type Address,
  type Hex,
  type TransactionReceipt,
} from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { baseSepolia } from 'viem/chains'
import type { Network, Receipt } from './anchor.ts'
import { isSimulatedOffline } from './online.ts'

const RPC = import.meta.env.VITE_ALCHEMY_URL
export const CONTRACT = import.meta.env.VITE_CONTRACT_ADDRESS as Address
const ABI = parseAbi([
  'function anchor(bytes32 head, uint64 count)',
  'function anchoredAt(bytes32 head) view returns (uint256)',
])
const GAS_FOR_ONE_ANCHOR = 50_000n // 46,513 measured by `forge test --gas-report`

const transport = fallback([http(RPC), http()])
const client = createPublicClient({ chain: baseSepolia, transport })
const wallet = createWalletClient({ chain: baseSepolia, transport })
// Its own client: viem's default retries turn a 5 s timeout into 21 s or more on a weak signal.
const checker = createPublicClient({ chain: baseSepolia, transport: http(RPC, { timeout: 2500, retryCount: 0 }) })

export const explorerUrl = (txHash: string) => `${baseSepolia.blockExplorers.default.url}/tx/${txHash}`

// shortcut: burner key, testnet only; production uses a relayer
function burner() {
  const saved = localStorage.getItem('burnerKey') as Hex | null
  const key = saved ?? generatePrivateKey()
  if (!saved) localStorage.setItem('burnerKey', key)
  return privateKeyToAccount(key)
}

export const burnerAddress = () => burner().address

export async function burnerFunds() {
  const [balance, fees] = await Promise.all([
    client.getBalance({ address: burnerAddress() }),
    client.estimateFeesPerGas(),
  ])
  return { balance: formatEther(balance), low: balance < GAS_FOR_ONE_ANCHOR * fees.maxFeePerGas }
}

const bytes32 = (head: string): Hex => `0x${head}`

function toReceipt({ status, gasUsed, effectiveGasPrice, ...rest }: TransactionReceipt): Receipt {
  // Base also charges for posting to Ethereum; its receipts report that separately as l1Fee.
  const l1Fee = 'l1Fee' in rest && typeof rest.l1Fee === 'bigint' ? rest.l1Fee : 0n
  return { ok: status === 'success', gasUsed: gasUsed.toString(), paid: formatEther(gasUsed * effectiveGasPrice + l1Fee) }
}

export const network: Network = {
  isReachable: async () =>
    !isSimulatedOffline() &&
    checker.request({ method: 'eth_blockNumber' }).then(
      () => true,
      () => false,
    ),
  anchoredAt: (head) => client.readContract({ address: CONTRACT, abi: ABI, functionName: 'anchoredAt', args: [bytes32(head)] }),
  async sign(head, count) {
    const data = encodeFunctionData({ abi: ABI, functionName: 'anchor', args: [bytes32(head), BigInt(count)] })
    // Checked first: a refused transaction would otherwise be waited for as if it might still arrive.
    if ((await burnerFunds()).low) throw new Error('The anchor account has too little test ETH')
    const request = await wallet.prepareTransactionRequest({ account: burner(), to: CONTRACT, data })
    const signed = await wallet.signTransaction(request)
    return { signed, txHash: keccak256(signed) }
  },
  async send(signed) {
    await client.sendRawTransaction({ serializedTransaction: signed })
  },
  findReceipt: (hash) =>
    client.getTransactionReceipt({ hash }).then(toReceipt, (error) => {
      if (error instanceof TransactionReceiptNotFoundError) return undefined
      throw error
    }),
  waitForReceipt: async (hash) => toReceipt(await client.waitForTransactionReceipt({ hash, timeout: 20_000 })),
}
