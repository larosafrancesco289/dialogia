/** Waits for work a test cannot await to land; the assertion after it says what did not. */
export async function until(done: () => boolean | Promise<boolean>, timeoutMs = 1000) {
  const giveUp = Date.now() + timeoutMs;
  while (!(await done()) && Date.now() < giveUp) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}
