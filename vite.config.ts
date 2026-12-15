/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron/simple';
import path from 'node:path';

const isProd = process.env.NODE_ENV === 'production';
const isTest = Boolean(process.env.VITEST);

const electronBuild = {
  sourcemap: false as const,
  minify: isProd ? ('esbuild' as const) : false,
  rollupOptions: {
    external: [
      'electron',
      'node:fs',
      'node:http',
      'node:path',
      'node:url',
      'node:os',
      'node:dgram',
      'node:net',
      'node:crypto',
    ],
  },
  esbuild: isProd
    ? {
        drop: ['console', 'debugger'] as ('console' | 'debugger')[],
        legalComments: 'none' as const,
      }
    : undefined,
};

export default defineConfig({
  plugins: [
    react(),
    // vitest에서는 electron-renderer가 node:fs를 깨뜨리므로 제외
    ...(isTest
      ? []
      : [
          electron({
            main: {
              entry: 'electron/main.ts',
              vite: {
                build: {
                  outDir: 'dist-electron',
                  ...electronBuild,
                },
              },
            },
            preload: {
              input: 'electron/preload.ts',
              vite: {
                build: {
                  outDir: 'dist-electron',
                  sourcemap: false,
                  minify: isProd ? 'esbuild' : false,
                  esbuild: isProd
                    ? {
                        drop: ['console', 'debugger'],
                        legalComments: 'none',
                      }
                    : undefined,
                },
              },
            },
            renderer: {},
          }),
        ]),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    sourcemap: false,
    minify: 'esbuild',
    esbuild: {
      drop: isProd ? ['console', 'debugger'] : [],
      legalComments: 'none',
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'electron/**/*.test.ts'],
  },
});
