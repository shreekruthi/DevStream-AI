/**
 * Phase 4 sandbox security test — RUN THIS ON YOUR MACHINE WITH DOCKER UP.
 *
 * It calls the sandbox service directly (no server/queue needed) and proves
 * the isolation actually works: normal code runs, infinite loops get killed
 * by the timeout, and network access is blocked.
 *
 * Usage (Docker Desktop must be running):
 *   node sandbox-test.mjs
 *
 * First run pulls the node/python images (may take a minute). Later runs are fast.
 */
import { executeCode, isDockerAvailable } from './src/services/sandboxService.js';

async function run(label, code, language) {
  console.log(`\n=== ${label} ===`);
  const r = await executeCode({ code, language });
  console.log(`engine=${r.engine} status=${r.status} exit=${r.exitCode} time=${r.durationMs}ms timedOut=${r.timedOut}`);
  if (r.stdout) console.log('stdout:', r.stdout.trim());
  if (r.stderr) console.log('stderr:', r.stderr.trim().slice(0, 300));
  return r;
}

async function main() {
  const docker = await isDockerAvailable();
  console.log('Docker available:', docker);
  if (!docker) {
    console.log('\nDocker is NOT running. Start Docker Desktop and re-run to test the REAL sandbox.');
    console.log('(Without Docker you only get mock mode, which does not execute code.)');
    process.exit(0);
  }

  // 1. Normal JS — should print and exit 0.
  const ok = await run('normal javascript', 'console.log("hello from sandbox"); console.log(2+2);', 'javascript');

  // 2. Normal Python.
  await run('normal python', 'print("hello from python")\nprint(sum(range(5)))', 'python');

  // 3. Runtime error — should be status "failed", non-zero exit, error in stderr.
  await run('javascript that throws', 'throw new Error("boom")', 'javascript');

  // 4. INFINITE LOOP — the big one. Should be KILLED by the timeout (~8s),
  //    status "timeout", not hang forever.
  await run('infinite loop (should time out)', 'while(true){}', 'javascript');

  // 5. NETWORK ACCESS — should FAIL because --network none blocks it.
  await run(
    'network access (should be blocked)',
    `const http=require('http');http.get('http://example.com',r=>{console.log('GOT RESPONSE - BAD')}).on('error',e=>{console.log('network blocked:', e.code)});setTimeout(()=>{},1000);`,
    'javascript'
  );

  console.log('\n=== interpretation ===');
  console.log('normal code -> completed/exit 0');
  console.log('thrown error -> failed/non-zero exit');
  console.log('infinite loop -> timeout (killed by host timeout)  <-- proves loop protection');
  console.log('network -> "network blocked: ENETUNREACH/EAI_AGAIN"  <-- proves isolation');
  console.log('\nIf you saw those, your sandbox isolation works. This is your interview demo.');
  process.exit(0);
}

main().catch((e) => {
  console.error('TEST ERROR:', e.message);
  process.exit(1);
});
