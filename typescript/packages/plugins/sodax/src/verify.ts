import {
    http,
    type Hex,
    bytesToHex,
    createPublicClient,
    decodeAbiParameters,
    decodeFunctionData,
    erc20Abi,
    isAddress,
    parseAbi,
    parseAbiParameters,
    sha256,
    stringToHex,
} from "viem";
import { sonic } from "viem/chains";
import { SODAX_HUB_ASSETS } from "./hub-assets";

/**
 * Intents contract on the SODAX hub (Sonic). Source: `solverConfig.intentsContract` in `@sodax/types`.
 */
export const SODAX_HUB_INTENTS_CONTRACT = "0x6382D6ccD780758C5e8A6123c33ee8F4472F96ef";

/** Hub wallet factory on Sonic. Source: `hubChainConfig.addresses.hubWallet` in `@sodax/types`. */
export const SODAX_HUB_WALLET_FACTORY = "0xA0ed3047D358648F2C0583B415CffCA571FDB544";

/** Wallet router on Sonic, for wallets on the hub. Source: `hubChainConfig.addresses.walletRouter` in `@sodax/types`. */
export const SODAX_HUB_WALLET_ROUTER = "0xC67C3e55c665E78b25dc9829B3Aa5af47d914733";

/** Public Sonic RPC, from `spokeChainConfig.sonic.rpcUrl` in `@sodax/types`. */
export const SONIC_RPC_URL = "https://rpc.soniclabs.com";

const ASSET_MANAGER_SHARED = "0x348BE44F63A458be9C1b13D6fD8e99048F297Bc3";
const ASSET_MANAGER_ETHEREUM = "0x39E77f86C1B1f3fbAb362A82b49D2E86C09659B4";
const ASSET_MANAGER_ROBINHOOD = "0x0df73542cC68bDC01b361d231c60F726B0e0bC05";

/**
 * The contract every create-intent transaction must call, per source network, and therefore the
 * only spender an approval may name. Spoke networks use their asset manager
 * (`spokeChainConfig[chain].addresses.assetManager` in `@sodax/types`); trades from Sonic call the
 * hub intents contract directly. A transaction to any other address is refused.
 */
export const SODAX_TRADE_CONTRACTS: Readonly<Record<string, string>> = {
    sonic: SODAX_HUB_INTENTS_CONTRACT,
    ethereum: ASSET_MANAGER_ETHEREUM,
    redbelly: ASSET_MANAGER_ETHEREUM,
    "0xa86a.avax": "0x5bDD1E1C5173F4c912cC919742FB94A55ECfaf86",
    "0xa4b1.arbitrum": ASSET_MANAGER_SHARED,
    "0x2105.base": ASSET_MANAGER_SHARED,
    "0xa.optimism": ASSET_MANAGER_SHARED,
    "0x38.bsc": ASSET_MANAGER_SHARED,
    "0x89.polygon": ASSET_MANAGER_SHARED,
    hyper: "0xAfd6A6e4287A511D3BAAd013093815268846FBb7",
    lightlink: "0x4A1C82744cDDeE675A255fB289Cb0917A482e7C7",
    "0x2019.kaia": "0x6D2126DB97dd88AfA85127253807D04A066b6746",
    robinhood: ASSET_MANAGER_ROBINHOOD,
};

/**
 * Intent chain IDs written into `srcChain` / `dstChain`. Source: `RelayChainIdMap` in `@sodax/types`.
 */
export const SODAX_INTENT_CHAIN_IDS: Readonly<Record<string, bigint>> = {
    "0xa86a.avax": 6n,
    "0xa4b1.arbitrum": 23n,
    "0x2105.base": 30n,
    "0x38.bsc": 4n,
    "injective-1": 19n,
    sonic: 146n,
    "0xa.optimism": 24n,
    "0x89.polygon": 5n,
    solana: 1n,
    sui: 21n,
    stellar: 27n,
    "0x1.icon": 1768124270n,
    hyper: 26745n,
    lightlink: 27756n,
    near: 15n,
    ethereum: 2n,
    bitcoin: 627463n,
    redbelly: 726564n,
    "0x2019.kaia": 27489n,
    stacks: 60n,
    hedera: 18501n,
    robinhood: 21071n,
};

/** EVM chain keys whose recipients are 20-byte addresses. */
const EVM_RECIPIENT_CHAINS = new Set([
    "sonic",
    "ethereum",
    "redbelly",
    "0xa86a.avax",
    "0xa4b1.arbitrum",
    "0x2105.base",
    "0xa.optimism",
    "0x38.bsc",
    "0x89.polygon",
    "hyper",
    "lightlink",
    "0x2019.kaia",
    "robinhood",
    "hedera",
]);

