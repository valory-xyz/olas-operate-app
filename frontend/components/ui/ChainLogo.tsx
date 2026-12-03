import Image from 'next/image';

import { CHAIN_IMAGE_MAP, EvmChainId, EvmChainName } from '@/constants/chains';

type ChainLogoProps = {
  chainId: EvmChainId;
  /** Defaults to "<chain name> logo". */
  alt?: string;
  size?: number;
  className?: string;
};

export const ChainLogo = ({
  chainId,
  alt = `${EvmChainName[chainId]} logo`,
  size = 20,
  className,
}: ChainLogoProps) => (
  <Image
    src={CHAIN_IMAGE_MAP[chainId]}
    alt={alt}
    width={size}
    height={size}
    className={className}
  />
);
