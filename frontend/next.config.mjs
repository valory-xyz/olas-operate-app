import { readFileSync } from 'fs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
// The root dependency Electron reads the same file with, so both sides parse it alike.
const dotenv = require('dotenv');
const {
  buildEnvFilePath,
  rpcOverrides,
} = require('../electron/utils/childProcessEnv');

/** The repo-root `.env`'s RPC overrides, which the build packages for the middleware; never the shell's. */
const readRpcOverrides = () => {
  try {
    return rpcOverrides(
      dotenv.parse(readFileSync(buildEnvFilePath(false), 'utf8')),
    );
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
};
const RPC = readRpcOverrides();

/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    styledComponents: true,
  },
  // Enable source maps in production, helpful for readable stack traces.
  productionBrowserSourceMaps: true,
  images: {
    // All images are local Electron assets — optimization buys nothing and the
    // Next 15 dev optimizer 400s on widths outside its allow-list (e.g. w=192
    // for an 88px icon on a 2x display), blanking fixed-size icons/logos.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: '**',
      },
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  transpilePackages: [
    'rc-util',
    '@babel/runtime',
    '@ant-design',
    'rc-pagination',
    'rc-picker',
    'rc-tree',
    'rc-table',
    'rc-input',
  ],
  webpack: (config) => {
    if (config.snapshot) {
      config.snapshot = {
        ...(config.snapshot ?? {}),
        // Add all node_modules but @next module to managedPaths
        // Allows for hot refresh of changes to @next module
        managedPaths: [/^(.+?[\\/]node_modules[\\/])(?!@next)/],
      };
    }

    return config;
  },
  env: {
    GNOSIS_RPC: RPC.GNOSIS_RPC,
    OPTIMISM_RPC: RPC.OPTIMISM_RPC,
    BASE_RPC: RPC.BASE_RPC,
    ETHEREUM_RPC: RPC.ETHEREUM_RPC,
    MODE_RPC: RPC.MODE_RPC,
    CELO_RPC: RPC.CELO_RPC,
    POLYGON_RPC: RPC.POLYGON_RPC,
    ROBINHOOD_RPC: RPC.ROBINHOOD_RPC,
    ARBITRUM_ONE_RPC: RPC.ARBITRUM_ONE_RPC,
  },
};

export default nextConfig;
