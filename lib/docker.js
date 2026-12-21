// ==================================================================================
// docker.js
// ----------------------------------------------------------------------------------
// Description:   Docker Statistics - library
//                for Node.js
// Copyright:     (c) 2016 - 2026
// Author:        Sebastian Hildebrandt
// ----------------------------------------------------------------------------------
// License:       MIT
// ==================================================================================

const util = require("./util");
const DockerSocket = require("./dockerSocket");

const _platform = process.platform;
const _windows = _platform === "win32";

const _docker_cpu_last_read = {};
let _docker_socket;

// --------------------------------
// get containers (parameter all: get also inactive/exited containers)

function dockerInfo(callback) {
	return new Promise((resolve) => {
		process.nextTick(() => {
			if (!_docker_socket) {
				_docker_socket = new DockerSocket();
			}
			const result = {};

			_docker_socket.getInfo((data) => {
				result.id = data.ID;
				result.containers = data.Containers;
				result.containersRunning = data.ContainersRunning;
				result.containersPaused = data.ContainersPaused;
				result.containersStopped = data.ContainersStopped;
				result.images = data.Images;
				result.driver = data.Driver;
				result.memoryLimit = data.MemoryLimit;
				result.swapLimit = data.SwapLimit;
				result.kernelMemory = data.KernelMemory;
				result.cpuCfsPeriod = data.CpuCfsPeriod;
				result.cpuCfsQuota = data.CpuCfsQuota;
				result.cpuShares = data.CPUShares;
				result.cpuSet = data.CPUSet;
				result.ipv4Forwarding = data.IPv4Forwarding;
				result.bridgeNfIptables = data.BridgeNfIptables;
				result.bridgeNfIp6tables = data.BridgeNfIp6tables;
				result.debug = data.Debug;
				result.nfd = data.NFd;
				result.oomKillDisable = data.OomKillDisable;
				result.ngoroutines = data.NGoroutines;
				result.systemTime = data.SystemTime;
				result.loggingDriver = data.LoggingDriver;
				result.cgroupDriver = data.CgroupDriver;
				result.nEventsListener = data.NEventsListener;
				result.kernelVersion = data.KernelVersion;
				result.operatingSystem = data.OperatingSystem;
				result.osType = data.OSType;
				result.architecture = data.Architecture;
				result.ncpu = data.NCPU;
				result.memTotal = data.MemTotal;
				result.dockerRootDir = data.DockerRootDir;
				result.httpProxy = data.HttpProxy;
				result.httpsProxy = data.HttpsProxy;
				result.noProxy = data.NoProxy;
				result.name = data.Name;
				result.labels = data.Labels;
				result.experimentalBuild = data.ExperimentalBuild;
				result.serverVersion = data.ServerVersion;
				result.clusterStore = data.ClusterStore;
				result.clusterAdvertise = data.ClusterAdvertise;
				result.defaultRuntime = data.DefaultRuntime;
				result.liveRestoreEnabled = data.LiveRestoreEnabled;
				result.isolation = data.Isolation;
				result.initBinary = data.InitBinary;
				result.productLicense = data.ProductLicense;
				if (callback) {
					callback(result);
				}
				resolve(result);
			});
		});
	});
}

exports.dockerInfo = dockerInfo;

function dockerImages(all, callback) {
	// fallback - if only callback is given
	if (util.isFunction(all) && !callback) {
		callback = all;
		all = false;
	}
	if (typeof all === "string" && all === "true") {
		all = true;
	}
	if (typeof all !== "boolean" && all !== undefined) {
		all = false;
	}

	all = all || false;
	const result = [];
	return new Promise((resolve) => {
		process.nextTick(() => {
			if (!_docker_socket) {
				_docker_socket = new DockerSocket();
			}
			const workload = [];

			_docker_socket.listImages(all, (data) => {
				let dockerImages = {};
				try {
					dockerImages = data;
					if (
						dockerImages &&
						Object.prototype.toString.call(dockerImages) === "[object Array]" &&
						dockerImages.length > 0
					) {
						dockerImages.forEach((element) => {
							if (element.Id && typeof element.Id === "string") {
								workload.push(dockerImagesInspect(element.Id.trim(), element));
							}
						});
						if (workload.length) {
							Promise.all(workload).then((data) => {
								data = data.filter(Boolean);
								if (callback) {
									callback(data);
								}
								resolve(data);
							});
						} else {
							if (callback) {
								callback(result);
							}
							resolve(result);
						}
					} else {
						if (callback) {
							callback(result);
						}
						resolve(result);
					}
				} catch (err) {
					if (callback) {
						callback(result);
					}
					resolve(result);
				}
			});
		});
	});
}

