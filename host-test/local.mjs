import { pathToFileURL } from "node:url";
import { run } from "./api/run.js";
const url = pathToFileURL(new URL("./public/shop.html", import.meta.url).pathname).href;
console.log(await run(url, { local: true }));
