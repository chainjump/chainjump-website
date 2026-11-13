import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EventIndex } from "./event-index.mjs";

test("September API pins its original deployment, allows refunds and rejects new intents and the new index", () => {
  const directory = mkdtempSync(join(tmpdir(), "chainjump-deployment-"));
  const filename = join(directory, "current.sqlite");
  new EventIndex(filename).close();
  try {
    const result = execFileSync(process.execPath, ["--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import { encodeFunctionData, stringToHex } from "viem";
      import { ABI, CONTRACT, FIRST_BLOCK, DEPLOYMENT } from "./server/protocol.mjs";
      import { EventIndex, verifyDeployment } from "./server/event-index.mjs";
      import { validateRpc } from "./server/rpc.mjs";
      assert.equal(CONTRACT, "0x06e5bea7e937e3b437a1d3009e338191a60c5285");
      assert.equal(FIRST_BLOCK, 25922159);
      const request = (name, args, value = "0x0") => ({ jsonrpc: "2.0", id: 1, method: "eth_call",
        params: [{ from: "0x1111111111111111111111111111111111111111", to: CONTRACT, value,
          data: encodeFunctionData({ abi: ABI, functionName: name, args }) }, "latest"] });
      assert.equal(validateRpc(request("expire", ["0x" + "11".repeat(32)])).method, "eth_call");
      assert.throws(() => validateRpc(request("createIntent", [stringToHex("4".repeat(95)), 1n, 1n, 1n, 7200], "0x1")));
      assert.throws(() => new EventIndex(process.env.TEST_CURRENT_INDEX), /another deployment/);
      await verifyDeployment(async (method) => ({ eth_chainId: "0x1", eth_getCode: DEPLOYMENT.runtimeBytecode,
        eth_getBlockByNumber: { number: "0x" + FIRST_BLOCK.toString(16), timestamp: "0x1",
          hash: DEPLOYMENT.deploymentBlockHash, parentHash: "0x" + "11".repeat(32) } })[method]);
      console.log("September deployment isolation passed");
    `], { cwd: new URL("../", import.meta.url), encoding: "utf8",
      env: { ...process.env, CHAINJUMP_DEPLOYMENT: "september", TEST_CURRENT_INDEX: filename } });
    assert.match(result, /deployment isolation passed/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
