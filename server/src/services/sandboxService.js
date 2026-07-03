import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LANGUAGES } from '../models/Execution.js';
import { logger } from '../utils/logger.js';

const execFileAsync = promisify(execFile);

/**
 * ============================================================
 *  SANDBOXED CODE EXECUTION ENGINE
 * ============================================================
 * Running user-submitted code is inherently dangerous. This module runs it
 * inside a throwaway Docker container locked down on every axis:
 *
 *   --network none          no network at all (can't exfiltrate or phone home)
 *   --memory / --cpus       hard resource caps (defeats fork bombs / hogs)
 *   --pids-limit            cap process count (another fork-bomb defense)
 *   --read-only + tmpfs     read-only root FS; only /tmp is writable
 *   --user nobody           non-root inside the container
 *   --cap-drop ALL          drop all Linux capabilities
 *   --rm                    container is destroyed after the run
 *   timeout (host-side)     the whole container is killed after N seconds
 *
 * The code is written to a temp dir on the host and mounted read-only into
 * the container at /sandbox. We never build a custom image or exec into a
 * long-lived container — each run is fresh and disposable.
 *
 * If Docker isn't available, we fall back to a MOCK executor so the feature
 * still demos. The mock NEVER runs the code — it just returns a canned
 * result — because running untrusted code without a sandbox is exactly what
 * we're avoiding.
 */

const LIMITS = {
  timeoutMs: 8000,
  memory: '128m',
  cpus: '0.5',
  pidsLimit: 64,
  maxOutputBytes: 64 * 1024, // truncate runaway output
};

let dockerAvailable = null; // cached availability check

export async function isDockerAvailable() {
  if (dockerAvailable !== null) return dockerAvailable;
  try {
    await execFileAsync('docker', ['version', '--format', '{{.Server.Version}}'], {
      timeout: 4000,
    });
    dockerAvailable = true;
  } catch {
    dockerAvailable = false;
  }
  return dockerAvailable;
}

/**
 * Build the fully-locked-down `docker run` argument list.
 * Kept as its own function so it's easy to read (and to explain in an
 * interview — every flag here is a security decision).
 */
function buildDockerArgs({ image, cmd, hostDir }) {
  return [
    'run',
    '--rm',
    '--network', 'none',
    '--memory', LIMITS.memory,
    '--memory-swap', LIMITS.memory, // disallow swap growth beyond memory
    '--cpus', LIMITS.cpus,
    '--pids-limit', String(LIMITS.pidsLimit),
    '--read-only',
    '--tmpfs', '/tmp:rw,size=16m,noexec',
    '--user', 'nobody',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--workdir', '/sandbox',
    // mount the host temp dir (with the code file) read-only into the container
    '-v', `${hostDir}:/sandbox:ro`,
    image,
    ...cmd,
  ];
}

function truncate(buf) {
  if (buf.length <= LIMITS.maxOutputBytes) return buf.toString('utf8');
  return buf.subarray(0, LIMITS.maxOutputBytes).toString('utf8') + '\n...[output truncated]';
}

/**
 * Run code in a real Docker container. Returns a structured result.
 */
async function runInDocker({ code, language }) {
  const cfg = LANGUAGES[language];
  if (!cfg) throw new Error(`Unsupported language: ${language}`);

  // 1. Write the code to an isolated temp dir on the host.
  const hostDir = await mkdtemp(join(tmpdir(), 'devstream-run-'));
  const started = Date.now();
  try {
    await writeFile(join(hostDir, cfg.filename), code, 'utf8');

    // 2. Spawn the locked-down container.
    const args = buildDockerArgs({ image: cfg.image, cmd: cfg.cmd, hostDir });
    logger.debug(`docker ${args.join(' ')}`);

    const result = await new Promise((resolve) => {
      const child = spawn('docker', args);
      const stdoutChunks = [];
      const stderrChunks = [];
      let killedByTimeout = false;

      // 3. Host-side hard timeout: kill the whole container.
      const timer = setTimeout(() => {
        killedByTimeout = true;
        child.kill('SIGKILL');
      }, LIMITS.timeoutMs);

      child.stdout.on('data', (d) => stdoutChunks.push(d));
      child.stderr.on('data', (d) => stderrChunks.push(d));

      child.on('close', (exitCode) => {
        clearTimeout(timer);
        resolve({
          stdout: truncate(Buffer.concat(stdoutChunks)),
          stderr: truncate(Buffer.concat(stderrChunks)),
          exitCode: killedByTimeout ? null : exitCode,
          timedOut: killedByTimeout,
        });
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          stdout: '',
          stderr: `Failed to start container: ${err.message}`,
          exitCode: null,
          timedOut: false,
        });
      });
    });

    const durationMs = Date.now() - started;
    const status = result.timedOut
      ? 'timeout'
      : result.exitCode === 0
      ? 'completed'
      : 'failed';

    return { ...result, durationMs, status, engine: 'docker' };
  } finally {
    // 4. Always clean up the temp dir.
    await rm(hostDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Mock executor: used only when Docker is unavailable. Does NOT run the code.
 */
async function runMock({ code, language }) {
  await new Promise((r) => setTimeout(r, 600));
  return {
    stdout: `[mock execution — Docker not available]\nWould run ${code.split('\n').length} line(s) of ${language}.\nStart Docker Desktop to run code for real.`,
    stderr: '',
    exitCode: 0,
    timedOut: false,
    durationMs: 600,
    status: 'completed',
    engine: 'mock',
  };
}

/**
 * Public entry point used by the execution worker.
 */
export async function executeCode({ code, language }) {
  const canDocker = await isDockerAvailable();
  if (!canDocker) {
    logger.warn('Docker unavailable — using MOCK executor');
    return runMock({ code, language });
  }
  return runInDocker({ code, language });
}
