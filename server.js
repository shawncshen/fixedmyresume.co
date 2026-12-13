import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { loadJobPosting } from './jobs.js';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/google.js', ['google.js', 'text/javascript; charset=utf-8']],
]);

const config = {
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleApiKey: process.env.GOOGLE_API_KEY || '',
  googleAppId: process.env.GOOGLE_APP_ID || '',
};

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const url = URL.parse(request.url, 'http://localhost');
  const pathname = url?.pathname;
  if (pathname === '/job.json') {
    const link = url.searchParams.get('url');
    const posting = request.method === 'GET' && link?.length <= 2048 ? await loadJobPosting(link) : null;
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      .end(request.method === 'HEAD' ? undefined : JSON.stringify(posting));
    return;
  }
  if (pathname === '/config.json') {
    response.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }).end(request.method === 'HEAD' ? undefined : JSON.stringify(config));
    return;
  }

  const file = files.get(pathname);
  if (!file) {
    response.writeHead(404).end('Not found');
    return;
  }

  try {
    const content = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, { 'Content-Type': file[1] });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end('Could not load the workspace.');
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, 'localhost', () => {
  console.log('Fixed My Resume is running at http://localhost:' + server.address().port);
});