// --------------------------
// container inspect (for one container)

function dockerImagesInspect(imageID, payload) {
	return new Promise((resolve) => {
		process.nextTick(() => {
			imageID = imageID || "";
			if (typeof imageID !== "string") {
				return resolve();
			}
			const imageIDSanitized = util.sanitizeImageID(imageID);
			if (imageIDSanitized) {
				if (!_docker_socket) {
					_docker_socket = new DockerSocket();
				}

				_docker_socket.inspectImage(imageIDSanitized, (data) => {
					if (!data || !Object.keys(data).length) {
						return resolve();
					}
					try {
						resolve({
							id: payload.Id,
							container: data.Container,
							comment: data.Comment,
							os: data.Os,
							architecture: data.Architecture,
							parent: data.Parent,
							dockerVersion: data.DockerVersion,
							size: data.Size,
							sharedSize: payload.SharedSize,
							virtualSize: data.VirtualSize,
							author: data.Author,
							created: data.Created
								? Math.round(new Date(data.Created).getTime() / 1000)
								: 0,
							containerConfig: data.ContainerConfig ? data.ContainerConfig : {},
							graphDriver: data.GraphDriver ? data.GraphDriver : {},
							repoDigests: data.RepoDigests ? data.RepoDigests : [],
							repoTags: data.RepoTags ? data.RepoTags : [],
							config: data.Config ? data.Config : {},
							rootFS: data.RootFS ? data.RootFS : {},
						});
					} catch (err) {
						resolve();
					}
				});
			} else {
				resolve();
			}
		});
	});
}

exports.dockerImages = dockerImages;

function gcDockerCpuLastRead(containers) {
	for (const key in _docker_cpu_last_read) {
		if (
			Object.prototype.hasOwnProperty.call(_docker_cpu_last_read, key) &&
			!containers.some((obj) => obj.Id && obj.Id.indexOf(key) === 0)
		) {
			delete _docker_cpu_last_read[key];
		}
	}
}

function dockerContainers(all, callback) {
	// fallback - if only callback is given
	if (util.isFunction(all) && !callback) {
		callback = all;
		all = false;
	}
	if (typeof all !== "boolean" && all !== undefined) {
		all = false;
	}

	all = all || false;
	const result = [];
	return new Promise((resolve) => {
		process.nextTick(() => {
			if (!_docker_socket) {
				_docker_socket = new DockerSocket();
			}
			const workload = [];

			_docker_socket.listContainers(all, (data) => {
				let docker_containers = {};
				try {
					docker_containers = data;
					if (
						docker_containers &&
						Object.prototype.toString.call(docker_containers) ===
							"[object Array]" &&
						docker_containers.length > 0
					) {
						gcDockerCpuLastRead(docker_containers);

						docker_containers.forEach((element) => {
							if (
								element.Names &&
								Object.prototype.toString.call(element.Names) ===
									"[object Array]" &&
								element.Names.length > 0
							) {
								element.Name = element.Names[0].replace(/^\/|\/$/g, "");
							}
							if (element.Id && typeof element.Id === "string") {
								workload.push(
									dockerContainerInspect(element.Id.trim(), element),
								);
							}
						});
						if (workload.length) {
							Promise.all(workload).then((data) => {
								data = data.filter(Boolean);
								if (callback) {
									callback(data);
								}
								resolve(data);
							});
						} else {
							if (callback) {
								callback(result);
							}
							resolve(result);
						}
					} else {
						if (callback) {
							callback(result);
						}
						resolve(result);
					}
				} catch (err) {
					if (callback) {
						callback(result);
					}
					resolve(result);
				}
			});
		});
	});
}

