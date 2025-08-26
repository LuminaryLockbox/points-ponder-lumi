import { ponder } from 'ponder:registry';
import schema from 'ponder:schema';
import { ethers } from 'ethers';
import { eq } from 'ponder';

const ZERO_ADDRESS = ethers.constants.AddressZero.toLowerCase();
const OGENIE_CONTRACT_ADDRESS = '0x5B12e009e1b5f14b1E8F3A3b9Fb3Ca165702dCbD';
const OGT_CERTIFICATION_CONTRACT_ADDRESS = '0x0C212fdB58d31e36039EfA2c85DFB0482Af8F2ee';
const BADGE_CONFIG = {
  multiContractOwner: {
    name: 'MultiContractOwner',
    requiredContracts: [OGENIE_CONTRACT_ADDRESS, OGT_CERTIFICATION_CONTRACT_ADDRESS],
  },
  matchingTokenId: {
    name: 'MatchingTokenId',
  },
  quantity5: {
    requiredCount: 5,
  },
  quantity10: {
    requiredCount: 10,
  },
  quantity25: {
    requiredCount: 25,
  },
};

const TRAIT_BADGE_DEFINITIONS: Record<
  string,
  {
    condition: (
      traits: {
        trait_type: string;
        value: string;
      }[]
    ) => boolean;
  }
> = {
  traitRUBResponsiblyT: {
    condition: (traits) => traits?.some((t) => t.trait_type === 'clothes' && t.value === 'RUB Responsibly T'),
  },
  traitILoveGooold: {
    condition: (traits) => traits?.some((t) => t.trait_type === 'accessories' && t.value === 'Gold Stud'),
  },
  traitWeaponised: {
    condition: (traits) => traits?.some((t) => t.trait_type === 'left-hand' && t.value === 'Katana Gold'),
  },
};

async function checkTraitBadges(walletAddress: string, db: any, timestamp: bigint) {
  const normalizedAddress = walletAddress.toLowerCase();

  // Get all tokens owned by this wallet using the SQL API
  const userTokens = await db.sql
    .select()
    .from(schema.token)
    .where(eq(schema.token.owner, normalizedAddress as `0x${string}`));

  if (!userTokens || userTokens.length === 0) return;

  // Check each trait badge definition
  for (const [badgeType, definition] of Object.entries(TRAIT_BADGE_DEFINITIONS)) {
    const badgeId = `${normalizedAddress}-${badgeType}`;

    // Check if a user has any NFT with this trait
    const hasRequiredTrait = userTokens.some(
      (token: any) => token.metadata?.attributes && definition.condition(token.metadata.attributes)
    );

    // Update badge using the standard duration tracking
    await updateBadgeDuration({
      badgeId,
      walletAddress: normalizedAddress,
      badgeType,
      meetsCondition: hasRequiredTrait,
      db,
      timestamp,
    });
  }
}

async function updateBadgeDuration({
  badgeId,
  walletAddress,
  badgeType,
  meetsCondition,
  db,
  timestamp,
}: {
  badgeId: string;
  walletAddress: string;
  badgeType: string;
  meetsCondition: boolean;
  db: any;
  timestamp: bigint;
}) {
  const existingBadge = await db.find(schema.badge, { id: badgeId });

  if (meetsCondition && !existingBadge) {
    // Award new badge
    await db.insert(schema.badge).values({
      id: badgeId,
      walletAddress,
      badgeType,
      earnedAt: timestamp,
      duration: 0n,
      transferInTimestamp: timestamp,
      updateTimestamp: timestamp,
    });
  } else if (!meetsCondition && existingBadge?.transferInTimestamp > 0n) {
    // Lost badge conditions - update duration
    const newDuration = existingBadge.duration + (timestamp - existingBadge.transferInTimestamp);
    await db.update(schema.badge, { id: badgeId }).set({
      duration: newDuration,
      transferInTimestamp: 0n,
      updateTimestamp: timestamp,
    });
  } else if (meetsCondition && existingBadge?.transferInTimestamp === 0n) {
    // Regained badge conditions
    await db.update(schema.badge, { id: badgeId }).set({
      transferInTimestamp: timestamp,
      updateTimestamp: timestamp,
    });
  }
}

