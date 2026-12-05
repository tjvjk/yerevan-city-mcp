import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";

describe("buildServer", () => {
  it("reports the version from package.json to connecting clients", async () => {
    const manifest = JSON.parse(
      await readFile(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const server = buildServer();
    const client = new Client({ name: "тест-клиент", version: "0.0.0" });
    await server.connect(serverSide);
    await client.connect(clientSide);
    const reported = client.getServerVersion()?.version;
    await client.close();
    await server.close();
    expect(reported, "the server did not report the package.json version").toBe(
      manifest.version,
    );
  });
});