// --------------------------
// container inspect (for one container)

function dockerContainerInspect(containerID, payload) {
	return new Promise((resolve) => {
		process.nextTick(() => {
			containerID = containerID || "";
			if (typeof containerID !== "string") {
				return resolve();
			}
			const containerIdSanitized = util.sanitizeContainerID(containerID);
			if (containerIdSanitized) {
				if (!_docker_socket) {
					_docker_socket = new DockerSocket();
				}

				_docker_socket.getInspect(containerIdSanitized, (data) => {
					if (!data || !Object.keys(data).length) {
						return resolve();
					}
					try {
						resolve({
							id: payload.Id,
							name: payload.Name,
							image: payload.Image,
							imageID: payload.ImageID,
							command: payload.Command,
							created: payload.Created,
							started:
								data.State && data.State.StartedAt
									? Math.round(new Date(data.State.StartedAt).getTime() / 1000)
									: 0,
							finished:
								data.State &&
								data.State.FinishedAt &&
								!data.State.FinishedAt.startsWith("0001-01-01")
									? Math.round(new Date(data.State.FinishedAt).getTime() / 1000)
									: 0,
							createdAt: data.Created ? data.Created : "",
							startedAt:
								data.State && data.State.StartedAt ? data.State.StartedAt : "",
							finishedAt:
								data.State &&
								data.State.FinishedAt &&
								!data.State.FinishedAt.startsWith("0001-01-01")
									? data.State.FinishedAt
									: "",
							status:
								data.State && data.State.Health && data.State.Health.Status
									? data.State.Health.Status
									: "",
							state: payload.State,
							restartCount: data.RestartCount || 0,
							platform: data.Platform || "",
							driver: data.Driver || "",
							labels:
								data.Config && data.Config.Labels ? data.Config.Labels : {},
							ports: payload.Ports,
							mounts: payload.Mounts,
							// hostconfig: payload.HostConfig,
							// network: payload.NetworkSettings
						});
					} catch (err) {
						resolve();
					}
				});
			} else {
				resolve();
			}
		});
	});
}

exports.dockerContainers = dockerContainers;

// --------------------------
// helper functions for calculation of docker stats

function docker_calcCPUPercent(cpu_stats, precpu_stats, id) {
	if (!cpu_stats || !cpu_stats.cpu_usage || !precpu_stats) {
		return 0;
	}
	const precpuTotal =
		precpu_stats.cpu_usage && precpu_stats.cpu_usage.total_usage
			? precpu_stats.cpu_usage.total_usage
			: 0;

	if (!_windows) {
		let cpuPercent = 0.0;
		const cpuDelta = cpu_stats.cpu_usage.total_usage - precpuTotal;
		const systemDelta =
			cpu_stats.system_cpu_usage - (precpu_stats.system_cpu_usage || 0);

		if (systemDelta > 0.0 && cpuDelta > 0.0) {
			if (precpu_stats.online_cpus) {
				cpuPercent =
					(cpuDelta / systemDelta) * precpu_stats.online_cpus * 100.0;
			} else if (
				cpu_stats.cpu_usage.percpu_usage &&
				cpu_stats.cpu_usage.percpu_usage.length
			) {
				cpuPercent =
					(cpuDelta / systemDelta) *
					cpu_stats.cpu_usage.percpu_usage.length *
					100.0;
			}
		}

		return cpuPercent;
	} else {
		const nanoSecNow = util.nanoSeconds();
		let cpuPercent = 0.0;
		const lastRead = _docker_cpu_last_read[id] || 0;
		if (lastRead > 0) {
			const possIntervals = nanoSecNow - lastRead;
			const intervalsUsed = cpu_stats.cpu_usage.total_usage - precpuTotal;
			if (possIntervals > 0) {
				cpuPercent = (100.0 * intervalsUsed) / possIntervals;
			}
		}
		_docker_cpu_last_read[id] = nanoSecNow;
		return cpuPercent;
	}
}

