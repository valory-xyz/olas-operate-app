import Image from 'next/image';

import { CHAIN_IMAGE_MAP, EvmChainId } from '@/constants/chains';

type ChainLogoProps = {
  chainId: EvmChainId;
  alt: string;
  size?: number;
  className?: string;
};

export const ChainLogo = ({
  chainId,
  alt,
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
