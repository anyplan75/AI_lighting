/**
 * 메인 Live의 2D 무대 렌더러를 원격 UI가 읽을 수 있는 IIFE로 묶는다.
 */
import * as esbuild from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['src/stage/remoteStage.ts'],
  bundle: true,
  format: 'iife',
  globalName: 'AiIpadStage',
  outfile: 'electron/remote-ui/ipad-stage.js',
  platform: 'browser',
  target: 'es2020',
  legalComments: 'none',
});
