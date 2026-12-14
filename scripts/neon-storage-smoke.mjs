import { bootstrap } from "global-agent";

const proxy = process.env.NEON_STORAGE_PROXY;
if (proxy) {
  process.env.GLOBAL_AGENT_HTTPS_PROXY = proxy;
  bootstrap();
}

const { Files } = await import("files-sdk");
const { neon } = await import("files-sdk/neon");

const bucket = process.env.NEON_BUCKET ?? "uploads";
const key = `tests/smoke-${Date.now()}.txt`;
const content = [
  "云笺 × Neon Object Storage 测试",
  `时间：${new Date().toISOString()}`,
  "这段中文如果能在下载结果里看到，说明上传、列举、读取都正常。",
].join("\n");

const files = new Files({ adapter: neon({ bucket }) });
console.log("bucket:", bucket);
if (proxy) console.log("proxy:", proxy);

await files.upload(key, content, {
  contentType: "text/plain; charset=utf-8",
});
console.log("UPLOAD OK:", key);

const listed = await files.list({ prefix: "tests/" });
const entries = Array.isArray(listed)
  ? listed
  : (listed?.objects ?? listed?.items ?? []);
console.log(
  "LIST OK:",
  entries.map((entry) => entry.key ?? entry.name),
);

const file = await files.download(key);
console.log("READ OK:");
console.log(await file.text());
