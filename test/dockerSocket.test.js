const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");
const { test } = require("node:test");
const assert = require("node:assert");

const SOCK = path.join(os.tmpdir(), `dockerstats-test-${process.pid}.sock`);
process.env.DOCKER_SOCKET = SOCK;
process.env.DOCKER_SOCKET_TIMEOUT = "250";

const DockerSocket = require("../lib/dockerSocket");

function startServer(t, onData) {
	fs.rmSync(SOCK, { force: true });
	const sockets = new Set();
	const server = net.createServer((conn) => {
		sockets.add(conn);
		conn.on("close", () => sockets.delete(conn));
		conn.on("data", (chunk) => onData(conn, chunk.toString()));
	});
	return new Promise((resolve) => {
		server.listen(SOCK, () => {
			t.after(
				() =>
					new Promise((done) => {
						for (const s of sockets) {
							s.destroy();
						}
						server.close(done);
					}),
			);
			resolve();
		});
	});
}

function call(method, ...args) {
	return new Promise((resolve) => {
		const ds = new DockerSocket();
		ds[method](...args, resolve);
	});
}

test("parses 2xx JSON response", async (t) => {
	await startServer(t, (conn) =>
		conn.end(
			'HTTP/1.0 200 OK\r\nContent-Type: application/json\r\n\r\n{"ServerVersion":"29.0"}',
		),
	);
	const data = await call("getInfo");
	assert.deepStrictEqual(data, { ServerVersion: "29.0" });
});

test("decodes multi-byte characters split across chunks", async (t) => {
	const body = Buffer.from('{"Name":"\u00fcber"}');
	const split = body.indexOf(0xc3) + 1;
	await startServer(t, (conn) => {
		conn.write(Buffer.concat([Buffer.from("HTTP/1.0 200 OK\r\n\r\n"), body.subarray(0, split)]));
		setTimeout(() => conn.end(body.subarray(split)), 20);
	});
	const data = await call("getInfo");
	assert.deepStrictEqual(data, { Name: "\u00fcber" });
});

test("sends expected request path", async (t) => {
	let request = "";
	await startServer(t, (conn, chunk) => {
		request = chunk;
		conn.end("HTTP/1.0 200 OK\r\n\r\n{}");
	});
	await call("getStats", "abc123");
	assert.ok(request.startsWith("GET http:/containers/abc123/stats?stream=0"));
});

test("returns empty object on non-2xx status", async (t) => {
	await startServer(t, (conn) =>
		conn.end(
			'HTTP/1.0 404 Not Found\r\n\r\n{"message":"No such container"}',
		),
	);
	const data = await call("getInspect", "nope");
	assert.deepStrictEqual(data, {});
});

test("returns empty object on invalid JSON", async (t) => {
	await startServer(t, (conn) =>
		conn.end("HTTP/1.0 200 OK\r\n\r\nnot-json"),
	);
	const data = await call("listVolumes");
	assert.deepStrictEqual(data, {});
});

test("returns empty object on malformed response without header separator", async (t) => {
	await startServer(t, (conn) => conn.end("garbage"));
	const data = await call("getInfo");
	assert.deepStrictEqual(data, {});
});

test("times out when the daemon does not respond", async (t) => {
	await startServer(t, () => {});
	const t0 = Date.now();
	const data = await call("getInfo");
	assert.deepStrictEqual(data, {});
	assert.ok(Date.now() - t0 < 5000);
});

test("returns empty object when the socket does not exist", async () => {
	fs.rmSync(SOCK, { force: true });
	const data = await call("getInfo");
	assert.deepStrictEqual(data, {});
});

test("invokes the callback exactly once on abrupt close", async (t) => {
	await startServer(t, (conn) => {
		conn.write("HTTP/1.0 200 OK\r\n\r\n{}");
		conn.destroy();
	});
	let count = 0;
	await new Promise((resolve) => {
		new DockerSocket().getInfo(() => {
			count += 1;
			setTimeout(resolve, 300);
		});
	});
	assert.strictEqual(count, 1);
});

test("id-based methods short-circuit on empty id", async () => {
	for (const method of [
		"inspectImage",
		"getStats",
		"getInspect",
		"getProcesses",
	]) {
		const data = await call(method, "");
		assert.deepStrictEqual(data, {});
	}
});
