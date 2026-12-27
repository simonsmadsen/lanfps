// A match in a thread of its own, for npm run host.
import { parentPort, workerData } from 'node:worker_threads';
import { begin, hear } from '../src/net/match.js';
begin((m) => parentPort.postMessage(m), workerData);
parentPort.on('message', hear);
