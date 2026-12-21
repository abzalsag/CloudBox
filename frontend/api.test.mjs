import test from "node:test";
import assert from "node:assert/strict";
globalThis.sessionStorage = {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};
const { api, list, path, save } = await import("./src/api.ts");
const response = (config, data) => ({
  config,
  data,
  status: 200,
  statusText: "OK",
  headers: {},
});
test("concurrent 401s share one refresh and retry with the new bearer", async () => {
  save({ access_token: "old", refresh_token: "r1" });
  let count = 0;
  api.defaults.adapter = async (c) => {
    if (c.url === "/auth/refresh") {
      count++;
      assert.deepEqual(JSON.parse(c.data), { refresh_token: "r1" });
      assert.equal(c.headers.Authorization, undefined);
      return response(c, { access_token: "new", refresh_token: "r2" });
    }
    if (c.headers.Authorization === "Bearer old")
      throw { config: c, response: { status: 401 } };
    assert.equal(c.headers.Authorization, "Bearer new");
    return response(c, {});
  };
  await Promise.all([api.get("/me"), api.get("/files")]);
  assert.equal(count, 1);
});
test("folder and file queries follow the Gin pagination contract", async () => {
  for (const kind of ["files", "folders"]) {
    let calls = 0;
    api.defaults.adapter = async (c) => {
      assert.equal(c.url, "/" + kind);
      assert.deepEqual(c.params, {
        [kind === "files" ? "folder_id" : "parent_id"]: "parent",
        limit: 100,
        offset: 100 * calls,
      });
      return response(c, {
        items: Array(calls++ === 0 ? 100 : 2).fill({ id: "x" }),
      });
    };
    assert.equal((await list(kind, "parent")).length, 102);
    assert.equal(calls, 2);
  }
  assert.equal(path({ id: "x", size: 0 }), "/files/x");
  assert.equal(path({ id: "x" }), "/folders/x");
});
