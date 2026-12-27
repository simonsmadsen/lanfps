// Lets `npm run dev` and `npm run preview` hold matches too.
import { attach } from './hub.js';
export default () => ({
  name: 'lanfps-server',
  configureServer(s) {
    if (s.httpServer) attach(s.httpServer, 5210);
  },
  configurePreviewServer(s) {
    attach(s.httpServer, 5210);
  },
});
