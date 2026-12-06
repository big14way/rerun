import { handle } from '../lib/handle.js';

// Replays the steps with recording and returns the verdict, video and last screen.
export default (req, res) => handle(req, res, { record: true });
