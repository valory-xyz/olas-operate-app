import { SERVICE_TEMPLATES } from '../../frontend/constants/serviceTemplates';
import { loadAll } from 'js-yaml';

import { undeclaredEnvNames } from './template_env';

let hasErrors = false;

function logError(msg: string) {
  console.error(msg);
  hasErrors = true;
}

async function checkUrl(url: string, retries = 3, delayMs = 2000): Promise<boolean> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
      clearTimeout(timeout);
      if (response.ok) return true;
    } catch {
      // ignore — retry below
    }
    if (attempt < retries) {
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
  return false;
}

async function fetchText(url: string, retries = 3, delayMs = 2000): Promise<string | null> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (response.ok) return await response.text();
    } catch {
      // ignore — retry below
    }
    if (attempt < retries) {
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
  return null;
}

async function checkServiceTemplates(): Promise<void> {
  for (const template of SERVICE_TEMPLATES) {
    console.log(''); // Empty line for separation

    const { agent_release, hash, service_version, name } = template;
    let { owner, name: repoName, version } = agent_release.repository;

    console.log(`Checking template: ${name}`);

    // Check 1: service_version should equal agent_release.version
    if (service_version !== version) {
      logError(`❌ Version mismatch for ${name}: service_version ${service_version} != agent_release.version ${version}`);
    } else {
      console.log(`✅ Version match: ${service_version}`);
    }

    // Check 2: GitHub release files
    const releaseUrls = [
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_macos_arm64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_macos_x64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_linux_arm64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_linux_x64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_windows_x64.exe`,
    ];

    for (const url of releaseUrls) {
      const accessible = await checkUrl(url);
      if (!accessible) {
        logError(`❌ Release file not accessible: ${url}`);
      } else {
        console.log(`✅ Release file accessible: ${url.split('/').pop()}`);
      }
    }

    // Check 3: packages.json and service.yaml
    const packagesUrl = `https://raw.githubusercontent.com/${owner}/${repoName}/refs/tags/${version}/packages/packages.json`;
    const packagesUrlOlasSdk = `https://raw.githubusercontent.com/${owner}/${repoName}/refs/tags/${version}/olas-sdk-starter/packages/packages.json`;
    try {
      let packagesResponse = await fetch(packagesUrl);
      if (!packagesResponse.ok) {
        packagesResponse = await fetch(packagesUrlOlasSdk);
        if (!packagesResponse.ok) {
          logError(`❌ Cannot fetch packages.json: ${packagesUrl}`);
          logError(`❌ Cannot fetch packages.json: ${packagesUrlOlasSdk}`);
          continue;
        }
      }
      const packages = await packagesResponse.json();
      const devPackages = packages.dev;

      let strippedKey: string | null = null;
      for (const [key, value] of Object.entries(devPackages)) {
        if (value === hash) {
          strippedKey = key.replace(/^service\//, '').split('/')[1];
          break;
        }
      }

      if (!strippedKey) {
        logError(`❌ Hash ${hash} not found in packages.json dev`);
        continue;
      }

      const serviceYamlUrl = `https://gateway.autonolas.tech/ipfs/${hash}/${strippedKey}/service.yaml`;
      const serviceYaml = await fetchText(serviceYamlUrl);
      if (serviceYaml === null) {
        logError(`❌ Service YAML not accessible: ${serviceYamlUrl}`);
        continue;
      }
      console.log(`✅ Service YAML accessible: ${strippedKey}/service.yaml`);

      // Check 4: the middleware refuses a template variable its package does not declare
      const undeclared = undeclaredEnvNames(
        Object.keys(template.env_variables),
        loadAll(serviceYaml),
      );
      if (undeclared.length > 0) {
        logError(
          `❌ Env variables not declared by ${strippedKey}/service.yaml: ${undeclared.join(', ')}`,
        );
      } else {
        console.log('✅ Every env variable is declared by the package');
      }
    } catch (error) {
      logError(`❌ Error fetching packages.json: ${error}`);
    }
  }
}

checkServiceTemplates().then(() => {
  if (hasErrors) process.exit(1);
}).catch((error) => {
  console.error(error);
  process.exit(1);
});