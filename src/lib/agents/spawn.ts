import { spawn } from "child_process";

export interface SpawnCliOptions {
  command: string;
  args: string[];
  /** Written to the child's stdin, then stdin is closed. */
  prompt: string;
  timeoutMs: number;
  cwd: string;
  env: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  label: string;
  /** Shown in error messages, e.g. "Claude (sonnet)" or "Codex (gpt-5.6-sol)". */
  describe: string;
}

export interface SpawnCliResult {
  stdout: string;
  stderr: string;
  elapsedSec: number;
}

/**
 * Spawn an agent CLI, feed it a prompt on stdin, and collect stdout.
 *
 * Shared by the Claude and Codex providers: both are long-running CLIs that
 * spawn helper children, so the process group handling (detached + kill by
 * negative pid) matters equally for both. Output *parsing* is provider-specific
 * and stays with the caller.
 */
export function spawnCli(opts: SpawnCliOptions): Promise<SpawnCliResult> {
  const { command, args, label, describe, timeoutMs } = opts;
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new Error(`[${label}] aborted before spawn`));
      return;
    }

    console.log(`[${label}] spawning ${command} (${describe}, timeout ${Math.round(timeoutMs / 1000)}s)`);

    // detached: true creates a new process group so we can kill the whole tree
    // (these CLIs spawn helper children that would otherwise orphan on SIGTERM).
    const proc = spawn(command, args, {
      stdio: ["pipe", "pipe", "pipe"],
      cwd: opts.cwd,
      env: opts.env,
      detached: true,
    });

    let stdout = "";
    let stderr = "";
    let settled = false;
    let killTimer: NodeJS.Timeout | null = null;

    proc.stdout.on("data", (d: Buffer) => {
      stdout += d.toString();
    });
    proc.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
    });

    const killTree = (sig: NodeJS.Signals) => {
      if (!proc.pid) return;
      try {
        process.kill(-proc.pid, sig);
      } catch {
        try {
          proc.kill(sig);
        } catch {}
      }
    };

    const cleanupAbort = () => {
      if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
      if (killTimer) {
        clearTimeout(killTimer);
        killTimer = null;
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanupAbort();
      killTree("SIGTERM");
      killTimer = setTimeout(() => killTree("SIGKILL"), 1500);
      console.log(`[${label}] aborted by client after ${Math.round((Date.now() - startedAt) / 1000)}s`);
      reject(new Error(`[${label}] aborted by client`));
    };

    if (opts.signal) opts.signal.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupAbort();
      killTree("SIGTERM");
      killTimer = setTimeout(() => killTree("SIGKILL"), 2000);
      console.log(`[${label}] timed out after ${timeoutMs}ms`);
      reject(new Error(`${describe} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    proc.on("close", (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupAbort();
      const elapsedSec = Math.round((Date.now() - startedAt) / 1000);

      if (code !== 0) {
        const detail = [
          stderr.trim() && `stderr: ${stderr.trim().slice(0, 500)}`,
          stdout.trim() && `stdout: ${stdout.trim().slice(0, 500)}`,
        ]
          .filter(Boolean)
          .join(" | ");
        console.log(`[${label}] exited ${code} after ${elapsedSec}s`);
        reject(new Error(`${describe} exited ${code}: ${detail || "no output"}`));
        return;
      }

      console.log(`[${label}] done in ${elapsedSec}s`);
      resolve({ stdout, stderr, elapsedSec });
    });

    proc.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanupAbort();
      reject(new Error(`Failed to spawn ${command}: ${err.message}`));
    });

    proc.stdin.write(opts.prompt);
    proc.stdin.end();
  });
}