async function checkMultiContractOwnerBadge(walletAddress: string, db: any, timestamp: bigint) {
  const normalizedAddress = walletAddress.toLowerCase();
  const badgeType = 'multiContractOwner';
  const config = BADGE_CONFIG[badgeType];
  const badgeId = `${normalizedAddress}-${badgeType}`;

  let hasAllContracts = true;

  for (const contractAddress of config.requiredContracts) {
    const collectionId = `${normalizedAddress}-${contractAddress.toLowerCase()}`;
    const collection = await db.find(schema.collections, { id: collectionId });

    if (!collection?.tokenCount) {
      hasAllContracts = false;
      break;
    }
  }

  await updateBadgeDuration({
    badgeId,
    walletAddress: normalizedAddress,
    badgeType,
    meetsCondition: hasAllContracts,
    db,
    timestamp,
  });
}

async function checkMatchingTokenIdBadge(walletAddress: string, db: any, timestamp: bigint, tokenId: bigint) {
  const normalizedAddress = walletAddress.toLowerCase();
  const badgeType = 'matchingTokenId';
  const badgeId = `${normalizedAddress}-${badgeType}`;

  const ogenieToken = await db.find(schema.token, {
    id: `${OGENIE_CONTRACT_ADDRESS.toLowerCase()}-${tokenId}`,
  });

  const ogtToken = await db.find(schema.token, {
    id: `${OGT_CERTIFICATION_CONTRACT_ADDRESS.toLowerCase()}-${tokenId}`,
  });

  const hasMatchingPair = ogenieToken?.owner === normalizedAddress && ogtToken?.owner === normalizedAddress;

  await updateBadgeDuration({
    badgeId,
    walletAddress: normalizedAddress,
    badgeType,
    meetsCondition: hasMatchingPair,
    db,
    timestamp,
  });
}

async function checkQuantityBadges(walletAddress: string, db: any, timestamp: bigint) {
  const normalizedAddress = walletAddress.toLowerCase();

  const holdings = await db.find(schema.holdings, { id: normalizedAddress });
  if (!holdings) return;

  const quantityBadgeTypes = ['quantity5', 'quantity10', 'quantity25'] as const;

  for (const badgeType of quantityBadgeTypes) {
    const config = BADGE_CONFIG[badgeType];
    const badgeId = `${normalizedAddress}-${badgeType}`;
    const meetsRequirement = holdings.totalCount >= config.requiredCount;

    await updateBadgeDuration({
      badgeId,
      walletAddress: normalizedAddress,
      badgeType,
      meetsCondition: meetsRequirement,
      db,
      timestamp,
    });
  }
}

async function updateHoldings(walletAddress: string, db: any, timestamp: bigint, isIncoming: boolean) {
  const normalizedAddress = walletAddress.toLowerCase();

  const existing = await db.find(schema.holdings, { id: normalizedAddress });

  if (isIncoming) {
    if (!existing) {
      await db.insert(schema.holdings).values({
        id: normalizedAddress,
        totalCount: 1,
        lastUpdated: timestamp,
      });
    } else {
      await db.update(schema.holdings, { id: normalizedAddress }).set({
        totalCount: existing.totalCount + 1,
        lastUpdated: timestamp,
      });
    }
  } else if (existing?.totalCount > 0) {
    await db.update(schema.holdings, { id: normalizedAddress }).set({
      totalCount: Math.max(0, existing.totalCount - 1),
      lastUpdated: timestamp,
    });
  }
}

async function updateCollections(
  walletAddress: string,
  contractAddress: string,
  db: any,
  timestamp: bigint,
  isIncoming: boolean
) {
  const normalizedAddress = walletAddress.toLowerCase();
  const normalizedContract = contractAddress.toLowerCase();
  const collectionId = `${normalizedAddress}-${normalizedContract}`;

  const existing = await db.find(schema.collections, { id: collectionId });

  if (isIncoming) {
    if (!existing) {
      await db.insert(schema.collections).values({
        id: collectionId,
        walletAddress: normalizedAddress,
        contractAddress: normalizedContract,
        tokenCount: 1,
        firstTokenAt: timestamp,
        lastUpdated: timestamp,
      });
    } else {
      await db.update(schema.collections, { id: collectionId }).set({
        tokenCount: existing.tokenCount + 1,
        lastUpdated: timestamp,
      });
    }
  } else if (existing?.tokenCount > 0) {
    const newCount = existing.tokenCount - 1;
    await db.update(schema.collections, { id: collectionId }).set({
      tokenCount: Math.max(0, newCount),
      lastUpdated: timestamp,
    });
  }
}

