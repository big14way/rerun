import { handle } from '../lib/handle.js';

// Replays the steps without recording and describes the screen they end on.
export default (req, res) => handle(req, res, { record: false });
