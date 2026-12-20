import { parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';

const { handler } = await import(pathToFileURL(workerData.bundle).href);
parentPort.postMessage(await handler(workerData.event, {}));
