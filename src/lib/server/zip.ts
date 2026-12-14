/** Minimales ZIP (ohne Kompression) für das Teams-App-Paket. */
const TABLE = (() => {
	const t = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		t[n] = c >>> 0;
	}
	return t;
})();

export function crc32(data: Uint8Array): number {
	let c = 0xffffffff;
	for (const b of data) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

/** Zeit und Datum im DOS-Format (lokale Felder des ZIP), in UTC */
function dosZeit(d: Date): number {
	const zeit =
		(d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
	const datum =
		((Math.max(d.getUTCFullYear(), 1980) - 1980) << 9) |
		((d.getUTCMonth() + 1) << 5) |
		d.getUTCDate();
	return ((datum << 16) | zeit) >>> 0;
}

export function zip(files: { name: string; data: Uint8Array }[], jetzt = new Date()): Uint8Array {
	const stempel = dosZeit(jetzt);
	const parts: Buffer[] = [];
	const central: Buffer[] = [];
	let offset = 0;
	for (const f of files) {
		const name = Buffer.from(f.name, 'utf8');
		const crc = crc32(f.data);
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4); // Version
		local.writeUInt16LE(0x0800, 6); // UTF-8-Namen
		local.writeUInt16LE(0, 8); // ohne Kompression
		local.writeUInt32LE(stempel, 10); // Zeit/Datum
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(f.data.length, 18);
		local.writeUInt32LE(f.data.length, 22);
		local.writeUInt16LE(name.length, 26);
		local.writeUInt16LE(0, 28);
		parts.push(local, name, Buffer.from(f.data));
		const c = Buffer.alloc(46);
		c.writeUInt32LE(0x02014b50, 0);
		c.writeUInt16LE(20, 4);
		c.writeUInt16LE(20, 6);
		c.writeUInt16LE(0x0800, 8);
		c.writeUInt16LE(0, 10);
		c.writeUInt32LE(stempel, 12);
		c.writeUInt32LE(crc, 16);
		c.writeUInt32LE(f.data.length, 20);
		c.writeUInt32LE(f.data.length, 24);
		c.writeUInt16LE(name.length, 28);
		c.writeUInt32LE(offset, 42);
		central.push(c, name);
		offset += 30 + name.length + f.data.length;
	}
	const cd = Buffer.concat(central);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(files.length, 8);
	end.writeUInt16LE(files.length, 10);
	end.writeUInt32LE(cd.length, 12);
	end.writeUInt32LE(offset, 16);
	return new Uint8Array(Buffer.concat([...parts, cd, end]));
}
