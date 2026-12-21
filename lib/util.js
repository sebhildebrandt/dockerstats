function sanitizeContainerID(str) {
	const s = String(str || "")
		.substring(0, 2000)
		.replace(/[^a-zA-Z0-9_.,*-]/g, "");
	return s.indexOf("..") === -1 ? s : "";
}

function sanitizeImageID(str) {
	const s = String(str || "")
		.substring(0, 2000)
		.replace(/[^a-zA-Z0-9_.,:@/-]/g, "");
	return s.indexOf("..") === -1 ? s : "";
}

function isFunction(functionToCheck) {
	return typeof functionToCheck === "function";
}

function noop() {}

exports.isFunction = isFunction;
exports.noop = noop;
exports.sanitizeContainerID = sanitizeContainerID;
exports.sanitizeImageID = sanitizeImageID;