// `transfer(address token, bytes to, uint256 amount, bytes data)` on a spoke asset manager, selector 0xc6b4180b.
// Source: `spokeAssetManagerAbi` in the SODAX SDK.
const assetManagerAbi = parseAbi(["function transfer(address token, bytes to, uint256 amount, bytes data) payable"]);

// `createIntent(Intent)` on the hub intents contract. Source: `IntentsAbi` in the SODAX SDK.
const intentsAbi = parseAbi([
    "struct Intent { uint256 intentId; address creator; address inputToken; address outputToken; uint256 inputAmount; uint256 minOutputAmount; uint256 deadline; bool allowPartialFill; uint256 srcChain; uint256 dstChain; bytes srcAddress; bytes dstAddress; address solver; bytes data; }",
    "function createIntent(Intent intent)",
]);

// Hub calls carried in the `data` of a spoke transfer. Source: `encodeContractCalls` in the SODAX SDK.
const hubCallsParameters = parseAbiParameters("(address,uint256,bytes)[]");

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const C32_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function base58Decode(input: string): Uint8Array {
    let value = 0n;
    for (const char of input) {
        const digit = BASE58_ALPHABET.indexOf(char);
        if (digit < 0) throw new Error(`Invalid base58 character in ${input}`);
        value = value * 58n + BigInt(digit);
    }
    const bytes: number[] = [];
    while (value > 0n) {
        bytes.unshift(Number(value & 0xffn));
        value >>= 8n;
    }
    for (const char of input) {
        if (char !== "1") break;
        bytes.unshift(0);
    }
    return Uint8Array.from(bytes);
}

function base32Decode(input: string): Uint8Array {
    let bits = 0;
    let buffer = 0;
    const bytes: number[] = [];
    for (const char of input) {
        const digit = BASE32_ALPHABET.indexOf(char);
        if (digit < 0) throw new Error(`Invalid base32 character in ${input}`);
        buffer = (buffer << 5) | digit;
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 0xff);
        }
    }
    return Uint8Array.from(bytes);
}

function crc16Xmodem(bytes: Uint8Array): number {
    let crc = 0;
    for (const byte of bytes) {
        crc ^= byte << 8;
        for (let i = 0; i < 8; i++) {
            crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
        }
    }
    return crc;
}

/** Stellar account (G...) as the ScVal XDR the SDK writes: SCV_ADDRESS, SC_ADDRESS_TYPE_ACCOUNT, ed25519 key. */
function encodeStellarAccount(address: string): Hex {
    const raw = base32Decode(address);
    if (!/^G[A-Z2-7]{55}$/.test(address) || raw.length !== 35 || raw[0] !== 6 << 3) {
        throw new Error(`${address} is not a Stellar account address`);
    }
    const checksum = raw[33] | (raw[34] << 8);
    if (crc16Xmodem(raw.subarray(0, 33)) !== checksum) {
        throw new Error(`${address} has an invalid Stellar checksum`);
    }
    return `0x000000120000000000000000${bytesToHex(raw.subarray(1, 33)).slice(2)}`;
}

/** Stacks standard principal as the Clarity value the SDK writes: 0x05, version, hash160. */
function encodeStacksPrincipal(address: string): Hex {
    if (!/^S[0-9A-HJKMNP-TV-Z]{39,40}$/.test(address)) {
        throw new Error(`${address} is not a Stacks standard principal`);
    }
    const version = C32_ALPHABET.indexOf(address[1]);
    let value = 0n;
    for (const char of address.slice(2)) value = value * 32n + BigInt(C32_ALPHABET.indexOf(char));
    const hex = value.toString(16).padStart(48, "0");
    if (hex.length !== 48) throw new Error(`${address} is not a Stacks standard principal`);
    const hash160 = hex.slice(0, 40);
    const versionHex = version.toString(16).padStart(2, "0");
    const checksum = sha256(sha256(`0x${versionHex}${hash160}`)).slice(2, 10);
    if (checksum !== hex.slice(40)) throw new Error(`${address} has an invalid Stacks checksum`);
    return `0x05${versionHex}${hash160}`;
}

/**
 * Encodes a recipient the way the SODAX SDK writes it into `intent.dstAddress`
 * (`encodeRecipient` in the SODAX SDK), so the calldata can be compared with the request.
 *
 * @throws For networks whose encoding this plugin cannot reproduce; such trades are refused.
 */
