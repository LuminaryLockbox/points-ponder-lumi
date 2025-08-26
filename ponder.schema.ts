import { onchainTable } from 'ponder';

export const account = onchainTable('account', (t) => ({
  address: t.hex().primaryKey(),
}));

export const token = onchainTable('token', (t) => ({
  id: t.text().primaryKey(),
  tokenId: t.bigint().notNull(),
  contractAddress: t.hex().notNull(),
  owner: t.hex().notNull(),
  metadata: t.json(),
}));

export const transferEvent = onchainTable('transfer_event', (t) => ({
  id: t.text().primaryKey(),
  timestamp: t.bigint().notNull(),
  from: t.hex().notNull(),
  to: t.hex().notNull(),
  tokenId: t.bigint().notNull(),
  contractAddress: t.hex().notNull(),
}));

export const ownershipDuration = onchainTable('ownership_duration', (t) => ({
  id: t.text().primaryKey(),
  walletAddress: t.hex().notNull(),
  tokenAddress: t.hex().notNull(),
  tokenId: t.bigint().notNull(),
  duration: t.bigint().notNull(),
  transferInTimestamp: t.bigint().notNull(),
  updateTimestamp: t.bigint().notNull(),
}));

export const badge = onchainTable('badge', (t) => ({
  id: t.text().primaryKey(),
  walletAddress: t.hex().notNull(),
  badgeType: t.text().notNull(),
  earnedAt: t.bigint().notNull(),
  duration: t.bigint().notNull().default(0n),
  transferInTimestamp: t.bigint().notNull(),
  updateTimestamp: t.bigint().notNull(),
}));

export const holdings = onchainTable('holdings', (t) => ({
  id: t.hex().primaryKey(),
  totalCount: t.integer().notNull().default(0),
  lastUpdated: t.bigint().notNull(),
}));

export const collections = onchainTable('collections', (t) => ({
  id: t.text().primaryKey(),
  walletAddress: t.hex().notNull(),
  contractAddress: t.hex().notNull(),
  tokenCount: t.integer().notNull().default(0),
  firstTokenAt: t.bigint().notNull(),
  lastUpdated: t.bigint().notNull(),
}));