function docker_calcNetworkIO(networks) {
	let rx = 0;
	let wx = 0;
	for (const key in networks) {
		if (!Object.prototype.hasOwnProperty.call(networks, key)) {
			continue;
		}
		rx += +networks[key].rx_bytes || 0;
		wx += +networks[key].tx_bytes || 0;
	}
	return {
		rx,
		wx,
	};
}

function docker_calcBlockIO(blkio_stats) {
	const result = {
		r: 0,
		w: 0,
	};

	/**
	 * @namespace
	 * @property {Array}  io_service_bytes_recursive
	 */
	if (
		blkio_stats &&
		blkio_stats.io_service_bytes_recursive &&
		Object.prototype.toString.call(blkio_stats.io_service_bytes_recursive) ===
			"[object Array]" &&
		blkio_stats.io_service_bytes_recursive.length > 0
	) {
		blkio_stats.io_service_bytes_recursive.forEach((element) => {
			/**
			 * @namespace
			 * @property {string}  op
			 * @property {number}  value
			 */

			if (element.op && element.op.toLowerCase() === "read" && element.value) {
				result.r += element.value;
			}
			if (element.op && element.op.toLowerCase() === "write" && element.value) {
				result.w += element.value;
			}
		});
	}
	return result;
}

function dockerContainerStats(containerIDs, callback) {
	let containerArray = [];
	return new Promise((resolve) => {
		process.nextTick(() => {
			// fallback - if only callback is given
			if (util.isFunction(containerIDs) && !callback) {
				callback = containerIDs;
				containerArray = ["*"];
			} else {
				containerIDs = containerIDs || "*";
				if (typeof containerIDs !== "string") {
					if (callback) {
						callback([]);
					}
					return resolve([]);
				}
				let containerIDsSanitized = containerIDs.trim();
				if (containerIDsSanitized !== "*") {
					containerIDsSanitized = util.sanitizeContainerID(containerIDs);
				}
				containerArray = containerIDsSanitized
					.trim()
					.toLowerCase()
					.replace(/,+/g, "|")
					.split("|")
					.filter((item) => item.trim());
			}

			const result = [];

			const workload = [];
			if (containerArray.length && containerArray[0].trim() === "*") {
				containerArray = [];
				if (!_docker_socket) {
					_docker_socket = new DockerSocket();
				}
				_docker_socket.listContainers(false, (list) => {
					if (Array.isArray(list)) {
						gcDockerCpuLastRead(list);
						for (const container of list) {
							if (
								container &&
								typeof container.Id === "string" &&
								container.State === "running"
							) {
								containerArray.push(container.Id.substring(0, 12));
							}
						}
					}
					if (containerArray.length) {
						dockerContainerStats(containerArray.join(",")).then((result) => {
							if (callback) {
								callback(result);
							}
							resolve(result);
						});
					} else {
						if (callback) {
							callback(result);
						}
						resolve(result);
					}
				});
			} else {
				for (const containerID of containerArray) {
					workload.push(dockerContainerStatsSingle(containerID.trim()));
				}
				if (workload.length) {
					Promise.all(workload).then((data) => {
						data = data.filter(Boolean);
						if (callback) {
							callback(data);
						}
						resolve(data);
					});
				} else {
					if (callback) {
						callback(result);
					}
					resolve(result);
				}
			}
		});
	});
}

// --------------------------
// container stats (for one container)

