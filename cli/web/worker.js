// Does a game's jobs beside the page. It keeps nothing between two of them.
import { Instance, readModel, runJob } from './game.js';
let module, instance;
onmessage = ({ data }) => {
  if (data.module) { module = data.module; return; }
  const { job, bytes, i } = data;
  try {
    instance ??= new Instance(module);
    const result = bytes ? readModel(instance, i, bytes) : runJob(instance, job);
    // a game's memory only grows, and what a large model took of it is never given back
    if (bytes?.length > 4e6) instance = null;
    postMessage({ result }, [result.buffer]);
  } catch (e) { instance = null; postMessage({ error: e.message, i }); }
};
