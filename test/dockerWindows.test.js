const { test } = require("node:test");
const assert = require("node:assert");

Object.defineProperty(process, "platform", { value: "win32" });

let stats = {};

class FakeDockerSocket {
	getInspect(id, cb) {
		cb({ RestartCount: 0 });
	}
	getStats(id, cb) {
		cb(stats);
	}
}

const socketModulePath = require.resolve("../lib/dockerSocket");
require.cache[socketModulePath] = {
	id: socketModulePath,
	filename: socketModulePath,
	loaded: true,
	exports: FakeDockerSocket,
	children: [],
	paths: [],
};

const dockerstats = require("../lib/index");

function windowsStats(prereadOffsetMs) {
	return {
		read: "2024-01-01T00:00:01.000000000Z",
		preread: new Date(
			Date.parse("2024-01-01T00:00:01Z") - prereadOffsetMs,
		).toISOString(),
		num_procs: 2,
		cpu_stats: { cpu_usage: { total_usage: 3e7 } },
		precpu_stats: { cpu_usage: { total_usage: 2e7 } },
	};
}

test("windows cpuPercent uses read/preread interval and num_procs", async () => {
	stats = windowsStats(1000);
	const data = await dockerstats.dockerContainerStats("abc");
	assert.strictEqual(data[0].cpuPercent, 50);
});

test("windows cpuPercent is 0 without num_procs or interval", async () => {
	stats = windowsStats(1000);
	delete stats.num_procs;
	assert.strictEqual(
		(await dockerstats.dockerContainerStats("abc"))[0].cpuPercent,
		0,
	);
	stats = windowsStats(0);
	assert.strictEqual(
		(await dockerstats.dockerContainerStats("abc"))[0].cpuPercent,
		0,
	);
});
