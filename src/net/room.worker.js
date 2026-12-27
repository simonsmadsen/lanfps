// A match in the browser of the player who made the server.
import { begin, hear } from './match.js';
onmessage = ({ data }) => {
  if (data.k === 'begin') begin((m) => postMessage(m), data);
  else hear(data);
};