function dockerContainerStatsSingle(containerID) {
	containerID = containerID || "";
	const result = {
		id: containerID,
		memUsage: 0,
		memLimit: 0,
		memPercent: 0,
		cpuPercent: 0,
		pids: 0,
		netIO: {
			rx: 0,
			wx: 0,
		},
		blockIO: {
			r: 0,
			w: 0,
		},
		restartCount: 0,
		cpuStats: {},
		precpuStats: {},
		memoryStats: {},
		networks: {},
	};
	return new Promise((resolve) => {
		process.nextTick(() => {
			if (containerID) {
				if (!_docker_socket) {
					_docker_socket = new DockerSocket();
				}

				_docker_socket.getInspect(containerID, (dataInspect) => {
					try {
						_docker_socket.getStats(containerID, (data) => {
							try {
								const stats = data;
								if (Object.keys(stats).length && !stats.message) {
									if (data.id) {
										result.id = data.id;
									}
									result.memUsage =
										stats.memory_stats && stats.memory_stats.usage
											? stats.memory_stats.usage
											: 0;
									result.memLimit =
										stats.memory_stats && stats.memory_stats.limit
											? stats.memory_stats.limit
											: 0;
									result.memPercent =
										stats.memory_stats &&
										stats.memory_stats.usage &&
										stats.memory_stats.limit
											? (stats.memory_stats.usage / stats.memory_stats.limit) *
												100.0
											: 0;
									result.cpuPercent = docker_calcCPUPercent(
										stats.cpu_stats,
										stats.precpu_stats,
										containerID,
									);
									result.pids =
										stats.pids_stats && stats.pids_stats.current
											? stats.pids_stats.current
											: 0;
									result.restartCount = dataInspect.RestartCount
										? dataInspect.RestartCount
										: 0;
									if (stats.networks) {
										result.netIO = docker_calcNetworkIO(stats.networks);
									}
									if (stats.blkio_stats) {
										result.blockIO = docker_calcBlockIO(stats.blkio_stats);
									}
									result.cpuStats = stats.cpu_stats ? stats.cpu_stats : {};
									result.precpuStats = stats.precpu_stats
										? stats.precpu_stats
										: {};
									result.memoryStats = stats.memory_stats
										? stats.memory_stats
										: {};
									result.networks = stats.networks ? stats.networks : {};
									return resolve(result);
								}
							} catch (err) {
								util.noop();
							}
							resolve(null);
						});
					} catch (err) {
						resolve(null);
					}
				});
			} else {
				resolve(null);
			}
		});
	});
}

exports.dockerContainerStats = dockerContainerStats;

// --------------------------
// container processes (for one container)

function dockerContainerProcesses(containerID, callback) {
	const result = [];
	return new Promise((resolve) => {
		process.nextTick(() => {
			containerID = containerID || "";
			if (typeof containerID !== "string") {
				return resolve(result);
			}
			const containerIdSanitized = util.sanitizeContainerID(containerID);

			if (containerIdSanitized) {
				if (!_docker_socket) {
					_docker_socket = new DockerSocket();
				}

				_docker_socket.getProcesses(containerIdSanitized, (data) => {
					/**
					 * @namespace
					 * @property {Array}  Titles
					 * @property {Array}  Processes
					 **/
					try {
						if (data && data.Titles && data.Processes) {
							const titles = data.Titles.map((value) => value.toUpperCase());
							const pos_pid = titles.indexOf("PID");
							const pos_ppid = titles.indexOf("PPID");
							const pos_pgid = titles.indexOf("PGID");
							const pos_vsz = titles.indexOf("VSZ");
							const pos_time = titles.indexOf("TIME");
							const pos_elapsed = titles.indexOf("ELAPSED");
							const pos_ni = titles.indexOf("NI");
							const pos_ruser = titles.indexOf("RUSER");
							const pos_user = titles.indexOf("USER");
							const pos_rgroup = titles.indexOf("RGROUP");
							const pos_group = titles.indexOf("GROUP");
							const pos_stat = titles.indexOf("STAT");
							const pos_rss = titles.indexOf("RSS");
							const pos_command = titles.indexOf("COMMAND");

							data.Processes.forEach((process) => {
								const num = (pos) => {
									const value = pos >= 0 ? parseInt(process[pos], 10) : NaN;
									return isNaN(value) ? null : value;
								};
								result.push({
									pidHost: num(pos_pid),
									ppid: num(pos_ppid),
									pgid: num(pos_pgid),
									user: pos_user >= 0 ? process[pos_user] : "",
									ruser: pos_ruser >= 0 ? process[pos_ruser] : "",
									group: pos_group >= 0 ? process[pos_group] : "",
									rgroup: pos_rgroup >= 0 ? process[pos_rgroup] : "",
									stat: pos_stat >= 0 ? process[pos_stat] : "",
									time: pos_time >= 0 ? process[pos_time] : "",
									elapsed: pos_elapsed >= 0 ? process[pos_elapsed] : "",
									nice: num(pos_ni),
									rss: num(pos_rss),
									vsz: num(pos_vsz),
									command: pos_command >= 0 ? process[pos_command] : "",
								});
							});
						}
					} catch (err) {
						util.noop();
					}
					if (callback) {
						callback(result);
					}
					resolve(result);
				});
			} else {
				if (callback) {
					callback(result);
				}
				resolve(result);
			}
		});
	});
}

