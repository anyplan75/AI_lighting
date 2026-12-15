import http from 'node:http';

/**
 * 로컬 HTTP 상태 API 스텁 (Stage 1).
 * 엔진·프로파일 조회용 엔드포인트를 이후 단계에서 확장한다.
 */
export interface HttpStatusServer {
  start(port?: number): Promise<number>;
  stop(): Promise<void>;
  readonly running: boolean;
}

export function createHttpStatusServer(): HttpStatusServer {
  let server: http.Server | null = null;
  let running = false;

  return {
    get running() {
      return running;
    },
    start(port = 3920) {
      return new Promise((resolve, reject) => {
        if (server) {
          resolve(port);
          return;
        }
        server = http.createServer((req, res) => {
          if (req.url === '/health') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, stage: 1 }));
            return;
          }
          res.writeHead(404);
          res.end('not found');
        });
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
          running = true;
          console.log(`[HTTP stub] http://127.0.0.1:${port}/health`);
          resolve(port);
        });
      });
    },
    stop() {
      return new Promise((resolve) => {
        if (!server) {
          running = false;
          resolve();
          return;
        }
        server.close(() => {
          server = null;
          running = false;
          resolve();
        });
      });
    },
  };
}
