export function mutate(source: string, before: string, after: string) {
	const at = source.indexOf(before);
	if (
		!before ||
		before === after ||
		at < 0 ||
		at !== source.lastIndexOf(before)
	)
		throw Error(`Expected one distinct replacement for ${before}.`);
	return source.slice(0, at) + after + source.slice(at + before.length);
}

export function verdict(test: string, status: number | null, tap: string) {
	const lines = tap.split(/\r?\n/);
	if (lines.includes("# tests 1")) {
		if (
			status === 0 &&
			lines.includes(`ok 1 - ${test}`) &&
			lines.includes("# pass 1") &&
			lines.includes("# fail 0")
		)
			return "survived";
		if (
			status === 1 &&
			lines.includes(`not ok 1 - ${test}`) &&
			lines.includes("  code: 'ERR_ASSERTION'") &&
			lines.includes("# fail 1") &&
			lines.includes("# pass 0")
		)
			return "detected";
	}
	return "inconclusive";
}
