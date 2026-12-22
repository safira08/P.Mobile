const { spawn, execFileSync } = require('child_process');
const net = require('net');
const os = require('os');

const preferredPorts = [8082, 8083, 8084, 8085, 8086, 8087, 8088, 8089, 8090, 9091];

function detectPreferredLanIp() {
  const interfaces = os.networkInterfaces();
  let wifiCandidate = null;
  let fallbackCandidate = null;

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    const lowerName = name.toLowerCase();
    // Abaikan adapter virtual (VirtualBox, VMware, WSL, Hyper-V, VPN, Bluetooth)
    if (
      lowerName.includes('virtual') ||
      lowerName.includes('vmware') ||
      lowerName.includes('vbox') ||
      lowerName.includes('wsl') ||
      lowerName.includes('vethernet') ||
      lowerName.includes('vpn') ||
      lowerName.includes('bluetooth') ||
      lowerName.includes('loopback')
    ) {
      continue;
    }

    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      // Abaikan subnet host-only VirtualBox (192.168.56.x) & link-local (169.254.x.x)
      if (entry.address.startsWith('192.168.56.') || entry.address.startsWith('169.254.')) {
        continue;
      }

      if (lowerName.includes('wi-fi') || lowerName.includes('wifi') || lowerName.includes('wlan')) {
        wifiCandidate = entry.address;
      } else if (!fallbackCandidate) {
        fallbackCandidate = entry.address;
      }
    }
  }

  return wifiCandidate || fallbackCandidate;
}

function isPortFree(port) {
  if (process.platform === 'win32') {
    try {
      const result = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', `Get-NetTCPConnection -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty LocalPort`],
        { encoding: 'utf8' }
      );
      return result.trim() === '';
    } catch {
      return true;
    }
  }

  return new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });

    server.listen(port, '0.0.0.0');
  });
}

async function main() {
  const extraArgs = process.argv.slice(2);
  let port = null;

  for (const candidate of preferredPorts) {
    if (await isPortFree(candidate)) {
      port = candidate;
      break;
    }
  }

  if (!port) {
    port = 19000 + Math.floor(Math.random() * 1000);
  }

  const expoBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const expoArgs = ['expo', 'start', '--port', String(port), ...extraArgs];

  const env = { ...process.env };
  const usesTunnel = extraArgs.includes('--tunnel') || extraArgs.includes('--localhost');
  if (!usesTunnel && !env.REACT_NATIVE_PACKAGER_HOSTNAME) {
    const lanIp = detectPreferredLanIp();
    if (lanIp) {
      env.REACT_NATIVE_PACKAGER_HOSTNAME = lanIp;
      console.log(`Using Wi-Fi LAN IP: ${lanIp} (skipping VirtualBox 192.168.56.x)`);
    }
  }

  console.log(`Starting Expo on port ${port}...`);

  const child = spawn(expoBin, expoArgs, {
    stdio: 'inherit',
    shell: true,
    env,
  });

  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });

  child.on('error', (error) => {
    console.error(`Failed to start Expo: ${error.message}`);
    process.exit(1);
  });
}

main();