exports.dockerContainerProcesses = dockerContainerProcesses;

function dockerVolumes(callback) {
	const result = [];
	return new Promise((resolve) => {
		process.nextTick(() => {
			if (!_docker_socket) {
				_docker_socket = new DockerSocket();
			}
			_docker_socket.listVolumes((data) => {
				let dockerVolumes = {};
				try {
					dockerVolumes = data;
					if (
						dockerVolumes &&
						dockerVolumes.Volumes &&
						Object.prototype.toString.call(dockerVolumes.Volumes) ===
							"[object Array]" &&
						dockerVolumes.Volumes.length > 0
					) {
						dockerVolumes.Volumes.forEach((element) => {
							result.push({
								name: element.Name,
								driver: element.Driver,
								labels: element.Labels,
								mountpoint: element.Mountpoint,
								options: element.Options,
								scope: element.Scope,
								created: element.CreatedAt
									? Math.round(new Date(element.CreatedAt).getTime() / 1000)
									: 0,
							});
						});
						if (callback) {
							callback(result);
						}
						resolve(result);
					} else {
						if (callback) {
							callback(result);
						}
						resolve(result);
					}
				} catch (err) {
					if (callback) {
						callback(result);
					}
					resolve(result);
				}
			});
		});
	});
}

exports.dockerVolumes = dockerVolumes;

function dockerAll(callback) {
	return new Promise((resolve) => {
		process.nextTick(() => {
			dockerContainers(true).then((data) => {
				const result = (data || []).filter((element) => element && element.id);
				if (result.length > 0) {
					let l = result.length;
					result.forEach((element) => {
						dockerContainerStats(element.id).then((res) => {
							const stats = (res && res[0]) || {
								memUsage: 0,
								memLimit: 0,
								memPercent: 0,
								cpuPercent: 0,
								pids: 0,
								netIO: { rx: 0, wx: 0 },
								blockIO: { r: 0, w: 0 },
								cpuStats: {},
								precpuStats: {},
								memoryStats: {},
								networks: {},
							};
							element.memUsage = stats.memUsage;
							element.memLimit = stats.memLimit;
							element.memPercent = stats.memPercent;
							element.cpuPercent = stats.cpuPercent;
							element.pids = stats.pids;
							element.netIO = stats.netIO;
							element.blockIO = stats.blockIO;
							element.cpuStats = stats.cpuStats;
							element.precpuStats = stats.precpuStats;
							element.memoryStats = stats.memoryStats;
							element.networks = stats.networks;

							dockerContainerProcesses(element.id).then((processes) => {
								element.processes = processes;

								l -= 1;
								if (l === 0) {
									if (callback) {
										callback(result);
									}
									resolve(result);
								}
							});
						});
					});
				} else {
					if (callback) {
						callback(result);
					}
					resolve(result);
				}
			});
		});
	});
}

exports.dockerAll = dockerAll;
