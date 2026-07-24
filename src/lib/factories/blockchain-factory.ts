/**
 * Blockchain Adapter Factory — 4 chain implementations.
 * Open/Closed: new chains register without editing existing code.
 */

import { Factory, IFactoryProvider } from '../factory';

export interface MintParams { licenseId: string; ownerAddress: string; metadata: Record<string, unknown>; }
export interface MintResult { tokenId: string; txHash: string; contractAddress: string; metadataUri: string; simulated: boolean; }
export interface TransferParams { nftMintId: string; fromAddress: string; toAddress: string; tokenId: string; }
export interface TransferResult { txHash: string; blockNumber: number; fromAddress: string; toAddress: string; simulated: boolean; }

export interface IBlockchainAdapter extends IFactoryProvider {
  mint(params: MintParams, orgId: string): Promise<MintResult>;
  transfer(params: TransferParams): Promise<TransferResult>;
}

class PolygonAdapter implements IBlockchainAdapter {
  readonly key = 'polygon'; readonly name = 'Polygon'; readonly moduleKey = 'nft-minting';
  async mint(p: MintParams, orgId: string): Promise<MintResult> {
    // Uses nft-engine.ts for real ethers.js interaction
    const { mintLicenseNft } = await import('../nft-engine');
    return mintLicenseNft(p.licenseId, p.ownerAddress, 'polygon', p.metadata as any, orgId);
  }
  async transfer(p: TransferParams): Promise<TransferResult> {
    const { transferNft } = await import('../nft-engine');
    const result = await transferNft(p.nftMintId, p.fromAddress, p.toAddress, p.tokenId, 'polygon', 'gift');
    return result;
  }
}
class EthereumAdapter implements IBlockchainAdapter {
  readonly key = 'ethereum'; readonly name = 'Ethereum'; readonly moduleKey = 'nft-minting';
  async mint(p: MintParams, orgId: string): Promise<MintResult> {
    const { mintLicenseNft } = await import('../nft-engine');
    return mintLicenseNft(p.licenseId, p.ownerAddress, 'ethereum', p.metadata as any, orgId);
  }
  async transfer(p: TransferParams): Promise<TransferResult> {
    const { transferNft } = await import('../nft-engine');
    const result = await transferNft(p.nftMintId, p.fromAddress, p.toAddress, p.tokenId, 'ethereum', 'gift');
    return result;
  }
}
class BaseAdapter implements IBlockchainAdapter {
  readonly key = 'base'; readonly name = 'Base'; readonly moduleKey = 'nft-minting';
  async mint(p: MintParams, orgId: string): Promise<MintResult> {
    const { mintLicenseNft } = await import('../nft-engine');
    return mintLicenseNft(p.licenseId, p.ownerAddress, 'base', p.metadata as any, orgId);
  }
  async transfer(p: TransferParams): Promise<TransferResult> {
    const { transferNft } = await import('../nft-engine');
    const result = await transferNft(p.nftMintId, p.fromAddress, p.toAddress, p.tokenId, 'base', 'gift');
    return result;
  }
}
class ArbitrumAdapter implements IBlockchainAdapter {
  readonly key = 'arbitrum'; readonly name = 'Arbitrum'; readonly moduleKey = 'nft-minting';
  async mint(p: MintParams, orgId: string): Promise<MintResult> {
    const { mintLicenseNft } = await import('../nft-engine');
    return mintLicenseNft(p.licenseId, p.ownerAddress, 'arbitrum', p.metadata as any, orgId);
  }
  async transfer(p: TransferParams): Promise<TransferResult> {
    const { transferNft } = await import('../nft-engine');
    const result = await transferNft(p.nftMintId, p.fromAddress, p.toAddress, p.tokenId, 'arbitrum', 'gift');
    return result;
  }
}

export const blockchainFactory = new Factory<IBlockchainAdapter>('blockchain')
  .register('polygon', () => new PolygonAdapter(), true)
  .register('ethereum', () => new EthereumAdapter())
  .register('base', () => new BaseAdapter())
  .register('arbitrum', () => new ArbitrumAdapter());
