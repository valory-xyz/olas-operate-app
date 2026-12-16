import { render, screen } from '@testing-library/react';

import { RewardsHistory } from '../../../components/AgentStaking/RewardsHistory';
import { EvmChainIdMap } from '../../../constants/chains';
import { Checkpoint } from '../../../hooks';
import {
  DEFAULT_STAKING_PROGRAM_ID,
  DEFAULT_TS_CHECKPOINT,
  makeRewardsHistoryEntry,
} from '../../helpers/factories';

jest.mock('../../../constants/providers', () => ({ PROVIDERS: {} }));

const mockGnosisChainId = EvmChainIdMap.Gnosis;
let mockCheckpoints: Checkpoint[] = [];
jest.mock('../../../hooks', () => ({
  useRewardContext: () => ({}),
  useRewardsHistory: () => ({
    allCheckpoints: mockCheckpoints,
    isFetched: true,
    isError: false,
    refetch: jest.fn(),
  }),
  useServices: () => ({
    selectedAgentConfig: { evmHomeChainId: mockGnosisChainId },
  }),
}));

// A zero-reward checkpoint as useRewardsHistory hands it on, built from the subgraph entry.
const makeZeroRewardCheckpoint = (
  epoch: string,
  earned: boolean,
): Checkpoint => {
  const entry = makeRewardsHistoryEntry({ epoch });
  const epochLength = Number(entry.checkpoint?.epochLength);
  const epochEndTimeStamp = DEFAULT_TS_CHECKPOINT + Number(epoch) * epochLength;
  return {
    epoch,
    blockTimestamp: entry.blockTimestamp,
    transactionHash: entry.transactionHash,
    epochLength: `${epochLength}`,
    contractAddress: entry.contractAddress,
    contractName: DEFAULT_STAKING_PROGRAM_ID,
    epochEndTimeStamp,
    epochStartTimeStamp: epochEndTimeStamp - epochLength,
    reward: 0,
    earned,
  };
};

const rewardTextInEpoch = (epoch: string) =>
  screen
    .getByText(`Epoch ${epoch}`)
    .closest('.ant-row')
    ?.querySelector('.ant-col:last-child .ant-typography');

describe('RewardsHistory', () => {
  it('sets a zero reward in primary text when the epoch target was met, secondary when missed (rows 107a-107d)', () => {
    mockCheckpoints = [
      makeZeroRewardCheckpoint('2', true),
      makeZeroRewardCheckpoint('1', false),
    ];
    render(<RewardsHistory />);

    expect(rewardTextInEpoch('2')).toHaveClass('text-neutral-primary');
    expect(rewardTextInEpoch('2')).not.toHaveClass('text-neutral-secondary');
    expect(rewardTextInEpoch('1')).toHaveClass('text-neutral-secondary');
    expect(rewardTextInEpoch('1')).not.toHaveClass('text-neutral-primary');
  });
});
