import { createApp } from './app.js';
import { config } from './config.js';

const app = await createApp();
await app.listen(config.port, config.host);
console.log(`Server chạy ở cổng ${config.port}. Trang thử API: http://localhost:${config.port}/docs`);