async function track({ event, context }: any) {
  const { db } = context;
  const tokenAddress = event.log.address.toLowerCase();
  const tokenId = event.args.tokenId;
  const from = event.args.from.toLowerCase();
  const to = event.args.to.toLowerCase();
  const timestamp = BigInt(event.block.timestamp);

  // Create an Account for the sender or update the balance if it already exists.
  await db.insert(schema.account).values({ address: event.args.to }).onConflictDoNothing();

  // Create or update a Token.
  await db
    .insert(schema.token)
    .values({
      id: `${tokenAddress}-${tokenId}`,
      tokenId: event.args.tokenId,
      contractAddress: tokenAddress,
      owner: event.args.to,
    })
    .onConflictDoUpdate({ owner: event.args.to });

  // Create a TransferEvent.
  await db.insert(schema.transferEvent).values({
    id: event.id,
    from: event.args.from,
    to: event.args.to,
    tokenId: event.args.tokenId,
    contractAddress: tokenAddress,
    timestamp: timestamp,
  });

  // Handle Transfer OUT (from address is not zero address)
  if (from !== ZERO_ADDRESS) {
    const ownershipDurationId = `${from}-${tokenAddress}-${tokenId}`;

    const existingOwnership = await db.find(schema.ownershipDuration, {
      id: ownershipDurationId,
    });

    if (existingOwnership) {
      // Update duration and reset transferInTimestamp
      const newDuration =
        existingOwnership.duration +
        (existingOwnership.transferInTimestamp > 0n ? timestamp - existingOwnership.transferInTimestamp : 0n);

      await db.update(schema.ownershipDuration, { id: ownershipDurationId }).set({
        duration: newDuration,
        transferInTimestamp: 0n,
        updateTimestamp: timestamp,
      });
    }

    await updateHoldings(from, db, timestamp, false);
    await updateCollections(from, tokenAddress, db, timestamp, false);

    // Check if badges need to be updated after transfer out
    await checkMultiContractOwnerBadge(from, db, timestamp);
    await checkMatchingTokenIdBadge(from, db, timestamp, tokenId);
    await checkQuantityBadges(from, db, timestamp);
    await checkTraitBadges(from, db, timestamp);
  }

  // Handle Transfer IN (to address is not zero address)
  if (to !== ZERO_ADDRESS) {
    const ownershipDurationId = `${to}-${tokenAddress}-${tokenId}`;

    const existingOwnership = await db.find(schema.ownershipDuration, {
      id: ownershipDurationId,
    });

    if (!existingOwnership) {
      // Create a new ownership duration record
      await db.insert(schema.ownershipDuration).values({
        id: ownershipDurationId,
        walletAddress: to,
        tokenAddress: tokenAddress,
        tokenId: tokenId,
        duration: 0n,
        transferInTimestamp: timestamp,
        updateTimestamp: timestamp,
      });
    } else {
      // Update existing record
      await db.update(schema.ownershipDuration, { id: ownershipDurationId }).set({
        transferInTimestamp: timestamp,
        updateTimestamp: timestamp,
      });
    }

    await updateHoldings(to, db, timestamp, true);
    await updateCollections(to, tokenAddress, db, timestamp, true);

    // Check badges after updating holdings and collections
    await checkMultiContractOwnerBadge(to, db, timestamp);
    await checkMatchingTokenIdBadge(to, db, timestamp, tokenId);
    await checkQuantityBadges(to, db, timestamp);
    await checkTraitBadges(to, db, timestamp);
  }
}

ponder.on('OGenie:Transfer', track);
ponder.on('OGTCertification:Transfer', track);
