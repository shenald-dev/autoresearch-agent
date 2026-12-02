import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const messageMock = vi.fn();
const startMock = vi.fn();
const stopMock = vi.fn();
const spawnMock = vi.fn(() => ({
	on: vi.fn(),
	unref: vi.fn(),
}));
const getRunMock = vi.fn();
const listRunsMock = vi.fn();

vi.mock("node:child_process", () => ({
	spawn: spawnMock,
}));

vi.mock("../src/storage/history", () => ({
	HistoryManager: class {
		getRun = getRunMock;
		listRuns = listRunsMock;
	},
}));

vi.mock("@clack/prompts", () => ({
	intro: vi.fn(),
	outro: vi.fn(),
	text: vi.fn(),
	password: vi.fn(),
	select: vi.fn(),
	isCancel: vi.fn().mockReturnValue(false),
	spinner: vi.fn().mockReturnValue({
		start: startMock,
		stop: stopMock,
		message: messageMock,
	}),
	log: {
		step: vi.fn(),
		message: vi.fn(),
		error: vi.fn(),
		warn: vi.fn(),
	},
}));

vi.mock("../src/core/engine", () => {
	return {
		ResearchEngine: class {
			constructor() {}
			async run(topic: string, onProgress?: (msg: string) => void) {
				if (onProgress) {
					onProgress("Test progress message");
				}
				return "Mock report";
			}
		},
	};
});

describe("CLI WebFetcher index", () => {
	let originalArgv;
	let originalExit;

	beforeEach(() => {
		vi.resetModules();
		originalArgv = process.argv;
		originalExit = process.exit;
		process.exit = vi.fn();
	});

	afterEach(() => {
		process.argv = originalArgv;
		process.exit = originalExit;
	});

	it("should pass progress callback to engine.run that calls spinner.message", async () => {
		process.argv = [
			"node",
			"index.js",
			"research",
			"-t",
			"test-topic",
			"-d",
			"1",
		];
		const { cliPromise } = await import("../src/index.ts");
		await cliPromise;

		expect(messageMock).toHaveBeenCalledWith("Test progress message");
	});

	it("should reject whitespace-only topic via CLI flag and exit with code 1", async () => {
		process.argv = [
			"node",
			"index.js",
			"research",
			"-t",
			"   ",
			"-d",
			"1",
		];
		const { cliPromise } = await import("../src/index.ts");
		await cliPromise;

		expect(process.exit).toHaveBeenCalledWith(1);
	});

	it("should open HTML report via spawn without shell interpolation", async () => {
		const path = await import("node:path");
		const maliciousHtmlPath = "./reports/test\";echo pwned;/report.html";
		getRunMock.mockResolvedValueOnce({
			id: "rep_1",
			slug: "test",
			topic: "Test",
			depth: 1,
			model: "gpt-4o",
			createdAt: "2026-01-01T00:00:00.000Z",
			sourcesCount: 1,
			subQueriesCount: 1,
			files: { html: maliciousHtmlPath },
		});

		process.argv = ["node", "index.js", "view", "rep_1", "--open"];
		const { cliPromise } = await import("../src/index.ts");
		await cliPromise;

		expect(spawnMock).toHaveBeenCalledTimes(1);
		const [command, args, opts] = spawnMock.mock.calls[0];
		expect(["rundll32.exe", "open", "xdg-open"]).toContain(command);
		expect(args).toContain(path.resolve(maliciousHtmlPath));
		expect(opts).toMatchObject({ detached: true, stdio: "ignore" });
	});

	it("should clamp negative list limit to at least 1", async () => {
		listRunsMock.mockResolvedValueOnce([]);
		process.argv = ["node", "index.js", "list", "-n", "-5"];
		const { cliPromise } = await import("../src/index.ts");
		await cliPromise;

		expect(listRunsMock).toHaveBeenCalledWith(1);
	});
});
