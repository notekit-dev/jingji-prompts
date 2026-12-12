import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../server/config.mjs";
import { mergeDataPack } from "../server/pack-merge.mjs";

const [folder, destination] = process.argv.slice(2);
try {
  if (!folder) throw new Error("用法：npm run import:catalog -- <解压后的素材包目录> [工作台数据目录]");
  const pack = fs.existsSync(path.join(folder, "data", "jingji.sqlite")) ? path.join(folder, "data") : folder;
  if (!fs.existsSync(path.join(pack, "jingji.sqlite"))) throw new Error("所选目录没有素材包的 jingji.sqlite，请先完整解压 ZIP。");
  const config = loadConfig({ dataDir: destination });
  if (fs.realpathSync(pack) === fs.realpathSync(config.dataDir)) throw new Error("素材包目录与工作台数据目录相同。");
  const result = mergeDataPack({ packDataDir: pack, targetDataDir: config.dataDir });
  console.log(`已导入到 ${result.targetDataDir}。新增设定 ${result.entriesAdded} 条，配方 ${result.recipesAdded} 套，配件 ${result.partsAdded} 条。`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
