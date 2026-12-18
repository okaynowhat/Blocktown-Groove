// The heaviest unit tests walk every street of every district or step thousands of frames. They
// take 1 to 2 s on a developer machine and have passed 5 s on a busy CI runner, so the time limit
// is raised. Nothing else about the tests changes: a limit is not an assertion.
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { testTimeout: 30000, hookTimeout: 30000 } });