export function encodeSodaxRecipient(chainKey: string, address: string): Hex {
    if (EVM_RECIPIENT_CHAINS.has(chainKey)) {
        if (!isAddress(address, { strict: false })) throw new Error(`${address} is not an EVM address`);
        return address.toLowerCase() as Hex;
    }
    switch (chainKey) {
        case "solana": {
            const bytes = base58Decode(address);
            if (bytes.length !== 32) throw new Error(`${address} is not a Solana address`);
            return bytesToHex(bytes);
        }
        case "sui":
            if (!/^0x[0-9a-fA-F]{64}$/.test(address)) throw new Error(`${address} is not a full Sui address`);
            return address.toLowerCase() as Hex;
        case "stellar":
            return encodeStellarAccount(address);
        case "stacks":
            return encodeStacksPrincipal(address);
        case "0x1.icon":
            if (!/^(hx|cx)[0-9a-f]{40}$/.test(address)) throw new Error(`${address} is not an ICON address`);
            return `0x${address.startsWith("cx") ? "01" : "00"}${address.slice(2)}`;
        case "near":
            if (!/^(?=.{2,64}$)([a-z0-9_-]+\.)*[a-z0-9_-]+$/.test(address)) {
                throw new Error(`${address} is not a NEAR account ID`);
            }
            return stringToHex(address);
        case "injective-1":
            if (!/^inj1[02-9ac-hj-np-z]{38}$/.test(address)) throw new Error(`${address} is not an Injective address`);
            return stringToHex(address);
        case "bitcoin":
            if (
                !/^(bc1[02-9ac-hj-np-z]{11,87}|BC1[02-9AC-HJ-NP-Z]{11,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(
                    address,
                )
            ) {
                throw new Error(`${address} is not a Bitcoin address`);
            }
            return stringToHex(/^bc1/i.test(address) ? address.toLowerCase() : address);
        default:
            throw new Error(`Recipients on ${chainKey} cannot be verified by this plugin, so trades to it are refused`);
    }
}

/**
 * The hub token of a token, from the `@sodax/types` token list. Sonic tokens are their own hub token.
 *
 * @throws When the token is not in the list, since the intent could not be checked.
 */
export function getHubAsset(chainKey: string, tokenAddress: string): string {
    if (chainKey === "sonic") return tokenAddress;
    const key = EVM_RECIPIENT_CHAINS.has(chainKey) ? tokenAddress.toLowerCase() : tokenAddress;
    const hubAsset = SODAX_HUB_ASSETS[chainKey]?.[key];
    if (!hubAsset) {
        throw new Error(
            `Token ${tokenAddress} on ${chainKey} is not in the SODAX token list this plugin checks against, so it cannot be traded`,
        );
    }
    return hubAsset;
}

const walletFactoryAbi = parseAbi(["function getDeployedAddress(uint256 chainId, bytes user) view returns (address)"]);
const walletRouterAbi = parseAbi(["function getDeployedAddress(address user) view returns (address)"]);

/**
 * Reads the wallet's hub wallet on Sonic, where bridged funds are credited and which creates the
 * intent, the way the SODAX SDK does (`EvmHubProvider.fetchUserHubWalletAddress`): the wallet
 * factory for spoke networks, the wallet router for Sonic.
 *
 * @param rpcUrl - Sonic RPC URL.
 */
export async function fetchHubWallet(
    srcChainKey: string,
    walletAddress: string,
    rpcUrl = SONIC_RPC_URL,
): Promise<string> {
    const client = createPublicClient({ chain: sonic, transport: http(rpcUrl) });
    if (srcChainKey === "sonic") {
        return client.readContract({
            address: SODAX_HUB_WALLET_ROUTER,
            abi: walletRouterAbi,
            functionName: "getDeployedAddress",
            args: [walletAddress as Hex],
        });
    }
    const chainId = SODAX_INTENT_CHAIN_IDS[srcChainKey];
    if (chainId === undefined) throw new Error(`No SODAX intent chain ID for ${srcChainKey}`);
    return client.readContract({
        address: SODAX_HUB_WALLET_FACTORY,
        abi: walletFactoryAbi,
        functionName: "getDeployedAddress",
        args: [chainId, walletAddress.toLowerCase() as Hex],
    });
}

/** What the create-intent transaction must do, taken from the trade request. */
export interface ExpectedTrade {
    srcChainKey: string;
    dstChainKey: string;
    /** Input token address on the source network (`0x000…0` for the native asset). */
    inputToken: string;
    /** Output token address on the destination network, as listed by SODAX. */
    outputToken: string;
    /** The wallet's hub wallet, from {@link fetchHubWallet}. */
    hubWallet: string;
    inputAmount: bigint;
    minOutputAmount: bigint;
    deadline: bigint;
    /** The wallet that signs the trade. */
    srcAddress: string;
    /** The recipient on the destination network. */
    dstAddress: string;
}

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * The contract a create-intent transaction from this network must call.
 *
 * @throws When the network has no known SODAX contract.
 */
export function getTradeContract(srcChainKey: string): string {
    const contract = SODAX_TRADE_CONTRACTS[srcChainKey];
    if (!contract) throw new Error(`No known SODAX trade contract on ${srcChainKey}`);
    return contract;
}

type Intent = {
    creator: string;
    inputToken: string;
    outputToken: string;
    inputAmount: bigint;
    minOutputAmount: bigint;
    deadline: bigint;
    allowPartialFill: boolean;
    srcChain: bigint;
    dstChain: bigint;
    srcAddress: Hex;
    dstAddress: Hex;
    solver: string;
    data: Hex;
};

function decodeCreateIntent(data: Hex): Intent {
    const decoded = decodeFunctionData({ abi: intentsAbi, data });
    return decoded.args[0] as unknown as Intent;
}

/**
 * Checks a create-intent transaction built by the SODAX API before it is signed: it must call the
 * SODAX contract of the source network, and the decoded calldata must move exactly the requested
 * input token and amount to the wallet's own hub wallet and create an intent from that hub wallet
 * with the hub tokens of the requested input and output, and the requested amounts, deadline,
 * networks, sender and recipient.
 *
 * Spoke networks: `transfer(token, hubWallet, amount, data)` on the asset manager, where `data`
 * holds an optional `approve(intentsContract, amount)` and one `createIntent` on the hub.
 * Sonic: `createIntent` on the hub intents contract.
 *
 *
 * @returns The contract address, which is also the only spender an approval may name.
 * @throws When anything does not match.
 */
export function assertTradeTx(tx: { to: string; data: string }, expected: ExpectedTrade): string {
    const contract = getTradeContract(expected.srcChainKey);
    if (!sameAddress(tx.to, contract)) {
        throw new Error(
            `SODAX trade transaction targets ${tx.to}, not the SODAX contract ${contract} on ${expected.srcChainKey}`,
        );
    }
    const fail = (what: string): never => {
        throw new Error(`SODAX trade calldata does not match the request: ${what}`);
    };

    let intent: Intent;
    try {
        if (expected.srcChainKey === "sonic") {
            // Sonic tokens are their own hub token, so the intent input token check below covers the input.
            intent = decodeCreateIntent(tx.data as Hex);
        } else {
            const transfer = decodeFunctionData({ abi: assetManagerAbi, data: tx.data as Hex });
            const [token, hubWallet, amount, data] = transfer.args;
            if (!sameAddress(token, expected.inputToken)) fail("input token");
            if (amount !== expected.inputAmount) fail("input amount");
            if (!sameAddress(hubWallet, expected.hubWallet)) fail("hub wallet");
            const [calls] = decodeAbiParameters(hubCallsParameters, data);
            if (calls.length < 1 || calls.length > 2) fail("hub calls");
            const [target, value, createIntentData] = calls[calls.length - 1];
            if (!sameAddress(target, SODAX_HUB_INTENTS_CONTRACT) || value !== 0n) fail("hub intents call");
            intent = decodeCreateIntent(createIntentData);
            if (calls.length === 2) {
                const [approveTarget, approveValue, approveData] = calls[0];
                const approve = decodeFunctionData({ abi: erc20Abi, data: approveData });
                if (
                    approve.functionName !== "approve" ||
                    approveValue !== 0n ||
                    !sameAddress(approveTarget, intent.inputToken) ||
                    !sameAddress(approve.args[0] as string, SODAX_HUB_INTENTS_CONTRACT) ||
                    approve.args[1] !== expected.inputAmount
                ) {
                    fail("hub approval");
                }
            }
        }
    } catch (error) {
        if (error instanceof Error && error.message.startsWith("SODAX trade calldata")) throw error;
        throw new Error("SODAX trade calldata could not be decoded as a SODAX create-intent call");
    }

    if (!sameAddress(intent.creator, expected.hubWallet)) fail("intent creator");
    if (!sameAddress(intent.inputToken, getHubAsset(expected.srcChainKey, expected.inputToken))) {
        fail("intent input token");
    }
    if (!sameAddress(intent.outputToken, getHubAsset(expected.dstChainKey, expected.outputToken))) {
        fail("intent output token");
    }
    if (intent.inputAmount !== expected.inputAmount) fail("intent input amount");
    if (intent.minOutputAmount !== expected.minOutputAmount) fail("minimum output amount");
    if (intent.deadline !== expected.deadline) fail("deadline");
    if (intent.allowPartialFill !== false) fail("partial fill");
    if (!sameAddress(intent.solver, "0x0000000000000000000000000000000000000000")) fail("solver");
    if (intent.data !== "0x") fail("intent data");
    if (intent.srcChain !== SODAX_INTENT_CHAIN_IDS[expected.srcChainKey]) fail("source network");
    if (intent.dstChain !== SODAX_INTENT_CHAIN_IDS[expected.dstChainKey]) fail("destination network");
    if (intent.srcAddress.toLowerCase() !== expected.srcAddress.toLowerCase()) fail("sender");
    if (intent.dstAddress.toLowerCase() !== encodeSodaxRecipient(expected.dstChainKey, expected.dstAddress)) {
        fail("recipient");
    }
    return contract;
}
